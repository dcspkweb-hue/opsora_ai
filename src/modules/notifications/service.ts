import "server-only";
import { db } from "@/server/db";
import { hasFeature, type Session } from "@/server/auth/session";
import { unreadTotal } from "@/modules/chat/service";
import { scopeLocationIds } from "@/server/auth/scope";
import { whatsappWaiting } from "@/modules/integrations/whatsapp/service";
import { payrollNotifications } from "@/modules/payroll/service";

export type AppNotification = {
  id: string;
  level: "high" | "medium" | "info";
  title: string;
  detail: string;
  href: string;
  /** When the underlying event happened. The bell compares this with the user's "last seen" time. */
  createdAt: string;
};

const HOUR = 3_600_000;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const when = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Karachi", weekday: "short", hour: "2-digit", minute: "2-digit" });

/** Start of today in Pakistan time (UTC+5). */
function startOfTodayPkt() {
  const offset = 5 * HOUR;
  return new Date(Math.floor((Date.now() + offset) / (24 * HOUR)) * 24 * HOUR - offset);
}

/**
 * Notifications are computed from live data, scoped by role:
 * - owner/admin/manager: leave waiting, open shifts, late arrivals (managers: their branches only), biometric failures (owner/admin)
 * - employees: their leave decisions, upcoming shift, announcements to acknowledge, courses due
 * - everyone: new announcements, and changes to their own role (who changed it, from the audit log)
 * Nothing is stored, so they can never go stale or leak across companies.
 */
export async function getNotifications(session: Session): Promise<AppNotification[]> {
  const { companyId, role, employeeId } = session;
  const now = new Date();
  const out: AppNotification[] = [];

  if (role !== "EMPLOYEE") {
    const ids = await scopeLocationIds(session);
    const inScope = ids === null ? {} : { locationId: { in: ids } };
    const [leaves, openShifts, late, failed] = await Promise.all([
      db.leaveRequest.findMany({ where: { companyId, status: "PENDING", employee: inScope }, select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 }),
      db.shift.findMany({ where: { companyId, employeeId: null, status: { not: "CANCELLED" }, startsAt: { gte: now, lt: new Date(now.getTime() + 48 * HOUR) }, ...inScope }, select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 }),
      db.attendance.findMany({ where: { companyId, clockIn: { gte: startOfTodayPkt() }, minutesLate: { gt: 0 }, employee: inScope }, select: { clockIn: true }, orderBy: { clockIn: "desc" }, take: 100 }),
      role === "MANAGER" ? Promise.resolve([]) : db.biometricPunch.findMany({ where: { companyId, status: "FAILED", receivedAt: { gte: new Date(now.getTime() - 24 * HOUR) } }, select: { receivedAt: true }, orderBy: { receivedAt: "desc" }, take: 50 }),
    ]);
    if (leaves.length) out.push({ id: "leaves-pending", level: "medium", title: `${plural(leaves.length, "leave request")} waiting`, detail: "Review and approve or reject.", href: "/people", createdAt: leaves[0].createdAt.toISOString() });
    if (openShifts.length) out.push({ id: "shifts-open", level: "high", title: `${plural(openShifts.length, "open shift")} in the next 48 hours`, detail: "Nobody is assigned yet. Ask Ora to fill them.", href: "/shifts", createdAt: openShifts[0].createdAt.toISOString() });
    if (late.length) out.push({ id: "late-today", level: "info", title: `${plural(late.length, "late arrival")} today`, detail: "See who clocked in late.", href: "/shifts", createdAt: late[0].clockIn.toISOString() });
    if (failed.length) out.push({ id: "biometric-failed", level: "high", title: `${plural(failed.length, "biometric punch")} failed`, detail: "Check device mappings in Settings.", href: "/settings", createdAt: failed[0].receivedAt.toISOString() });
  } else if (employeeId) {
    const me = await db.employee.findFirst({ where: { id: employeeId, companyId }, select: { locationId: true } });
    const [decisions, nextShift, toAck, courses] = await Promise.all([
      db.leaveRequest.findMany({ where: { companyId, employeeId, status: { not: "PENDING" }, createdAt: { gte: new Date(now.getTime() - 30 * 24 * HOUR) } }, select: { id: true, type: true, status: true, startDate: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 3 }),
      db.shift.findFirst({ where: { companyId, employeeId, status: { not: "CANCELLED" }, startsAt: { gte: now, lt: new Date(now.getTime() + 24 * HOUR) } }, select: { id: true, startsAt: true, createdAt: true, location: { select: { name: true } } }, orderBy: { startsAt: "asc" } }),
      db.post.findMany({ where: { companyId, mustAck: true, OR: [{ locationId: null }, ...(me?.locationId ? [{ locationId: me.locationId }] : [])], reads: { none: { employeeId, acknowledgedAt: { not: null } } } }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 5 }),
      db.enrollment.findMany({ where: { companyId, employeeId, completedAt: null, dueDate: { gte: now, lt: new Date(now.getTime() + 7 * 24 * HOUR) }, course: { status: "PUBLISHED" } }, select: { id: true, dueDate: true, course: { select: { title: true } } }, orderBy: { dueDate: "asc" }, take: 3 }),
    ]);
    for (const l of decisions) out.push({ id: `leave-${l.id}`, level: l.status === "APPROVED" ? "info" : "medium", title: `Your ${l.type.toLowerCase()} leave was ${l.status.toLowerCase()}`, detail: `Starting ${l.startDate.toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short" })}.`, href: "/people", createdAt: l.createdAt.toISOString() });
    if (nextShift) out.push({ id: `shift-${nextShift.id}`, level: "info", title: "You have a shift coming up", detail: `${when(nextShift.startsAt)} at ${nextShift.location.name}.`, href: "/shifts", createdAt: nextShift.createdAt.toISOString() });
    for (const p of toAck) out.push({ id: `ack-${p.id}`, level: "medium", title: "Please acknowledge an announcement", detail: p.title, href: "/connect", createdAt: p.createdAt.toISOString() });
    for (const c of courses) out.push({ id: `course-${c.id}`, level: "medium", title: "A course is due soon", detail: `${c.course.title}, due ${c.dueDate ? c.dueDate.toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short" }) : "soon"}.`, href: "/academy", createdAt: now.toISOString() });
  }

  // Everyone: their own role changes in the last 30 days, with who made them.
  out.push(...(await roleChangeNotifications(session, now)));

  // Everyone: tasks and tickets handed to them, ticket updates, unread chats.
  // Fail soft: a missing table (e.g. a database not migrated yet) must not break the bell.
  out.push(...(await workNotifications(session, now).catch((err) => {
    console.error("work notifications failed", err);
    return [] as AppNotification[];
  })));

  // Managers and up: WhatsApp chats where the AI needs them, and drafts to approve. Fail soft, like above.
  if (role !== "EMPLOYEE" && hasFeature(session, "whatsapp")) {
    const wa = await whatsappWaiting(session).catch(() => null);
    if (wa?.needs) out.push({ id: `whatsapp-needs-${wa.needs}`, level: "high", title: `${plural(wa.needs, "WhatsApp chat")} need${wa.needs === 1 ? "s" : ""} you`, detail: "The AI handed these over to you.", href: "/settings?tab=integrations&whatsapp=inbox", createdAt: (wa.at ?? now).toISOString() });
    if (wa?.drafts) out.push({ id: `whatsapp-drafts-${wa.drafts}`, level: "medium", title: `${plural(wa.drafts, "WhatsApp draft")} to approve`, detail: "The AI wrote replies for you to check and send.", href: "/settings?tab=integrations&whatsapp=inbox", createdAt: now.toISOString() });
  }

  // Managers and up: month-end payroll, and (owners and admins) payroll sent to them for approval. Fail soft.
  if (role !== "EMPLOYEE" && hasFeature(session, "payroll")) {
    out.push(...(await payrollNotifications(session).catch((err) => {
      console.error("payroll notifications failed", err);
      return [] as AppNotification[];
    })));
  }

  // Everyone: latest announcements (last 3 days) the user can see.
  const loc = role === "EMPLOYEE" ? (await db.employee.findFirst({ where: { id: employeeId ?? "", companyId }, select: { locationId: true } }))?.locationId ?? null : undefined;
  const scope = role === "EMPLOYEE" ? { OR: [{ locationId: null }, ...(loc ? [{ locationId: loc }] : [])] } : {};
  const posts = await db.post.findMany({ where: { companyId, createdAt: { gte: new Date(now.getTime() - 3 * 24 * HOUR) }, ...scope }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 3 });
  for (const p of posts) if (!out.some((n) => n.id === `ack-${p.id}`)) out.push({ id: `post-${p.id}`, level: "info", title: "New announcement", detail: p.title, href: "/connect", createdAt: p.createdAt.toISOString() });

  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 15);
}

const roleRank: Record<string, number> = { EMPLOYEE: 0, MANAGER: 1, ADMIN: 2, OWNER: 3 };
const roleName = (role: unknown) => (typeof role === "string" && role ? role.charAt(0) + role.slice(1).toLowerCase() : "a new role");
const roleOf = (value: unknown) => (value && typeof value === "object" && "role" in value ? (value as { role: unknown }).role : null);

/** "You were promoted to Manager · by Ayesha Khan (Admin)". Read from the audit log written by the role change itself. */
async function roleChangeNotifications(session: Session, now: Date): Promise<AppNotification[]> {
  const changes = await db.auditLog.findMany({
    where: {
      companyId: session.companyId,
      action: "user.role.change",
      entity: "OrganizationMember",
      entityId: session.membershipId,
      createdAt: { gte: new Date(now.getTime() - 30 * 24 * HOUR) },
    },
    select: {
      id: true,
      before: true,
      after: true,
      createdAt: true,
      user: {
        select: {
          name: true,
          email: true,
          memberships: { where: { companyId: session.companyId }, select: { role: true }, take: 1 },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 3,
  });

  return changes.map((change) => {
    const from = roleOf(change.before);
    const to = roleOf(change.after);
    const promoted = (roleRank[String(to)] ?? 0) > (roleRank[String(from)] ?? 0);
    const actor = change.user ? change.user.name || change.user.email : "An admin";
    const actorRole = change.user?.memberships[0]?.role;
    return {
      id: `role-${change.id}`,
      level: promoted ? "info" : "medium",
      title: promoted ? `You were promoted to ${roleName(to)}` : `Your role was changed to ${roleName(to)}`,
      detail: `By ${actor}${actorRole ? ` (${roleName(actorRole)})` : ""} · was ${roleName(from)} · ${change.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`,
      // Admins land on the member list; others on the page they can open.
      href: session.role === "OWNER" || session.role === "ADMIN" ? "/settings?tab=roles" : session.role === "MANAGER" ? "/dashboard" : "/people",
      createdAt: change.createdAt.toISOString(),
    } satisfies AppNotification;
  });
}

const workActions = ["task.assign", "ticket.assign", "ticket.status", "ticket.comment"];
const statusWord = (v: unknown) => (typeof v === "string" ? v.charAt(0) + v.slice(1).toLowerCase().replace("_", " ") : "updated");
const field = (v: unknown, k: string) => (v && typeof v === "object" && k in v ? (v as Record<string, unknown>)[k] : undefined);

/**
 * Work events for this user, read from the audit log (last 14 days). An event only
 * reaches the person it names (the assignee, or the people listed in "notify"), and
 * never the person who caused it.
 */
async function workNotifications(session: Session, now: Date): Promise<AppNotification[]> {
  const { companyId, userId } = session;
  const tasksOn = hasFeature(session, "tasks");
  const ticketsOn = hasFeature(session, "tickets");
  const out: AppNotification[] = [];
  if (tasksOn || ticketsOn) {
    const logs = await db.auditLog.findMany({
      where: { companyId, action: { in: workActions.filter((a) => (a.startsWith("task") ? tasksOn : ticketsOn)) }, createdAt: { gte: new Date(now.getTime() - 14 * 24 * HOUR) }, userId: { not: userId } },
      orderBy: { createdAt: "desc" },
      take: 300,
      select: { id: true, action: true, entityId: true, after: true, createdAt: true, user: { select: { name: true, email: true } } },
    });
    const by = (l: (typeof logs)[number]) => (l.user ? l.user.name || l.user.email.split("@")[0] : "Someone");
    for (const l of logs) {
      const notify = field(l.after, "notify");
      const forMe = field(l.after, "assigneeId") === userId || (Array.isArray(notify) && notify.includes(userId));
      if (!forMe) continue;
      const title = String(field(l.after, "title") ?? "");
      const number = field(l.after, "number");
      if (l.action === "task.assign") out.push({ id: `task-${l.id}`, level: "medium", title: "A task was assigned to you", detail: `${title} · by ${by(l)}`, href: "/tasks", createdAt: l.createdAt.toISOString() });
      if (l.action === "ticket.assign") out.push({ id: `ticket-${l.id}`, level: "high", title: `Ticket #${number} is yours`, detail: `${title} · assigned by ${by(l)}`, href: `/tickets?ticket=${l.entityId}`, createdAt: l.createdAt.toISOString() });
      if (l.action === "ticket.status") out.push({ id: `ticket-${l.id}`, level: "info", title: `Ticket #${number} is now ${statusWord(field(l.after, "to")).toLowerCase()}`, detail: `${title} · by ${by(l)}`, href: `/tickets?ticket=${l.entityId}`, createdAt: l.createdAt.toISOString() });
      if (l.action === "ticket.comment") out.push({ id: `ticket-${l.id}`, level: "info", title: `New comment on ticket #${number}`, detail: `${title} · from ${by(l)}`, href: `/tickets?ticket=${l.entityId}`, createdAt: l.createdAt.toISOString() });
      if (out.length >= 8) break;
    }
  }
  if (hasFeature(session, "chat")) {
    const unread = await unreadTotal(session);
    if (unread.count && unread.latest) out.push({ id: `chat-${unread.latest.getTime()}`, level: "info", title: `Unread messages in ${plural(unread.count, "chat")}`, detail: "Open Team chat to reply.", href: "/chat", createdAt: unread.latest.toISOString() });
  }
  return out;
}
