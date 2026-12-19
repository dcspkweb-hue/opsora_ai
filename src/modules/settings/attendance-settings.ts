
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { generateShiftsForWeek } from "@/modules/shifts/service";

const timeSchema = z.string().regex(
    /^([01]\d|2[0-3]):[0-5]\d$/,
    "Use 24-hour HH:mm format",
);

const weekdaySchema = z.enum([
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY",
    "SUNDAY",
]);

const scheduleDayInput = z.object({
    weekday: weekdaySchema,
    isWorkingDay: z.boolean(),
    startTime: timeSchema.nullable(),
    endTime: timeSchema.nullable(),
    breakMinutes: z.number().int().min(0).max(720),
}).superRefine((day, ctx) => {
    if (day.isWorkingDay && (!day.startTime || !day.endTime)) {
        ctx.addIssue({
            code: "custom",
            message: "Working days require start and end times",
        });
    }

    if (!day.isWorkingDay && (day.startTime || day.endTime)) {
        ctx.addIssue({
            code: "custom",
            message: "Non-working days cannot have working hours",
        });
    }

    if (day.startTime && day.startTime === day.endTime) {
        ctx.addIssue({
            code: "custom",
            message: "Start and end times cannot be identical",
        });
    }
});

export const workScheduleInput = z.object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(500).nullable().optional(),
    mode: z.enum(["FIXED", "FLEXIBLE", "ROTATING", "UNSCHEDULED"]),
    expectedWeeklyMinutes: z.number().int().min(1).max(10080).nullable().optional(),
    days: z.array(scheduleDayInput).max(7).optional(),
}).superRefine((input, ctx) => {
    if (
        input.mode === "FLEXIBLE" &&
        !input.expectedWeeklyMinutes
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["expectedWeeklyMinutes"],
            message: "Flexible schedules require expected weekly minutes",
        });
    }

    if (
        input.mode !== "FLEXIBLE" &&
        input.expectedWeeklyMinutes != null
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["expectedWeeklyMinutes"],
            message: "Expected weekly minutes are only used for flexible schedules",
        });
    }

    const weekdays = input.days ?? [];
    const uniqueDays = new Set(weekdays.map((day) => day.weekday));

    if (uniqueDays.size !== weekdays.length) {
        ctx.addIssue({
            code: "custom",
            path: ["days"],
            message: "Each weekday can only be configured once",
        });
    }

    if (input.mode === "FIXED") {
        if (weekdays.length !== 7) {
            ctx.addIssue({
                code: "custom",
                path: ["days"],
                message: "Fixed schedules must define all seven weekdays, including rest days",
            });
        }

        if (!weekdays.some((day) => day.isWorkingDay)) {
            ctx.addIssue({
                code: "custom",
                path: ["days"],
                message: "Fixed schedules require at least one working day",
            });
        }
    }
});

export const attendancePolicyInput = z.object({
    name: z.string().trim().min(2).max(100),
    gracePeriodMinutes: z.number().int().min(0).max(240),
    earlyDepartureGraceMinutes: z.number().int().min(0).max(240),
});

export async function getAttendanceSettings(companyId: string) {
    return db.company.findUniqueOrThrow({
        where: { id: companyId },
        select: {
            id: true,
            timezone: true,
            defaultWorkScheduleId: true,
            defaultAttendancePolicyId: true,
            workSchedules: {
                include: {
                    days: {
                        orderBy: { weekday: "asc" },
                    },
                    _count: {
                        select: { employees: true },
                    },
                },
                orderBy: { name: "asc" },
            },
            attendancePolicies: {
                include: {
                    _count: {
                        select: { employees: true },
                    },
                },
                orderBy: { name: "asc" },
            },
        },
    });
}


export async function createWorkSchedule(
    companyId: string,
    actorUserId: string,
    input: z.infer<typeof workScheduleInput>,
) {
    const { days = [], ...schedule } = input;

    if (schedule.mode !== "FIXED" && days.length > 0) {
        throw new ApiError(400, "Only fixed schedules can define weekly working days");
    }

    return db.$transaction(async (tx) => {
        const created = await tx.workSchedule.create({
            data: {
                companyId,
                name: schedule.name,
                description: schedule.description || null,
                mode: schedule.mode,
                expectedWeeklyMinutes: schedule.expectedWeeklyMinutes ?? null,
                days: {
                    create: days.map((day) => ({
                        weekday: day.weekday,
                        isWorkingDay: day.isWorkingDay,
                        startTime: day.startTime,
                        endTime: day.endTime,
                        breakMinutes: day.breakMinutes,
                    })),
                },
            },
            include: {
                days: { orderBy: { weekday: "asc" } },
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "company.work_schedule.create",
                entity: "WorkSchedule",
                entityId: created.id,
                after: {
                    name: created.name,
                    mode: created.mode,
                    expectedWeeklyMinutes: created.expectedWeeklyMinutes,
                    days: created.days,
                },
            },
        });

        return created;
    });
}


export async function updateWorkSchedule(
    companyId: string,
    actorUserId: string,
    scheduleId: string,
    input: z.infer<typeof workScheduleInput>,
) {
    const { days = [], ...schedule } = input;

    if (schedule.mode !== "FIXED" && days.length > 0) {
        throw new ApiError(
            400,
            "Only fixed schedules can define weekly working days",
        );
    }

    return db.$transaction(async (tx) => {
        const existing = await tx.workSchedule.findFirst({
            where: {
                id: scheduleId,
                companyId,
            },
            include: {
                days: {
                    orderBy: { weekday: "asc" },
                },
            },
        });

        if (!existing) {
            throw new ApiError(404, "Work schedule not found");
        }

        const updated = await tx.workSchedule.update({
            where: { id: existing.id },
            data: {
                name: schedule.name,
                description: schedule.description || null,
                mode: schedule.mode,
                expectedWeeklyMinutes:
                    schedule.expectedWeeklyMinutes ?? null,
            },
        });

        await tx.workScheduleDay.deleteMany({
            where: { workScheduleId: existing.id },
        });

        if (days.length > 0) {
            await tx.workScheduleDay.createMany({
                data: days.map((day) => ({
                    workScheduleId: existing.id,
                    weekday: day.weekday,
                    isWorkingDay: day.isWorkingDay,
                    startTime: day.startTime,
                    endTime: day.endTime,
                    breakMinutes: day.breakMinutes,
                })),
            });
        }

        const result = await tx.workSchedule.findUniqueOrThrow({
            where: { id: existing.id },
            include: {
                days: {
                    orderBy: { weekday: "asc" },
                },
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "company.work_schedule.update",
                entity: "WorkSchedule",
                entityId: existing.id,
                before: {
                    name: existing.name,
                    description: existing.description,
                    mode: existing.mode,
                    expectedWeeklyMinutes:
                        existing.expectedWeeklyMinutes,
                    days: existing.days,
                },
                after: {
                    name: result.name,
                    description: result.description,
                    mode: result.mode,
                    expectedWeeklyMinutes:
                        result.expectedWeeklyMinutes,
                    days: result.days,
                },
            },
        });

        return result;
    });
}


export async function createAttendancePolicy(
    companyId: string,
    actorUserId: string,
    input: z.infer<typeof attendancePolicyInput>,
) {
    return db.$transaction(async (tx) => {
        const created = await tx.attendancePolicy.create({
            data: {
                companyId,
                name: input.name,
                gracePeriodMinutes: input.gracePeriodMinutes,
                earlyDepartureGraceMinutes: input.earlyDepartureGraceMinutes,
            },
            select: {
                id: true,
                name: true,
                gracePeriodMinutes: true,
                earlyDepartureGraceMinutes: true,
                isActive: true,
                createdAt: true,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "company.attendance_policy.create",
                entity: "AttendancePolicy",
                entityId: created.id,
                after: {
                    name: created.name,
                    gracePeriodMinutes: created.gracePeriodMinutes,
                    earlyDepartureGraceMinutes: created.earlyDepartureGraceMinutes,
                },
            },
        });

        return created;
    });
}




export async function updateAttendancePolicy(
    companyId: string,
    actorUserId: string,
    policyId: string,
    input: z.infer<typeof attendancePolicyInput>,
) {
    return db.$transaction(async (tx) => {
        const existing = await tx.attendancePolicy.findFirst({
            where: {
                id: policyId,
                companyId,
            },
        });

        if (!existing) {
            throw new ApiError(404, "Attendance policy not found");
        }

        const updated = await tx.attendancePolicy.update({
            where: { id: existing.id },
            data: {
                name: input.name,
                gracePeriodMinutes: input.gracePeriodMinutes,
                earlyDepartureGraceMinutes:
                    input.earlyDepartureGraceMinutes,
            },
            select: {
                id: true,
                name: true,
                gracePeriodMinutes: true,
                earlyDepartureGraceMinutes: true,
                isActive: true,
                createdAt: true,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "company.attendance_policy.update",
                entity: "AttendancePolicy",
                entityId: existing.id,
                before: {
                    name: existing.name,
                    gracePeriodMinutes: existing.gracePeriodMinutes,
                    earlyDepartureGraceMinutes:
                        existing.earlyDepartureGraceMinutes,
                },
                after: {
                    name: updated.name,
                    gracePeriodMinutes: updated.gracePeriodMinutes,
                    earlyDepartureGraceMinutes:
                        updated.earlyDepartureGraceMinutes,
                },
            },
        });

        return updated;
    });
}


export const attendanceSettingStatusInput = z.object({
    isActive: z.boolean(),
});

export async function updateWorkScheduleStatus(
    companyId: string,
    actorUserId: string,
    scheduleId: string,
    isActive: boolean,
) {
    const updated = await db.$transaction(async (tx) => {
        const existing = await tx.workSchedule.findFirst({
            where: {
                id: scheduleId,
                companyId,
            },
            include: {
                _count: {
                    select: { employees: true },
                },
            },
        });

        if (!existing) {
            throw new ApiError(404, "Work schedule not found");
        }

        if (!isActive) {
            const company = await tx.company.findUnique({
                where: { id: companyId },
                select: { defaultWorkScheduleId: true },
            });

            if (company?.defaultWorkScheduleId === existing.id) {
                throw new ApiError(
                    409,
                    "Change the company default schedule before deactivating this schedule",
                );
            }

            if (existing._count.employees > 0) {
                throw new ApiError(
                    409,
                    "Reassign employees before deactivating this schedule",
                );
            }
        }

        const updated = await tx.workSchedule.update({
            where: { id: existing.id },
            data: { isActive },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: isActive
                    ? "company.work_schedule.activate"
                    : "company.work_schedule.deactivate",
                entity: "WorkSchedule",
                entityId: existing.id,
                before: { isActive: existing.isActive },
                after: { isActive: updated.isActive },
            },
        });

        return updated;
    });
}

export async function updateAttendancePolicyStatus(
    companyId: string,
    actorUserId: string,
    policyId: string,
    isActive: boolean,
) {
    return db.$transaction(async (tx) => {
        const existing = await tx.attendancePolicy.findFirst({
            where: {
                id: policyId,
                companyId,
            },
            include: {
                _count: {
                    select: { employees: true },
                },
            },
        });

        if (!existing) {
            throw new ApiError(404, "Attendance policy not found");
        }

        if (!isActive) {
            const company = await tx.company.findUnique({
                where: { id: companyId },
                select: { defaultAttendancePolicyId: true },
            });

            if (company?.defaultAttendancePolicyId === existing.id) {
                throw new ApiError(
                    409,
                    "Change the company default policy before deactivating this policy",
                );
            }

            if (existing._count.employees > 0) {
                throw new ApiError(
                    409,
                    "Reassign employees before deactivating this policy",
                );
            }
        }

        const updated = await tx.attendancePolicy.update({
            where: { id: existing.id },
            data: { isActive },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: isActive
                    ? "company.attendance_policy.activate"
                    : "company.attendance_policy.deactivate",
                entity: "AttendancePolicy",
                entityId: existing.id,
                before: { isActive: existing.isActive },
                after: { isActive: updated.isActive },
            },
        });

        return updated;
    });
}

export const defaultAttendanceSettingsInput = z.object({
    workScheduleId: z.string().cuid().nullable().optional(),
    attendancePolicyId: z.string().cuid().nullable().optional(),
}).refine(
    (input) =>
        input.workScheduleId !== undefined ||
        input.attendancePolicyId !== undefined,
    {
        message: "At least one attendance setting must be provided",
    },
);

export async function updateDefaultAttendanceSettings(
    companyId: string,
    actorUserId: string,
    input: z.infer<typeof defaultAttendanceSettingsInput>,
) {
    return db.$transaction(async (tx) => {
        const company = await tx.company.findUnique({
            where: { id: companyId },
            select: {
                id: true,
                defaultWorkScheduleId: true,
                defaultAttendancePolicyId: true,
            },
        });

        if (!company) {
            throw new ApiError(404, "Company not found");
        }

        if (input.workScheduleId !== undefined && input.workScheduleId !== null) {
            const schedule = await tx.workSchedule.findFirst({
                where: {
                    id: input.workScheduleId,
                    companyId,
                    isActive: true,
                },
                select: { id: true },
            });

            if (!schedule) {
                throw new ApiError(404, "Work schedule not found");
            }
        }

        if (input.attendancePolicyId !== undefined && input.attendancePolicyId !== null) {
            const policy = await tx.attendancePolicy.findFirst({
                where: {
                    id: input.attendancePolicyId,
                    companyId,
                    isActive: true,
                },
                select: { id: true },
            });

            if (!policy) {
                throw new ApiError(404, "Attendance policy not found");
            }
        }

        const updated = await tx.company.update({
            where: { id: companyId },
            data: {
                ...(input.workScheduleId !== undefined && {
                    defaultWorkScheduleId: input.workScheduleId,
                }),
                ...(input.attendancePolicyId !== undefined && {
                    defaultAttendancePolicyId: input.attendancePolicyId,
                }),
            },
            select: {
                id: true,
                defaultWorkScheduleId: true,
                defaultAttendancePolicyId: true,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "company.attendance_settings.update",
                entity: "Company",
                entityId: companyId,
                before: {
                    defaultWorkScheduleId: company.defaultWorkScheduleId,
                    defaultAttendancePolicyId: company.defaultAttendancePolicyId,
                },
                after: {
                    defaultWorkScheduleId: updated.defaultWorkScheduleId,
                    defaultAttendancePolicyId: updated.defaultAttendancePolicyId,
                },
            },
        });

        return updated;
    });
}


export const employeeAttendanceSettingsInput = z.object({
    workScheduleId: z.string().cuid().nullable().optional(),
    attendancePolicyId: z.string().cuid().nullable().optional(),
}).refine(
    (input) =>
        input.workScheduleId !== undefined ||
        input.attendancePolicyId !== undefined,
    {
        message: "At least one attendance setting must be provided",
    },
);


export async function updateEmployeeAttendanceSettings(
    companyId: string,
    actorUserId: string,
    employeeId: string,
    input: z.infer<typeof employeeAttendanceSettingsInput>,
) {
    return db.$transaction(async (tx) => {
        const employee = await tx.employee.findFirst({
            where: {
                id: employeeId,
                companyId,
            },
            select: {
                id: true,
                workScheduleId: true,
                attendancePolicyId: true,
            },
        });

        if (!employee) {
            throw new ApiError(404, "Employee not found");
        }

        if (input.workScheduleId !== undefined && input.workScheduleId !== null) {
            const schedule = await tx.workSchedule.findFirst({
                where: {
                    id: input.workScheduleId,
                    companyId,
                    isActive: true,
                },
                select: { id: true },
            });

            if (!schedule) {
                throw new ApiError(404, "Work schedule not found");
            }
        }

        if (input.attendancePolicyId !== undefined && input.attendancePolicyId !== null) {
            const policy = await tx.attendancePolicy.findFirst({
                where: {
                    id: input.attendancePolicyId,
                    companyId,
                    isActive: true,
                },
                select: { id: true },
            });

            if (!policy) {
                throw new ApiError(404, "Attendance policy not found");
            }
        }

        const updated = await tx.employee.update({
            where: { id: employee.id },
            data: {
                ...(input.workScheduleId !== undefined && {
                    workScheduleId: input.workScheduleId,
                }),
                ...(input.attendancePolicyId !== undefined && {
                    attendancePolicyId: input.attendancePolicyId,
                }),
            },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                workScheduleId: true,
                attendancePolicyId: true,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "employee.attendance_settings.update",
                entity: "Employee",
                entityId: employee.id,
                before: {
                    workScheduleId: employee.workScheduleId,
                    attendancePolicyId: employee.attendancePolicyId,
                },
                after: {
                    workScheduleId: updated.workScheduleId,
                    attendancePolicyId: updated.attendancePolicyId,
                },
            },
        });

        return updated;
    });
}

export async function assignEmployeesToWorkSchedule(
    companyId: string,
    actorUserId: string,
    scheduleId: string,
    employeeIds: string[],
) {
    const schedule = await db.workSchedule.findFirst({
        where: { id: scheduleId, companyId },
        select: { id: true, name: true, isActive: true },
    });

    if (!schedule) {
        throw new ApiError(404, "Work schedule not found");
    }

    await db.$transaction(async (tx) => {
        await tx.employee.updateMany({
            where: {
                companyId,
                id: { in: employeeIds },
            },
            data: { workScheduleId: scheduleId },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "company.work_schedule.assign_employees",
                entity: "WorkSchedule",
                entityId: scheduleId,
                after: { employeeIds },
            },
        });
    });

    let generated = { createdCount: 0, employeeCount: employeeIds.length };
    if (schedule.isActive && employeeIds.length > 0) {
        generated = await generateShiftsForWeek({
            companyId,
            employeeIds,
        });
    }

    return {
        scheduleId,
        assignedCount: employeeIds.length,
        generatedShiftsCount: generated.createdCount,
    };
}
