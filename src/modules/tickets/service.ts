import "server-only";
import { z } from "zod";
import { safeText } from "@/lib/sanitize";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { hasRole, type Session } from "@/server/auth/session";
import { assertCompanyUsers, namesFor } from "@/modules/work/people";
import { PRIORITIES, TICKET_STATUSES, taskProgress, ticketExplanation, ticketProgress } from "@/modules/work/progress";
import { visibleBoards } from "@/modules/tasks/service";

/**
 * Tickets: anyone raises one and can name who should handle it; that person is notified.
 * Who sees what:
 * - Owners and admins: every ticket in the company.
 * - Managers: tickets they raised or own, plus unassigned ones (the triage queue).
 * - Employees: tickets they raised or own.
 */

export const TICKET_CATEGORIES = ["General", "IT", "HR", "Operations", "Facilities", "Finance", "Other"] as const;

export function visibleTickets(s: Session) {
  if (hasRole(s, "ADMIN")) return { companyId: s.companyId };
  const mine = [{ createdById: s.userId }, { assigneeId: s.userId }];
  return { companyId: s.companyId, OR: hasRole(s, "MANAGER") ? [...mine, { assigneeId: null }] : mine };
}

const select = {
  id: true,
  number: true,
  title: true,
  description: true,
  category: true,
  status: true,
  priority: true,
  createdById: true,
  assigneeId: true,
  dueDate: true,
  resolvedAt: true,
  createdAt: true,
  updatedAt: true,
  taskCard: { select: { id: true, title: true, status: true, checklist: true, boardId: true } },
  _count: { select: { comments: true } },
} as const;

type Row = {
  id: string;
  number: number;
  title: string;
  description: string;
  category: string;
  status: (typeof TICKET_STATUSES)[number];
  priority: (typeof PRIORITIES)[number];
  createdById: string | null;
  assigneeId: string | null;
  dueDate: Date | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  taskCard: { id: string; title: string; status: Parameters<typeof taskProgress>[0]["status"]; checklist: unknown; boardId: string } | null;
  _count: { comments: number };
};

function shape(s: Session, t: Row, names: Map<string, string>) {
  const linked = t.taskCard ? taskProgress(t.taskCard) : null;
  const input = { status: t.status, assigned: !!t.assigneeId, linkedTaskProgress: linked };
  return {
    id: t.id,
    number: t.number,
    title: t.title,
    description: t.description,
    category: t.category,
    status: t.status,
    priority: t.priority,
    createdById: t.createdById,
    createdBy: t.createdById ? (names.get(t.createdById) ?? "Former member") : "Former member",
    assigneeId: t.assigneeId,
    assignee: t.assigneeId ? (names.get(t.assigneeId) ?? "Former member") : null,
    dueDate: t.dueDate?.toISOString() ?? null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    comments: t._count.comments,
    task: t.taskCard ? { id: t.taskCard.id, title: t.taskCard.title, boardId: t.taskCard.boardId, progress: linked } : null,
    progress: ticketProgress(input),
    progressNote: ticketExplanation(input),
    can: permissions(s, t),
  };
}

function permissions(s: Session, t: { createdById: string | null; assigneeId: string | null }) {
  const manager = hasRole(s, "MANAGER");
  const involved = t.createdById === s.userId || t.assigneeId === s.userId;
  return { status: manager || involved, assign: manager || t.createdById === s.userId, edit: manager || t.createdById === s.userId };
}

export async function listTickets(s: Session) {
  const rows = (await db.ticket.findMany({ where: visibleTickets(s), orderBy: [{ updatedAt: "desc" }], take: 300, select })) as Row[];
  const names = await namesFor(s.companyId, rows.flatMap((r) => [r.createdById, r.assigneeId]));
  return rows.map((r) => shape(s, r, names));
}

async function ticketFor(s: Session, id: string) {
  const t = (await db.ticket.findFirst({ where: { id, ...visibleTickets(s) }, select })) as Row | null;
  if (!t) throw new ApiError(404, "Ticket not found");
  return t;
}

/** A task card the user can see, to link to a ticket. */
async function linkableCard(s: Session, cardId: string | null | undefined) {
  if (!cardId) return null;
  const card = await db.taskCard.findFirst({ where: { id: cardId, companyId: s.companyId, board: visibleBoards(s) }, select: { id: true } });
  if (!card) throw new ApiError(400, "That task isn't on a board you can see");
  return card.id;
}

export const createTicketInput = z.object({
  title: safeText(3, 160),
  description: safeText(3, 4000),
  category: z.enum(TICKET_CATEGORIES).default("General"),
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  assigneeId: z.string().min(1).nullable().optional(),
  taskCardId: z.string().min(1).nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
});

export async function createTicket(s: Session, input: z.infer<typeof createTicketInput>) {
  if (input.assigneeId) await assertCompanyUsers(s.companyId, [input.assigneeId]);
  const taskCardId = await linkableCard(s, input.taskCardId);
  // Numbers are per company. Two tickets at the same moment can race for a number;
  // the unique index catches that and we simply try the next one.
  for (let attempt = 0; attempt < 4; attempt++) {
    const last = await db.ticket.findFirst({ where: { companyId: s.companyId }, orderBy: { number: "desc" }, select: { number: true } });
    try {
      const t = await db.ticket.create({
        data: {
          companyId: s.companyId,
          number: (last?.number ?? 0) + 1,
          title: input.title,
          description: input.description,
          category: input.category,
          priority: input.priority,
          createdById: s.userId,
          assigneeId: input.assigneeId ?? null,
          taskCardId,
          dueDate: input.dueDate ?? null,
        },
        select: { id: true, number: true },
      });
      await audit(s, "ticket.create", t.id, { number: t.number, title: input.title });
      if (input.assigneeId && input.assigneeId !== s.userId) {
        await audit(s, "ticket.assign", t.id, { assigneeId: input.assigneeId, number: t.number, title: input.title });
      }
      return t;
    } catch (err) {
      if (attempt === 3 || !(err instanceof Error) || !/Unique constraint|P2002/.test(`${err.message} ${(err as { code?: string }).code ?? ""}`)) throw err;
    }
  }
  throw new ApiError(409, "Please try again");
}

export const updateTicketInput = z.object({
  title: safeText(3, 160).optional(),
  description: safeText(3, 4000).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  assigneeId: z.string().min(1).nullable().optional(),
  taskCardId: z.string().min(1).nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
});

export async function updateTicket(s: Session, id: string, input: z.infer<typeof updateTicketInput>) {
  const t = await ticketFor(s, id);
  const can = permissions(s, t);
  if (input.status !== undefined && !can.status) throw new ApiError(403, "You can't change this ticket's status");
  if (input.assigneeId !== undefined && !can.assign) throw new ApiError(403, "You can't reassign this ticket");
  const editing = input.title !== undefined || input.description !== undefined || input.category !== undefined || input.priority !== undefined || input.taskCardId !== undefined || input.dueDate !== undefined;
  if (editing && !can.edit) throw new ApiError(403, "Only the person who raised it or a manager can edit it");
  if (input.assigneeId) await assertCompanyUsers(s.companyId, [input.assigneeId]);
  const taskCardId = input.taskCardId === undefined ? undefined : await linkableCard(s, input.taskCardId);
  const status = input.status ?? t.status;
  await db.ticket.update({
    where: { id: t.id },
    data: {
      ...(input.title !== undefined && { title: input.title }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.category !== undefined && { category: input.category }),
      ...(input.priority !== undefined && { priority: input.priority }),
      ...(input.dueDate !== undefined && { dueDate: input.dueDate }),
      ...(taskCardId !== undefined && { taskCardId }),
      ...(input.assigneeId !== undefined && { assigneeId: input.assigneeId }),
      status,
      resolvedAt: status === "RESOLVED" || status === "CLOSED" ? (t.resolvedAt ?? new Date()) : null,
    },
  });
  if (input.assigneeId && input.assigneeId !== t.assigneeId && input.assigneeId !== s.userId) {
    await audit(s, "ticket.assign", t.id, { assigneeId: input.assigneeId, number: t.number, title: t.title });
  }
  if (input.status && input.status !== t.status) {
    // Tell the person who raised it (and the owner, if someone else moved it).
    const notify = [t.createdById, t.assigneeId].filter((u): u is string => !!u && u !== s.userId);
    await audit(s, "ticket.status", t.id, { from: t.status, to: input.status, number: t.number, title: t.title, notify });
  }
  return { ok: true };
}

export async function getTicket(s: Session, id: string) {
  const t = await ticketFor(s, id);
  const comments = await db.ticketComment.findMany({ where: { ticketId: t.id }, orderBy: { createdAt: "asc" }, take: 200, select: { id: true, body: true, authorId: true, createdAt: true } });
  const names = await namesFor(s.companyId, [t.createdById, t.assigneeId, ...comments.map((c) => c.authorId)]);
  return {
    ...shape(s, t, names),
    thread: comments.map((c) => ({ id: c.id, body: c.body, author: c.authorId ? (names.get(c.authorId) ?? "Former member") : "Former member", mine: c.authorId === s.userId, at: c.createdAt.toISOString() })),
  };
}

export const commentInput = z.object({ body: safeText(1, 2000) });

export async function addComment(s: Session, id: string, input: z.infer<typeof commentInput>) {
  const t = await ticketFor(s, id);
  const c = await db.ticketComment.create({ data: { ticketId: t.id, authorId: s.userId, body: input.body }, select: { id: true } });
  await db.ticket.update({ where: { id: t.id }, data: { updatedAt: new Date() } });
  const notify = [t.createdById, t.assigneeId].filter((u): u is string => !!u && u !== s.userId);
  if (notify.length) await audit(s, "ticket.comment", t.id, { number: t.number, title: t.title, notify });
  return c;
}

async function audit(s: Session, action: string, entityId: string, after: Record<string, unknown>) {
  await db.auditLog.create({ data: { companyId: s.companyId, userId: s.userId, action, entity: "Ticket", entityId, after: after as object } });
}

/* ---------------- for Ora ---------------- */

/** Tickets this user can see, open ones first, with progress. Optional ticket number filter. */
export async function ticketsForOra(s: Session, opts: { number?: number; mineOnly?: boolean } = {}) {
  const rows = (await db.ticket.findMany({
    where: {
      ...visibleTickets(s),
      ...(opts.number && { number: opts.number }),
      ...(opts.mineOnly && { AND: [{ OR: [{ createdById: s.userId }, { assigneeId: s.userId }] }] }),
    },
    orderBy: [{ updatedAt: "desc" }],
    take: opts.number ? 1 : 30,
    select,
  })) as Row[];
  const names = await namesFor(s.companyId, rows.flatMap((r) => [r.createdById, r.assigneeId]));
  return rows.map((r) => {
    const t = shape(s, r, names);
    return { number: `#${t.number}`, title: t.title, category: t.category, status: t.status, priority: t.priority, raisedBy: t.createdBy, owner: t.assignee, due: t.dueDate, progress: t.progress, howCalculated: t.progressNote, linkedTask: t.task?.title ?? null, comments: t.comments };
  });
}
