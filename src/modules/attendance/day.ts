import "server-only";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/server/db";
import { dateKeyIn, isDateKey, netWorkedMinutes, totalBreakMinutes, weekKeys, zonedDayRange, zonedDayStart, addDays } from "./calendar";

export const attendanceDayFilters = z.object({
  date: z.string().refine(isDateKey, "Use a date like 2026-12-18.").optional(),
  employeeId: z.string().min(1).max(64).optional(),
  source: z.enum(["web", "mobile", "biometric", "kiosk"]).optional(),
});

export type AttendanceDayFilters = z.infer<typeof attendanceDayFilters>;

/** Most records one day can show; counts and totals always cover the whole day. */
const DAY_LIMIT = 1000;

export type AttendanceDayRecord = {
  id: string;
  employeeId: string;
  employeeName: string;
  branch: string;
  clockIn: string;
  clockOut: string | null;
  workedMinutes: number;
  breakMinutes: number;
  breaks: Array<{
    id: string;
    startedAt: string;
    endedAt: string | null;
    durationMinutes: number | null;
    source: string;
    notes: string | null;
  }>;
  minutesLate: number;
  source: string;
  shift: { startsAt: string; endsAt: string } | null;
  /** open: still clocked in today · missing-clock-out: open on a past day */
  state: "open" | "closed" | "missing-clock-out";
  exceptionCount: number;
};

export type AttendanceDayData = {
  date: string;
  today: string;
  timezone: string;
  week: { date: string; present: number; late: number }[];
  stats: {
    present: number;
    clockedIn: number;
    missingClockOut: number;
    late: number;
    workedMinutes: number;
    clockIns: number;
    biometric: number;
    rostered: number;
    notClockedIn: number;
  };
  records: AttendanceDayRecord[];
  truncated: boolean;
  notClockedIn: { employeeId: string; name: string; branch: string; shiftStart: string }[];
};

async function managerLocations(companyId: string, userId: string, role: Role) {
  if (role !== "MANAGER") return null;
  const scopes = await db.managerScope.findMany({
    where: { userId, location: { companyId } },
    select: { locationId: true },
  });
  return scopes.map((scope) => scope.locationId);
}

/**
 * One local day of attendance, with exact counts for that day and a
 * Monday-to-Sunday overview for the day tabs. Scoped like every attendance
 * view: employees see themselves, managers their branches, admins and
 * owners everyone. Punches with no branch or shift are always included.
 */
export async function getAttendanceDay(
  companyId: string,
  userId: string,
  role: Role,
  employeeId: string | null,
  filters: AttendanceDayFilters,
): Promise<AttendanceDayData> {
  const company = await db.company.findUnique({ where: { id: companyId }, select: { timezone: true } });
  const timezone = company?.timezone || "Asia/Karachi";
  const now = new Date();
  const today = dateKeyIn(now, timezone);
  const date = filters.date ?? today;
  const day = zonedDayRange(date, timezone);
  const week = weekKeys(date);
  const weekStart = zonedDayStart(week[0], timezone);
  const weekEnd = zonedDayStart(addDays(week[6], 1), timezone);

  const allowedLocationIds = await managerLocations(companyId, userId, role);
  const employeeScope = {
    ...(allowedLocationIds !== null ? { employee: { locationId: { in: allowedLocationIds } } } : {}),
  };
  const who =
    role === "EMPLOYEE"
      ? { employeeId: employeeId ?? "__no_employee__" }
      : filters.employeeId
        ? { employeeId: filters.employeeId }
        : {};
  const base = { companyId, ...who, ...employeeScope, ...(filters.source ? { source: filters.source } : {}) };
  const dayWhere = { ...base, clockIn: { gte: day.start, lt: day.end } };

  const [records, clockIns, weekRows, shifts, cameIn] = await Promise.all([
    db.attendance.findMany({
      where: dayWhere,
      include: {
        employee: { select: { id: true, firstName: true, lastName: true, location: { select: { name: true } } } },
        shift: { select: { startsAt: true, endsAt: true } },
        breaks: {
          orderBy: { startedAt: "asc" },
          select: {
            id: true,
            startedAt: true,
            endedAt: true,
            durationMinutes: true,
            source: true,
            notes: true,
          },
        },
        _count: { select: { exceptions: true } },
      },
      orderBy: { clockIn: "desc" },
      take: DAY_LIMIT,
    }),
    db.attendance.count({ where: dayWhere }),
    db.attendance.findMany({
      where: { ...base, clockIn: { gte: weekStart, lt: weekEnd } },
      select: { employeeId: true, clockIn: true, minutesLate: true },
    }),
    // Who was rostered today and has already started their shift.
    role === "EMPLOYEE" && !employeeId
      ? []
      : db.shift.findMany({
          where: {
            companyId,
            status: { not: "CANCELLED" },
            startsAt: { gte: day.start, lt: day.end < now ? day.end : now },
            employeeId: role === "EMPLOYEE" ? employeeId : filters.employeeId ?? { not: null },
            ...(allowedLocationIds !== null ? { locationId: { in: allowedLocationIds } } : {}),
          },
          select: {
            employeeId: true,
            startsAt: true,
            employee: { select: { firstName: true, lastName: true, location: { select: { name: true } } } },
            location: { select: { name: true } },
          },
          orderBy: { startsAt: "asc" },
        }),
    // Anyone who clocked in today by any source (the source filter must not
    // make a web clock-in look like a no-show).
    db.attendance.groupBy({
      by: ["employeeId"],
      where: { companyId, ...who, ...employeeScope, clockIn: { gte: day.start, lt: day.end } },
    }),
  ]);
  const cameInIds = new Set(cameIn.map((row) => row.employeeId));

  // Week overview: distinct people present / late per local day.
  const present = new Map(week.map((key) => [key, new Set<string>()]));
  const late = new Map(week.map((key) => [key, new Set<string>()]));
  for (const row of weekRows) {
    const key = dateKeyIn(row.clockIn, timezone);
    present.get(key)?.add(row.employeeId);
    if (row.minutesLate > 0) late.get(key)?.add(row.employeeId);
  }

  // Exact day totals (from every record of the day, not just the shown ones).
  const dayTotals =
    clockIns > records.length
      ? await db.attendance.findMany({
          where: dayWhere,
          select: {
            employeeId: true,
            clockIn: true,
            clockOut: true,
            minutesLate: true,
            source: true,
            breaks: {
              select: { startedAt: true, endedAt: true, durationMinutes: true },
            },
          },
        })
      : records;

  const isPastDay = date < today;
  let worked = 0;
  let open = 0;
  let biometric = 0;
  const presentToday = new Set<string>();
  const lateToday = new Set<string>();
  for (const row of dayTotals) {
    presentToday.add(row.employeeId);
    if (row.minutesLate > 0) lateToday.add(row.employeeId);
    if (row.source === "biometric") biometric += 1;
    if (!row.clockOut) open += 1;
    // A missed clock-out has no reliable end, so it adds no hours.
    if (row.clockOut || !isPastDay) worked += netWorkedMinutes(row.clockIn, row.clockOut, now, row.breaks);
  }

  const rostered = new Map<string, (typeof shifts)[number]>();
  for (const shift of shifts) {
    if (shift.employeeId && !rostered.has(shift.employeeId)) rostered.set(shift.employeeId, shift);
  }
  const notClockedIn = [...rostered.entries()]
    .filter(([id]) => !cameInIds.has(id))
    .map(([id, shift]) => ({
      employeeId: id,
      name: `${shift.employee?.firstName ?? ""} ${shift.employee?.lastName ?? ""}`.trim() || "Employee",
      branch: shift.location?.name ?? shift.employee?.location?.name ?? "Unassigned",
      shiftStart: shift.startsAt.toISOString(),
    }));

  return {
    date,
    today,
    timezone,
    week: week.map((key) => ({ date: key, present: present.get(key)?.size ?? 0, late: late.get(key)?.size ?? 0 })),
    stats: {
      present: presentToday.size,
      clockedIn: isPastDay ? 0 : open,
      missingClockOut: isPastDay ? open : 0,
      late: lateToday.size,
      workedMinutes: worked,
      clockIns,
      biometric,
      rostered: rostered.size,
      notClockedIn: notClockedIn.length,
    },
    records: records.map((record) => {
      const state: AttendanceDayRecord["state"] = record.clockOut ? "closed" : isPastDay ? "missing-clock-out" : "open";
      const breakMins = totalBreakMinutes(record.breaks, record.clockOut ?? now);
      return {
        id: record.id,
        employeeId: record.employee.id,
        employeeName: `${record.employee.firstName} ${record.employee.lastName}`.trim(),
        branch: record.employee.location?.name ?? "Unassigned",
        clockIn: record.clockIn.toISOString(),
        clockOut: record.clockOut?.toISOString() ?? null,
        // A missed clock-out has no reliable end, so it adds no hours.
        workedMinutes: state === "missing-clock-out" ? 0 : netWorkedMinutes(record.clockIn, record.clockOut, now, record.breaks),
        breakMinutes: breakMins,
        breaks: record.breaks.map((b) => ({
          id: b.id,
          startedAt: b.startedAt.toISOString(),
          endedAt: b.endedAt?.toISOString() ?? null,
          durationMinutes: b.durationMinutes,
          source: b.source,
          notes: b.notes,
        })),
        minutesLate: record.minutesLate,
        source: record.source,
        shift: record.shift ? { startsAt: record.shift.startsAt.toISOString(), endsAt: record.shift.endsAt.toISOString() } : null,
        state,
        exceptionCount: record._count.exceptions,
      };
    }),
    truncated: clockIns > records.length,
    notClockedIn,
  };
}
