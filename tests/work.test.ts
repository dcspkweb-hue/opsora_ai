import assert from "node:assert/strict";
import { test } from "node:test";
import { TASK_STATUSES, TASK_STATUS_LABEL, boardSummary, deadlineInfo, directKey, parseChecklist, taskProgress, ticketProgress } from "../src/modules/work/progress";
import { featureForApiPath, featureForPath } from "../src/config/features";

test("task progress follows the column and the checklist", () => {
  assert.equal(taskProgress({ status: "TODO" }), 5);
  assert.equal(taskProgress({ status: "IN_PROGRESS" }), 40);
  assert.equal(taskProgress({ status: "IN_PROGRESS", checklist: [{ text: "a", done: true }, { text: "b", done: false }] }), 50);
  assert.equal(taskProgress({ status: "IN_PROGRESS", checklist: [{ text: "a", done: true }] }), 80);
  assert.equal(taskProgress({ status: "REVISION" }), 70);
  assert.equal(taskProgress({ status: "REVISION", checklist: [{ text: "a", done: true }] }), 90);
  assert.equal(taskProgress({ status: "DONE" }), 100);
});

test("deadline labels: overdue, due soon, and never overdue once completed", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  assert.equal(deadlineInfo("2026-12-17T12:00:00Z", "IN_PROGRESS", now).overdue, true);
  assert.equal(deadlineInfo("2026-12-17T12:00:00Z", "DONE", now).overdue, false);
  assert.equal(deadlineInfo("2026-12-19T12:00:00Z", "TODO", now).dueSoon, true);
  assert.equal(deadlineInfo("2026-12-19T12:00:00Z", "TODO", now).daysLeft, 1);
  assert.deepEqual(deadlineInfo(null, "TODO", now), { due: null, daysLeft: null, overdue: false, dueSoon: false });
});

test("bad checklist JSON is ignored, never trusted", () => {
  assert.deepEqual(parseChecklist("nope"), []);
  assert.deepEqual(parseChecklist([null, 5, { text: "", done: true }, { text: "ok", done: "yes" }]), [{ text: "ok", done: false }]);
  assert.equal(parseChecklist(Array.from({ length: 99 }, () => ({ text: "x", done: true }))).length, 30);
});

test("board progress is weighted by priority and lists who and what next", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  const s = boardSummary(
    [
      { title: "A", status: "DONE", priority: "URGENT", memberNames: ["Sara"] },
      { title: "B", status: "TODO", priority: "LOW", memberNames: [], dueDate: "2026-12-01" },
      { title: "C", status: "IN_PROGRESS", priority: "MEDIUM", memberNames: ["Ali", "Zara"] },
      { title: "D", status: "TODO", priority: "HIGH", memberNames: [] },
      { title: "E", status: "REVISION", priority: "LOW", memberNames: ["Omar"] },
    ],
    now,
  );
  // (100*4 + 5*1 + 40*2 + 5*3 + 70*1) / 11 = 51.8 → 52
  assert.equal(s.progress, 52);
  assert.equal(s.byStatus.DONE, 1);
  assert.equal(s.revision, 1);
  assert.equal(s.overdue, 1);
  assert.equal(s.unassigned, 2);
  assert.deepEqual(s.workingOn.map((w) => [w.who, w.column]), [["Ali, Zara", "Working"], ["Omar", "Revision"]]);
  assert.equal(s.startNext[0].title, "D"); // higher priority first
  assert.equal(s.startNext[1].overdue, true);
  assert.equal(boardSummary([]).progress, 0);
});

test("column names match what people and Ora read", () => {
  assert.deepEqual([...TASK_STATUSES], ["TODO", "IN_PROGRESS", "DONE", "REVISION"]);
  assert.deepEqual(TASK_STATUSES.map((k) => TASK_STATUS_LABEL[k]), ["To-do", "Working", "Completed", "Revision"]);
});

test("ticket progress", () => {
  assert.equal(ticketProgress({ status: "OPEN" }), 0);
  assert.equal(ticketProgress({ status: "OPEN", assigned: true }), 10);
  assert.equal(ticketProgress({ status: "IN_PROGRESS" }), 50);
  assert.equal(ticketProgress({ status: "IN_PROGRESS", linkedTaskProgress: 5 }), 30);
  assert.equal(ticketProgress({ status: "IN_PROGRESS", linkedTaskProgress: 100 }), 85);
  assert.equal(ticketProgress({ status: "ON_HOLD" }), 40);
  assert.equal(ticketProgress({ status: "RESOLVED" }), 90);
  assert.equal(ticketProgress({ status: "CLOSED" }), 100);
});

test("a pair of people has exactly one direct chat key, scoped to the company", () => {
  assert.equal(directKey("c1", "b", "a"), directKey("c1", "a", "b"));
  assert.notEqual(directKey("c1", "a", "b"), directKey("c2", "a", "b"));
});

test("new modules are switchable", () => {
  assert.equal(featureForPath("/tasks"), "tasks");
  assert.equal(featureForApiPath("/api/v1/chat/rooms/x"), "chat");
  assert.equal(featureForApiPath("/api/v1/tickets/1/comments"), "tickets");
});
