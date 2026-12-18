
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

  // const tomorrowKey = dateKey(today.end, timezone);
  // const tomorrow = dayRange(tomorrowKey, timezone);

  const [currentlyWorking, todayAttendance, todayScheduled, todayMatchedShifts, lateArrivals, openShifts, enrollments] =
    await Promise.all([
      db.attendance.count({
        where: {
          companyId: session.companyId,
          clockOut: null,
          employee: employeeWhere,
        },
      }),

      db.attendance.findMany({
        where: {
          companyId: session.companyId,
          clockIn: {
            gte: today.start,
            lt: today.end,
          },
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
              location: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
        orderBy: {
          clockIn: "desc",
        },
        take: 50,
      }),

      db.shift.count({
        where: {
          companyId: session.companyId,
          startsAt: {
            gte: today.start,
            lt: today.end,
          },
          status: {
            not: "CANCELLED",
          },
          ...(allowedLocationIds !== null
            ? { locationId: { in: allowedLocationIds } }
            : {}),
        },
      }),

      db.shift.count({
        where: {
          companyId: session.companyId,
          startsAt: {
            gte: today.start,
            lt: today.end,
          },
          status: {
            not: "CANCELLED",
          },
          attendance: {
            some: {
              companyId: session.companyId,
              employee: employeeWhere,
            },
          },
          ...(allowedLocationIds !== null
            ? { locationId: { in: allowedLocationIds } }
            : {}),
        },
      }),

      db.attendance.count({
        where: {
          companyId: session.companyId,
          clockIn: {
            gte: today.start,
            lt: today.end,
          },
          minutesLate: {
            gt: 0,
          },
          employee: employeeWhere,
        },
      }),

      db.shift.count({
        where: {
          companyId: session.companyId,
          startsAt: {
            gte: now,
            lt: today.end,
          },
          status: {
            not: "CANCELLED",
          },
          employeeId: null,
          ...(allowedLocationIds !== null
            ? { locationId: { in: allowedLocationIds } }
            : {}),
        },
      }),

      db.enrollment.findMany({
        where: {
          companyId: session.companyId,
          employee: employeeWhere,
        },
        select: {
          status: true,
        },
      }),
    ]);

  const completedEnrollments = enrollments.filter(
    (item) => item.status === "COMPLETED",
  ).length;

  const trainingCompletion = percentage(
    completedEnrollments,
    enrollments.length,
  );

  // const attendanceRate = percentage(
  //   todayAttendance.length,
  //   todayScheduled,
  // );

  const attendanceRate = percentage(
    todayMatchedShifts,
    todayScheduled,
  );

  // Last seven local calendar days, including today.
  const trend: TrendPoint[] = [];

  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date(
      Date.UTC(
        Number(todayKey.slice(0, 4)),
        Number(todayKey.slice(5, 7)) - 1,
        Number(todayKey.slice(8, 10)) - offset,
      ),
    );

    const key = [
      date.getUTCFullYear(),
      String(date.getUTCMonth() + 1).padStart(2, "0"),
      String(date.getUTCDate()).padStart(2, "0"),
    ].join("-");

    const range = dayRange(key, timezone);

    const [scheduled, attended] = await Promise.all([
      db.shift.count({
        where: {
          companyId: session.companyId,
          startsAt: {
            gte: range.start,
            lt: range.end,
          },
          status: {
            not: "CANCELLED",
          },
          ...(allowedLocationIds !== null
            ? { locationId: { in: allowedLocationIds } }
            : {}),
        },
      }),

      // db.attendance.count({
      //   where: {
      //     companyId: session.companyId,
      //     clockIn: {
      //       gte: range.start,
      //       lt: range.end,
      //     },
      //     employee: employeeWhere,
      //   },
      // }),
      db.shift.count({
        where: {
          companyId: session.companyId,
          startsAt: {
            gte: range.start,
            lt: range.end,
          },
          status: {
            not: "CANCELLED",
          },
          attendance: {
            some: {
              companyId: session.companyId,
              clockIn: {
                gte: range.start,
                lt: range.end,
              },
              employee: employeeWhere,
            },
          },
          ...(allowedLocationIds !== null
            ? { locationId: { in: allowedLocationIds } }
            : {}),
        },
      }),
    ]);

    trend.push({
      label: new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        weekday: "short",
      }).format(range.start),
      scheduled,
      attended,
    });
  }

  const branchShare = locations.map((location) => ({
    name: location.name,
    value: location._count.employees,
  }));

  const activity = todayAttendance.slice(0, 10).map((record) => ({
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
      detail: "Attendance records show late clock-ins today.",
      href: "/shifts",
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
    `${currentlyWorking} employees have an attendance record awaiting clock-out.`,
    `${openShifts} upcoming shifts are currently unassigned.`,
  ];

  return {
    company: company.name,

    headline: {
      label: "Open attendance records",
      value: currentlyWorking,
      sub: `of ${activeEmployees} active employees · ${locations.length} branches`,
    },

    kpis: [
      {
        label: "Attendance today",
        value: attendanceRate,
        suffix: "%",
        // hint: `${todayAttendance.length} clock-ins · ${todayScheduled} scheduled shifts`,
        hint: `${todayMatchedShifts} of ${todayScheduled} scheduled shifts attended · ${todayAttendance.length} clock-ins`,
      },
      {
        label: "Late arrivals",
        value: lateArrivals,
        hint: "Recorded today",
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

    coverage: trend.map((point) => ({
      label: point.label,
      value: percentage(point.attended, point.scheduled),
    })),

    branchShare,

    alerts,
    activity,
    brief,
  };
}
