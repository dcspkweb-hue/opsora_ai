
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

export const attendanceExceptionFilters = z.object({
    status: z
        .enum(["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"])
        .optional(),
    type: z
        .enum([
            "UNSCHEDULED_ATTENDANCE",
            "MISSING_CLOCK_OUT",
            "UNMAPPED_BIOMETRIC_PUNCH",
            "FAILED_BIOMETRIC_PUNCH",
            "INVALID_BIOMETRIC_PUNCH",
            "OUTSIDE_SCHEDULE",
            "EARLY_DEPARTURE",
            "INCOMPLETE_ATTENDANCE",
        ])
        .optional(),
    employeeId: z.string().cuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const updateAttendanceExceptionInput = z.object({
    status: z.enum(["UNDER_REVIEW", "RESOLVED", "DISMISSED"]),
    resolutionNote: z.string().trim().max(1000).nullable().optional(),
});


type AttendanceExceptionRole = "OWNER" | "ADMIN" | "MANAGER";

export async function getAttendanceExceptions(
    companyId: string,
    userId: string,
    role: AttendanceExceptionRole,
    filters: z.infer<typeof attendanceExceptionFilters>,
) {
    let allowedLocationIds: string[] | null = null;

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

    return db.attendanceException.findMany({
        where: {
            companyId,
            ...(filters.status ? { status: filters.status } : {}),
            ...(filters.type ? { type: filters.type } : {}),
            ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
            ...(allowedLocationIds !== null
                ? {
                    OR: [
                        {
                            employee: {
                                is: {
                                    locationId: { in: allowedLocationIds },
                                },
                            },
                        },
                        {
                            employeeId: null,
                            biometricPunch: {
                                is: {
                                    device: {
                                        is: {
                                            locationId: { in: allowedLocationIds },
                                        },
                                    },
                                },
                            },
                        },
                    ],
                }
                : {}),
        },
        include: {
            employee: {
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    email: true,
                    location: {
                        select: { id: true, name: true },
                    },
                },
            },
            attendance: {
                select: {
                    id: true,
                    clockIn: true,
                    clockOut: true,
                    source: true,
                },
            },
            shift: {
                select: {
                    id: true,
                    startsAt: true,
                    endsAt: true,
                    status: true,
                },
            },
            biometricPunch: {
                select: {
                    id: true,
                    pin: true,
                    occurredAt: true,
                    status: true,
                    errorMessage: true,
                },
            },
            resolvedByUser: {
                select: {
                    id: true,
                    name: true,
                },
            },
        },
        orderBy: [
            { occurredAt: "desc" },
            { createdAt: "desc" },
        ],
        take: filters.limit,
    });
}


export async function detectMissingClockOutExceptions(
    companyId: string,
    now = new Date(),
    limit = 500,
) {
    const openAttendances = await db.attendance.findMany({
        where: {
            companyId,
            clockOut: null,
            shiftId: { not: null },
            shift: {
                is: {
                    endsAt: { lt: now },
                    status: { not: "CANCELLED" },
                },
            },
        },
        select: {
            id: true,
            companyId: true,
            employeeId: true,
            clockIn: true,
            shiftId: true,
            shift: {
                select: {
                    endsAt: true,
                },
            },
        },
        orderBy: { clockIn: "asc" },
        take: Math.min(Math.max(limit, 1), 500),
    });

    let createdCount = 0;

    for (const attendance of openAttendances) {
        if (!attendance.shift || !attendance.shiftId) {
            continue;
        }

        const dedupeKey =
            `attendance:${attendance.id}:MISSING_CLOCK_OUT`;

        await db.$transaction(async (tx) => {
            const created = await tx.attendanceException.createMany({
                data: [{
                    companyId,
                    employeeId: attendance.employeeId,
                    attendanceId: attendance.id,
                    shiftId: attendance.shiftId,
                    type: "MISSING_CLOCK_OUT",
                    status: "OPEN",
                    dedupeKey,
                    occurredAt: attendance.shift!.endsAt,
                    description:
                        "Scheduled shift ended, but attendance has no clock-out.",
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
                    "Created missing clock-out exception could not be found.",
                );
            }

            await tx.auditLog.create({
                data: {
                    companyId,
                    action: "attendance.exception.create",
                    entity: "AttendanceException",
                    entityId: exception.id,
                    after: {
                        type: "MISSING_CLOCK_OUT",
                        attendanceId: attendance.id,
                        employeeId: attendance.employeeId,
                        shiftId: attendance.shiftId,
                    },
                },
            });

            createdCount++;
        });
    }

    return {
        checked: openAttendances.length,
        created: createdCount,
    };
}

export async function runMissingClockOutDetection(now = new Date()) {
    const companies = await db.company.findMany({
        select: { id: true },
    });

    const summary = {
        companiesChecked: 0,
        companiesFailed: 0,
        attendancesChecked: 0,
        exceptionsCreated: 0,
    };

    for (const company of companies) {
        try {
            const result = await detectMissingClockOutExceptions(
                company.id,
                now,
            );

            summary.companiesChecked++;
            summary.attendancesChecked += result.checked;
            summary.exceptionsCreated += result.created;
        } catch (error) {
            summary.companiesFailed++;

            console.error(
                `[attendance] Missing clock-out detection failed for company ${company.id}:`,
                error,
            );
        }
    }

    return summary;
}


export async function updateAttendanceException(
    companyId: string,
    exceptionId: string,
    actorUserId: string,
    role: AttendanceExceptionRole,
    input: z.infer<typeof updateAttendanceExceptionInput>,
) {
    return db.$transaction(async (tx) => {
        const existing = await tx.attendanceException.findFirst({
            where: {
                id: exceptionId,
                companyId,
            },
            include: {
                employee: {
                    select: {
                        locationId: true,
                    },
                },
                biometricPunch: {
                    select: {
                        device: {
                            select: {
                                locationId: true,
                            },
                        },
                    },
                },
            },
        });

        if (!existing) {
            throw new ApiError(404, "Attendance exception not found.");
        }

        if (role === "MANAGER") {
            const exceptionLocationId =
                existing.employee?.locationId ??
                existing.biometricPunch?.device.locationId;

            if (!exceptionLocationId) {
                throw new ApiError(
                    403,
                    "You cannot manage this attendance exception.",
                );
            }

            const scope = await tx.managerScope.findFirst({
                where: {
                    userId: actorUserId,
                    locationId: exceptionLocationId,
                    location: { companyId },
                },
                select: { id: true },
            });

            if (!scope) {
                throw new ApiError(
                    403,
                    "You do not have access to this branch.",
                );
            }
        }

        const isFinal =
            input.status === "RESOLVED" ||
            input.status === "DISMISSED";

        const updated = await tx.attendanceException.update({
            where: { id: existing.id },
            data: {
                status: input.status,
                resolutionNote:
                    input.resolutionNote === undefined
                        ? existing.resolutionNote
                        : input.resolutionNote,
                resolvedByUserId: isFinal ? actorUserId : null,
                resolvedAt: isFinal ? new Date() : null,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "attendance.exception.update",
                entity: "AttendanceException",
                entityId: existing.id,
                before: {
                    status: existing.status,
                    resolutionNote: existing.resolutionNote,
                    resolvedByUserId: existing.resolvedByUserId,
                    resolvedAt: existing.resolvedAt,
                },
                after: {
                    status: updated.status,
                    resolutionNote: updated.resolutionNote,
                    resolvedByUserId: updated.resolvedByUserId,
                    resolvedAt: updated.resolvedAt,
                },
            },
        });

        return updated;
    });
}
