import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

export const correctAttendanceInput = z
  .object({
    clockIn: z.coerce.date().optional(),
    clockOut: z.coerce.date().nullable().optional(),
    reason: z.string().trim().min(3, "A reason is required for attendance corrections.").max(500),
  })
  .refine(
    (data) => data.clockIn !== undefined || data.clockOut !== undefined,
    { message: "At least one timestamp (clockIn or clockOut) is required." },
  );

export const createCorrectedAttendanceInput = z.object({
  clockIn: z.coerce.date(),
  clockOut: z.coerce.date().nullable().optional(),
  reason: z.string().trim().min(3, "A reason is required for attendance corrections.").max(500),
});

async function assertManagerBranchScope(
  companyId: string,
  actorUserId: string,
  actorRole: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE",
  employeeLocationId: string | null,
) {
  if (actorRole === "EMPLOYEE") {
    throw new ApiError(403, "Employees cannot manually correct attendance.");
  }
  if (actorRole === "MANAGER") {
    const scopes = await db.managerScope.findMany({
      where: { userId: actorUserId, location: { companyId } },
      select: { locationId: true },
    });
    const allowed = new Set(scopes.map((s) => s.locationId));
    if (!employeeLocationId || !allowed.has(employeeLocationId)) {
      throw new ApiError(403, "Managers can only correct attendance in their assigned branches.");
    }
  }
}

export async function correctAttendance(input: {
  companyId: string;
  actorUserId: string;
  actorRole: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";
  attendanceId: string;
  clockIn?: Date;
  clockOut?: Date | null;
  reason: string;
}) {
  const existing = await db.attendance.findFirst({
    where: { id: input.attendanceId, companyId: input.companyId },
    select: {
      id: true,
      employeeId: true,
      clockIn: true,
      clockOut: true,
      status: true,
      employee: {
        select: { locationId: true },
      },
    },
  });

  if (!existing) {
    throw new ApiError(404, "Attendance record not found.");
  }

  await assertManagerBranchScope(
    input.companyId,
    input.actorUserId,
    input.actorRole,
    existing.employee.locationId,
  );

  if (input.clockOut === null && existing.status !== "OPEN") {
    throw new ApiError(
      400,
      "Cannot clear clock-out on a completed or missing-checkout attendance record.",
    );
  }

  const nextClockIn = input.clockIn ?? existing.clockIn;
  const nextClockOut = input.clockOut !== undefined ? input.clockOut : existing.clockOut;

  if (nextClockOut && nextClockOut <= nextClockIn) {
    throw new ApiError(400, "Clock-out time must be after clock-in time.");
  }

  // Editing clockIn alone must not reopen a MISSING_CHECKOUT record.
  const nextStatus = nextClockOut
    ? "COMPLETED"
    : existing.status === "MISSING_CHECKOUT"
      ? "MISSING_CHECKOUT"
      : "OPEN";

  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Employee" WHERE id = ${existing.employeeId} AND "companyId" = ${input.companyId} FOR UPDATE`;
    if (locked.length !== 1) {
      throw new ApiError(404, "Employee not found.");
    }
    const rangeEnd = nextClockOut ?? nextClockIn;
    const overlapping = await tx.attendance.findFirst({
      where: {
        companyId: input.companyId,
        employeeId: existing.employeeId,
        id: { not: existing.id },
        OR: [
          ...(nextStatus === "OPEN" ? [{ status: "OPEN" as const }] : []),
          {
            clockIn: { lte: rangeEnd },
            OR: [
              { clockOut: null, status: "OPEN" },
              { clockOut: { gte: nextClockIn } },
            ],
          },
        ],
      },
      select: { id: true },
    });

    if (overlapping) {
      throw new ApiError(
        409,
        "An overlapping or open attendance session already exists for this employee.",
      );
    }

    const updated = await tx.attendance.update({
      where: { id: existing.id },
      data: {
        clockIn: nextClockIn,
        clockOut: nextClockOut,
        status: nextStatus,
      },
      select: {
        id: true,
        clockIn: true,
        clockOut: true,
        status: true,
        shiftId: true,
      },
    });

    if (nextClockOut) {
      await tx.attendanceException.updateMany({
        where: {
          companyId: input.companyId,
          attendanceId: existing.id,
          type: { in: ["MISSING_CLOCK_OUT", "INCOMPLETE_ATTENDANCE"] },
          status: { in: ["OPEN", "UNDER_REVIEW"] },
        },
        data: {
          status: "RESOLVED",
          resolvedByUserId: input.actorUserId,
          resolvedAt: new Date(),
          resolutionNote: input.reason,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        companyId: input.companyId,
        userId: input.actorUserId,
        action: "attendance.manual_correction",
        entity: "Attendance",
        entityId: existing.id,
        before: {
          clockIn: existing.clockIn.toISOString(),
          clockOut: existing.clockOut?.toISOString() ?? null,
          status: existing.status,
        },
        after: {
          clockIn: updated.clockIn.toISOString(),
          clockOut: updated.clockOut?.toISOString() ?? null,
          status: updated.status,
          reason: input.reason,
        },
      },
    });

    return updated;
  });
}

export async function createCorrectedAttendance(input: {
  companyId: string;
  actorUserId: string;
  actorRole: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";
  employeeId: string;
  clockIn: Date;
  clockOut?: Date | null;
  reason: string;
}) {
  const employee = await db.employee.findFirst({
    where: { id: input.employeeId, companyId: input.companyId },
    select: { id: true, locationId: true },
  });

  if (!employee) {
    throw new ApiError(404, "Employee not found.");
  }

  await assertManagerBranchScope(
    input.companyId,
    input.actorUserId,
    input.actorRole,
    employee.locationId,
  );

  if (input.clockOut && input.clockOut <= input.clockIn) {
    throw new ApiError(400, "Clock-out time must be after clock-in time.");
  }

  const status = input.clockOut ? "COMPLETED" : "OPEN";

  try {
    return await db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Employee" WHERE id = ${employee.id} AND "companyId" = ${input.companyId} FOR UPDATE`;
      if (locked.length !== 1) {
        throw new ApiError(404, "Employee not found.");
      }
      const rangeEnd = input.clockOut ?? input.clockIn;
      const overlapping = await tx.attendance.findFirst({
        where: {
          companyId: input.companyId,
          employeeId: employee.id,
          OR: [
            ...(status === "OPEN" ? [{ status: "OPEN" as const }] : []),
            {
              clockIn: { lte: rangeEnd },
              OR: [
                { clockOut: null, status: "OPEN" },
                { clockOut: { gte: input.clockIn } },
              ],
            },
          ],
        },
        select: { id: true },
      });

      if (overlapping) {
        throw new ApiError(
          409,
          "An overlapping or open attendance session already exists for this employee.",
        );
      }

      const created = await tx.attendance.create({
        data: {
          companyId: input.companyId,
          employeeId: employee.id,
          clockIn: input.clockIn,
          clockOut: input.clockOut ?? null,
          status,
          source: "manual",
        },
        select: {
          id: true,
          clockIn: true,
          clockOut: true,
          status: true,
          shiftId: true,
        },
      });

      await tx.auditLog.create({
        data: {
          companyId: input.companyId,
          userId: input.actorUserId,
          action: "attendance.manual_create",
          entity: "Attendance",
          entityId: created.id,
          after: {
            employeeId: employee.id,
            clockIn: created.clockIn.toISOString(),
            clockOut: created.clockOut?.toISOString() ?? null,
            status: created.status,
            reason: input.reason,
          },
        },
      });

      return created;
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: unknown }).code === "P2002"
    ) {
      throw new ApiError(
        409,
        "An open attendance session already exists for this employee.",
      );
    }
    throw error;
  }
}
