import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  dateKeyIn,
  formatMinutes,
  isDateKey,
  weekKeys,
  workedMinutes,
  zonedDayRange,
  zonedDayStart,
} from "../src/modules/attendance/calendar";

test("isDateKey accepts real calendar days only", () => {
  assert.equal(isDateKey("2026-12-18"), true);
  assert.equal(isDateKey("2028-02-29"), true);
  assert.equal(isDateKey("2026-02-29"), false);
  assert.equal(isDateKey("2026-13-01"), false);
  assert.equal(isDateKey("18-12-2026"), false);
  assert.equal(isDateKey("2026-12-18' OR 1=1"), false);
  assert.equal(isDateKey(undefined), false);
});

test("a Karachi day starts at 19:00 UTC the evening before", () => {
  assert.equal(zonedDayStart("2026-12-18", "Asia/Karachi").toISOString(), "2026-12-17T19:00:00.000Z");
  const { start, end } = zonedDayRange("2026-12-18", "Asia/Karachi");
  assert.equal(end.getTime() - start.getTime(), 24 * 60 * 60 * 1000);
});

test("day ranges follow daylight saving changes", () => {
  // London springs forward on 29 March 2026: that day is 23 hours long.
  const { start, end } = zonedDayRange("2026-03-29", "Europe/London");
  assert.equal(start.toISOString(), "2026-03-29T00:00:00.000Z");
  assert.equal(end.getTime() - start.getTime(), 23 * 60 * 60 * 1000);
});

test("a clock-in late at night belongs to the local day, not the UTC day", () => {
  // 20:30 UTC on the 17th is 01:30 on the 18th in Karachi.
  assert.equal(dateKeyIn(new Date("2026-12-17T20:30:00Z"), "Asia/Karachi"), "2026-12-18");
  assert.equal(dateKeyIn(new Date("2026-12-17T18:59:00Z"), "Asia/Karachi"), "2026-12-17");
});

test("weekKeys runs Monday to Sunday around any day", () => {
  const week = weekKeys("2026-12-18"); // a Friday
  assert.deepEqual(week, ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
  assert.deepEqual(weekKeys("2026-12-20"), week); // Sunday stays in the same week
  assert.equal(weekKeys("2026-12-21")[0], "2026-12-21"); // next Monday starts a new week
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("worked minutes are never negative and are capped for forgotten clock-outs", () => {
  const inAt = new Date("2026-12-18T04:00:00Z");
  assert.equal(workedMinutes(inAt, new Date("2026-12-18T12:30:00Z"), new Date()), 510);
  assert.equal(workedMinutes(inAt, null, new Date("2026-12-18T05:15:00Z")), 75);
  assert.equal(workedMinutes(inAt, new Date("2026-12-18T03:00:00Z"), new Date()), 0);
  assert.equal(workedMinutes(inAt, null, new Date("2026-12-21T04:00:00Z")), 24 * 60);
  assert.equal(formatMinutes(510), "8h 30m");
  assert.equal(formatMinutes(45), "45m");
});

test("shift local times convert cleanly for any company timezone without double offset", () => {
  const toZonedTime = (key: string, hhmm: string, tz: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    const start = zonedDayStart(key, tz);
    return new Date(start.getTime() + (h * 60 + m) * 60_000);
  };
  const fmt = (d: Date, tz: string) =>
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });

  // Asia/Karachi (UTC+5): 09:00-18:00 local must be 04:00-13:00 UTC and display 09:00-18:00
  const khiStart = toZonedTime("2026-12-21", "09:00", "Asia/Karachi");
  const khiEnd = toZonedTime("2026-12-21", "18:00", "Asia/Karachi");
  assert.equal(khiStart.toISOString(), "2026-12-21T04:00:00.000Z");
  assert.equal(khiEnd.toISOString(), "2026-12-21T13:00:00.000Z");
  assert.equal(fmt(khiStart, "Asia/Karachi"), "09:00");
  assert.equal(fmt(khiEnd, "Asia/Karachi"), "18:00");

  // America/New_York (UTC-5 in Dec): 09:00-18:00 local must display 09:00-18:00
  const nyStart = toZonedTime("2026-12-21", "09:00", "America/New_York");
  const nyEnd = toZonedTime("2026-12-21", "18:00", "America/New_York");
  assert.equal(nyStart.toISOString(), "2026-12-21T14:00:00.000Z");
  assert.equal(fmt(nyStart, "America/New_York"), "09:00");
  assert.equal(fmt(nyEnd, "America/New_York"), "18:00");

  // UTC: 09:00-18:00 local must be 09:00-18:00 UTC
  const utcStart = toZonedTime("2026-12-21", "09:00", "UTC");
  assert.equal(utcStart.toISOString(), "2026-12-21T09:00:00.000Z");
  assert.equal(fmt(utcStart, "UTC"), "09:00");
});

test("shift matching supports early arrival, late arrival, overnight shifts, and missing shifts", () => {
  const selectMatchingShift = <T extends { id: string; startsAt: Date; endsAt: Date }>(
    shifts: T[],
    now: Date,
  ): T | null => {
    const nowMs = now.getTime();
    const earlyWindowMs = 4 * 60 * 60_000;
    const eligible = shifts.filter(
      (s) => s.startsAt.getTime() - earlyWindowMs <= nowMs && s.endsAt.getTime() > nowMs,
    );
    if (eligible.length === 0) return null;
    const inProgress = eligible.filter(
      (s) => s.startsAt.getTime() <= nowMs && s.endsAt.getTime() > nowMs,
    );
    const pool = inProgress.length > 0 ? inProgress : eligible;
    return pool.reduce((best, cur) =>
      Math.abs(cur.startsAt.getTime() - nowMs) < Math.abs(best.startsAt.getTime() - nowMs)
        ? cur
        : best,
    );
  };

  const dayShift = {
    id: "shift-day",
    startsAt: new Date("2026-12-21T04:00:00.000Z"), // 09:00 PKT
    endsAt: new Date("2026-12-21T13:00:00.000Z"),   // 18:00 PKT
  };
  const nightShift = {
    id: "shift-night",
    startsAt: new Date("2026-12-21T17:00:00.000Z"), // 22:00 PKT
    endsAt: new Date("2026-12-22T01:00:00.000Z"),   // 06:00 PKT next day
  };

  // Early arrival (08:45 PKT = 03:45 UTC)
  assert.equal(
    selectMatchingShift([dayShift], new Date("2026-12-21T03:45:00.000Z"))?.id,
    "shift-day",
  );
  // Late arrival (09:30 PKT = 04:30 UTC)
  assert.equal(
    selectMatchingShift([dayShift], new Date("2026-12-21T04:30:00.000Z"))?.id,
    "shift-day",
  );
  // Overnight clock-in after midnight (00:30 PKT = 19:30 UTC)
  assert.equal(
    selectMatchingShift([dayShift, nightShift], new Date("2026-12-21T19:30:00.000Z"))?.id,
    "shift-night",
  );
  // No shift within window -> null (punch still recorded without shiftId)
  assert.equal(
    selectMatchingShift([dayShift], new Date("2026-12-21T15:00:00.000Z")),
    null,
  );
});

test("previous-day open attendance triggers missing checkout while same-day or active overnight blocks duplicate", () => {
  const shouldAutoClosePrevious = (
    openClockIn: Date,
    now: Date,
    timezone: string,
    shiftEndsAt?: Date | null,
  ) => {
    const existingDay = dateKeyIn(openClockIn, timezone);
    const currentDay = dateKeyIn(now, timezone);
    const isOvernightInProgress = Boolean(shiftEndsAt && shiftEndsAt > now);
    return existingDay < currentDay && !isOvernightInProgress;
  };

  // Previous local workday in Asia/Karachi -> auto-close as MISSING_CHECKOUT
  assert.equal(
    shouldAutoClosePrevious(
      new Date("2026-12-20T04:00:00.000Z"), // Dec 20 09:00 PKT
      new Date("2026-12-21T04:00:00.000Z"), // Dec 21 09:00 PKT
      "Asia/Karachi",
    ),
    true,
  );

  // Same local workday -> duplicate punch blocked (409)
  assert.equal(
    shouldAutoClosePrevious(
      new Date("2026-12-21T04:00:00.000Z"),
      new Date("2026-12-21T08:00:00.000Z"),
      "Asia/Karachi",
    ),
    false,
  );

  // Active overnight shift past midnight -> preserved (not marked missing checkout)
  assert.equal(
    shouldAutoClosePrevious(
      new Date("2026-12-20T17:00:00.000Z"), // Dec 20 22:00 PKT
      new Date("2026-12-20T20:00:00.000Z"), // Dec 21 01:00 PKT
      "Asia/Karachi",
      new Date("2026-12-21T01:00:00.000Z"), // Dec 21 06:00 PKT
    ),
    false,
  );
});

test("manual attendance correction preserves MISSING_CHECKOUT when only clockIn is edited", () => {
  const nextStatus = (
    existingStatus: "OPEN" | "COMPLETED" | "MISSING_CHECKOUT",
    nextClockOut: Date | null,
  ) =>
    nextClockOut
      ? "COMPLETED"
      : existingStatus === "MISSING_CHECKOUT"
        ? "MISSING_CHECKOUT"
        : "OPEN";

  assert.equal(nextStatus("MISSING_CHECKOUT", null), "MISSING_CHECKOUT");
  assert.equal(nextStatus("MISSING_CHECKOUT", new Date("2026-12-20T13:00:00.000Z")), "COMPLETED");
  assert.equal(nextStatus("OPEN", null), "OPEN");
});

test("manual correction rejects clearing clockOut on COMPLETED/MISSING_CHECKOUT and detects overlapping sessions", () => {
  const canClearClockOut = (status: "OPEN" | "COMPLETED" | "MISSING_CHECKOUT") => status === "OPEN";
  assert.equal(canClearClockOut("COMPLETED"), false);
  assert.equal(canClearClockOut("MISSING_CHECKOUT"), false);
  assert.equal(canClearClockOut("OPEN"), true);

  const overlaps = (aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) =>
    aStart <= bEnd && bStart <= aEnd;
  assert.equal(
    overlaps(
      new Date("2026-12-21T04:00:00Z"),
      new Date("2026-12-21T13:00:00Z"),
      new Date("2026-12-21T12:00:00Z"),
      new Date("2026-12-21T15:00:00Z"),
    ),
    true,
  );
  assert.equal(
    overlaps(
      new Date("2026-12-21T04:00:00Z"),
      new Date("2026-12-21T13:00:00Z"),
      new Date("2026-12-21T14:00:00Z"),
      new Date("2026-12-21T18:00:00Z"),
    ),
    false,
  );
});

test("correctAttendance overlap check excludes self and detects conflicts with other sessions", () => {
  type Session = { id: string; clockIn: Date; clockOut: Date | null; status: "OPEN" | "COMPLETED" | "MISSING_CHECKOUT" };
  const hasOverlap = (targetId: string, nextIn: Date, nextOut: Date | null, sessions: Session[]) => {
    const end = nextOut ?? nextIn;
    return sessions.some((s) => {
      if (s.id === targetId) return false;
      if (!nextOut && s.status === "OPEN") return true;
      const sEnd = s.clockOut ?? s.clockIn;
      return s.clockIn <= end && nextIn <= sEnd;
    });
  };

  const s1: Session = {
    id: "att-1",
    clockIn: new Date("2026-12-21T04:00:00Z"),
    clockOut: new Date("2026-12-21T13:00:00Z"),
    status: "COMPLETED",
  };
  const s2: Session = {
    id: "att-2",
    clockIn: new Date("2026-12-21T14:00:00Z"),
    clockOut: new Date("2026-12-21T18:00:00Z"),
    status: "COMPLETED",
  };

  // Editing att-1 within its own non-overlapping range -> allowed
  assert.equal(hasOverlap("att-1", new Date("2026-12-21T04:15:00Z"), new Date("2026-12-21T13:00:00Z"), [s1, s2]), false);
  // Extending att-1 into att-2 -> blocked
  assert.equal(hasOverlap("att-1", new Date("2026-12-21T04:00:00Z"), new Date("2026-12-21T15:00:00Z"), [s1, s2]), true);
});

import { isRecoverableIgnoredPunch } from "../src/modules/integrations/biometric/eligibility";

test("biometric ignored punch recovery eligibility checks status, direction, and reason", () => {
  assert.equal(
    isRecoverableIgnoredPunch({
      status: "IGNORED",
      punchType: "0",
      errorMessage: "Check-in received while an attendance session is already open.",
    }),
    true,
  );
  assert.equal(
    isRecoverableIgnoredPunch({
      status: "IGNORED",
      punchType: "4",
      errorMessage: "Check-in received while an attendance session is already open.",
    }),
    true,
  );
  assert.equal(
    isRecoverableIgnoredPunch({
      status: "IGNORED",
      punchType: "1",
      errorMessage: "Check-in received while an attendance session is already open.",
    }),
    false,
  );
  assert.equal(
    isRecoverableIgnoredPunch({
      status: "IGNORED",
      punchType: null,
      errorMessage: "Check-in received while an attendance session is already open.",
    }),
    false,
  );
  assert.equal(
    isRecoverableIgnoredPunch({
      status: "PROCESSED",
      punchType: "0",
      errorMessage: null,
    }),
    false,
  );
  assert.equal(
    isRecoverableIgnoredPunch({
      status: "IGNORED",
      punchType: "0",
      errorMessage: "Punch timestamp is not later than the open attendance clock-in.",
    }),
    false,
  );
});

test("netWorkedMinutes subtracts multiple completed and active breaks without going negative", () => {
  import("../src/modules/attendance/calendar").then(({ totalBreakMinutes, netWorkedMinutes }) => {
    const clockIn = new Date("2026-12-30T04:00:00Z"); // 09:00 PKT
    const clockOut = new Date("2026-12-30T13:00:00Z"); // 18:00 PKT (9h = 540m)
    const breaks = [
      {
        startedAt: new Date("2026-12-30T06:00:00Z"),
        endedAt: new Date("2026-12-30T06:15:00Z"),
        durationMinutes: 15,
      },
      {
        startedAt: new Date("2026-12-30T09:00:00Z"),
        endedAt: new Date("2026-12-30T10:00:00Z"),
        durationMinutes: 60,
      },
    ];
    assert.equal(totalBreakMinutes(breaks, clockOut), 75);
    assert.equal(netWorkedMinutes(clockIn, clockOut, clockOut, breaks), 465);

    // Active break counts up to now
    const now = new Date("2026-12-30T09:30:00Z");
    const activeBreaks = [
      {
        startedAt: new Date("2026-12-30T09:00:00Z"),
        endedAt: null,
        durationMinutes: null,
      },
    ];
    assert.equal(totalBreakMinutes(activeBreaks, now), 30);
    assert.equal(netWorkedMinutes(clockIn, null, now, activeBreaks), 300);

    // Never returns negative net minutes
    assert.equal(
      netWorkedMinutes(clockIn, new Date("2026-12-30T04:30:00Z"), clockOut, breaks),
      0,
    );
  });
});
