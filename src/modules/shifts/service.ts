import "server-only";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/server/db";
import { formatShiftTime } from "@/modules/notifications/core";
import { notifySafe, userIdsForEmployees } from "@/modules/notifications/service";
import { ApiError } from "@/server/http";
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
        clockOut: null,
      },
      orderBy: { clockIn: "desc" },
      select: {
        id: true,
        clockIn: true,
      },
    })
    : null;

  const myAttendance = myAttendanceRecord
    ? {
      id: myAttendanceRecord.id,
      clockIn: getTime(myAttendanceRecord.clockIn, timezone),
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
      overtimeHours: null,
      coverage: null,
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

async function createShiftBase(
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

async function assignShiftBase(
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

export async function clockInEmployee(
  companyId: string,
  employeeId: string | null,
) {
  if (!employeeId) {
    throw new ApiError(
      403,
      "Your account is not linked to an employee profile. Contact your administrator.",
    );
  }

  const employee = await db.employee.findFirst({
    where: {
      id: employeeId,
      companyId,
    },
    select: { id: true },
  });

  if (!employee) {
    throw new ApiError(403, "Your employee profile is not available.");
  }

  const now = new Date();

  const existing = await db.attendance.findFirst({
    where: {
      companyId,
      employeeId,
      clockOut: null,
    },
    select: { id: true },
  });

  if (existing) {
    throw new ApiError(
      409,
      "You are already clocked in. Please clock out first.",
    );
  }

  // Attach the currently active assigned shift, if one exists.
  const activeShift = await db.shift.findFirst({
    where: {
      companyId,
      employeeId,
      status: { not: "CANCELLED" },
      startsAt: { lte: now },
      endsAt: { gt: now },
    },
    orderBy: { startsAt: "desc" },
    select: {
      id: true,
      startsAt: true,
    },
  });

  // Five-minute grace period.
  const gracePeriodMs = 5 * 60 * 1000;
  const minutesLate = activeShift
    ? Math.max(
      0,
      Math.ceil(
        (now.getTime() -
          activeShift.startsAt.getTime() -
          gracePeriodMs) /
        60000,
      ),
    )
    : 0;

  try {
    return await db.attendance.create({
      data: {
        companyId,
        employeeId,
        shiftId: activeShift?.id ?? null,
        clockIn: now,
        minutesLate,
        source: "web",
      },
      select: {
        id: true,
        clockIn: true,
        clockOut: true,
        minutesLate: true,
        shiftId: true,
      },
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
) {
  if (!employeeId) {
    throw new ApiError(
      403,
      "Your account is not linked to an employee profile.",
    );
  }

  const attendance = await db.attendance.findFirst({
    where: {
      companyId,
      employeeId,
      clockOut: null,
    },
    orderBy: { clockIn: "desc" },
    select: { id: true },
  });

  if (!attendance) {
    throw new ApiError(
      409,
      "You are not currently clocked in.",
    );
  }

  const now = new Date();

  const updated = await db.attendance.updateMany({
    where: {
      id: attendance.id,
      companyId,
      employeeId,
      clockOut: null,
    },
    data: {
      clockOut: now,
    },
  });

  if (updated.count === 0) {
    throw new ApiError(
      409,
      "Your attendance was already clocked out. Please refresh.",
    );
  }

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

/* ---------------------------------------------------------------- notifications */

type NotifiableShift = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  employee: { id: string } | null;
  location: { name: string };
} | null;

async function notifyShiftAssigned(companyId: string, actorUserId: string, shift: NotifiableShift) {
  if (!shift?.employee) return;
  const employeeId = shift.employee.id;
  await notifySafe(async () => {
    const [userIds, company] = await Promise.all([
      userIdsForEmployees(companyId, [employeeId]),
      db.company.findUnique({ where: { id: companyId }, select: { timezone: true } }),
    ]);
    return {
      companyId,
      userIds,
      actorUserId,
      type: "shift.assigned",
      title: "You have a new shift",
      body: `${shift.location.name}: ${formatShiftTime(shift.startsAt, shift.endsAt, company?.timezone ?? "UTC")}`,
      link: "/shifts",
      entity: "Shift",
      entityId: shift.id,
    };
  });
}

/** Create a shift; if it is assigned straight away, tell the employee. */
export async function createShift(...args: Parameters<typeof createShiftBase>) {
  const shift = await createShiftBase(...args);
  await notifyShiftAssigned(args[0], args[1], shift);
  return shift;
}

/** Assign an open shift, then tell the employee. */
export async function assignShift(...args: Parameters<typeof assignShiftBase>) {
  const shift = await assignShiftBase(...args);
  await notifyShiftAssigned(args[0], args[1], shift);
  return shift;
}
