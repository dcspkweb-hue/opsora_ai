/**
 * Progress maths for task cards, boards and tickets. Pure functions (no database),
 * so the board UI, the ticket list and Ora's tools all show the same numbers, and
 * the numbers can be tested.
 *
 * Ora explains these figures; it never makes them up. The same inputs always give
 * the same percentage.
 */

/** Board columns, in display order. */
export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "DONE", "REVISION"] as const;
export type TaskStatusKey = (typeof TASK_STATUSES)[number];
/** What people (and Ora) call each column. */
export const TASK_STATUS_LABEL: Record<TaskStatusKey, string> = { TODO: "To-do", IN_PROGRESS: "Working", DONE: "Completed", REVISION: "Revision" };
const DAY = 86_400_000;

/** Deadline facts for a card: overdue, due soon (≤ 2 days), days left. Completed cards are never overdue. */
export function deadlineInfo(due: Date | string | null | undefined, status: TaskStatusKey, now: Date = new Date()) {
  if (!due) return { due: null, daysLeft: null, overdue: false, dueSoon: false };
  const d = new Date(due);
  const daysLeft = Math.ceil((d.getTime() - now.getTime()) / DAY);
  const open = status !== "DONE";
  return { due: d.toISOString(), daysLeft, overdue: open && d < now, dueSoon: open && d >= now && daysLeft <= 2 };
}
export const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "ON_HOLD", "RESOLVED", "CLOSED"] as const;
export type TicketStatusKey = (typeof TICKET_STATUSES)[number];
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type PriorityKey = (typeof PRIORITIES)[number];

export type ChecklistItem = { text: string; done: boolean };

/** Read a stored checklist safely (it is JSON in the database). */
export function parseChecklist(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is { text: unknown; done: unknown } => !!item && typeof item === "object")
    .map((item) => ({ text: String(item.text ?? "").slice(0, 200), done: item.done === true }))
    .filter((item) => item.text.trim().length > 0)
    .slice(0, 30);
}

/**
 * One card's progress:
 * - To-do 5% (planned), Completed 100%.
 * - Working: 20% for starting, plus up to 60% from the checklist (40% flat without one).
 * - Revision (sent back for changes): 60%, plus up to 30% from the checklist (70% flat without one).
 */
export function taskProgress(card: { status: TaskStatusKey; checklist?: unknown }): number {
  const list = parseChecklist(card.checklist);
  const ratio = list.length ? list.filter((i) => i.done).length / list.length : null;
  switch (card.status) {
    case "TODO":
      return 5;
    case "IN_PROGRESS":
      return Math.round(20 + (ratio === null ? 20 : ratio * 60));
    case "REVISION":
      return Math.round(ratio === null ? 70 : 60 + ratio * 30);
    case "DONE":
      return 100;
  }
}

/** Urgent work counts more towards a board's progress than low-priority work. */
const weight: Record<PriorityKey, number> = { LOW: 1, MEDIUM: 2, HIGH: 3, URGENT: 4 };

type BoardCard = {
  status: TaskStatusKey;
  priority: PriorityKey;
  checklist?: unknown;
  dueDate?: Date | string | null;
  /** Names of everyone working on the card. */
  memberNames: string[];
  title: string;
};

export type BoardSummary = {
  progress: number;
  total: number;
  byStatus: Record<TaskStatusKey, number>;
  overdue: number;
  unassigned: number;
  revision: number;
  /** Who is on what right now (Working or Revision). */
  workingOn: { who: string; title: string; status: TaskStatusKey; column: string; progress: number; due: string | null; overdue: boolean }[];
  /** Best next To-do cards to pick up, by priority then deadline. */
  startNext: { title: string; priority: PriorityKey; who: string | null; due: string | null; overdue: boolean }[];
  explanation: string;
};

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

export function boardSummary(cards: BoardCard[], now: Date = new Date()): BoardSummary {
  const byStatus = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as Record<TaskStatusKey, number>;
  let weighted = 0;
  let totalWeight = 0;
  let overdue = 0;
  let unassigned = 0;
  for (const c of cards) {
    byStatus[c.status] += 1;
    const w = weight[c.priority] ?? 2;
    weighted += taskProgress(c) * w;
    totalWeight += w;
    if (deadlineInfo(c.dueDate, c.status, now).overdue) overdue += 1;
    if (c.status !== "DONE" && c.memberNames.length === 0) unassigned += 1;
  }
  const progress = totalWeight ? Math.round(weighted / totalWeight) : 0;
  const who = (c: BoardCard) => (c.memberNames.length ? c.memberNames.join(", ") : null);
  const workingOn = cards
    .filter((c) => c.status === "IN_PROGRESS" || c.status === "REVISION")
    .map((c) => ({ who: who(c) ?? "Unassigned", title: c.title, status: c.status, column: TASK_STATUS_LABEL[c.status], progress: taskProgress(c), due: iso(c.dueDate), overdue: deadlineInfo(c.dueDate, c.status, now).overdue }));
  const startNext = cards
    .filter((c) => c.status === "TODO")
    .sort((a, b) => (weight[b.priority] ?? 2) - (weight[a.priority] ?? 2) || (iso(a.dueDate) ?? "9").localeCompare(iso(b.dueDate) ?? "9"))
    .slice(0, 5)
    .map((c) => ({ title: c.title, priority: c.priority, who: who(c), due: iso(c.dueDate), overdue: deadlineInfo(c.dueDate, c.status, now).overdue }));
  const explanation = cards.length
    ? `${progress}% done, weighted by priority (urgent counts 4×, low 1×). ${byStatus.DONE} of ${cards.length} cards completed, ${byStatus.IN_PROGRESS} working, ${byStatus.REVISION} in revision, ${byStatus.TODO} to-do${overdue ? `, ${overdue} overdue` : ""}.`
    : "No cards yet.";
  return { progress, total: cards.length, byStatus, overdue, unassigned, revision: byStatus.REVISION, workingOn, startNext, explanation };
}

/**
 * A ticket's progress:
 * Open 0% (10% once someone owns it), In progress 50% (or the linked task's progress,
 * kept between 30% and 85%), On hold 40%, Resolved 90%, Closed 100%.
 */
export function ticketProgress(t: { status: TicketStatusKey; assigned?: boolean; linkedTaskProgress?: number | null }): number {
  switch (t.status) {
    case "OPEN":
      return t.assigned ? 10 : 0;
    case "IN_PROGRESS":
      return t.linkedTaskProgress == null ? 50 : Math.min(85, Math.max(30, Math.round(t.linkedTaskProgress)));
    case "ON_HOLD":
      return 40;
    case "RESOLVED":
      return 90;
    case "CLOSED":
      return 100;
  }
}

export function ticketExplanation(t: { status: TicketStatusKey; assigned?: boolean; linkedTaskProgress?: number | null }): string {
  const p = ticketProgress(t);
  switch (t.status) {
    case "OPEN":
      return t.assigned ? `${p}%: assigned, not started yet.` : `${p}%: waiting for someone to take it.`;
    case "IN_PROGRESS":
      return t.linkedTaskProgress == null ? `${p}%: being worked on.` : `${p}%: follows its linked task (${Math.round(t.linkedTaskProgress)}%).`;
    case "ON_HOLD":
      return `${p}%: paused.`;
    case "RESOLVED":
      return `${p}%: fixed, waiting to be closed.`;
    case "CLOSED":
      return `${p}%: closed.`;
  }
}

/** One stable key per pair of people, so two users only ever have one direct chat. */
export function directKey(companyId: string, a: string, b: string) {
  const [x, y] = [a, b].sort();
  return `${companyId}:${x}:${y}`;
}
