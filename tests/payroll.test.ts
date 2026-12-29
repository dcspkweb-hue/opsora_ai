import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePay, csvCell, dueMonth, monthKeys, previousMonth, weekdayOf, type PayDay, type PayRules } from "../src/modules/payroll/calc";

const rules: PayRules = { dayBasis: "FIXED_30", deductAbsences: true, deductUnpaidLeave: true, latesPerDay: 3 };
const day = (d: Partial<PayDay> = {}): PayDay => ({ working: true, beforeJoining: false, future: false, present: true, late: false, leave: null, ...d });
/** A 30-day month: 26 working days, 4 days off. */
const month = (overrides: Record<number, Partial<PayDay>> = {}) =>
  Array.from({ length: 30 }, (_, i) => day({ working: i % 7 !== 6, present: i % 7 !== 6, ...overrides[i] }));

test("a full month pays the full salary", () => {
  const r = calculatePay({ salary: 60_000, items: [], days: month(), rules, adjustment: 0 });
  assert.equal(r.dayRate, 2000);
  assert.equal(r.workingDays, 26);
  assert.equal(r.presentDays, 26);
  assert.equal(r.absentDays, 0);
  assert.equal(r.net, 60_000);
});

test("absences, unpaid leave and lates cost a day each; paid leave does not", () => {
  const days = month({
    0: { present: false },
    1: { present: false },
    2: { present: false, leave: "PAID" },
    3: { present: false, leave: "UNPAID" },
    7: { late: true },
    8: { late: true },
    9: { late: true },
    10: { late: true },
  });
  const r = calculatePay({ salary: 60_000, items: [], days, rules, adjustment: 0 });
  assert.equal(r.absentDays, 2);
  assert.equal(r.paidLeaveDays, 1);
  assert.equal(r.unpaidLeaveDays, 1);
  assert.equal(r.lateCount, 4);
  assert.equal(r.absenceDeduction, 4000);
  assert.equal(r.unpaidLeaveDeduction, 2000);
  assert.equal(r.lateDeduction, 2000);
  assert.equal(r.net, 52_000);
});

test("switched-off rules deduct nothing", () => {
  const days = month({ 0: { present: false }, 1: { present: false, leave: "UNPAID" }, 2: { late: true }, 3: { late: true }, 4: { late: true } });
  const r = calculatePay({ salary: 30_000, items: [], days, rules: { ...rules, deductAbsences: false, deductUnpaidLeave: false, latesPerDay: 0 }, adjustment: 0 });
  assert.equal(r.net, 30_000);
});

test("allowances, deductions and the adjustment are applied", () => {
  const r = calculatePay({ salary: 50_000, items: [{ label: "House rent", amount: 10_000 }, { label: "Loan", amount: -5_000 }], days: month(), rules, adjustment: 2_500 });
  assert.equal(r.allowances, 10_000);
  assert.equal(r.deductions, 5_000);
  assert.equal(r.net, 57_500);
});

test("days before joining are not paid, future days are not absences", () => {
  const days = month(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, i < 10 ? { beforeJoining: true, present: false } : i >= 20 ? { future: true, present: false } : {}])));
  const r = calculatePay({ salary: 30_000, items: [], days, rules: { ...rules, deductAbsences: false }, adjustment: 0 });
  // Days 0-9 hold 9 working days before joining: always unpaid.
  assert.equal(r.absenceDeduction, 9 * 1000);
  assert.equal(r.workingDays, 9);
});

test("day deductions never go past the salary and net pay is never negative", () => {
  const days = Array.from({ length: 30 }, () => day({ present: false }));
  const r = calculatePay({ salary: 20_000, items: [{ label: "Loan", amount: -50_000 }], days, rules, adjustment: 0 });
  assert.equal(r.absenceDeduction, 20_000);
  assert.equal(r.net, 0);
});

test("the day basis changes one day of pay", () => {
  const days = month();
  assert.equal(calculatePay({ salary: 62_000, items: [], days: days.slice(0, 31), rules: { ...rules, dayBasis: "CALENDAR_DAYS" }, adjustment: 0 }).dayRate, Math.round(62_000 / 30));
  assert.equal(calculatePay({ salary: 52_000, items: [], days, rules: { ...rules, dayBasis: "WORKING_DAYS" }, adjustment: 0 }).dayRate, 2000);
});

test("months, weekdays and the due month", () => {
  assert.equal(monthKeys("2026-02").length, 28);
  assert.equal(monthKeys("2028-02").length, 29);
  assert.equal(monthKeys("2026-12").at(-1), "2026-12-31");
  assert.equal(weekdayOf("2026-12-28"), "MONDAY");
  assert.equal(previousMonth("2027-01"), "2026-12");
  assert.equal(dueMonth("2026-12-29"), "2026-12");
  assert.equal(dueMonth("2027-01-05"), "2026-12");
  assert.equal(dueMonth("2026-12-15"), null);
});

test("CSV cells are safe in spreadsheets", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("Khan, Ali"), '"Khan, Ali"');
  assert.equal(csvCell('Say "hi"'), '"Say ""hi"""');
  assert.equal(csvCell(-500), "-500");
  assert.equal(csvCell(null), "");
});
