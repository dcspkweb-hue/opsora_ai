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
