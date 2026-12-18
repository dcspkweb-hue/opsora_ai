
import "server-only";

import { db } from "@/server/db";
import type { Session } from "@/server/auth/session";
import type { DashboardData, TrendPoint } from "./types";

function dateKey(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function zonedMidnight(key: string, timezone: string) {
  const [year, month, day] = key.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day);

  let result = target;

  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(result));

    const get = (type: string) =>
      Number(parts.find((part) => part.type === type)?.value ?? 0);

    const represented = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour"),
      get("minute"),
      get("second"),
    );

    result += target - represented;
  }

  return new Date(result);
}

function dayRange(key: string, timezone: string) {
  const start = zonedMidnight(key, timezone);

  const [year, month, day] = key.split("-").map(Number);
  const nextDate = new Date(Date.UTC(year, month - 1, day + 1));
  const nextKey = [
    nextDate.getUTCFullYear(),
    String(nextDate.getUTCMonth() + 1).padStart(2, "0"),
    String(nextDate.getUTCDate()).padStart(2, "0"),
  ].join("-");

  return {
    start,
    end: zonedMidnight(nextKey, timezone),
  };
}

function timeLabel(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function percentage(value: number, total: number) {
  return total > 0 ? Math.round((value / total) * 1000) / 10 : 0;
}

export async function getDashboard(
  session: Session,
): Promise<DashboardData> {
  const company = await db.company.findUnique({
    where: { id: session.companyId },
    select: {
      id: true,
      name: true,
      timezone: true,
    },
  });

  if (!company) {
    throw new Error("Active company was not found.");
  }

  const timezone = company.timezone || "Asia/Karachi";

  // Only managers have branch restrictions.
  // OWNER and ADMIN can see all branches in their active company.
  let allowedLocationIds: string[] | null = null;

  if (session.role === "MANAGER") {
    const scopes = await db.managerScope.findMany({
      where: {
        userId: session.userId,
        location: {
          companyId: session.companyId,
        },
      },
      select: {
        locationId: true,
      },
    });

    allowedLocationIds = scopes.map((scope) => scope.locationId);
  }

  const employeeWhere = {
    companyId: session.companyId,
    ...(allowedLocationIds !== null
      ? { locationId: { in: allowedLocationIds } }
      : {}),
  };

  const locationWhere = {
    companyId: session.companyId,
    ...(allowedLocationIds !== null
      ? { id: { in: allowedLocationIds } }
      : {}),
  };

  // A manager with no assigned branches must receive no branch data.
  const [activeEmployees, locations] = await Promise.all([
    db.employee.count({
      where: {
        ...employeeWhere,
        status: "ACTIVE",
      },
    }),
    db.location.findMany({
      where: locationWhere,
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            employees: {
              where: {
                companyId: session.companyId,
                status: "ACTIVE",
              },
            },
          },
        },
      },
      orderBy: {
        name: "asc",
      },
    }),
  ]);

  const now = new Date();
  const todayKey = dateKey(now, timezone);
  const today = dayRange(todayKey, timezone);

  // The last seven local calendar days, today included.
  const dayKeys: string[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date(
      Date.UTC(
        Number(todayKey.slice(0, 4)),
        Number(todayKey.slice(5, 7)) - 1,
        Number(todayKey.slice(8, 10)) - offset,
      ),
    );
    dayKeys.push(
      [
        date.getUTCFullYear(),
        String(date.getUTCMonth() + 1).padStart(2, "0"),
        String(date.getUTCDate()).padStart(2, "0"),
      ].join("-"),
    );
  }
  const weekStart = dayRange(dayKeys[0], timezone).start;

  // Open records older than a day are missed clock-outs, not people at work.
  const clockedInSince = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const shiftScope = {
    companyId: session.companyId,
    status: { not: "CANCELLED" as const },
    ...(allowedLocationIds !== null
      ? { locationId: { in: allowedLocationIds } }
      : {}),
  };

  const [
    clockedInNow,
    todayAttendance,
    todayClockIns,
    lateToday,
    weekAttendance,
    weekShifts,
    openShifts,
    enrollments,
  ] = await Promise.all([
    db.attendance.groupBy({
      by: ["employeeId"],
      where: {
        companyId: session.companyId,
        clockOut: null,
        clockIn: { gte: clockedInSince },
        employee: employeeWhere,
      },
    }),

    // The latest clock-ins, for the activity feed only.
    db.attendance.findMany({
      where: {
        companyId: session.companyId,
        clockIn: { gte: today.start, lt: today.end },
        employee: employeeWhere,
      },
      select: {
        id: true,
        clockIn: true,
        minutesLate: true,
        source: true,
        employee: {
          select: {
            firstName: true,
            lastName: true,
            location: { select: { name: true } },
          },
        },
      },
      orderBy: { clockIn: "desc" },
      take: 10,
    }),

    db.attendance.count({
      where: {
        companyId: session.companyId,
        clockIn: { gte: today.start, lt: today.end },
        employee: employeeWhere,
      },
    }),

    db.attendance.groupBy({
      by: ["employeeId"],
      where: {
        companyId: session.companyId,
        clockIn: { gte: today.start, lt: today.end },
        minutesLate: { gt: 0 },
        employee: employeeWhere,
      },
    }),

    // Seven days of clock-ins and shifts, bucketed by local day below.
    db.attendance.findMany({
      where: {
        companyId: session.companyId,
        clockIn: { gte: weekStart, lt: today.end },
        employee: employeeWhere,
      },
      select: { employeeId: true, clockIn: true },
    }),

    db.shift.findMany({
      where: {
        ...shiftScope,
        startsAt: { gte: weekStart, lt: today.end },
        employeeId: { not: null },
      },
      select: { employeeId: true, startsAt: true },
    }),

    db.shift.count({
      where: {
        ...shiftScope,
        startsAt: { gte: now, lt: today.end },
        employeeId: null,
      },
    }),

    db.enrollment.findMany({
      where: {
        companyId: session.companyId,
        employee: employeeWhere,
      },
      select: { status: true },
    }),
  ]);

  const presentByDay = new Map<string, Set<string>>(dayKeys.map((key) => [key, new Set()]));
  for (const record of weekAttendance) {
    presentByDay.get(dateKey(record.clockIn, timezone))?.add(record.employeeId);
  }

  const scheduledByDay = new Map<string, Set<string>>(dayKeys.map((key) => [key, new Set()]));
  for (const shift of weekShifts) {
    if (shift.employeeId) scheduledByDay.get(dateKey(shift.startsAt, timezone))?.add(shift.employeeId);
  }

  const currentlyWorking = clockedInNow.length;
  const lateArrivals = lateToday.length;
  const presentToday = presentByDay.get(todayKey)?.size ?? 0;
  const scheduledToday = scheduledByDay.get(todayKey) ?? new Set<string>();
  const scheduledPresentToday = [...scheduledToday].filter((id) => presentByDay.get(todayKey)?.has(id)).length;

  const completedEnrollments = enrollments.filter(
    (item) => item.status === "COMPLETED",
  ).length;

  const trainingCompletion = percentage(
    completedEnrollments,
    enrollments.length,
  );

  // Everyone counts: attendance never depends on having a shift.
  const attendanceRate = percentage(presentToday, activeEmployees);

  const trend: TrendPoint[] = dayKeys.map((key) => ({
    label: new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
    }).format(dayRange(key, timezone).start),
    scheduled: scheduledByDay.get(key)?.size ?? 0,
    attended: presentByDay.get(key)?.size ?? 0,
  }));

  // Coverage: of the people rostered that day, how many came in. On days
  // with no roster, how many of the active team came in.
  const coverage = dayKeys.map((key, index) => {
    const scheduled = scheduledByDay.get(key) ?? new Set<string>();
    const present = presentByDay.get(key) ?? new Set<string>();
    const value = scheduled.size > 0
      ? percentage([...scheduled].filter((id) => present.has(id)).length, scheduled.size)
      : percentage(present.size, activeEmployees);
    return { label: trend[index].label, value };
  });

  const branchShare = locations.map((location) => ({
    name: location.name,
    value: location._count.employees,
  }));

  const activity = todayAttendance.map((record) => ({
    time: timeLabel(record.clockIn, timezone),
    employee: `${record.employee.firstName} ${record.employee.lastName}`.trim(),
    branch: record.employee.location?.name ?? "Not assigned",
    action: `Clocked in${record.source === "biometric" ? " (biometric)" : ""}${
      record.minutesLate > 0 ? ` · ${record.minutesLate} minutes late` : ""
    }`,
    status: record.minutesLate > 0 ? "late" as const : "on-time" as const,
  }));

  const alerts: DashboardData["alerts"] = [];

  if (lateArrivals > 0) {
    alerts.push({
      level: "medium",
      title: `${lateArrivals} late arrivals today`,
      detail: "Employees clocked in after their start time and grace period.",
      href: "/attendance",
    });
  }

  if (openShifts > 0) {
    alerts.push({
      level: "high",
      title: `${openShifts} unassigned shifts`,
      detail: "Upcoming shifts have no assigned employee.",
      href: "/shifts",
    });
  }

  if (enrollments.length > 0 && trainingCompletion < 70) {
    alerts.push({
      level: "info",
      title: "Training completion needs attention",
      detail: `${trainingCompletion}% of recorded enrolments are completed.`,
      href: "/academy",
    });
  }

  const brief = [
    `${activeEmployees} active employees across ${locations.length} visible branches.`,
    `${currentlyWorking} employees are clocked in right now; ${presentToday} have clocked in today.`,
    `${openShifts} upcoming shifts are currently unassigned.`,
  ];

  return {
    company: company.name,

    headline: {
      label: "Clocked in now",
      value: currentlyWorking,
      sub: `of ${activeEmployees} active employees · ${locations.length} branches`,
    },

    kpis: [
      {
        label: "Attendance today",
        value: attendanceRate,
        suffix: "%",
        hint: `${presentToday} of ${activeEmployees} active employees · ${scheduledPresentToday} of ${scheduledToday.size} rostered in · ${todayClockIns} clock-ins`,
      },
      {
        label: "Late arrivals",
        value: lateArrivals,
        hint: "Employees late today",
      },
      {
        label: "Open shifts",
        value: openShifts,
        hint: "Upcoming today",
      },
      {
        label: "Training complete",
        value: trainingCompletion,
        suffix: "%",
        hint: `${completedEnrollments} of ${enrollments.length} enrolments`,
      },
    ],

    trend,

    coverage,

    branchShare,

    alerts,
    activity,
    brief,
  };
}
