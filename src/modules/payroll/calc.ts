/**
 * How one employee's salary for one month is worked out. Pure: no database, so it can be tested and explained.
 *
 * - One day of pay is the monthly salary divided by 30, by the days of the month, or by the month's working days.
 * - Each working day (from the joining date up to today) without attendance or approved leave is an absence.
 * - Approved leave is paid, except unpaid leave.
 * - Every `latesPerDay` late arrivals cost one day of pay.
 * - Allowances are added, deductions taken off, and a hand-set adjustment (bonus or deduction) is applied last.
 * Day deductions never take more than the salary itself, and the net is never below zero.
 */

export type DayBasis = "FIXED_30" | "CALENDAR_DAYS" | "WORKING_DAYS";
export type PayRules = { dayBasis: DayBasis; deductAbsences: boolean; deductUnpaidLeave: boolean; latesPerDay: number };
export type PayItemValue = { label: string; amount: number };

/** One day of the month for one employee. */
export type PayDay = {
  /** A day they were expected to work (schedule or company weekend). */
  working: boolean;
  /** Before the joining date: not paid. */
  beforeJoining: boolean;
  /** After today: not counted yet. */
  future: boolean;
  present: boolean;
  late: boolean;
  leave: "PAID" | "UNPAID" | null;
};

export type PayResult = {
  baseSalary: number;
  dayRate: number;
  workingDays: number;
  presentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  lateCount: number;
  absenceDeduction: number;
  unpaidLeaveDeduction: number;
  lateDeduction: number;
  allowances: number;
  deductions: number;
  adjustment: number;
  net: number;
};

export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The calendar days of a month as YYYY-MM-DD. */
export function monthKeys(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"] as const;
export type WeekdayName = (typeof WEEKDAYS)[number];
export const weekdayOf = (key: string): WeekdayName => WEEKDAYS[new Date(`${key}T12:00:00Z`).getUTCDay()];

/** "December 2026". */
export const monthName = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** The month before, as YYYY-MM. */
export function previousMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function calculatePay(input: { salary: number; items: PayItemValue[]; days: PayDay[]; rules: PayRules; adjustment: number }): PayResult {
  const { salary, items, days, rules, adjustment } = input;
  const monthWorkingDays = days.filter((d) => d.working).length;
  const basis = rules.dayBasis === "FIXED_30" ? 30 : rules.dayBasis === "CALENDAR_DAYS" ? days.length : monthWorkingDays;
  const dayRate = salary > 0 && basis > 0 ? Math.round(salary / basis) : 0;

  let workingDays = 0;
  let presentDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let absentDays = 0;
  let notJoined = 0;
  let lateCount = 0;
  for (const d of days) {
    if (d.present) presentDays += 1;
    if (d.present && d.late) lateCount += 1;
    if (!d.working || d.future) continue;
    if (d.beforeJoining) {
      notJoined += 1;
      continue;
    }
    workingDays += 1;
    if (d.present) continue;
    if (d.leave === "PAID") paidLeaveDays += 1;
    else if (d.leave === "UNPAID") unpaidLeaveDays += 1;
    else absentDays += 1;
  }

  // Days before joining are never paid; real absences only when the company says so.
  const absenceDeduction = dayRate * ((rules.deductAbsences ? absentDays : 0) + notJoined);
  const unpaidLeaveDeduction = rules.deductUnpaidLeave ? dayRate * unpaidLeaveDays : 0;
  const lateDeduction = rules.latesPerDay > 0 ? dayRate * Math.floor(lateCount / rules.latesPerDay) : 0;
  // Together, day deductions cannot take more than the salary.
  const dayCut = Math.min(salary, absenceDeduction + unpaidLeaveDeduction + lateDeduction);
  const scale = absenceDeduction + unpaidLeaveDeduction + lateDeduction > 0 ? dayCut / (absenceDeduction + unpaidLeaveDeduction + lateDeduction) : 1;

  const allowances = items.filter((i) => i.amount > 0).reduce((sum, i) => sum + i.amount, 0);
  const deductions = items.filter((i) => i.amount < 0).reduce((sum, i) => sum - i.amount, 0);
  const net = Math.max(0, Math.round(salary - dayCut + allowances - deductions + adjustment));

  return {
    baseSalary: salary,
    dayRate,
    workingDays,
    presentDays,
    paidLeaveDays,
    unpaidLeaveDays,
    absentDays: absentDays + notJoined,
    lateCount,
    absenceDeduction: Math.round(absenceDeduction * scale),
    unpaidLeaveDeduction: Math.round(unpaidLeaveDeduction * scale),
    lateDeduction: Math.round(lateDeduction * scale),
    allowances,
    deductions,
    adjustment,
    net,
  };
}

/** Which month's payroll is due now: the current one in its last three days, the previous one in the first week. */
export function dueMonth(todayKey: string): string | null {
  const month = todayKey.slice(0, 7);
  const day = Number(todayKey.slice(8, 10));
  const last = monthKeys(month).length;
  if (day >= last - 2) return month;
  if (day <= 7) return previousMonth(month);
  return null;
}

/** A CSV cell. Text that a spreadsheet would run as a formula is made plain text. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
