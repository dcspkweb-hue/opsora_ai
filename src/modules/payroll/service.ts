import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { hasRole, type Session } from "@/server/auth/session";
import { scopeLocationIds } from "@/server/auth/scope";
import { dateKeyIn, zonedDayStart, addDays } from "@/modules/attendance/calendar";
import { MONTH, calculatePay, csvCell, dueMonth, monthKeys, monthName, weekdayOf, type PayDay, type PayItemValue, type PayRules } from "./calc";

/**
 * Payroll: owners, admins and managers work out the month's salaries from attendance and leave.
 * - Owners and admins: every employee, the rules, and finalizing (which locks the month).
 * - Managers: the employees of their branches; they set pay, check the lines and send them to the owner.
 * Salaries are only shown here and on the People page to owners and admins.
 */

export type PayrollRules = PayRules & { weekendDays: string[] };
const DEFAULT_RULES: PayrollRules = { dayBasis: "FIXED_30", deductAbsences: true, deductUnpaidLeave: true, latesPerDay: 3, weekendDays: ["SUNDAY"] };
const WEEKDAY = z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]);

export const monthInput = z.object({ month: z.string().regex(MONTH, "Use a month like 2026-12") });

export async function payrollRules(companyId: string): Promise<PayrollRules> {
  const row = await db.payrollSettings.findUnique({ where: { companyId } });
  return row ? { dayBasis: row.dayBasis, deductAbsences: row.deductAbsences, deductUnpaidLeave: row.deductUnpaidLeave, latesPerDay: row.latesPerDay, weekendDays: row.weekendDays } : DEFAULT_RULES;
}

export const rulesInput = z.object({
  dayBasis: z.enum(["FIXED_30", "CALENDAR_DAYS", "WORKING_DAYS"]),
  deductAbsences: z.boolean(),
  deductUnpaidLeave: z.boolean(),
  latesPerDay: z.number().int().min(0).max(31),
  weekendDays: z.array(WEEKDAY).max(6),
});
export async function updateRules(s: Session, input: z.infer<typeof rulesInput>) {
  if (!hasRole(s, "ADMIN")) throw new ApiError(403, "Only an owner or admin can change the payroll rules");
  const data = { ...input, weekendDays: [...new Set(input.weekendDays)] };
  await db.payrollSettings.upsert({ where: { companyId: s.companyId }, create: { companyId: s.companyId, ...data }, update: data });
  await audit(s, "payroll.rules", s.companyId, data);
  return { ok: true };
}

/** Employees this person may pay: active ones, in their branches for managers. */
async function payableEmployees(s: Session, scope: string[] | null) {
  return db.employee.findMany({
    where: { companyId: s.companyId, status: "ACTIVE", ...(scope ? { locationId: { in: scope } } : {}) },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      jobTitle: true,
      hireDate: true,
      monthlySalary: true,
      locationId: true,
      location: { select: { name: true } },
      payItems: { orderBy: { createdAt: "asc" }, select: { id: true, label: true, amount: true } },
      workSchedule: { select: { days: { select: { weekday: true, isWorkingDay: true } } } },
    },
  });
}

/** Lines of a run this person may see. */
const lineScope = (scope: string[] | null) => (scope ? { locationId: { in: scope } } : {});

/** Everything the payroll page shows for one month. */
export async function payrollPage(s: Session, month: string) {
  const scope = await scopeLocationIds(s);
  const [company, rules, employees, run, months] = await Promise.all([
    db.company.findUniqueOrThrow({ where: { id: s.companyId }, select: { currency: true, timezone: true } }),
    payrollRules(s.companyId),
    payableEmployees(s, scope),
    db.payrollRun.findUnique({
      where: { companyId_month: { companyId: s.companyId, month } },
      select: {
        id: true,
        status: true,
        calculatedAt: true,
        finalizedAt: true,
        lines: {
          where: lineScope(scope),
          orderBy: { employee: { firstName: "asc" } },
          include: { employee: { select: { firstName: true, lastName: true, jobTitle: true, location: { select: { name: true } } } } },
        },
      },
    }),
    db.payrollRun.findMany({ where: { companyId: s.companyId }, orderBy: { month: "desc" }, take: 24, select: { month: true, status: true } }),
  ]);
  const lines = (run?.lines ?? []).map((l) => ({
    id: l.id,
    employeeId: l.employeeId,
    name: `${l.employee.firstName} ${l.employee.lastName}`.trim(),
    jobTitle: l.employee.jobTitle,
    branch: l.employee.location?.name ?? "No branch",
    baseSalary: l.baseSalary,
    dayRate: l.dayRate,
    workingDays: l.workingDays,
    presentDays: l.presentDays,
    paidLeaveDays: l.paidLeaveDays,
    unpaidLeaveDays: l.unpaidLeaveDays,
    absentDays: l.absentDays,
    lateCount: l.lateCount,
    absenceDeduction: l.absenceDeduction,
    unpaidLeaveDeduction: l.unpaidLeaveDeduction,
    lateDeduction: l.lateDeduction,
    allowances: l.allowances,
    deductions: l.deductions,
    adjustment: l.adjustment,
    note: l.note,
    net: l.net,
    items: (Array.isArray(l.items) ? l.items : []) as PayItemValue[],
    submitted: !!l.submittedAt,
  }));
  return {
    month,
    monthName: monthName(month),
    currency: company.currency,
    rules,
    canFinalize: hasRole(s, "ADMIN"),
    canEditRules: hasRole(s, "ADMIN"),
    run: run ? { status: run.status, calculatedAt: run.calculatedAt.toISOString(), finalizedAt: run.finalizedAt?.toISOString() ?? null } : null,
    months,
    lines,
    totals: {
      employees: lines.length,
      gross: lines.reduce((t, l) => t + l.baseSalary + l.allowances, 0),
      deductions: lines.reduce((t, l) => t + l.absenceDeduction + l.unpaidLeaveDeduction + l.lateDeduction + l.deductions, 0),
      net: lines.reduce((t, l) => t + l.net, 0),
      submitted: lines.filter((l) => l.submitted).length,
    },
    people: employees.map((e) => ({
      id: e.id,
      name: `${e.firstName} ${e.lastName}`.trim(),
      jobTitle: e.jobTitle,
      branch: e.location?.name ?? "No branch",
      salary: e.monthlySalary,
      items: e.payItems,
    })),
  };
}

/** Works out (again) the lines of a month. A finalized month stays as it is. Adjustments set by hand are kept. */
export async function calculatePayroll(s: Session, month: string) {
  const scope = await scopeLocationIds(s);
  const existing = await db.payrollRun.findUnique({ where: { companyId_month: { companyId: s.companyId, month } }, select: { id: true, status: true } });
  if (existing?.status === "FINALIZED") throw new ApiError(409, "This month is finalized. Reopen it to work it out again.");

  const [company, rules, employees] = await Promise.all([
    db.company.findUniqueOrThrow({ where: { id: s.companyId }, select: { timezone: true, defaultWorkSchedule: { select: { days: { select: { weekday: true, isWorkingDay: true } } } } } }),
    payrollRules(s.companyId),
    payableEmployees(s, scope),
  ]);
  const tz = company.timezone || "Asia/Karachi";
  const keys = monthKeys(month);
  const start = zonedDayStart(keys[0], tz);
  const end = zonedDayStart(addDays(keys.at(-1)!, 1), tz);
  const today = dateKeyIn(new Date(), tz);
  if (keys[0] > today) throw new ApiError(400, "This month has not started yet");
  const ids = employees.map((e) => e.id);

  const [attendance, leaves] = await Promise.all([
    db.attendance.findMany({ where: { companyId: s.companyId, employeeId: { in: ids }, clockIn: { gte: start, lt: end } }, select: { employeeId: true, clockIn: true, minutesLate: true } }),
    db.leaveRequest.findMany({ where: { companyId: s.companyId, employeeId: { in: ids }, status: "APPROVED", startDate: { lt: end }, endDate: { gte: start } }, select: { employeeId: true, type: true, startDate: true, endDate: true } }),
  ]);
  const present = new Map<string, Map<string, boolean>>();
  for (const a of attendance) {
    const day = dateKeyIn(a.clockIn, tz);
    const mine = present.get(a.employeeId) ?? new Map<string, boolean>();
    mine.set(day, (mine.get(day) ?? false) || a.minutesLate > 0);
    present.set(a.employeeId, mine);
  }
  // Leave dates are calendar days; they are compared as YYYY-MM-DD in UTC like they were entered.
  const leaveDays = new Map<string, Map<string, "PAID" | "UNPAID">>();
  for (const l of leaves) {
    const mine = leaveDays.get(l.employeeId) ?? new Map<string, "PAID" | "UNPAID">();
    const from = l.startDate.toISOString().slice(0, 10);
    const to = l.endDate.toISOString().slice(0, 10);
    for (const k of keys) if (k >= from && k <= to) mine.set(k, l.type.toUpperCase() === "UNPAID" ? "UNPAID" : "PAID");
    leaveDays.set(l.employeeId, mine);
  }
  const weekend = new Set(rules.weekendDays);
  const companyDays = company.defaultWorkSchedule?.days ?? [];

  const old = existing ? await db.payrollLine.findMany({ where: { runId: existing.id, employeeId: { in: ids } }, select: { employeeId: true, adjustment: true, note: true, submittedAt: true, submittedById: true } }) : [];
  const kept = new Map(old.map((l) => [l.employeeId, l]));

  const rows = employees.map((e) => {
    const schedule = e.workSchedule?.days.length ? e.workSchedule.days : companyDays;
    const working = (key: string) => {
      const wd = weekdayOf(key);
      const set = schedule.find((d) => d.weekday === wd);
      return set ? set.isWorkingDay : !weekend.has(wd);
    };
    const hired = dateKeyIn(e.hireDate, tz);
    const came = present.get(e.id);
    const off = leaveDays.get(e.id);
    const days: PayDay[] = keys.map((k) => ({
      working: working(k),
      beforeJoining: k < hired,
      future: k > today,
      present: came?.has(k) ?? false,
      late: came?.get(k) ?? false,
      leave: off?.get(k) ?? null,
    }));
    const items = e.payItems.map((i) => ({ label: i.label, amount: i.amount }));
    const before = kept.get(e.id);
    const pay = calculatePay({ salary: e.monthlySalary ?? 0, items, days, rules, adjustment: before?.adjustment ?? 0 });
    return { employeeId: e.id, locationId: e.locationId, ...pay, note: before?.note ?? "", items, submittedAt: before?.submittedAt ?? null, submittedById: before?.submittedById ?? null };
  });

  await db.$transaction(async (tx) => {
    const run = await tx.payrollRun.upsert({
      where: { companyId_month: { companyId: s.companyId, month } },
      create: { companyId: s.companyId, month },
      update: { calculatedAt: new Date() },
      select: { id: true, status: true },
    });
    if (run.status === "FINALIZED") throw new ApiError(409, "This month was finalized meanwhile");
    // Lines of people who left (in this person's branches) go; everyone else is written again.
    await tx.payrollLine.deleteMany({ where: { runId: run.id, ...lineScope(scope), employeeId: { notIn: ids } } });
    await tx.payrollLine.deleteMany({ where: { runId: run.id, employeeId: { in: ids } } });
    if (rows.length) await tx.payrollLine.createMany({ data: rows.map((r) => ({ ...r, runId: run.id })) });
  });
  await audit(s, "payroll.calculate", month, { month, employees: rows.length, net: rows.reduce((t, r) => t + r.net, 0) });
  return { ok: true, employees: rows.length };
}

/** The run of a month, open for changes. */
async function openRun(s: Session, month: string) {
  const run = await db.payrollRun.findUnique({ where: { companyId_month: { companyId: s.companyId, month } }, select: { id: true, status: true } });
  if (!run) throw new ApiError(404, "Work out this month's payroll first");
  if (run.status === "FINALIZED") throw new ApiError(409, "This month is finalized");
  return run;
}

export const lineInput = z.object({ adjustment: z.number().int().min(-10_000_000).max(10_000_000), note: z.string().trim().max(300).default("") });
/** A bonus or deduction set by hand for one line, with a short note. */
export async function updateLine(s: Session, lineId: string, input: z.infer<typeof lineInput>) {
  const scope = await scopeLocationIds(s);
  const line = await db.payrollLine.findFirst({ where: { id: lineId, run: { companyId: s.companyId }, ...lineScope(scope) }, select: { id: true, baseSalary: true, absenceDeduction: true, unpaidLeaveDeduction: true, lateDeduction: true, allowances: true, deductions: true, run: { select: { status: true, month: true } } } });
  if (!line) throw new ApiError(404, "Not found");
  if (line.run.status === "FINALIZED") throw new ApiError(409, "This month is finalized");
  const net = Math.max(0, line.baseSalary - line.absenceDeduction - line.unpaidLeaveDeduction - line.lateDeduction + line.allowances - line.deductions + input.adjustment);
  await db.payrollLine.update({ where: { id: lineId }, data: { adjustment: input.adjustment, note: input.note, net } });
  await audit(s, "payroll.adjust", lineId, { month: line.run.month, adjustment: input.adjustment });
  return { ok: true, net };
}

/** A manager sends their branches' lines to the owner for approval. */
export async function submitPayroll(s: Session, month: string) {
  const scope = await scopeLocationIds(s);
  const run = await openRun(s, month);
  const { count } = await db.payrollLine.updateMany({ where: { runId: run.id, ...lineScope(scope) }, data: { submittedAt: new Date(), submittedById: s.userId } });
  if (!count) throw new ApiError(400, "There are no lines to send");
  const total = await db.payrollLine.aggregate({ where: { runId: run.id, ...lineScope(scope) }, _sum: { net: true } });
  await audit(s, "payroll.submit", run.id, { month, employees: count, net: total._sum.net ?? 0 });
  return { ok: true, count };
}

/** Owners and admins lock the month, or open it again. */
export async function finalizePayroll(s: Session, month: string, reopen = false) {
  if (!hasRole(s, "ADMIN")) throw new ApiError(403, "Only an owner or admin can finalize payroll");
  const run = await db.payrollRun.findUnique({ where: { companyId_month: { companyId: s.companyId, month } }, select: { id: true, status: true, _count: { select: { lines: true } } } });
  if (!run) throw new ApiError(404, "Work out this month's payroll first");
  if (!reopen && !run._count.lines) throw new ApiError(400, "There are no lines to finalize");
  await db.payrollRun.update({ where: { id: run.id }, data: reopen ? { status: "DRAFT", finalizedAt: null, finalizedById: null } : { status: "FINALIZED", finalizedAt: new Date(), finalizedById: s.userId } });
  await audit(s, reopen ? "payroll.reopen" : "payroll.finalize", run.id, { month });
  return { ok: true };
}

export const payInput = z.object({
  monthlySalary: z.number().int().min(0).max(100_000_000).nullable(),
  items: z.array(z.object({ label: z.string().trim().min(1).max(60), amount: z.number().int().min(-10_000_000).max(10_000_000).refine((n) => n !== 0, "Use a positive or negative amount") })).max(20),
});
/** Salary, allowances and deductions of one employee. Managers: only in their branches. */
export async function setPay(s: Session, employeeId: string, input: z.infer<typeof payInput>) {
  const scope = await scopeLocationIds(s);
  const e = await db.employee.findFirst({ where: { id: employeeId, companyId: s.companyId, ...(scope ? { locationId: { in: scope } } : {}) }, select: { id: true, monthlySalary: true } });
  if (!e) throw new ApiError(404, "Not found");
  await db.$transaction([
    db.employee.update({ where: { id: e.id }, data: { monthlySalary: input.monthlySalary } }),
    db.payItem.deleteMany({ where: { employeeId: e.id } }),
    db.payItem.createMany({ data: input.items.map((i) => ({ companyId: s.companyId, employeeId: e.id, label: i.label, amount: i.amount })) }),
  ]);
  await audit(s, "payroll.pay", e.id, { before: e.monthlySalary, after: input.monthlySalary, items: input.items.length });
  return { ok: true };
}

/** The month as a CSV file, with the lines this person may see. */
export async function payrollCsv(s: Session, month: string): Promise<Response> {
  const page = await payrollPage(s, month);
  if (!page.run) throw new ApiError(404, "Work out this month's payroll first");
  const head = ["Employee", "Job title", "Branch", `Base salary (${page.currency})`, "Day rate", "Working days", "Present days", "Paid leave", "Unpaid leave", "Absent days", "Late arrivals", "Absence deduction", "Unpaid leave deduction", "Late deduction", "Allowances", "Deductions", "Adjustment", `Net pay (${page.currency})`, "Note", "Status"];
  const rows = page.lines.map((l) => [l.name, l.jobTitle ?? "", l.branch, l.baseSalary, l.dayRate, l.workingDays, l.presentDays, l.paidLeaveDays, l.unpaidLeaveDays, l.absentDays, l.lateCount, l.absenceDeduction, l.unpaidLeaveDeduction, l.lateDeduction, l.allowances, l.deductions, l.adjustment, l.net, l.note, page.run!.status === "FINALIZED" ? "Finalized" : l.submitted ? "Sent for approval" : "Draft"]);
  const t = page.totals;
  rows.push(["Total", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", t.net, "", ""]);
  // A BOM so Excel reads names in Urdu and other scripts correctly.
  const body = "\uFEFF" + [head, ...rows].map((r) => r.map((c) => csvCell(c)).join(",")).join("\r\n");
  await audit(s, "payroll.export", month, { month, employees: page.lines.length });
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="opsora-payroll-${month}.csv"`,
      "cache-control": "no-store",
    },
  });
}

async function audit(s: Session, action: string, entityId: string, after: Record<string, unknown>) {
  await db.auditLog.create({ data: { companyId: s.companyId, userId: s.userId, action, entity: "Payroll", entityId, after: after as object } }).catch(() => undefined);
}

/* ---------------- notifications ---------------- */



/** For the bell: owners and admins hear about lines sent to them and the month-end payroll; managers about their team's. */
export async function payrollNotifications(s: Session) {
  const out: { id: string; level: "high" | "medium" | "info"; title: string; detail: string; href: string; createdAt: string }[] = [];
  const company = await db.company.findUniqueOrThrow({ where: { id: s.companyId }, select: { timezone: true } });
  const today = dateKeyIn(new Date(), company.timezone || "Asia/Karachi");
  const due = dueMonth(today);

  if (hasRole(s, "ADMIN")) {
    const sent = await db.auditLog.findMany({
      where: { companyId: s.companyId, action: "payroll.submit", createdAt: { gte: new Date(Date.now() - 14 * 86_400_000) } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, entityId: true, after: true, createdAt: true, user: { select: { name: true, email: true } } },
    });
    const open = new Set((await db.payrollRun.findMany({ where: { id: { in: sent.map((a) => a.entityId) }, status: "DRAFT" }, select: { id: true } })).map((r) => r.id));
    for (const a of sent.filter((x) => open.has(x.entityId))) {
      const info = (a.after ?? {}) as { month?: string; employees?: number };
      out.push({
        id: `payroll-sent-${a.id}`,
        level: "high",
        title: `${info.month ? monthName(info.month) : "Payroll"} sent for your approval`,
        detail: `${a.user?.name || a.user?.email || "A manager"} checked ${info.employees ?? "the"} salar${info.employees === 1 ? "y" : "ies"}. Review and finalize.`,
        href: `/payroll?month=${info.month ?? ""}`,
        createdAt: a.createdAt.toISOString(),
      });
    }
  }
  if (due) {
    const run = await db.payrollRun.findUnique({ where: { companyId_month: { companyId: s.companyId, month: due } }, select: { status: true, calculatedAt: true } });
    if (run?.status !== "FINALIZED") {
      const since = zonedDayStart(due === today.slice(0, 7) ? `${due}-${String(monthKeys(due).length - 2).padStart(2, "0")}` : `${today.slice(0, 7)}-01`, company.timezone || "Asia/Karachi");
      out.push(
        hasRole(s, "ADMIN")
          ? { id: `payroll-due-${due}`, level: "medium", title: `${monthName(due)} salaries are due`, detail: run ? "The payroll is worked out: check it and finalize." : "Work out the payroll from attendance, check it and finalize.", href: `/payroll?month=${due}`, createdAt: since.toISOString() }
          : { id: `payroll-due-${due}`, level: "info", title: `Prepare ${monthName(due)} payroll`, detail: "Work out your team's salaries and send them to the owner.", href: `/payroll?month=${due}`, createdAt: since.toISOString() },
      );
    }
  }
  return out;
}
