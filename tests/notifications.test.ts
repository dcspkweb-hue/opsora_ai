/**
 * In-app notifications: link safety (no open redirects), text clipping,
 * recipient rules, input validation, and static checks that every read/write
 * is pinned to the signed-in user and company.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  NOTIFICATION_LIMITS,
  clip,
  formatDateRange,
  formatShiftTime,
  listNotificationsQuery,
  markReadInput,
  recipientsFor,
  roleLabel,
  safeLink,
} from "../src/modules/notifications/core";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("safeLink", () => {
  test("keeps internal app paths", () => {
    for (const ok of ["/shifts", "/people", "/connect?post=abc", "/pulse#goals", "/settings/members"]) {
      assert.equal(safeLink(ok), ok);
    }
  });

  test("drops anything that could leave the app", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      " /shifts",
      "/shifts\nSet-Cookie: x",
      "/<script>",
      "data:text/html,hi",
      "shifts",
      "",
      null,
      undefined,
      "/" + "a".repeat(NOTIFICATION_LIMITS.link + 1),
    ]) {
      assert.equal(safeLink(bad as string | null | undefined), null, String(bad));
    }
  });
});

describe("clip", () => {
  test("collapses whitespace and strips control characters", () => {
    assert.equal(clip("  Hello\n\tworld\u0000! ", 50), "Hello world !");
  });
  test("cuts long text with an ellipsis within the limit", () => {
    const out = clip("x".repeat(500), 120)!;
    assert.equal(out.length, 120);
    assert.ok(out.endsWith("…"));
  });
  test("empty input becomes null", () => {
    assert.equal(clip("   ", 10), null);
    assert.equal(clip(null, 10), null);
  });
});

describe("recipientsFor", () => {
  test("dedupes, drops empty ids and never notifies the actor", () => {
    assert.deepEqual(recipientsFor(["a", "b", "a", null, undefined, "me"], "me"), ["a", "b"]);
  });
  test("caps the audience size", () => {
    const many = Array.from({ length: NOTIFICATION_LIMITS.recipients + 50 }, (_, i) => `u${i}`);
    assert.equal(recipientsFor(many).length, NOTIFICATION_LIMITS.recipients);
  });
});

describe("input validation", () => {
  test("list query: limit is bounded and defaults", () => {
    assert.equal(listNotificationsQuery.parse({}).limit, NOTIFICATION_LIMITS.pageSize);
    assert.equal(listNotificationsQuery.parse({ limit: "5" }).limit, 5);
    assert.equal(listNotificationsQuery.safeParse({ limit: "1000" }).success, false);
    assert.equal(listNotificationsQuery.safeParse({ limit: "0" }).success, false);
  });

  test("mark read: ids or all, nothing else", () => {
    assert.equal(markReadInput.safeParse({ all: true }).success, true);
    assert.equal(markReadInput.safeParse({ ids: ["a", "b"] }).success, true);
    assert.equal(markReadInput.safeParse({ all: false }).success, false);
    assert.equal(markReadInput.safeParse({ ids: [] }).success, false);
    assert.equal(markReadInput.safeParse({ ids: Array.from({ length: 101 }, (_, i) => `n${i}`) }).success, false);
    // mass assignment: extra fields such as another user's id are rejected
    assert.equal(markReadInput.safeParse({ all: true, userId: "victim" }).success, false);
    assert.equal(markReadInput.safeParse({ ids: ["a"], companyId: "other" }).success, false);
  });
});

describe("formatting", () => {
  test("date ranges", () => {
    assert.equal(formatDateRange(new Date("2026-12-20T00:00:00Z"), new Date("2026-12-20T00:00:00Z")), "20 Dec");
    assert.equal(formatDateRange(new Date("2026-12-20T00:00:00Z"), new Date("2026-12-22T00:00:00Z")), "20 Dec to 22 Dec");
  });
  test("shift times use the company time zone, with a safe fallback", () => {
    const start = new Date("2026-12-17T04:00:00Z");
    const end = new Date("2026-12-17T12:00:00Z");
    assert.equal(formatShiftTime(start, end, "Asia/Karachi"), "Thu 17 Dec, 09:00 to 17:00");
    assert.equal(formatShiftTime(start, end, "Not/AZone"), "Thu 17 Dec, 04:00 to 12:00");
  });
  test("role labels", () => {
    assert.equal(roleLabel("MANAGER"), "Manager");
  });
});

describe("tenant isolation (static checks)", () => {
  const service = read("src/modules/notifications/service.ts");

  test("every user-facing query is scoped to the signed-in user and company", () => {
    assert.match(service, /function scope\(session: Session\)\s*\{[\s\S]*?userId: session\.userId, companyId: session\.companyId/);
    for (const fn of ["listNotifications", "markNotificationsRead", "cursorBelongsToUser"]) {
      const body = service.slice(service.indexOf(`export async function ${fn}`)).split("\nexport ")[0];
      assert.match(body, /scope\(session\)/, `${fn} must use scope(session)`);
    }
  });

  test("recipients are re-checked against active members of the same company", () => {
    const body = service.slice(service.indexOf("export async function notify(")).split("\nexport ")[0];
    assert.match(body, /organizationMember\.findMany\(\{\s*where: \{ companyId: input\.companyId, isActive: true, userId: \{ in: candidates \} \}/);
    assert.match(body, /safeLink\(input\.link\)/);
  });

  test("API routes require a session (route wrapper) and validate input", () => {
    const list = read("src/app/api/v1/notifications/route.ts");
    const mark = read("src/app/api/v1/notifications/read/route.ts");
    assert.match(list, /export const GET = route\(/);
    assert.match(list, /listNotificationsQuery\.parse/);
    assert.match(list, /cursorBelongsToUser/);
    assert.match(mark, /export const POST = route\(/);
    assert.match(mark, /markReadInput\.parse/);
  });

  test("events still export the same function names and notify after the action", () => {
    const hooks: [string, string][] = [
      ["src/modules/people/leave-service.ts", "decideLeaveRequest"],
      ["src/modules/shifts/service.ts", "createShift"],
      ["src/modules/shifts/service.ts", "assignShift"],
      ["src/modules/connect/service.ts", "createPost"],
      ["src/modules/connect/service.ts", "createPostComment"],
      ["src/modules/pulse/service.ts", "createReview"],
      ["src/modules/pulse/goals.ts", "createGoal"],
      ["src/modules/settings/members.ts", "updateCompanyMemberRole"],
      ["src/modules/settings/members.ts", "replaceManagerBranchAssignments"],
    ];
    for (const [file, fn] of hooks) {
      const src = read(file);
      assert.match(src, new RegExp(`export async function ${fn}\\(`), `${file}: ${fn} exported`);
      assert.match(src, /notifySafe\(/, `${file} notifies`);
    }
  });

  test("peer feedback notifications do not name the reviewer", () => {
    const pulse = read("src/modules/pulse/service.ts");
    const body = pulse.slice(pulse.indexOf("export async function createReview("));
    assert.doesNotMatch(body, /reviewer/i);
  });
});
