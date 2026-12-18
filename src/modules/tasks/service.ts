import "server-only";
import { z } from "zod";
import { safeText } from "@/lib/sanitize";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { hasRole, type Session } from "@/server/auth/session";
import { assertCompanyUsers, companyPeople, namesFor } from "@/modules/work/people";
import { PRIORITIES, TASK_STATUSES, boardSummary, parseChecklist, taskProgress, type TaskStatusKey } from "@/modules/work/progress";

/**
 * Task boards (Trello-style). Who sees what:
 * - Owners and admins see every board in the company.
 * - Everyone else sees only the boards they are a member of.
 * Managers and above create boards. Any board member can add and move cards.
 * Every query carries the company id, so nothing crosses companies.
 */

const isAdmin = (s: Session) => hasRole(s, "ADMIN");

/** Filter for the boards this user may open. */
export function visibleBoards(s: Session) {
  return isAdmin(s)
    ? { companyId: s.companyId, archived: false }
    : { companyId: s.companyId, archived: false, members: { some: { userId: s.userId } } };
}

async function boardFor(s: Session, boardId: string) {
  const board = await db.taskBoard.findFirst({
    where: { id: boardId, ...visibleBoards(s) },
    select: { id: true, name: true, createdById: true, members: { select: { userId: true } } },
  });
  if (!board) throw new ApiError(404, "Board not found");
  return board;
}

/** Owners, admins and the manager who made the board can change it and its members. */
function canManageBoard(s: Session, board: { createdById: string | null }) {
  return isAdmin(s) || (hasRole(s, "MANAGER") && board.createdById === s.userId);
}

async function audit(s: Session, action: string, entity: string, entityId: string, after: Record<string, unknown>) {
  await db.auditLog.create({ data: { companyId: s.companyId, userId: s.userId, action, entity, entityId, after: after as object } });
}

/* ---------------- boards ---------------- */

export async function listBoards(s: Session) {
  const boards = await db.taskBoard.findMany({
    where: visibleBoards(s),
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      description: true,
      createdById: true,
      _count: { select: { members: true } },
      cards: { select: { status: true, priority: true, checklist: true, dueDate: true, assigneeId: true, title: true } },
    },
  });
  return boards.map((b) => {
    const summary = boardSummary(b.cards.map((c) => ({ ...c, assigneeName: c.assigneeId ? "x" : null })));
    return {
      id: b.id,
      name: b.name,
      description: b.description,
      members: b._count.members,
      cards: b.cards.length,
      progress: summary.progress,
      byStatus: summary.byStatus,
      overdue: summary.overdue,
      canManage: canManageBoard(s, b),
    };
  });
}

export const createBoardInput = z.object({
  name: safeText(2, 80),
  description: safeText(0, 500).optional(),
  memberIds: z.array(z.string().min(1)).max(200).default([]),
});

export async function createBoard(s: Session, input: z.infer<typeof createBoardInput>) {
  if (!hasRole(s, "MANAGER")) throw new ApiError(403, "Only managers and above can create boards");
  const memberIds = await assertCompanyUsers(s.companyId, [s.userId, ...input.memberIds]);
  const board = await db.taskBoard.create({
    data: {
      companyId: s.companyId,
      name: input.name,
      description: input.description || null,
      createdById: s.userId,
      members: { create: memberIds.map((userId) => ({ userId })) },
    },
    select: { id: true },
  });
  await audit(s, "task.board.create", "TaskBoard", board.id, { name: input.name, members: memberIds.length });
  return board;
}

export const updateBoardInput = z.object({
  name: safeText(2, 80).optional(),
  description: safeText(0, 500).nullable().optional(),
  memberIds: z.array(z.string().min(1)).max(200).optional(),
  archived: z.boolean().optional(),
});

export async function updateBoard(s: Session, boardId: string, input: z.infer<typeof updateBoardInput>) {
  const board = await boardFor(s, boardId);
  if (!canManageBoard(s, board)) throw new ApiError(403, "Only the board's creator or an admin can change it");
  await db.$transaction(async (tx) => {
    await tx.taskBoard.update({
      where: { id: board.id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.description !== undefined && { description: input.description || null }),
        ...(input.archived !== undefined && { archived: input.archived }),
      },
    });
    if (input.memberIds) {
      // The creator always stays on their own board.
      const ids = await assertCompanyUsers(s.companyId, [...input.memberIds, ...(board.createdById ? [board.createdById] : [])]);
      await tx.taskBoardMember.deleteMany({ where: { boardId: board.id, userId: { notIn: ids } } });
      await tx.taskBoardMember.createMany({ data: ids.map((userId) => ({ boardId: board.id, userId })), skipDuplicates: true });
      // Cards assigned to someone who left the board go back to unassigned.
      await tx.taskCard.updateMany({ where: { boardId: board.id, assigneeId: { notIn: ids } }, data: { assigneeId: null } });
    }
  });
  await audit(s, input.archived ? "task.board.archive" : "task.board.update", "TaskBoard", board.id, { name: input.name ?? board.name });
  return { ok: true };
}

/** Everything the board page needs: cards, members, progress worked out the same way Ora does. */
export async function getBoard(s: Session, boardId: string) {
  const board = await db.taskBoard.findFirst({
    where: { id: boardId, ...visibleBoards(s) },
    select: {
      id: true,
      name: true,
      description: true,
      createdById: true,
      members: { select: { userId: true } },
      cards: {
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true, title: true, description: true, status: true, priority: true, assigneeId: true, createdById: true, dueDate: true, checklist: true, startedAt: true, completedAt: true, updatedAt: true, _count: { select: { tickets: true } } },
      },
    },
  });
  if (!board) throw new ApiError(404, "Board not found");
  const memberIds = board.members.map((m) => m.userId);
  const people = (await companyPeople(s.companyId)).filter((p) => memberIds.includes(p.userId));
  const name = new Map(people.map((p) => [p.userId, p.name]));
  const cards = board.cards.map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description,
    status: c.status,
    priority: c.priority,
    assigneeId: c.assigneeId,
    assigneeName: c.assigneeId ? (name.get(c.assigneeId) ?? null) : null,
    dueDate: c.dueDate?.toISOString() ?? null,
    checklist: parseChecklist(c.checklist),
    progress: taskProgress(c),
    tickets: c._count.tickets,
    canDelete: canManageBoard(s, board) || c.createdById === s.userId,
  }));
  const summary = boardSummary(cards.map((c) => ({ ...c, dueDate: c.dueDate })));
  return {
    id: board.id,
    name: board.name,
    description: board.description,
    canManage: canManageBoard(s, board),
    canEdit: memberIds.includes(s.userId) || isAdmin(s),
    members: people,
    cards,
    summary,
  };
}

/* ---------------- cards ---------------- */

const checklistInput = z.array(z.object({ text: safeText(1, 200), done: z.boolean() })).max(30);

export const createCardInput = z.object({
  boardId: z.string().min(1),
  title: safeText(2, 160),
  description: safeText(0, 4000).optional(),
  status: z.enum(TASK_STATUSES).default("TODO"),
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  assigneeId: z.string().min(1).nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  checklist: checklistInput.default([]),
});

/** Members can work on a board; owners and admins can work on any board. */
function assertCanEdit(s: Session, board: { members: { userId: string }[] }) {
  if (!isAdmin(s) && !board.members.some((m) => m.userId === s.userId)) throw new ApiError(403, "You're not a member of this board");
}

/** An assignee must be on the board. Whoever can manage the board may add them in the same step. */
async function resolveAssignee(s: Session, board: { id: string; createdById: string | null; members: { userId: string }[] }, assigneeId: string | null | undefined) {
  if (!assigneeId) return null;
  if (board.members.some((m) => m.userId === assigneeId)) return assigneeId;
  if (!canManageBoard(s, board)) throw new ApiError(400, "That person isn't on this board");
  await assertCompanyUsers(s.companyId, [assigneeId]);
  await db.taskBoardMember.create({ data: { boardId: board.id, userId: assigneeId } });
  return assigneeId;
}

function statusDates(status: TaskStatusKey, prev?: { startedAt: Date | null; completedAt: Date | null }) {
  const now = new Date();
  return {
    startedAt: status === "BACKLOG" || status === "TODO" ? null : (prev?.startedAt ?? now),
    completedAt: status === "DONE" ? (prev?.completedAt ?? now) : null,
  };
}

export async function createCard(s: Session, input: z.infer<typeof createCardInput>) {
  const board = await boardFor(s, input.boardId);
  assertCanEdit(s, board);
  const assigneeId = await resolveAssignee(s, board, input.assigneeId);
  const last = await db.taskCard.findFirst({ where: { boardId: board.id, status: input.status }, orderBy: { position: "desc" }, select: { position: true } });
  const card = await db.taskCard.create({
    data: {
      companyId: s.companyId,
      boardId: board.id,
      title: input.title,
      description: input.description || null,
      status: input.status,
      priority: input.priority,
      assigneeId,
      createdById: s.userId,
      dueDate: input.dueDate ?? null,
      checklist: input.checklist,
      position: (last?.position ?? 0) + 1000,
      ...statusDates(input.status),
    },
    select: { id: true },
  });
  await db.taskBoard.update({ where: { id: board.id }, data: { updatedAt: new Date() } });
  if (assigneeId && assigneeId !== s.userId) {
    await audit(s, "task.assign", "TaskCard", card.id, { assigneeId, title: input.title, board: board.name });
  }
  return card;
}

export const updateCardInput = z.object({
  title: safeText(2, 160).optional(),
  description: safeText(0, 4000).nullable().optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  assigneeId: z.string().min(1).nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  checklist: checklistInput.optional(),
  /** Drop the card before this card (in its new column); null puts it last. */
  beforeId: z.string().min(1).nullable().optional(),
});

async function cardFor(s: Session, cardId: string) {
  const card = await db.taskCard.findFirst({
    where: { id: cardId, companyId: s.companyId, board: visibleBoards(s) },
    select: { id: true, boardId: true, title: true, status: true, assigneeId: true, createdById: true, startedAt: true, completedAt: true },
  });
  if (!card) throw new ApiError(404, "Card not found");
  return card;
}

export async function updateCard(s: Session, cardId: string, input: z.infer<typeof updateCardInput>) {
  const card = await cardFor(s, cardId);
  const board = await boardFor(s, card.boardId);
  assertCanEdit(s, board);
  const status = input.status ?? card.status;
  const assigneeId = input.assigneeId === undefined ? card.assigneeId : await resolveAssignee(s, board, input.assigneeId);

  let position: number | undefined;
  if (input.status !== undefined || input.beforeId !== undefined) {
    const before = input.beforeId
      ? await db.taskCard.findFirst({ where: { id: input.beforeId, boardId: board.id }, select: { position: true, status: true } })
      : null;
    if (before) {
      const prev = await db.taskCard.findFirst({ where: { boardId: board.id, status, position: { lt: before.position }, id: { not: card.id } }, orderBy: { position: "desc" }, select: { position: true } });
      position = ((prev?.position ?? before.position - 2000) + before.position) / 2;
    } else {
      const last = await db.taskCard.findFirst({ where: { boardId: board.id, status, id: { not: card.id } }, orderBy: { position: "desc" }, select: { position: true } });
      position = (last?.position ?? 0) + 1000;
    }
  }

  await db.taskCard.update({
    where: { id: card.id },
    data: {
      ...(input.title !== undefined && { title: input.title }),
      ...(input.description !== undefined && { description: input.description || null }),
      ...(input.priority !== undefined && { priority: input.priority }),
      ...(input.dueDate !== undefined && { dueDate: input.dueDate }),
      ...(input.checklist !== undefined && { checklist: input.checklist }),
      ...(position !== undefined && { position }),
      status,
      assigneeId,
      ...(input.status !== undefined && statusDates(status, card)),
    },
  });
  await db.taskBoard.update({ where: { id: board.id }, data: { updatedAt: new Date() } });
  if (assigneeId && assigneeId !== card.assigneeId && assigneeId !== s.userId) {
    await audit(s, "task.assign", "TaskCard", card.id, { assigneeId, title: input.title ?? card.title, board: board.name });
  }
  if (input.status && input.status !== card.status) {
    await audit(s, "task.move", "TaskCard", card.id, { from: card.status, to: input.status, title: card.title });
  }
  return { ok: true };
}

export async function deleteCard(s: Session, cardId: string) {
  const card = await cardFor(s, cardId);
  const board = await boardFor(s, card.boardId);
  if (!canManageBoard(s, board) && card.createdById !== s.userId) throw new ApiError(403, "Only the card's creator or the board's owner can delete it");
  await db.taskCard.delete({ where: { id: card.id } });
  await audit(s, "task.delete", "TaskCard", card.id, { title: card.title });
  return { ok: true };
}

/* ---------------- for Ora ---------------- */

/** Cards assigned to this user that aren't done, with progress. */
export async function myOpenCards(s: Session) {
  const cards = await db.taskCard.findMany({
    where: { companyId: s.companyId, assigneeId: s.userId, status: { not: "DONE" }, board: visibleBoards(s) },
    orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
    take: 40,
    select: { title: true, status: true, priority: true, dueDate: true, checklist: true, board: { select: { name: true } } },
  });
  return cards.map((c) => ({ title: c.title, board: c.board.name, status: c.status, priority: c.priority, due: c.dueDate?.toISOString() ?? null, progress: taskProgress(c) }));
}

/** A board's progress breakdown, found by (part of) its name, among the boards this user can see. */
export async function boardProgressByName(s: Session, query: string) {
  const boards = await db.taskBoard.findMany({
    where: { ...visibleBoards(s), ...(query.trim() && { name: { contains: query.trim(), mode: "insensitive" as const } }) },
    take: 5,
    orderBy: { updatedAt: "desc" },
    select: { name: true, cards: { select: { title: true, status: true, priority: true, checklist: true, dueDate: true, assigneeId: true } } },
  });
  const names = await namesFor(s.companyId, boards.flatMap((b) => b.cards.map((c) => c.assigneeId)));
  return boards.map((b) => ({
    board: b.name,
    ...boardSummary(b.cards.map((c) => ({ ...c, assigneeName: c.assigneeId ? (names.get(c.assigneeId) ?? null) : null }))),
  }));
}
