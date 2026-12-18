import assert from "node:assert/strict";
import { test } from "node:test";
import { boardSummary, directKey, parseChecklist, taskProgress, ticketProgress } from "../src/modules/work/progress";
import { featureForApiPath, featureForPath } from "../src/config/features";

test("task progress follows the column and the checklist", () => {
  assert.equal(taskProgress({ status: "BACKLOG" }), 0);
  assert.equal(taskProgress({ status: "TODO" }), 5);
  assert.equal(taskProgress({ status: "IN_PROGRESS" }), 40);
  assert.equal(taskProgress({ status: "IN_PROGRESS", checklist: [{ text: "a", done: true }, { text: "b", done: false }] }), 50);
  assert.equal(taskProgress({ status: "IN_PROGRESS", checklist: [{ text: "a", done: true }] }), 80);
  assert.equal(taskProgress({ status: "REVIEW" }), 85);
  assert.equal(taskProgress({ status: "REVIEW", checklist: [{ text: "a", done: true }] }), 90);
  assert.equal(taskProgress({ status: "DONE" }), 100);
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
      { title: "A", status: "DONE", priority: "URGENT", assigneeName: "Sara" },
      { title: "B", status: "TODO", priority: "LOW", assigneeName: null, dueDate: "2026-12-01" },
      { title: "C", status: "IN_PROGRESS", priority: "MEDIUM", assigneeName: "Ali" },
      { title: "D", status: "BACKLOG", priority: "HIGH", assigneeName: null },
    ],
    now,
  );
  // (100*4 + 5*1 + 40*2 + 0*3) / 10 = 48.5 → 49
  assert.equal(s.progress, 49);
  assert.equal(s.byStatus.DONE, 1);
  assert.equal(s.overdue, 1);
  assert.equal(s.unassigned, 2);
  assert.deepEqual(s.workingOn.map((w) => w.who), ["Ali"]);
  assert.equal(s.startNext[0].title, "B"); // To do comes before backlog
  assert.equal(boardSummary([]).progress, 0);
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
