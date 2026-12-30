import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { Prisma } from "@/generated/prisma/client";
import { totalBreakMinutes } from "./calendar";

export const startBreakInput = z.object({
  notes: z.string().trim().max(300).optional(),
});

export const manualBreakInput = z.object({
  startedAt: z.coerce.date(),
  endedAt: z.coerce.date().nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  reason: z.string().trim().min(3, "A reason is required for manual break changes.").max(500),
});

export const updateBreakInput = z
  .object({
    startedAt: z.coerce.date().optional(),
    endedAt: z.coerce.date().nullable().optional(),
    notes: z.string().trim().max(300).nullable().optional(),
    reason: z.string().trim().min(3, "A reason is required for break corrections.").max(500),
  })
  .refine(
    (d) => d.startedAt !== undefined || d.endedAt !== undefined || d.notes !== undefined,
    { message: "Provide at least one field to update." },
  );

async function assertManagerBranchScope(
  companyId: string,
  actorUserId: string,
  actorRole: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE",
  employeeLocationId: string | null,
) {
  if (actorRole === "EMPLOYEE") {
    throw new ApiError(403, "Only owners, admins, or managers can edit break records.");
  }
  if (actorRole === "MANAGER") {
    const scopes = await db.managerScope.findMany({
      where: { userId: actorUserId, location: { companyId } },
      select: { locationId: true },
    });
    const allowed = new Set(scopes.map((s) => s.locationId));
    if (!employeeLocationId || !allowed.has(employeeLocationId)) {
      throw new ApiError(403, "Managers can only manage breaks for their assigned branches.");
    }
  }
}

export async function getMyBreakStatus(companyId: string, employeeId: string | null) {
  if (!employeeId) {
    return {
      attendanceId: null,
      activeBreak: null,
      breaks: [],
      totalBreakMinutes: 0,
    };
  }

  const openAttendance = await db.attendance.findFirst({
    where: {
      companyId,
      employeeId,
      status: "OPEN",
    },
    orderBy: { clockIn: "desc" },
    select: {
      id: true,
      clockIn: true,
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
    },
  });

  if (!openAttendance) {
    return {
      attendanceId: null,
      activeBreak: null,
      breaks: [],
      totalBreakMinutes: 0,
    };
  }

  const now = new Date();
  const activeBreak = openAttendance.breaks.find((b) => b.endedAt === null) ?? null;

  return {
    attendanceId: openAttendance.id,
    activeBreak,
    breaks: openAttendance.breaks,
    totalBreakMinutes: totalBreakMinutes(openAttendance.breaks, now),
  };
}

export async function startBreak(
  companyId: string,
  employeeId: string | null,
  notes?: string,
) {
  if (!employeeId) {
    throw new ApiError(403, "Your account is not linked to an employee profile.");
  }

  const now = new Date();

  try {
    return await db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "Employee"
        WHERE id = ${employeeId} AND "companyId" = ${companyId}
        FOR UPDATE
      `;
      if (locked.length !== 1) {
        throw new ApiError(404, "Employee not found.");
      }

      const openAttendance = await tx.attendance.findFirst({
        where: { companyId, employeeId, status: "OPEN" },
        orderBy: { clockIn: "desc" },
        select: { id: true },
      });

      if (!openAttendance) {
        throw new ApiError(409, "You must be clocked in before starting a break.");
      }

      const activeBreak = await tx.attendanceBreak.findFirst({
        where: {
          companyId,
          attendanceId: openAttendance.id,
          endedAt: null,
        },
        select: { id: true },
      });

      if (activeBreak) {
        throw new ApiError(409, "You already have an active break. End it first.");
      }

      const created = await tx.attendanceBreak.create({
        data: {
          companyId,
          attendanceId: openAttendance.id,
          employeeId,
          startedAt: now,
          source: "web",
          notes: notes || null,
        },
        select: {
          id: true,
          attendanceId: true,
          startedAt: true,
          endedAt: true,
          durationMinutes: true,
          source: true,
          notes: true,
        },
      });

      return created;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new ApiError(409, "You already have an active break. End it first.");
    }
    throw error;
  }
}

export async function endBreak(companyId: string, employeeId: string | null) {
  if (!employeeId) {
    throw new ApiError(403, "Your account is not linked to an employee profile.");
  }

  const now = new Date();

  return db.$transaction(async (tx) => {
    const activeBreak = await tx.attendanceBreak.findFirst({
      where: {
        companyId,
        employeeId,
        endedAt: null,
        attendance: { status: "OPEN" },
      },
      orderBy: { startedAt: "desc" },
      select: {
        id: true,
        startedAt: true,
        attendanceId: true,
      },
    });

    if (!activeBreak) {
      throw new ApiError(409, "You do not have an active break.");
    }

    const durationMinutes = Math.max(
      0,
      Math.floor((now.getTime() - activeBreak.startedAt.getTime()) / 60_000),
    );

    const updated = await tx.attendanceBreak.updateMany({
      where: {
        id: activeBreak.id,
        companyId,
        employeeId,
        endedAt: null,
      },
      data: {
        endedAt: now,
        durationMinutes,
      },
    });

    if (updated.count !== 1) {
      throw new ApiError(409, "This break was already ended. Please refresh.");
    }

    return tx.attendanceBreak.findUnique({
      where: { id: activeBreak.id },
      select: {
        id: true,
        attendanceId: true,
        startedAt: true,
        endedAt: true,
        durationMinutes: true,
        source: true,
        notes: true,
      },
    });
  });
}

export async function listAttendanceBreaks(companyId: string, attendanceId: string) {
  const attendance = await db.attendance.findFirst({
    where: { id: attendanceId, companyId },
    select: {
      id: true,
      clockIn: true,
      clockOut: true,
      employee: { select: { firstName: true, lastName: true } },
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
    },
  });

  if (!attendance) {
    throw new ApiError(404, "Attendance record not found.");
  }

  return {
    attendanceId: attendance.id,
    employeeName: `${attendance.employee.firstName} ${attendance.employee.lastName}`.trim(),
    clockIn: attendance.clockIn,
    clockOut: attendance.clockOut,
    breaks: attendance.breaks,
    totalBreakMinutes: totalBreakMinutes(attendance.breaks, attendance.clockOut ?? new Date()),
  };
}

export async function addManualBreak(input: {
  companyId: string;
  actorUserId: string;
  actorRole: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";
  attendanceId: string;
  startedAt: Date;
  endedAt?: Date | null;
  notes?: string | null;
  reason: string;
}) {
  const attendance = await db.attendance.findFirst({
    where: { id: input.attendanceId, companyId: input.companyId },
    select: {
      id: true,
      employeeId: true,
      clockIn: true,
      clockOut: true,
      employee: { select: { locationId: true } },
    },
  });

  if (!attendance) {
    throw new ApiError(404, "Attendance record not found.");
  }

  await assertManagerBranchScope(
    input.companyId,
    input.actorUserId,
    input.actorRole,
    attendance.employee.locationId,
  );

  if (input.endedAt && input.endedAt <= input.startedAt) {
    throw new ApiError(400, "Break end time must be after break start time.");
  }
  if (input.startedAt < attendance.clockIn) {
    throw new ApiError(400, "Break start time cannot be before clock-in.");
  }
  if (attendance.clockOut && input.endedAt && input.endedAt > attendance.clockOut) {
    throw new ApiError(400, "Break end time cannot be after clock-out.");
  }

  const durationMinutes = input.endedAt
    ? Math.max(0, Math.floor((input.endedAt.getTime() - input.startedAt.getTime()) / 60_000))
    : null;

  return db.$transaction(async (tx) => {
    if (!input.endedAt) {
      const existingOpen = await tx.attendanceBreak.findFirst({
        where: { companyId: input.companyId, attendanceId: attendance.id, endedAt: null },
        select: { id: true },
      });
      if (existingOpen) {
        throw new ApiError(409, "An active break already exists for this attendance session.");
      }
    }

    const created = await tx.attendanceBreak.create({
      data: {
        companyId: input.companyId,
        attendanceId: attendance.id,
        employeeId: attendance.employeeId,
        startedAt: input.startedAt,
        endedAt: input.endedAt ?? null,
        durationMinutes,
        source: "manual",
        notes: input.notes ?? null,
      },
      select: {
        id: true,
        attendanceId: true,
        startedAt: true,
        endedAt: true,
        durationMinutes: true,
        source: true,
        notes: true,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: input.companyId,
        userId: input.actorUserId,
        action: "attendance.break.manual_add",
        entity: "AttendanceBreak",
        entityId: created.id,
        after: {
          attendanceId: attendance.id,
          startedAt: created.startedAt.toISOString(),
          endedAt: created.endedAt?.toISOString() ?? null,
          durationMinutes: created.durationMinutes,
          reason: input.reason,
        },
      },
    });

    return created;
  });
}

export async function correctBreak(input: {
  companyId: string;
  actorUserId: string;
  actorRole: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";
  breakId: string;
  startedAt?: Date;
  endedAt?: Date | null;
  notes?: string | null;
  reason: string;
}) {
  const existing = await db.attendanceBreak.findFirst({
    where: { id: input.breakId, companyId: input.companyId },
    select: {
      id: true,
      attendanceId: true,
      startedAt: true,
      endedAt: true,
      durationMinutes: true,
      notes: true,
      employee: { select: { locationId: true } },
      attendance: { select: { clockIn: true, clockOut: true } },
    },
  });

  if (!existing) {
    throw new ApiError(404, "Break record not found.");
  }

  await assertManagerBranchScope(
    input.companyId,
    input.actorUserId,
    input.actorRole,
    existing.employee.locationId,
  );

  const nextStart = input.startedAt ?? existing.startedAt;
  const nextEnd = input.endedAt !== undefined ? input.endedAt : existing.endedAt;

  if (nextEnd && nextEnd <= nextStart) {
    throw new ApiError(400, "Break end time must be after break start time.");
  }
  if (nextStart < existing.attendance.clockIn) {
    throw new ApiError(400, "Break start time cannot be before clock-in.");
  }
  if (existing.attendance.clockOut && nextEnd && nextEnd > existing.attendance.clockOut) {
    throw new ApiError(400, "Break end time cannot be after clock-out.");
  }

  const durationMinutes = nextEnd
    ? Math.max(0, Math.floor((nextEnd.getTime() - nextStart.getTime()) / 60_000))
    : null;

  return db.$transaction(async (tx) => {
    const updated = await tx.attendanceBreak.update({
      where: { id: existing.id },
      data: {
        startedAt: nextStart,
        endedAt: nextEnd,
        durationMinutes,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      select: {
        id: true,
        attendanceId: true,
        startedAt: true,
        endedAt: true,
        durationMinutes: true,
        source: true,
        notes: true,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: input.companyId,
        userId: input.actorUserId,
        action: "attendance.break.manual_update",
        entity: "AttendanceBreak",
        entityId: updated.id,
        before: {
          startedAt: existing.startedAt.toISOString(),
          endedAt: existing.endedAt?.toISOString() ?? null,
          durationMinutes: existing.durationMinutes,
          notes: existing.notes,
        },
        after: {
          startedAt: updated.startedAt.toISOString(),
          endedAt: updated.endedAt?.toISOString() ?? null,
          durationMinutes: updated.durationMinutes,
          notes: updated.notes,
          reason: input.reason,
        },
      },
    });

    return updated;
  });
}
