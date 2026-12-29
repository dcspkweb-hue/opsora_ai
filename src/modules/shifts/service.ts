import "server-only";
import { addDays, dateKeyIn, weekKeys, zonedDayStart } from "@/modules/attendance/calendar";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import {
  checkGeofence,
  geofenceMessage,
  type Position,
} from "@/modules/attendance/geofence";
import type {
  RosterEmployee,
  RosterShift,
  ShiftsBoard,
  ShiftKind,
  LiveClock,
} from "./types";

export const shiftInput = z.object({
  employeeId: z.string().min(1).nullable().optional(),
  locationId: z.string().min(1),
  role: z.string().optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
});


function getDateKey(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

function getTime(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function addCalendarDay(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));

  return [
    next.getUTCFullYear(),
    String(next.getUTCMonth() + 1).padStart(2, "0"),
    String(next.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function getZonedDayStart(dateKey: string, timezone: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const approximate = Date.UTC(year, month - 1, day);

  // Find the first instant belonging to this local calendar date.
  let low = approximate - 36 * 60 * 60 * 1000;
  let high = approximate + 36 * 60 * 60 * 1000;

  while (getDateKey(new Date(low), timezone) >= dateKey) {
    low -= 24 * 60 * 60 * 1000;
  }

  while (getDateKey(new Date(high), timezone) < dateKey) {
    high += 24 * 60 * 60 * 1000;
  }

  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);

    if (getDateKey(new Date(middle), timezone) >= dateKey) {
      high = middle;
    } else {
      low = middle;
    }
  }

  return new Date(high);
}

function getShiftKind(start: string): ShiftKind {
  const hour = Number(start.slice(0, 2));

  if (hour >= 22 || hour < 6) return "night";
  if (hour >= 16) return "evening";
  return "day";
}

export async function getShiftsBoard(
  companyId: string,
  userId: string,
  role: Role,
  employeeId: string | null,
  from: Date,
  to: Date,
): Promise<ShiftsBoard> {
  let allowedLocationIds: string[] | null = null;

  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { timezone: true },
  });

  if (!company) {
    throw new ApiError(404, "Company not found.");
  }

  const timezone = company.timezone || "Asia/Karachi";

  if (role === "MANAGER") {
    const scopes = await db.managerScope.findMany({
      where: {
        userId,
        location: { companyId },
      },
      select: { locationId: true },
    });

    allowedLocationIds = scopes.map((scope) => scope.locationId);
  }

  const locations = await db.location.findMany({
    where: {
      companyId,
      ...(allowedLocationIds !== null
        ? { id: { in: allowedLocationIds } }
        : role === "EMPLOYEE"
          ? { id: "__no_location__" }
          : {}),
    },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  let employees: {
    id: string;
    firstName: string;
    lastName: string;
    jobTitle: string | null;
    locationId: string | null;
    location: { name: string } | null;
  }[] = [];

  if (role !== "EMPLOYEE" || employeeId) {
    employees = await db.employee.findMany({
      where: {
        companyId,
        ...(role === "MANAGER"
          ? { locationId: { in: allowedLocationIds ?? [] } }
          : {}),
        ...(role === "EMPLOYEE"
          ? { id: employeeId ?? "__no_employee__" }
          : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        jobTitle: true,
        locationId: true,
        location: { select: { name: true } },
      },
      orderBy: { firstName: "asc" },
    });
  }
  const records = await db.shift.findMany({
    where: {
      companyId,
      startsAt: { gte: from, lt: to },
      status: { not: "CANCELLED" },
      ...(role === "MANAGER"
        ? { locationId: { in: allowedLocationIds ?? [] } }
        : {}),
      ...(role === "EMPLOYEE"
        ? { employeeId: employeeId ?? "__no_employee__" }
        : {}),
    },
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          jobTitle: true,
        },
      },
      location: {
        select: { id: true, name: true },
      },
    },
    orderBy: { startsAt: "asc" },
  });

  const firstDayKey = getDateKey(from, timezone);

  const dayKeys = Array.from({ length: 7 }, (_, index) => {
    let key = firstDayKey;

    for (let day = 0; day < index; day++) {
      key = addCalendarDay(key);
    }

    return key;
  });

  const days = dayKeys.map((key) => {
    const [year, month, day] = key.split("-").map(Number);
    return new Intl.DateTimeFormat("en-PK", {
      weekday: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month - 1, day)));
  });

  const shifts: RosterShift[] = records.flatMap((record) => {
    const day = dayKeys.indexOf(getDateKey(record.startsAt, timezone));

    if (day < 0) return [];

    const start = getTime(record.startsAt, timezone);
    const end = getTime(record.endsAt, timezone);

    return [{
      id: record.id,
      employeeId: record.employeeId,
      locationId: record.locationId,
      day,
      start,
      end,
      kind: getShiftKind(start),
      branch: record.location.name,
      role: record.role ?? record.employee?.jobTitle ?? "Staff",
    }];
  });

  const rosterEmployees: RosterEmployee[] = employees.map((employee) => {
    const hours = shifts
      .filter((shift) => shift.employeeId === employee.id)
      .reduce((total, shift) => {
        const [startHour, startMinute] = shift.start.split(":").map(Number);
        const [endHour, endMinute] = shift.end.split(":").map(Number);

        let duration =
          endHour * 60 + endMinute - (startHour * 60 + startMinute);

        if (duration < 0) duration += 1440;

        return total + duration / 60;
      }, 0);

    return {
      id: employee.id,
      name: `${employee.firstName} ${employee.lastName}`.trim(),
      role: employee.jobTitle ?? "Staff",
      branch: employee.location?.name ?? "Not assigned",
      // locationId: null,
      locationId: employee.locationId,
      hours: Math.round(hours * 10) / 10,
    };
  });

  // Coverage and overtime come from real clock-ins against this week's shifts.
  const weekAttendance = await db.attendance.findMany({
    where: {
      companyId,
      clockIn: { gte: from, lt: to },
      ...(role === "MANAGER"
        ? { employee: { locationId: { in: allowedLocationIds ?? [] } } }
        : {}),
      ...(role === "EMPLOYEE"
        ? { employeeId: employeeId ?? "__no_employee__" }
        : {}),
    },
    select: { employeeId: true, shiftId: true, clockIn: true, clockOut: true },
  });

  const kpiNow = new Date();
  const shiftById = new Map(records.map((record) => [record.id, record]));
  const attendedShiftIds = new Set(weekAttendance.map((row) => row.shiftId).filter(Boolean));
  const cameInOn = new Set(weekAttendance.map((row) => `${row.employeeId}:${getDateKey(row.clockIn, timezone)}`));
  const startedShifts = records.filter((record) => record.employeeId && record.startsAt <= kpiNow);
  const attendedShifts = startedShifts.filter(
    (record) =>
      attendedShiftIds.has(record.id) ||
      cameInOn.has(`${record.employeeId}:${getDateKey(record.startsAt, timezone)}`),
  ).length;

  // Overtime: time worked beyond the planned length of the shift it was clocked against.
  let overtimeMinutes = 0;
  for (const row of weekAttendance) {
    const shift = row.shiftId ? shiftById.get(row.shiftId) : undefined;
    if (!shift || !row.clockOut) continue;
    const worked = (row.clockOut.getTime() - row.clockIn.getTime()) / 60_000;
    const planned = (shift.endsAt.getTime() - shift.startsAt.getTime()) / 60_000;
    overtimeMinutes += Math.max(0, worked - planned);
  }

  const scheduledHours = shifts.reduce((total, shift) => {
    const [sh, sm] = shift.start.split(":").map(Number);
    const [eh, em] = shift.end.split(":").map(Number);
    let duration = eh * 60 + em - (sh * 60 + sm);
    if (duration < 0) duration += 1440;
    return total + duration / 60;
  }, 0);

  const firstDate = new Date(dayKeys[0] + "T00:00:00Z");
  const lastDate = new Date(dayKeys[6] + "T00:00:00Z");

  const weekLabel = `${new Intl.DateTimeFormat("en-PK", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(firstDate)} – ${new Intl.DateTimeFormat("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(lastDate)}`;

  // Today's attendance using the company's local timezone.
  const todayKey = getDateKey(new Date(), timezone);
  const tomorrowKey = addCalendarDay(todayKey);

  const todayStart = getZonedDayStart(todayKey, timezone);
  const tomorrowStart = getZonedDayStart(tomorrowKey, timezone);

  const attendanceRecords = await db.attendance.findMany({
    where: {
      companyId,
      clockIn: {
        gte: todayStart,
        lt: tomorrowStart,
      },
      ...(role === "MANAGER"
        ? { employee: { locationId: { in: allowedLocationIds ?? [] } } }
        : {}),
      ...(role === "EMPLOYEE"
        ? { employeeId: employeeId ?? "__no_employee__" }
        : {}),
    },
    include: {
      employee: {
        select: {
          firstName: true,
          lastName: true,
          location: {
            select: { name: true },
          },
        },
      },
    },
    orderBy: { clockIn: "desc" },
  });

  const live: LiveClock[] = attendanceRecords.map((record) => ({
    id: record.id,
    name: `${record.employee.firstName} ${record.employee.lastName}`.trim(),
    branch: record.employee.location?.name ?? "Not assigned",
    time: getTime(record.clockIn, timezone),
    method:
      record.source === "biometric"
        ? "Biometric"
        : record.source === "kiosk"
          ? "Kiosk"
          : record.source === "mobile"
            ? "GPS"
            : "Web",
    status: record.minutesLate > 0 ? "late" : "on-time",
    minutesLate: record.minutesLate,
  }));

  const myAttendanceRecord = employeeId
    ? await db.attendance.findFirst({
      where: {
        companyId,
        employeeId,
        status: "OPEN",
      },
      orderBy: { clockIn: "desc" },
      select: {
        id: true,
        clockIn: true,
        source: true,
      },
    })
    : null;

  const myAttendance = myAttendanceRecord
    ? {
      id: myAttendanceRecord.id,
      clockIn: getTime(myAttendanceRecord.clockIn, timezone),
      source: myAttendanceRecord.source,
    }
    : null;

  return {
    weekLabel,
    weekStart: dayKeys[0],
    days,
    branches: locations.map((location) => location.name),
    locations: locations.map((location) => ({
      id: location.id,
      name: location.name,
    })),
    employees: rosterEmployees,
    shifts,
    live,
    myAttendance,
    swaps: [],
    kpis: {
      scheduledHours: Math.round(scheduledHours),
      openShifts: shifts.filter((shift) => !shift.employeeId).length,
      overtimeHours: Math.round(overtimeMinutes / 6) / 10,
      coverage: startedShifts.length > 0 ? Math.round((attendedShifts / startedShifts.length) * 100) : null,
      startedShifts: startedShifts.length,
      attendedShifts,
    },
  };
}


async function getAllowedLocationIds(
  companyId: string,
  userId: string,
  role: Role,
): Promise<string[] | null> {
  if (role !== "MANAGER") return null;

  const scopes = await db.managerScope.findMany({
    where: {
      userId,
      location: { companyId },
    },
    select: { locationId: true },
  });

  return scopes.map((scope) => scope.locationId);
}

export async function listShifts(
  companyId: string,
  userId: string,
  role: Role,
  employeeId: string | null,
  from: Date,
  to: Date,
) {
  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    from >= to
  ) {
    throw new ApiError(400, "Invalid shift date range");
  }

  const allowedLocationIds = await getAllowedLocationIds(
    companyId,
    userId,
    role,
  );

  return db.shift.findMany({
    where: {
      companyId,
      startsAt: { gte: from, lt: to },
      status: { not: "CANCELLED" },
      ...(allowedLocationIds !== null
        ? { locationId: { in: allowedLocationIds } }
        : {}),
      ...(role === "EMPLOYEE"
        ? { employeeId: employeeId ?? "__no_employee__" }
        : {}),
    },
    include: {
      employee: {
        select: { id: true, firstName: true, lastName: true },
      },
      location: {
        select: { id: true, name: true },
      },
    },
    orderBy: { startsAt: "asc" },
  });
}

export async function createShift(
  companyId: string,
  userId: string,
  role: Role,
  input: z.infer<typeof shiftInput>,
) {
  if (role === "EMPLOYEE") {
    throw new ApiError(403, "You are not allowed to create shifts");
  }

  if (input.endsAt <= input.startsAt) {
    throw new ApiError(400, "Shift must end after it starts");
  }

  const location = await db.location.findFirst({
    where: {
      id: input.locationId,
      companyId,
    },
    select: { id: true },
  });

  if (!location) {
    throw new ApiError(400, "Invalid location selected");
  }

  if (role === "MANAGER") {
    const scope = await db.managerScope.findFirst({
      where: {
        userId,
        locationId: input.locationId,
        location: { companyId },
      },
      select: { id: true },
    });

    if (!scope) {
      throw new ApiError(
        403,
        "You do not have permission to manage this location",
      );
    }
  }

  if (input.employeeId) {
    const employee = await db.employee.findFirst({
      where: {
        id: input.employeeId,
        companyId,
        locationId: input.locationId,
      },
      select: { id: true },
    });

    if (!employee) {
      throw new ApiError(
        400,
        "The selected employee does not belong to this company and location",
      );
    }

    const clash = await db.shift.findFirst({
      where: {
        companyId,
        employeeId: input.employeeId,
        status: { not: "CANCELLED" },
        startsAt: { lt: input.endsAt },
        endsAt: { gt: input.startsAt },
      },
      select: { id: true },
    });

    if (clash) {
      throw new ApiError(
        409,
        "This employee already has an overlapping shift",
      );
    }
  }

  return db.shift.create({
    data: {
      companyId,
      locationId: input.locationId,
      employeeId: input.employeeId ?? null,
      role: input.role,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    },
    include: {
      employee: {
        select: { id: true, firstName: true, lastName: true },
      },
      location: {
        select: { id: true, name: true },
      },
    },
  });
}


export const assignShiftInput = z.object({
  employeeId: z.string().min(1),
});

export async function assignShift(
  companyId: string,
  userId: string,
  role: Role,
  shiftId: string,
  employeeId: string,
) {
  if (role === "EMPLOYEE") {
    throw new ApiError(403, "You are not allowed to assign shifts");
  }

  const shift = await db.shift.findFirst({
    where: {
      id: shiftId,
      companyId,
      status: { not: "CANCELLED" },
      employeeId: null,
    },
    select: {
      id: true,
      locationId: true,
      startsAt: true,
      endsAt: true,
    },
  });

  if (!shift) {
    throw new ApiError(
      404,
      "Open shift not found or it has already been assigned",
    );
  }

  if (role === "MANAGER") {
    const scope = await db.managerScope.findFirst({
      where: {
        userId,
        locationId: shift.locationId,
        location: { companyId },
      },
      select: { id: true },
    });

    if (!scope) {
      throw new ApiError(
        403,
        "You do not have permission to manage this location",
      );
    }
  }

  const employee = await db.employee.findFirst({
    where: {
      id: employeeId,
      companyId,
      locationId: shift.locationId,
    },
    select: { id: true },
  });

  if (!employee) {
    throw new ApiError(
      400,
      "The selected employee does not belong to this company and location",
    );
  }

  const clash = await db.shift.findFirst({
    where: {
      companyId,
      employeeId,
      status: { not: "CANCELLED" },
      startsAt: { lt: shift.endsAt },
      endsAt: { gt: shift.startsAt },
    },
    select: { id: true },
  });

  if (clash) {
    throw new ApiError(
      409,
      "This employee already has an overlapping shift",
    );
  }

  const updated = await db.shift.updateMany({
    where: {
      id: shift.id,
      companyId,
      locationId: shift.locationId,
      employeeId: null,
      status: { not: "CANCELLED" },
    },
    data: {
      employeeId,
    },
  });

  if (updated.count === 0) {
    throw new ApiError(
      409,
      "This shift was assigned by someone else. Refresh and try again.",
    );
  }

  return db.shift.findFirst({
    where: {
      id: shift.id,
      companyId,
    },
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
      location: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });
}


function isPrismaUniqueError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

/**
 * Refuses a web clock-in/out made away from the employee's office when that
 * branch has its geofence on. Returns the position to store with the record.
 */
async function assertAtOffice(
  companyId: string,
  employeeId: string,
  position: Position | null,
  action: "in" | "out",
) {
  const employee = await db.employee.findFirst({
    where: { id: employeeId, companyId },
    select: {
      location: {
        select: { name: true, latitude: true, longitude: true, radiusM: true, geofence: true },
      },
    },
  });
  const office = employee?.location ?? null;
  const result = checkGeofence(office, position);
  if (!result.ok && office) {
    throw new ApiError(403, geofenceMessage(result, office, action), result.reason);
  }
  return position;
}

export async function clockInEmployee(
  companyId: string,
  employeeId: string | null,
  position: Position | null = null,
) {
  if (!employeeId) {
    throw new ApiError(
      403,
      "Your account is not linked to an employee profile. Contact your administrator.",
    );
  }

  const at = await assertAtOffice(companyId, employeeId, position, "in");

  const employee = await db.employee.findFirst({
    where: {
      id: employeeId,
      companyId,
    },
    select: {
      id: true,
      workSchedule: {
        include: { days: true },
      },
      attendancePolicy: {
        select: {
          gracePeriodMinutes: true,
        },
      },
      company: {
        select: {
          timezone: true,
          defaultWorkSchedule: {
            include: { days: true },
          },
          defaultAttendancePolicy: {
            select: {
              gracePeriodMinutes: true,
            },
          },
        },
      },
    },
  });

  if (!employee) {
    throw new ApiError(403, "Your employee profile is not available.");
  }

  const now = new Date();

  const timezone = employee.company.timezone || "Asia/Karachi";
  const existing = await db.attendance.findFirst({
    where: {
      companyId,
      employeeId,
      status: "OPEN",
    },
    select: {
      id: true,
      clockIn: true,
      shiftId: true,
      shift: {
        select: { endsAt: true },
      },
    },
  });

  let staleOpen: { id: string; shiftId: string | null } | null = null;

  if (existing) {
    const existingDayKey = dateKeyIn(existing.clockIn, timezone);
    const currentDayKey = dateKeyIn(now, timezone);
    const isOvernightInProgress = Boolean(
      existing.shift?.endsAt && existing.shift.endsAt > now,
    );

    if (existingDayKey < currentDayKey && !isOvernightInProgress) {
      staleOpen = { id: existing.id, shiftId: existing.shiftId };
    } else {
      throw new ApiError(
        409,
        "You are already clocked in. Please clock out first.",
      );
    }
  }

  // Attach the best matching assigned shift (supports early arrivals up to 4h, late arrivals, and overnight shifts).
  const earlyWindowEnd = new Date(now.getTime() + 4 * 60 * 60_000);
  const candidateShifts = await db.shift.findMany({
    where: {
      companyId,
      employeeId,
      status: { not: "CANCELLED" },
      startsAt: { lte: earlyWindowEnd },
      endsAt: { gt: now },
    },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
    },
  });
  const activeShift = selectMatchingShift(candidateShifts, now);

  // Five-minute grace period.

  const schedule =
    employee.workSchedule ?? employee.company.defaultWorkSchedule;

  const policy =
    employee.attendancePolicy ?? employee.company.defaultAttendancePolicy;

  const gracePeriodMinutes = policy?.gracePeriodMinutes ?? 5;

  let scheduledStartMinutes: number | null = null;

  if (activeShift) {
    scheduledStartMinutes =
      Number(getTime(activeShift.startsAt, timezone).slice(0, 2)) * 60 +
      Number(getTime(activeShift.startsAt, timezone).slice(3, 5));
  } else if (schedule) {
    const weekdayNames = [
      "SUNDAY",
      "MONDAY",
      "TUESDAY",
      "WEDNESDAY",
      "THURSDAY",
      "FRIDAY",
      "SATURDAY",
    ];

    const todayKey = getDateKey(now, timezone);
    const weekday = weekdayNames[new Date(`${todayKey}T00:00:00Z`).getUTCDay()];

    const scheduleDay = schedule.days.find(
      (day) => day.weekday === weekday,
    );

    if (scheduleDay?.isWorkingDay && scheduleDay.startTime) {
      const [hours, minutes] = scheduleDay.startTime.split(":").map(Number);
      scheduledStartMinutes = hours * 60 + minutes;
    }
  }

  const currentTime = getTime(now, timezone);
  const currentMinutes =
    Number(currentTime.slice(0, 2)) * 60 +
    Number(currentTime.slice(3, 5));

  const minutesLate =
    scheduledStartMinutes === null
      ? 0
      : Math.max(
        0,
        currentMinutes - scheduledStartMinutes - gracePeriodMinutes,
      );

  try {
    return await db.$transaction(async (tx) => {
      if (staleOpen) {
        const closed = await tx.attendance.updateMany({
          where: {
            id: staleOpen.id,
            companyId,
            employeeId,
            status: "OPEN",
          },
          data: { status: "MISSING_CHECKOUT" },
        });

        if (closed.count !== 1) {
          throw new ApiError(
            409,
            "Your previous attendance session was updated concurrently. Please refresh.",
          );
        }

        await tx.attendanceException.upsert({
          where: {
            companyId_dedupeKey: {
              companyId,
              dedupeKey: `missing-clock-out:${staleOpen.id}`,
            },
          },
          create: {
            companyId,
            employeeId,
            attendanceId: staleOpen.id,
            shiftId: staleOpen.shiftId,
            type: "MISSING_CLOCK_OUT",
            status: "OPEN",
            description: "Employee clocked in on a new workday without clocking out of the previous session.",
            dedupeKey: `missing-clock-out:${staleOpen.id}`,
            occurredAt: now,
          },
          update: {},
        });

        await tx.auditLog.create({
          data: {
            companyId,
            action: "attendance.auto_missing_checkout",
            entity: "Attendance",
            entityId: staleOpen.id,
            before: { status: "OPEN", clockOut: null },
            after: { status: "MISSING_CHECKOUT", clockOut: null },
          },
        });
      }

      return tx.attendance.create({
        data: {
          companyId,
          employeeId,
          shiftId: activeShift?.id ?? null,
          clockIn: now,
          minutesLate,
          source: "web",
          inLat: at?.latitude ?? null,
          inLng: at?.longitude ?? null,
        },
        select: {
          id: true,
          clockIn: true,
          clockOut: true,
          minutesLate: true,
          shiftId: true,
        },
      });
    });
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      throw new ApiError(
        409,
        "You are already clocked in. Please refresh the page.",
      );
    }

    throw error;
  }
}

export async function clockOutEmployee(
  companyId: string,
  employeeId: string | null,
  position: Position | null = null,
) {
  if (!employeeId) {
    throw new ApiError(
      403,
      "Your account is not linked to an employee profile.",
    );
  }

  const at = await assertAtOffice(companyId, employeeId, position, "out");

  const attendance = await db.attendance.findFirst({
    where: {
      companyId,
      employeeId,
      status: "OPEN",
    },
    orderBy: { clockIn: "desc" },
    select: {
      id: true,
      clockIn: true,
      shiftId: true,
      shift: {
        select: {
          endsAt: true,
        },
      },
      employee: {
        select: {
          workSchedule: {
            include: { days: true },
          },
          attendancePolicy: {
            select: {
              earlyDepartureGraceMinutes: true,
            },
          },
          company: {
            select: {
              timezone: true,
              defaultWorkSchedule: {
                include: { days: true },
              },
              defaultAttendancePolicy: {
                select: {
                  earlyDepartureGraceMinutes: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!attendance) {
    throw new ApiError(
      409,
      "You are not currently clocked in.",
    );
  }

  const now = new Date();

  const timezone = attendance.employee.company.timezone || "Asia/Karachi";

  const schedule =
    attendance.employee.workSchedule ??
    attendance.employee.company.defaultWorkSchedule;

  const policy =
    attendance.employee.attendancePolicy ??
    attendance.employee.company.defaultAttendancePolicy;

  const gracePeriodMinutes =
    policy?.earlyDepartureGraceMinutes ?? 0;

  let scheduledEndAt: Date | null = null;

  if (attendance.shift?.endsAt) {
    const shiftEndDate = getDateKey(attendance.shift.endsAt, timezone);
    const shiftEndTime = getTime(attendance.shift.endsAt, timezone);
    const [year, month, day] = shiftEndDate.split("-").map(Number);
    const [hours, minutes] = shiftEndTime.split(":").map(Number);

    scheduledEndAt = new Date(
      Date.UTC(year, month - 1, day, hours, minutes),
    );
  } else if (schedule) {
    const weekdayNames = [
      "SUNDAY",
      "MONDAY",
      "TUESDAY",
      "WEDNESDAY",
      "THURSDAY",
      "FRIDAY",
      "SATURDAY",
    ];

    const clockInDateKey = getDateKey(attendance.clockIn, timezone);
    const weekday = weekdayNames[
      new Date(`${clockInDateKey}T00:00:00Z`).getUTCDay()
    ];

    const scheduleDay = schedule.days.find(
      (day) => day.weekday === weekday,
    );

    if (scheduleDay?.isWorkingDay && scheduleDay.endTime && scheduleDay.startTime) {
      const endDateKey =
        scheduleDay.endTime <= scheduleDay.startTime
          ? addCalendarDay(clockInDateKey)
          : clockInDateKey;

      const [year, month, day] = endDateKey.split("-").map(Number);
      const [hours, minutes] = scheduleDay.endTime.split(":").map(Number);

      scheduledEndAt = new Date(
        Date.UTC(year, month - 1, day, hours, minutes),
      );
    }
  }

  const currentDateKey = getDateKey(now, timezone);
  const currentTime = getTime(now, timezone);

  const [currentYear, currentMonth, currentDay] =
    currentDateKey.split("-").map(Number);

  const [currentHours, currentMinutes] =
    currentTime.split(":").map(Number);

  const currentAt = new Date(
    Date.UTC(
      currentYear,
      currentMonth - 1,
      currentDay,
      currentHours,
      currentMinutes,
    ),
  );

  const earlyDepartureMinutes = scheduledEndAt
    ? Math.max(
      0,
      Math.floor(
        (scheduledEndAt.getTime() - currentAt.getTime()) / 60000,
      ) - gracePeriodMinutes,
    )
    : 0;

  await db.$transaction(async (tx) => {
    const updated = await tx.attendance.updateMany({
      where: {
        id: attendance.id,
        companyId,
        employeeId,
        status: "OPEN",
      },
      data: {
        clockOut: now,
        status: "COMPLETED",
        outLat: at?.latitude ?? null,
        outLng: at?.longitude ?? null,
      },
    });

    if (updated.count !== 1) {
      throw new ApiError(
        409,
        "Your attendance was already clocked out. Please refresh.",
      );
    }

    if (earlyDepartureMinutes > 0) {
      const dedupeKey =
        `attendance:${attendance.id}:EARLY_DEPARTURE`;

      const created = await tx.attendanceException.createMany({
        data: [{
          companyId,
          employeeId,
          attendanceId: attendance.id,
          shiftId: attendance.shiftId,
          type: "EARLY_DEPARTURE",
          status: "OPEN",
          dedupeKey,
          occurredAt: now,
          description:
            `Employee clocked out ${earlyDepartureMinutes} minutes before scheduled end.`,
        }],
        skipDuplicates: true,
      });

      if (created.count !== 1) {
        return;
      }

      const exception = await tx.attendanceException.findUnique({
        where: {
          companyId_dedupeKey: {
            companyId,
            dedupeKey,
          },
        },
        select: { id: true },
      });

      if (!exception) {
        throw new Error(
          "Created early-departure exception could not be found.",
        );
      }

      await tx.auditLog.create({
        data: {
          companyId,
          action: "attendance.exception.create",
          entity: "AttendanceException",
          entityId: exception.id,
          after: {
            type: "EARLY_DEPARTURE",
            attendanceId: attendance.id,
            employeeId,
            shiftId: attendance.shiftId,
            earlyDepartureMinutes,
          },
        },
      });
    }
  });

  return db.attendance.findFirst({
    where: {
      id: attendance.id,
      companyId,
      employeeId,
    },
    select: {
      id: true,
      clockIn: true,
      clockOut: true,
      minutesLate: true,
      shiftId: true,
    },
  });
}

const WEEKDAY_INDEX: Record<string, number> = {
  MONDAY: 0,
  TUESDAY: 1,
  WEDNESDAY: 2,
  THURSDAY: 3,
  FRIDAY: 4,
  SATURDAY: 5,
  SUNDAY: 6,
};

function zonedTimeOnDate(key: string, hhmm: string, timezone: string): Date {
  const [hStr, mStr] = hhmm.split(":");
  const dayStart = zonedDayStart(key, timezone);
  const minutes = (Number(hStr) || 0) * 60 + (Number(mStr) || 0);
  return new Date(dayStart.getTime() + minutes * 60_000);
}

export async function generateShiftsForWeek(input: {
  companyId: string;
  weekDate?: Date;
  employeeIds?: string[];
  workScheduleId?: string;
}) {
  const company = await db.company.findUnique({
    where: { id: input.companyId },
    select: {
      id: true,
      timezone: true,
      defaultWorkScheduleId: true,
      defaultWorkSchedule: {
        include: { days: true },
      },
      locations: {
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!company) {
    throw new ApiError(404, "Company not found.");
  }

  const timezone = company.timezone || "Asia/Karachi";
  const defaultLocationId = company.locations[0]?.id;
  if (!defaultLocationId) {
    throw new ApiError(
      400,
      "At least one company branch/location is required to generate shifts.",
    );
  }

  const anchorKey = dateKeyIn(input.weekDate ?? new Date(), timezone);
  const week = weekKeys(anchorKey);
  const weekStart = zonedDayStart(week[0], timezone);
  const weekEnd = zonedDayStart(addDays(week[6], 1), timezone);

  const employees = await db.employee.findMany({
    where: {
      companyId: input.companyId,
      status: "ACTIVE",
      ...(input.employeeIds?.length ? { id: { in: input.employeeIds } } : {}),
      ...(input.workScheduleId ? { workScheduleId: input.workScheduleId } : {}),
    },
    select: {
      id: true,
      jobTitle: true,
      locationId: true,
      workSchedule: {
        include: { days: true },
      },
    },
  });

  const existingShifts = await db.shift.findMany({
    where: {
      companyId: input.companyId,
      startsAt: { gte: weekStart, lt: weekEnd },
      employeeId: { not: null },
    },
    select: {
      employeeId: true,
      startsAt: true,
    },
  });

  const existingKeys = new Set(
    existingShifts.map((s) => `${s.employeeId}:${dateKeyIn(s.startsAt, timezone)}`),
  );

  const shiftsToCreate: Array<{
    companyId: string;
    employeeId: string;
    locationId: string;
    role: string | null;
    startsAt: Date;
    endsAt: Date;
    status: "PUBLISHED";
    breakMinutes: number;
  }> = [];

  for (const emp of employees) {
    const schedule = emp.workSchedule ?? company.defaultWorkSchedule;
    if (!schedule || !schedule.isActive) continue;

    const locationId = emp.locationId ?? defaultLocationId;

    for (const day of schedule.days) {
      if (!day.isWorkingDay || !day.startTime || !day.endTime) continue;
      const offset = WEEKDAY_INDEX[day.weekday];
      if (offset === undefined) continue;

      const dayKey = week[offset];
      if (!dayKey) continue;

      const key = `${emp.id}:${dayKey}`;
      if (existingKeys.has(key)) continue;

      const startsAt = zonedTimeOnDate(dayKey, day.startTime, timezone);
      let endsAt = zonedTimeOnDate(dayKey, day.endTime, timezone);
      if (endsAt <= startsAt) {
        endsAt = zonedTimeOnDate(addDays(dayKey, 1), day.endTime, timezone);
      }

      shiftsToCreate.push({
        companyId: input.companyId,
        employeeId: emp.id,
        locationId,
        role: emp.jobTitle ?? null,
        startsAt,
        endsAt,
        status: "PUBLISHED",
        breakMinutes: Math.max(0, Math.min(240, day.breakMinutes ?? 0)),
      });
      existingKeys.add(key);
    }
  }

  if (shiftsToCreate.length > 0) {
    await db.shift.createMany({ data: shiftsToCreate });
  }

  return {
    createdCount: shiftsToCreate.length,
    employeeCount: employees.length,
  };
}

export async function autoScheduleWeek(input: {
  companyId: string;
  weekDate?: Date;
}) {
  const company = await db.company.findUnique({
    where: { id: input.companyId },
    select: { timezone: true },
  });
  const timezone = company?.timezone || "Asia/Karachi";
  const anchorKey = dateKeyIn(input.weekDate ?? new Date(), timezone);
  const week = weekKeys(anchorKey);
  const weekStart = zonedDayStart(week[0], timezone);
  const weekEnd = zonedDayStart(addDays(week[6], 1), timezone);

  // 1. Generate any missing shifts from active schedules
  const generated = await generateShiftsForWeek({
    companyId: input.companyId,
    weekDate: input.weekDate,
  });

  // 2. Assign any open (unassigned) shifts in the week to available active employees
  const openShifts = await db.shift.findMany({
    where: {
      companyId: input.companyId,
      employeeId: null,
      startsAt: { gte: weekStart, lt: weekEnd },
    },
    orderBy: { startsAt: "asc" },
  });

  if (openShifts.length === 0) {
    return { ...generated, assignedOpenCount: 0 };
  }

  const employees = await db.employee.findMany({
    where: { companyId: input.companyId, status: "ACTIVE" },
    select: { id: true, locationId: true, jobTitle: true },
  });

  const weekShifts = await db.shift.findMany({
    where: {
      companyId: input.companyId,
      employeeId: { not: null },
      startsAt: { gte: weekStart, lt: weekEnd },
    },
    select: { employeeId: true, startsAt: true },
  });

  const busyKeys = new Set(
    weekShifts.map((s) => `${s.employeeId}:${dateKeyIn(s.startsAt, timezone)}`),
  );

  let assignedOpenCount = 0;
  for (const shift of openShifts) {
    const dayKey = dateKeyIn(shift.startsAt, timezone);
    const candidate = employees.find(
      (e) =>
        !busyKeys.has(`${e.id}:${dayKey}`) &&
        (!shift.locationId || !e.locationId || e.locationId === shift.locationId),
    );
    if (candidate) {
      await db.shift.update({
        where: { id: shift.id },
        data: { employeeId: candidate.id, status: "PUBLISHED" },
      });
      busyKeys.add(`${candidate.id}:${dayKey}`);
      assignedOpenCount += 1;
    }
  }

  return { ...generated, assignedOpenCount };
}

export async function updateShift(input: {
  companyId: string;
  actorUserId: string;
  actorRole: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";
  shiftId: string;
  employeeId?: string | null;
  locationId?: string;
  role?: string | null;
  startsAt?: Date;
  endsAt?: Date;
  breakMinutes?: number | null;
  status?: "SCHEDULED" | "PUBLISHED" | "CANCELLED";
  notes?: string | null;
}) {
  const existing = await db.shift.findFirst({
    where: { id: input.shiftId, companyId: input.companyId },
    select: {
      id: true,
      employeeId: true,
      locationId: true,
      role: true,
      startsAt: true,
      endsAt: true,
      status: true,
      notes: true,
    },
  });

  if (!existing) {
    throw new ApiError(404, "Shift not found.");
  }

  if (input.actorRole === "MANAGER") {
    const scopes = await db.managerScope.findMany({
      where: { userId: input.actorUserId, location: { companyId: input.companyId } },
      select: { locationId: true },
    });
    const allowed = new Set(scopes.map((s) => s.locationId));
    if (
      !allowed.has(existing.locationId) ||
      (input.locationId && !allowed.has(input.locationId))
    ) {
      throw new ApiError(403, "Managers can only edit shifts in their assigned branches.");
    }
  }

  const nextStartsAt = input.startsAt ?? existing.startsAt;
  const nextEndsAt = input.endsAt ?? existing.endsAt;
  if (nextEndsAt <= nextStartsAt) {
    throw new ApiError(400, "Shift end time must be after start time.");
  }

  if (
    input.breakMinutes !== undefined &&
    input.breakMinutes !== null &&
    (input.breakMinutes < 0 || input.breakMinutes > 240)
  ) {
    throw new ApiError(400, "Break duration must be between 0 and 240 minutes.");
  }

  return db.$transaction(async (tx) => {
    const updated = await tx.shift.update({
      where: { id: input.shiftId },
      data: {
        ...(input.employeeId !== undefined ? { employeeId: input.employeeId } : {}),
        ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
        ...(input.endsAt !== undefined ? { endsAt: input.endsAt } : {}),
        ...(input.breakMinutes !== undefined && input.breakMinutes !== null
          ? { breakMinutes: input.breakMinutes }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: input.companyId,
        userId: input.actorUserId,
        action: "shift.update",
        entity: "Shift",
        entityId: existing.id,
        before: {
          employeeId: existing.employeeId,
          locationId: existing.locationId,
          startsAt: existing.startsAt.toISOString(),
          endsAt: existing.endsAt.toISOString(),
          status: existing.status,
        },
        after: {
          employeeId: updated.employeeId,
          locationId: updated.locationId,
          startsAt: updated.startsAt.toISOString(),
          endsAt: updated.endsAt.toISOString(),
          status: updated.status,
        },
      },
    });

    return updated;
  });
}

export function selectMatchingShift<
  T extends { id: string; startsAt: Date; endsAt: Date },
>(shifts: T[], now: Date): T | null {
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
}

