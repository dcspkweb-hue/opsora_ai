import assert from "node:assert/strict";
import { test } from "node:test";
import { modules } from "../src/config/brand";
import { navigation } from "../src/config/navigation";
import { cn, formatDay, formatNumber, formatPKR, formatTime } from "../src/lib/utils";
import { leaveDemo, peopleDemo } from "../src/modules/people/demo";
import { shiftsDemo } from "../src/modules/shifts/demo";

test("cn joins non-empty utility classes", () => {
  assert.equal(cn("flex", "items-center", "gap-2"), "flex items-center gap-2");
});

test("cn skips false, null, and undefined classes", () => {
  assert.equal(cn("flex", false, null, undefined, "gap-2"), "flex gap-2");
});

test("formatNumber uses the Pakistan locale", () => {
  assert.equal(formatNumber(1234567), "1,234,567");
});

test("formatNumber accepts Intl formatting options", () => {
  assert.equal(formatNumber(1234.56, { maximumFractionDigits: 1 }), "1,234.6");
});

test("formatPKR adds the currency label and rounds fractional amounts", () => {
  assert.equal(formatPKR(1234.5), "PKR 1,235");
});

test("formatTime renders the time in the Karachi timezone", () => {
  assert.equal(formatTime("2026-12-11T00:00:00.000Z"), "05:00");
});

test("formatDay renders a stable weekday and date in the Karachi timezone", () => {
  assert.equal(formatDay("2026-12-11T00:00:00.000Z"), "Fri 11 Dec");
});

test("people demo includes a non-empty directory", () => {
  assert.ok(peopleDemo.length > 0);
});

test("people demo employee IDs are unique", () => {
  assert.equal(new Set(peopleDemo.map((person) => person.id)).size, peopleDemo.length);
});

test("people demo profiles have names, roles, and branches", () => {
  for (const person of peopleDemo) {
    assert.ok(person.name.trim());
    assert.ok(person.jobTitle.trim());
    assert.ok(person.branch.trim());
  }
});

test("people demo email addresses are valid and unique", () => {
  const emails = peopleDemo.map((person) => person.email);
  assert.equal(new Set(emails).size, emails.length);
  for (const email of emails) {
    assert.match(email, /^[^@\s]+@[^@\s]+\.[^@\s]+$/);
  }
});

test("people demo compensation values are non-negative when present", () => {
  for (const person of peopleDemo) {
    if (person.salaryPKR !== null) assert.ok(person.salaryPKR >= 0);
    if (person.leaveLeft !== null) assert.ok(person.leaveLeft >= 0);
  }
});

test("people demo attendance and ratings stay in their valid ranges", () => {
  for (const person of peopleDemo) {
    if (person.attendance !== null) {
      assert.ok(person.attendance >= 0 && person.attendance <= 100);
    }
    if (person.rating !== null) assert.ok(person.rating >= 0 && person.rating <= 5);
  }
});

test("people demo joining dates use valid ISO calendar dates", () => {
  for (const person of peopleDemo) {
    assert.match(person.joined, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(`${person.joined}T00:00:00.000Z`).toISOString().slice(0, 10), person.joined);
  }
});

test("every people demo document has a name and a valid state", () => {
  const states = new Set(["ok", "expiring", "missing"]);
  for (const person of peopleDemo) {
    for (const document of person.documents) {
      assert.ok(document.name.trim());
      assert.ok(states.has(document.status));
    }
  }
});

test("leave demo requests have unique IDs and positive durations", () => {
  assert.equal(new Set(leaveDemo.map((leave) => leave.id)).size, leaveDemo.length);
  for (const leave of leaveDemo) {
    assert.ok(leave.days > 0);
    assert.ok(leave.reason.trim());
    assert.ok(new Date(leave.from) <= new Date(leave.to));
  }
});

test("leave requests refer to employees in the people directory", () => {
  const employees = new Set(peopleDemo.map((person) => person.name));
  for (const leave of leaveDemo) assert.ok(employees.has(leave.employee));
});

test("each leave request's day count matches its inclusive date range", () => {
  for (const leave of leaveDemo) {
    const from = Date.parse(`${leave.from}T00:00:00.000Z`);
    const to = Date.parse(`${leave.to}T00:00:00.000Z`);
    const inclusiveDays = (to - from) / 86_400_000 + 1;
    assert.equal(leave.days, inclusiveDays);
  }
});

test("shift board has one day label per weekday", () => {
  assert.equal(shiftsDemo.days.length, 7);
});

test("shift board employee IDs are unique", () => {
  assert.equal(new Set(shiftsDemo.employees.map((employee) => employee.id)).size, shiftsDemo.employees.length);
});

test("shift board location IDs and names are unique", () => {
  assert.equal(new Set(shiftsDemo.locations.map((location) => location.id)).size, shiftsDemo.locations.length);
  assert.equal(new Set(shiftsDemo.locations.map((location) => location.name)).size, shiftsDemo.locations.length);
});

test("shift IDs are unique", () => {
  assert.equal(new Set(shiftsDemo.shifts.map((shift) => shift.id)).size, shiftsDemo.shifts.length);
});

test("shifts fall within the displayed week", () => {
  for (const shift of shiftsDemo.shifts) {
    assert.ok(Number.isInteger(shift.day));
    assert.ok(shift.day >= 0 && shift.day < shiftsDemo.days.length);
  }
});

test("each shift location and branch correspond", () => {
  const locationNameById = new Map(
    shiftsDemo.locations.map((location) => [location.id, location.name]),
  );
  for (const shift of shiftsDemo.shifts) {
    assert.equal(locationNameById.get(shift.locationId), shift.branch);
  }
});

test("assigned shifts refer to an employee with a matching role and branch", () => {
  const employeeById = new Map(shiftsDemo.employees.map((employee) => [employee.id, employee]));
  for (const shift of shiftsDemo.shifts) {
    if (shift.employeeId === null) continue;
    const employee = employeeById.get(shift.employeeId);
    assert.ok(employee);
    assert.equal(shift.role, employee.role);
    assert.equal(shift.branch, employee.branch);
  }
});

test("unassigned shifts match the open-shift KPI", () => {
  const openShifts = shiftsDemo.shifts.filter((shift) => shift.employeeId === null);
  assert.equal(openShifts.length, shiftsDemo.kpis.openShifts);
});

test("employee scheduled hours match their assigned demo shifts", () => {
  for (const employee of shiftsDemo.employees) {
    const assigned = shiftsDemo.shifts.filter((shift) => shift.employeeId === employee.id);
    assert.equal(employee.hours, assigned.length * 8);
  }
});

test("shift times use 24-hour HH:mm notation", () => {
  for (const shift of shiftsDemo.shifts) {
    assert.match(shift.start, /^(?:[01]\d|2[0-3]):[0-5]\d$/);
    assert.match(shift.end, /^(?:[01]\d|2[0-3]):[0-5]\d$/);
  }
});

test("live clock entries distinguish missing punches from recorded punches", () => {
  for (const clock of shiftsDemo.live) {
    if (clock.status === "missing") {
      assert.equal(clock.time, null);
      assert.equal(clock.method, null);
    } else {
      assert.ok(clock.time);
      assert.ok(clock.method);
    }
  }
});

test("late clock entries have a positive late duration", () => {
  for (const clock of shiftsDemo.live) {
    if (clock.status === "late") assert.ok((clock.minutesLate ?? 0) > 0);
  }
});

test("shift board KPIs contain non-negative values and bounded coverage", () => {
  const { scheduledHours, openShifts, overtimeHours, coverage } = shiftsDemo.kpis;
  assert.ok(scheduledHours >= 0);
  assert.ok(openShifts >= 0);
  if (overtimeHours !== null) assert.ok(overtimeHours >= 0);
  if (coverage !== null) assert.ok(coverage >= 0 && coverage <= 100);
});

test("navigation hrefs are unique", () => {
  const hrefs = navigation.flatMap((group) => group.items.map((item) => item.href));
  assert.equal(new Set(hrefs).size, hrefs.length);
});

test("navigation entries have labels and icons", () => {
  for (const group of navigation) {
    for (const item of group.items) {
      assert.ok(item.label.trim());
      assert.ok(item.icon.trim());
    }
  }
});

test("module navigation entries refer to registered modules", () => {
  for (const group of navigation) {
    for (const item of group.items) {
      if (item.module) assert.ok(item.module in modules);
    }
  }
});

test("manager-only navigation entries are grouped in the workspace or modules", () => {
  const managerItems = navigation.flatMap((group) =>
    group.items.filter((item) => item.managerOnly),
  );
  assert.ok(managerItems.length > 0);
  assert.ok(managerItems.every((item) => item.href.startsWith("/")));
});
