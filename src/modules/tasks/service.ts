import "server-only";
import { z } from "zod";
import { safeText } from "@/lib/sanitize";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { hasRole, type Session } from "@/server/auth/session";
import { assertCompanyUsers, companyPeople, namesFor } from "@/modules/work/people";
import { PRIORITIES, TASK_STATUSES, TASK_STATUS_LABEL, boardSummary, deadlineInfo, parseChecklist, taskProgress, type TaskStatusKey } from "@/modules/work/progress";

/**
 * Task boards (Trello-style). Columns: To-do → Working → Completed → Revision.
 * Who sees what:
 * - Owners and admins see every board in the company.
 * - Everyone else sees only the boards they are a member of.
 * Managers and above create boards. Any board member can add and move cards.
 * A card can have several members (the people working on it); they must be on the board.
 * Every query carries the company id, so nothing crosses companies.
 */

const isAdmin = (s: Session) => hasRole(s, "ADMIN");
const MAX_CARD_MEMBERS = 20;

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
      cards: { select: { status: true, priority: true, checklist: true, dueDate: true, title: true, _count: { select: { members: true } } } },
    },
  });
  return boards.map((b) => {
    const summary = boardSummary(b.cards.map((c) => ({ ...c, memberNames: Array.from({ length: c._count.members }, () => "x") })));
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
  memberIds: z.array(z.string().min(1).max(64)).max(200).default([]),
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
  memberIds: z.array(z.string().min(1).max(64)).max(200).optional(),
  archived: z.boolean().optional(),
});

export async function updateBoard(s: Session, boardId: string, input: z.infer<typeof updateBoardInput>) {
  const board = await boardFor(s, boardId);
  if (!canManageBoard(s, board)) throw new ApiError(403, "Only the board's creator or an admin can change it");
  // Checked before the transaction: the creator always stays on their own board.
  const ids = input.memberIds ? await assertCompanyUsers(s.companyId, [...input.memberIds, ...(board.createdById ? [board.createdById] : [])]) : null;
  await db.$transaction(async (tx) => {
    await tx.taskBoard.update({
      where: { id: board.id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.description !== undefined && { description: input.description || null }),
        ...(input.archived !== undefined && { archived: input.archived }),
      },
    });
    if (ids) {
      await tx.taskBoardMember.deleteMany({ where: { boardId: board.id, userId: { notIn: ids } } });
      await tx.taskBoardMember.createMany({ data: ids.map((userId) => ({ boardId: board.id, userId })), skipDuplicates: true });
      // People who left the board come off its cards too.
      await tx.taskCardMember.deleteMany({ where: { card: { boardId: board.id }, userId: { notIn: ids } } });
    }
  });
  await audit(s, input.archived ? "task.board.archive" : "task.board.update", "TaskBoard", board.id, { name: input.name ?? board.name });
  return { ok: true };
}

/** Everything the board page needs: cards with their labels, members, and progress worked out the same way Ora does. */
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
        select: {
          id: true,
          title: true,
          description: true,
          status: true,
          priority: true,
          createdById: true,
          dueDate: true,
          checklist: true,
          members: { select: { userId: true }, orderBy: { addedAt: "asc" } },
          _count: { select: { tickets: true } },
        },
      },
    },
  });
  if (!board) throw new ApiError(404, "Board not found");
  const memberIds = board.members.map((m) => m.userId);
  const people = (await companyPeople(s.companyId)).filter((p) => memberIds.includes(p.userId));
  const byId = new Map(people.map((p) => [p.userId, p]));
  const now = new Date();
  const cards = board.cards.map((c) => {
    const members = c.members.map((m) => byId.get(m.userId)).filter((p): p is (typeof people)[number] => !!p);
    const deadline = deadlineInfo(c.dueDate, c.status, now);
    return {
      id: c.id,
      title: c.title,
      description: c.description,
      status: c.status,
      priority: c.priority,
      memberIds: members.map((m) => m.userId),
      members: members.map((m) => ({ userId: m.userId, name: m.name, avatarUrl: m.avatarUrl })),
      dueDate: deadline.due,
      overdue: deadline.overdue,
      dueSoon: deadline.dueSoon,
      checklist: parseChecklist(c.checklist),
      progress: taskProgress(c),
      tickets: c._count.tickets,
      canDelete: canManageBoard(s, board) || c.createdById === s.userId,
    };
  });
  const summary = boardSummary(cards.map((c) => ({ ...c, memberNames: c.members.map((m) => m.name) })), now);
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
const memberIdsInput = z.array(z.string().min(1).max(64)).max(MAX_CARD_MEMBERS);

export const createCardInput = z.object({
  boardId: z.string().min(1).max(64),
  title: safeText(2, 160),
  description: safeText(0, 4000).optional(),
  status: z.enum(TASK_STATUSES).default("TODO"),
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  memberIds: memberIdsInput.default([]),
  dueDate: z.coerce.date().nullable().optional(),
  checklist: checklistInput.default([]),
});

/** Members can work on a board; owners and admins can work on any board. */
function assertCanEdit(s: Session, board: { members: { userId: string }[] }) {
  if (!isAdmin(s) && !board.members.some((m) => m.userId === s.userId)) throw new ApiError(403, "You're not a member of this board");
}

/**
 * Card members must be on the board. Whoever can manage the board may add new
 * people to it in the same step; anyone else can only pick existing board members.
 */
async function resolveCardMembers(s: Session, board: { id: string; createdById: string | null; members: { userId: string }[] }, ids: string[]) {
  const wanted = [...new Set(ids)];
  const missing = wanted.filter((id) => !board.members.some((m) => m.userId === id));
  if (missing.length) {
    if (!canManageBoard(s, board)) throw new ApiError(400, "Some of those people aren't on this board");
    await assertCompanyUsers(s.companyId, missing);
    await db.taskBoardMember.createMany({ data: missing.map((userId) => ({ boardId: board.id, userId })), skipDuplicates: true });
  }
  return wanted;
}

function statusDates(status: TaskStatusKey, prev?: { startedAt: Date | null; completedAt: Date | null }) {
  const now = new Date();
  return {
    startedAt: status === "TODO" ? null : (prev?.startedAt ?? now),
    completedAt: status === "DONE" ? (prev?.completedAt ?? now) : null,
  };
}

/** Tell newly added members (except whoever added them). */
async function announceMembers(s: Session, cardId: string, added: string[], title: string, board: string) {
  for (const userId of added) {
    if (userId !== s.userId) await audit(s, "task.assign", "TaskCard", cardId, { assigneeId: userId, title, board });
  }
}

export async function createCard(s: Session, input: z.infer<typeof createCardInput>) {
  const board = await boardFor(s, input.boardId);
  assertCanEdit(s, board);
  const memberIds = await resolveCardMembers(s, board, input.memberIds);
  const last = await db.taskCard.findFirst({ where: { boardId: board.id, status: input.status }, orderBy: { position: "desc" }, select: { position: true } });
  const card = await db.taskCard.create({
    data: {
      companyId: s.companyId,
      boardId: board.id,
      title: input.title,
      description: input.description || null,
      status: input.status,
      priority: input.priority,
      createdById: s.userId,
      dueDate: input.dueDate ?? null,
      checklist: input.checklist,
      position: (last?.position ?? 0) + 1000,
      members: { create: memberIds.map((userId) => ({ userId })) },
      ...statusDates(input.status),
    },
    select: { id: true },
  });
  await db.taskBoard.update({ where: { id: board.id }, data: { updatedAt: new Date() } });
  await announceMembers(s, card.id, memberIds, input.title, board.name);
  return card;
}

export const updateCardInput = z.object({
  title: safeText(2, 160).optional(),
  description: safeText(0, 4000).nullable().optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  memberIds: memberIdsInput.optional(),
  dueDate: z.coerce.date().nullable().optional(),
  checklist: checklistInput.optional(),
  /** Drop the card before this card (in its new column); null puts it last. */
  beforeId: z.string().min(1).max(64).nullable().optional(),
});

async function cardFor(s: Session, cardId: string) {
  const card = await db.taskCard.findFirst({
    where: { id: cardId, companyId: s.companyId, board: visibleBoards(s) },
    select: { id: true, boardId: true, title: true, status: true, createdById: true, startedAt: true, completedAt: true, members: { select: { userId: true } } },
  });
  if (!card) throw new ApiError(404, "Card not found");
  return card;
}

export async function updateCard(s: Session, cardId: string, input: z.infer<typeof updateCardInput>) {
  const card = await cardFor(s, cardId);
  const board = await boardFor(s, card.boardId);
  assertCanEdit(s, board);
  const status = input.status ?? card.status;
  const memberIds = input.memberIds === undefined ? null : await resolveCardMembers(s, board, input.memberIds);
  const before = card.members.map((m) => m.userId);

  let position: number | undefined;
  if (input.status !== undefined || input.beforeId !== undefined) {
    const next = input.beforeId
      ? await db.taskCard.findFirst({ where: { id: input.beforeId, boardId: board.id }, select: { position: true } })
      : null;
    if (next) {
      const prev = await db.taskCard.findFirst({ where: { boardId: board.id, status, position: { lt: next.position }, id: { not: card.id } }, orderBy: { position: "desc" }, select: { position: true } });
      position = ((prev?.position ?? next.position - 2000) + next.position) / 2;
    } else {
      const last = await db.taskCard.findFirst({ where: { boardId: board.id, status, id: { not: card.id } }, orderBy: { position: "desc" }, select: { position: true } });
      position = (last?.position ?? 0) + 1000;
    }
  }

  await db.$transaction(async (tx) => {
    await tx.taskCard.update({
      where: { id: card.id },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.description !== undefined && { description: input.description || null }),
        ...(input.priority !== undefined && { priority: input.priority }),
        ...(input.dueDate !== undefined && { dueDate: input.dueDate }),
        ...(input.checklist !== undefined && { checklist: input.checklist }),
        ...(position !== undefined && { position }),
        status,
        ...(input.status !== undefined && statusDates(status, card)),
      },
    });
    if (memberIds) {
      await tx.taskCardMember.deleteMany({ where: { cardId: card.id, userId: { notIn: memberIds } } });
      await tx.taskCardMember.createMany({ data: memberIds.map((userId) => ({ cardId: card.id, userId })), skipDuplicates: true });
    }
    await tx.taskBoard.update({ where: { id: board.id }, data: { updatedAt: new Date() } });
  });
  if (memberIds) await announceMembers(s, card.id, memberIds.filter((id) => !before.includes(id)), input.title ?? card.title, board.name);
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

/** Cards this user works on that aren't completed, with column, labels and progress. */
export async function myOpenCards(s: Session) {
  const now = new Date();
  const cards = await db.taskCard.findMany({
    where: { companyId: s.companyId, status: { not: "DONE" }, members: { some: { userId: s.userId } }, board: visibleBoards(s) },
    orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
    take: 40,
    select: { title: true, status: true, priority: true, dueDate: true, checklist: true, board: { select: { name: true } }, members: { select: { userId: true } } },
  });
  const names = await namesFor(s.companyId, cards.flatMap((c) => c.members.map((m) => m.userId)));
  return cards.map((c) => {
    const d = deadlineInfo(c.dueDate, c.status, now);
    return {
      title: c.title,
      board: c.board.name,
      column: TASK_STATUS_LABEL[c.status],
      priority: c.priority,
      deadline: d.due,
      daysLeft: d.daysLeft,
      overdue: d.overdue,
      members: c.members.map((m) => names.get(m.userId) ?? "Former member"),
      progress: taskProgress(c),
    };
  });
}

/** A board's progress breakdown and its cards, found by (part of) its name, among the boards this user can see. */
export async function boardProgressByName(s: Session, query: string) {
  const now = new Date();
  const boards = await db.taskBoard.findMany({
    where: { ...visibleBoards(s), ...(query.trim() && { name: { contains: query.trim(), mode: "insensitive" as const } }) },
    take: 5,
    orderBy: { updatedAt: "desc" },
    select: { name: true, cards: { orderBy: { position: "asc" }, select: { title: true, status: true, priority: true, checklist: true, dueDate: true, members: { select: { userId: true } } } } },
  });
  const names = await namesFor(s.companyId, boards.flatMap((b) => b.cards.flatMap((c) => c.members.map((m) => m.userId))));
  return boards.map((b) => {
    const cards = b.cards.map((c) => ({ ...c, memberNames: c.members.map((m) => names.get(m.userId) ?? "Former member") }));
    return {
      board: b.name,
      ...boardSummary(cards, now),
      cards: cards.slice(0, 60).map((c) => {
        const d = deadlineInfo(c.dueDate, c.status, now);
        return { title: c.title, column: TASK_STATUS_LABEL[c.status], priority: c.priority, deadline: d.due, daysLeft: d.daysLeft, overdue: d.overdue, members: c.memberNames, progress: taskProgress(c) };
      }),
    };
  });
}
