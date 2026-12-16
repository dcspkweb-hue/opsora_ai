import "server-only";
import { db } from "@/server/db";
import type { Session } from "@/server/auth/session";
import { NOTIFICATION_LIMITS, clip, recipientsFor, safeLink } from "./core";

export type NotifyInput = {
  companyId: string;
  /** Candidate recipients (user ids). Filtered to active members of companyId. */
  userIds: (string | null | undefined)[];
  /** The user who caused the event; never notified about their own action. */
  actorUserId?: string | null;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  entity?: string;
  entityId?: string;
};

/**
 * Create one notification per recipient.
 *
 * Tenant safety: recipients are re-checked against ACTIVE memberships of the
 * same company, so a bad id can never push a notification (or its text) into
 * another workspace or to a removed member.
 */
export async function notify(input: NotifyInput): Promise<number> {
  const candidates = recipientsFor(input.userIds, input.actorUserId);
  if (candidates.length === 0) return 0;

  const members = await db.organizationMember.findMany({
    where: { companyId: input.companyId, isActive: true, userId: { in: candidates } },
    select: { userId: true },
  });
  if (members.length === 0) return 0;

  const title = clip(input.title, NOTIFICATION_LIMITS.title) ?? "Update";
  const body = clip(input.body, NOTIFICATION_LIMITS.body);
  const link = safeLink(input.link);

  const result = await db.notification.createMany({
    data: members.map((m) => ({
      companyId: input.companyId,
      userId: m.userId,
      type: input.type,
      title,
      body,
      link,
      entity: input.entity ?? null,
      entityId: input.entityId ?? null,
    })),
  });
  return result.count;
}

/**
 * Fire-and-forget wrapper: a notification problem must never fail or roll back
 * the action that caused it (leave decision, shift assignment, ...).
 */
export async function notifySafe(build: () => Promise<NotifyInput | NotifyInput[] | null>): Promise<void> {
  try {
    const built = await build();
    if (!built) return;
    for (const item of Array.isArray(built) ? built : [built]) await notify(item);
  } catch (err) {
    console.error("[notifications] failed to create notification", err instanceof Error ? err.message : err);
  }
}

/** Linked user accounts for employees of one company. */
export async function userIdsForEmployees(companyId: string, employeeIds: (string | null | undefined)[]): Promise<string[]> {
  const ids = employeeIds.filter((id): id is string => Boolean(id));
  if (ids.length === 0) return [];
  const rows = await db.employee.findMany({
    where: { companyId, id: { in: ids }, userId: { not: null } },
    select: { userId: true },
  });
  return rows.map((r) => r.userId as string);
}

/**
 * Who sees an announcement: everyone in the company, or for a branch post the
 * branch's employees plus the managers assigned to that branch.
 */
export async function announcementAudience(companyId: string, locationId: string | null): Promise<string[]> {
  if (!locationId) {
    const members = await db.organizationMember.findMany({
      where: { companyId, isActive: true },
      select: { userId: true },
      take: NOTIFICATION_LIMITS.recipients,
    });
    return members.map((m) => m.userId);
  }
  const [employees, managers] = await Promise.all([
    db.employee.findMany({
      where: { companyId, locationId, status: "ACTIVE", userId: { not: null } },
      select: { userId: true },
      take: NOTIFICATION_LIMITS.recipients,
    }),
    db.managerScope.findMany({
      where: { locationId, location: { companyId } },
      select: { userId: true },
    }),
  ]);
  return [...employees.map((e) => e.userId as string), ...managers.map((m) => m.userId)];
}

/* ------------------------------------------------------------ reading */

function scope(session: Session) {
  // Every read and write is pinned to the signed-in user AND their active company.
  return { userId: session.userId, companyId: session.companyId };
}

export async function listNotifications(session: Session, opts: { cursor?: string; limit: number }) {
  const where = scope(session);
  const [rows, unread] = await Promise.all([
    db.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: opts.limit + 1,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
    }),
    db.notification.count({ where: { ...where, readAt: null } }),
  ]);
  const hasMore = rows.length > opts.limit;
  const items = hasMore ? rows.slice(0, opts.limit) : rows;
  return {
    items: items.map((n) => ({ ...n, link: safeLink(n.link) })),
    unread,
    nextCursor: hasMore ? items[items.length - 1].id : null,
  };
}

/**
 * A cursor id that belongs to someone else simply yields nothing, because the
 * query is filtered by owner first; but reject it explicitly to be clear.
 */
export async function cursorBelongsToUser(session: Session, cursor: string): Promise<boolean> {
  const row = await db.notification.findFirst({ where: { id: cursor, ...scope(session) }, select: { id: true } });
  return Boolean(row);
}

export async function markNotificationsRead(session: Session, input: { all: true } | { ids: string[] }) {
  const where = scope(session);
  const now = new Date();
  const result = await db.notification.updateMany({
    where: { ...where, readAt: null, ...("ids" in input ? { id: { in: input.ids } } : {}) },
    data: { readAt: now },
  });

  // Housekeeping: drop this user's old, already-read notifications.
  const cutoff = new Date(now.getTime() - NOTIFICATION_LIMITS.retentionDays * 24 * 60 * 60 * 1000);
  await db.notification.deleteMany({ where: { ...where, readAt: { not: null }, createdAt: { lt: cutoff } } });

  const unread = await db.notification.count({ where: { ...where, readAt: null } });
  return { updated: result.count, unread };
}
