
import "server-only";

import { db } from "@/server/db";
import { dateKeyIn } from "@/modules/attendance/calendar";
import { Prisma } from "@/generated/prisma/client";

const MAX_RETRIES = 3;

function isRetryableTransactionError(error: unknown) {
    return (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034"
    );
}

async function processOnePunch(punchId: string) {
    return db.$transaction(
        async (tx) => {
            const punch = await tx.biometricPunch.findUnique({
                where: { id: punchId },
                select: {
                    id: true,
                    companyId: true,
                    deviceId: true,
                    pin: true,
                    occurredAt: true,
                    punchType: true,
                    status: true,
                },
            });

            if (!punch || punch.status !== "PENDING") {
                return "skipped" as const;
            }

            const mapping = await tx.biometricEmployeeMapping.findUnique({
                where: {
                    deviceId_pin: {
                        deviceId: punch.deviceId,
                        pin: punch.pin,
                    },
                },
                select: {
                    employeeId: true,
                    employee: {
                        select: {
                            id: true,
                            status: true,
                        },
                    },
                },
            });

            if (!mapping) {
                // Keep unmapped PINs pending for an administrator.
                // Create one exception per punch, even if polling repeats.
                const created = await tx.attendanceException.createMany({
                    data: [{
                        companyId: punch.companyId,
                        biometricPunchId: punch.id,
                        type: "UNMAPPED_BIOMETRIC_PUNCH",
                        status: "OPEN",
                        dedupeKey: `biometric-punch:${punch.id}:UNMAPPED_BIOMETRIC_PUNCH`,
                        occurredAt: punch.occurredAt,
                        description: `Biometric PIN ${punch.pin} is not mapped to an employee.`,
                    }],
                    skipDuplicates: true,
                });

                if (created.count === 1) {
                    const exception = await tx.attendanceException.findUnique({
                        where: {
                            companyId_dedupeKey: {
                                companyId: punch.companyId,
                                dedupeKey: `biometric-punch:${punch.id}:UNMAPPED_BIOMETRIC_PUNCH`,
                            },
                        },
                        select: { id: true },
                    });

                    if (!exception) {
                        throw new Error("Created attendance exception could not be found.");
                    }

                    await tx.auditLog.create({
                        data: {
                            companyId: punch.companyId,
                            action: "attendance.exception.create",
                            entity: "AttendanceException",
                            entityId: exception.id,
                            after: {
                                type: "UNMAPPED_BIOMETRIC_PUNCH",
                                biometricPunchId: punch.id,
                                pin: punch.pin,
                            },
                        },
                    });
                }

                return "unmapped" as const;
            }

            const employeeId = mapping.employeeId;

            // Serialize attendance processing for this employee.
            const lockedEmployees =
                await tx.$queryRaw<Array<{ id: string; status: string }>>`
                                                                    SELECT "id", "status"
                                                                    FROM "Employee"
                                                                    WHERE "id" = ${employeeId}
                                                                        AND "companyId" = ${punch.companyId}
                                                                    FOR UPDATE
                                                                    `;

            const lockedEmployee = lockedEmployees[0];

            if (!lockedEmployee || lockedEmployee.status !== "ACTIVE") {
                await tx.biometricPunch.update({
                    where: { id: punch.id },
                    data: {
                        status: "IGNORED",
                        errorMessage: "Mapped employee is missing or inactive.",
                        processedAt: new Date(),
                    },
                });

                return "ignored" as const;
            }

            const isClockIn = punch.punchType === "0" || punch.punchType === "4";
            const isClockOut = punch.punchType === "1" || punch.punchType === "5";

            const flagInvalidPunch = async (reason: string) => {
                const dedupeKey = `biometric-punch:${punch.id}:INVALID_BIOMETRIC_PUNCH`;

                await tx.biometricPunch.update({
                    where: { id: punch.id },
                    data: {
                        status: "IGNORED",
                        errorMessage: reason,
                        processedAt: new Date(),
                    },
                });

                const created = await tx.attendanceException.createMany({
                    data: [{
                        companyId: punch.companyId,
                        employeeId,
                        biometricPunchId: punch.id,
                        type: "INVALID_BIOMETRIC_PUNCH",
                        status: "OPEN",
                        dedupeKey,
                        occurredAt: punch.occurredAt,
                        description: `${reason} Attendance was not changed.`,
                    }],
                    skipDuplicates: true,
                });

                if (created.count === 1) {
                    const exception = await tx.attendanceException.findUnique({
                        where: {
                            companyId_dedupeKey: {
                                companyId: punch.companyId,
                                dedupeKey,
                            },
                        },
                        select: { id: true },
                    });

                    if (!exception) {
                        throw new Error("Created attendance exception could not be found.");
                    }

                    await tx.auditLog.create({
                        data: {
                            companyId: punch.companyId,
                            action: "attendance.exception.create",
                            entity: "AttendanceException",
                            entityId: exception.id,
                            after: {
                                type: "INVALID_BIOMETRIC_PUNCH",
                                biometricPunchId: punch.id,
                                employeeId,
                                state: punch.punchType,
                                reason,
                            },
                        },
                    });
                }

                return "ignored" as const;
            };

            if (!isClockIn && !isClockOut) {
                return flagInvalidPunch(
                    `Unsupported K40 attendance state: ${punch.punchType ?? "missing"}.`,
                );
            }

            const employeeSettings = await tx.employee.findFirst({
                where: {
                    id: employeeId,
                    companyId: punch.companyId,
                },
                select: {
                    company: {
                        select: {
                            timezone: true,
                        },
                    },
                    attendancePolicy: {
                        select: {
                            gracePeriodMinutes: true,
                        },
                    },
                },
            });

            const gracePeriodMinutes =
                employeeSettings?.attendancePolicy?.gracePeriodMinutes ?? 0;

            const openAttendance = await tx.attendance.findFirst({
                where: {
                    companyId: punch.companyId,
                    employeeId,
                    status: "OPEN",
                },
                orderBy: { clockIn: "desc" },
                select: {
                    id: true,
                    clockIn: true,
                    shiftId: true,
                    shift: {
                        select: { endsAt: true },
                    },
                },
            });

            if (openAttendance) {
                if (punch.occurredAt <= openAttendance.clockIn) {
                    await tx.biometricPunch.update({
                        where: { id: punch.id },
                        data: {
                            status: "IGNORED",
                            errorMessage:
                                "Punch timestamp is not later than the open attendance clock-in.",
                            processedAt: new Date(),
                        },
                    });

                    return "ignored" as const;
                }

                if (isClockIn) {
                    const timezone = employeeSettings?.company?.timezone || "Asia/Karachi";
                    const existingDayKey = dateKeyIn(openAttendance.clockIn, timezone);
                    const punchDayKey = dateKeyIn(punch.occurredAt, timezone);
                    const isOvernightInProgress = Boolean(
                        openAttendance.shift?.endsAt &&
                        openAttendance.shift.endsAt > punch.occurredAt,
                    );

                    if (existingDayKey < punchDayKey && !isOvernightInProgress) {
                        const closed = await tx.attendance.updateMany({
                            where: {
                                id: openAttendance.id,
                                companyId: punch.companyId,
                                employeeId,
                                status: "OPEN",
                            },
                            data: { status: "MISSING_CHECKOUT" },
                        });

                        if (closed.count !== 1) {
                            throw new Error("Attendance was changed concurrently.");
                        }

                        await tx.attendanceException.upsert({
                            where: {
                                companyId_dedupeKey: {
                                    companyId: punch.companyId,
                                    dedupeKey: `missing-clock-out:${openAttendance.id}`,
                                },
                            },
                            create: {
                                companyId: punch.companyId,
                                employeeId,
                                attendanceId: openAttendance.id,
                                shiftId: openAttendance.shiftId,
                                type: "MISSING_CLOCK_OUT",
                                status: "OPEN",
                                description:
                                    "Biometric check-in received on a new workday without a prior clock-out.",
                                dedupeKey: `missing-clock-out:${openAttendance.id}`,
                                occurredAt: punch.occurredAt,
                            },
                            update: {},
                        });

                        await tx.auditLog.create({
                            data: {
                                companyId: punch.companyId,
                                action: "attendance.auto_missing_checkout",
                                entity: "Attendance",
                                entityId: openAttendance.id,
                                before: { status: "OPEN", clockOut: null },
                                after: { status: "MISSING_CHECKOUT", clockOut: null },
                            },
                        });
                    } else {
                        return flagInvalidPunch(
                            "Check-in received while an attendance session is already open.",
                        );
                    }
                } else {
                    const updated = await tx.attendance.updateMany({
                        where: {
                            id: openAttendance.id,
                            companyId: punch.companyId,
                            employeeId,
                            status: "OPEN",
                        },
                        data: {
                            clockOut: punch.occurredAt,
                            status: "COMPLETED",
                        },
                    });

                    if (updated.count !== 1) {
                        throw new Error("Attendance was changed concurrently.");
                    }

                    await tx.biometricPunch.update({
                        where: { id: punch.id },
                        data: {
                            attendanceId: openAttendance.id,
                            status: "PROCESSED",
                            processedAt: new Date(),
                            errorMessage: null,
                        },
                    });

                    return "clocked_out" as const;
                }
            }

            // Do not let a delayed event alter an already completed session.
            const latestAttendance = await tx.attendance.findFirst({
                where: {
                    companyId: punch.companyId,
                    employeeId,
                },
                orderBy: { clockIn: "desc" },
                select: {
                    clockIn: true,
                    clockOut: true,
                },
            });

            if (
                latestAttendance &&
                (
                    punch.occurredAt <= latestAttendance.clockIn ||
                    (
                        latestAttendance.clockOut !== null &&
                        punch.occurredAt <= latestAttendance.clockOut
                    )
                )
            ) {
                await tx.biometricPunch.update({
                    where: { id: punch.id },
                    data: {
                        status: "IGNORED",
                        errorMessage:
                            "Out-of-order punch arrived after a newer attendance event.",
                        processedAt: new Date(),
                    },
                });

                return "ignored" as const;
            }

            if (isClockOut) {
                return flagInvalidPunch(
                    "Check-out received without an open attendance session.",
                );
            }

            const activeShift = await tx.shift.findFirst({
                where: {
                    companyId: punch.companyId,
                    employeeId,
                    status: { not: "CANCELLED" },
                    startsAt: { lte: punch.occurredAt },
                    endsAt: { gt: punch.occurredAt },
                },
                orderBy: { startsAt: "desc" },
                select: {
                    id: true,
                    startsAt: true,
                },
            });

            const gracePeriodMs = gracePeriodMinutes * 60 * 1000;

            const minutesLate = activeShift
                ? Math.max(
                    0,
                    Math.ceil(
                        (
                            punch.occurredAt.getTime() -
                            activeShift.startsAt.getTime() -
                            gracePeriodMs
                        ) / 60000,
                    ),
                )
                : 0;

            const attendance = await tx.attendance.create({
                data: {
                    companyId: punch.companyId,
                    employeeId,
                    shiftId: activeShift?.id ?? null,
                    clockIn: punch.occurredAt,
                    minutesLate,
                    source: "biometric",
                },
                select: { id: true },
            });

            if (!activeShift) {
                const dedupeKey = `attendance:${attendance.id}:UNSCHEDULED_ATTENDANCE`;

                const created = await tx.attendanceException.createMany({
                    data: [{
                        companyId: punch.companyId,
                        employeeId,
                        attendanceId: attendance.id,
                        biometricPunchId: punch.id,
                        type: "UNSCHEDULED_ATTENDANCE",
                        status: "OPEN",
                        dedupeKey,
                        occurredAt: punch.occurredAt,
                        description: "Attendance was recorded without a matching scheduled shift.",
                    }],
                    skipDuplicates: true,
                });

                if (created.count === 1) {
                    const exception = await tx.attendanceException.findUnique({
                        where: {
                            companyId_dedupeKey: {
                                companyId: punch.companyId,
                                dedupeKey,
                            },
                        },
                        select: { id: true },
                    });

                    if (!exception) {
                        throw new Error("Created attendance exception could not be found.");
                    }

                    await tx.auditLog.create({
                        data: {
                            companyId: punch.companyId,
                            action: "attendance.exception.create",
                            entity: "AttendanceException",
                            entityId: exception.id,
                            after: {
                                type: "UNSCHEDULED_ATTENDANCE",
                                attendanceId: attendance.id,
                                employeeId,
                                biometricPunchId: punch.id,
                            },
                        },
                    });
                }
            }

            await tx.biometricPunch.update({
                where: { id: punch.id },
                data: {
                    attendanceId: attendance.id,
                    status: "PROCESSED",
                    processedAt: new Date(),
                    errorMessage: null,
                },
            });

            return "clocked_in" as const;
        },
        {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
            // A few round trips to a remote database can pass the 5 s default (P2028).
            maxWait: 10_000,
            timeout: 15_000,
        },
    );
}

export async function processPendingBiometricPunches(
    companyId: string,
    deviceId: string,
    limit = 500,
    options: { budgetMs?: number } = {},
) {
    // Each punch is its own Serializable transaction with several round trips,
    // so a long backlog can take minutes. Callers running inside a request can
    // pass a time budget; punches left over stay PENDING for the next run.
    const deadline = options.budgetMs ? Date.now() + options.budgetMs : null;

    const device = await db.biometricDevice.findFirst({
        where: {
            id: deviceId,
            companyId,
        },
        select: { id: true },
    });

    if (!device) {
        throw new Error("Biometric device not found.");
    }

    const pending = await db.biometricPunch.findMany({
        where: {
            companyId,
            deviceId,
            status: "PENDING",
        },
        orderBy: [
            { occurredAt: "asc" },
            { receivedAt: "asc" },
            { id: "asc" },
        ],
        take: Math.min(Math.max(limit, 1), 500),
        select: { id: true },
    });

    const summary = {
        checked: pending.length,
        clockedIn: 0,
        clockedOut: 0,
        ignored: 0,
        unmapped: 0,
        skipped: 0,
        failed: 0,
        remaining: 0,
    };

    for (const [index, item] of pending.entries()) {
        if (deadline !== null && Date.now() > deadline) {
            summary.remaining = pending.length - index;
            break;
        }

        let result: string | null = null;

        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                result = await processOnePunch(item.id);
                break;
            } catch (error) {
                if (
                    isRetryableTransactionError(error) &&
                    attempt < MAX_RETRIES
                ) {
                    continue;
                }

                console.error(
                    `[biometric] Failed to process punch ${item.id}:`,
                    error,
                );

                await db.$transaction(async (tx) => {
                    const updated = await tx.biometricPunch.updateMany({
                        where: {
                            id: item.id,
                            status: "PENDING",
                        },
                        data: {
                            status: "FAILED",
                            errorMessage: "Attendance processing failed. Check server logs.",
                        },
                    });

                    if (updated.count !== 1) {
                        return;
                    }

                    const punch = await tx.biometricPunch.findUnique({
                        where: { id: item.id },
                        select: {
                            id: true,
                            companyId: true,
                            pin: true,
                            occurredAt: true,
                        },
                    });

                    if (!punch) {
                        throw new Error("Failed biometric punch could not be found.");
                    }

                    const dedupeKey = `biometric-punch:${punch.id}:FAILED_BIOMETRIC_PUNCH`;

                    const created = await tx.attendanceException.createMany({
                        data: [{
                            companyId: punch.companyId,
                            biometricPunchId: punch.id,
                            type: "FAILED_BIOMETRIC_PUNCH",
                            status: "OPEN",
                            dedupeKey,
                            occurredAt: punch.occurredAt,
                            description: `Biometric punch processing failed for PIN ${punch.pin}. Check server logs.`,
                        }],
                        skipDuplicates: true,
                    });

                    if (created.count === 1) {
                        const exception = await tx.attendanceException.findUnique({
                            where: {
                                companyId_dedupeKey: {
                                    companyId: punch.companyId,
                                    dedupeKey,
                                },
                            },
                            select: { id: true },
                        });

                        if (!exception) {
                            throw new Error("Created attendance exception could not be found.");
                        }

                        await tx.auditLog.create({
                            data: {
                                companyId: punch.companyId,
                                action: "attendance.exception.create",
                                entity: "AttendanceException",
                                entityId: exception.id,
                                after: {
                                    type: "FAILED_BIOMETRIC_PUNCH",
                                    biometricPunchId: punch.id,
                                    pin: punch.pin,
                                },
                            },
                        });
                    }
                });

                summary.failed++;
            }
        }

        switch (result) {
            case "clocked_in":
                summary.clockedIn++;
                break;
            case "clocked_out":
                summary.clockedOut++;
                break;
            case "ignored":
                summary.ignored++;
                break;
            case "unmapped":
                summary.unmapped++;
                break;
            case "skipped":
                summary.skipped++;
                break;
        }
    }

    return summary;
}

import { isRecoverableIgnoredPunch } from "./eligibility";
export { isRecoverableIgnoredPunch };

export async function reprocessIgnoredBiometricPunch(
    companyId: string,
    actorUserId: string,
    actorRole: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE",
    punchId: string,
) {
    if (actorRole !== "OWNER" && actorRole !== "ADMIN") {
        throw new Error("Only owners and admins can reprocess ignored biometric punches.");
    }

    const punch = await db.biometricPunch.findFirst({
        where: { id: punchId, companyId },
        select: {
            id: true,
            status: true,
            punchType: true,
            errorMessage: true,
            occurredAt: true,
        },
    });

    if (!punch) {
        throw new Error("Biometric punch not found.");
    }

    if (!isRecoverableIgnoredPunch(punch)) {
        throw new Error("This biometric punch is not eligible for recovery.");
    }

    // Atomically claim the IGNORED punch as PENDING so repeated requests cannot double-process.
    const claimed = await db.biometricPunch.updateMany({
        where: {
            id: punch.id,
            companyId,
            status: "IGNORED",
        },
        data: {
            status: "PENDING",
            errorMessage: null,
        },
    });

    if (claimed.count !== 1) {
        throw new Error("Biometric punch was already reprocessed.");
    }

    let outcome: Awaited<ReturnType<typeof processOnePunch>> | undefined;
    let lastError: unknown;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            outcome = await processOnePunch(punch.id);
            lastError = undefined;
            break;
        } catch (err) {
            lastError = err;
            if (!isRetryableTransactionError(err) || attempt === MAX_RETRIES) {
                break;
            }
        }
    }

    if (lastError !== undefined) {
        const message =
            lastError instanceof Error
                ? lastError.message
                : "Failed to reprocess biometric punch.";
        await db.$transaction(async (tx) => {
            await tx.biometricPunch.updateMany({
                where: {
                    id: punch.id,
                    companyId,
                    status: "PENDING",
                },
                data: {
                    status: "FAILED",
                    errorMessage: message,
                },
            });
            await tx.auditLog.create({
                data: {
                    companyId,
                    userId: actorUserId,
                    action: "biometric.punch.reprocess_failed",
                    entity: "BiometricPunch",
                    entityId: punch.id,
                    before: {
                        status: "IGNORED",
                        errorMessage: punch.errorMessage,
                    },
                    after: {
                        status: "FAILED",
                        errorMessage: message,
                    },
                },
            });
        });
        throw lastError;
    }

    const updatedPunch = await db.biometricPunch.findUnique({
        where: { id: punch.id },
        select: {
            id: true,
            status: true,
            attendanceId: true,
            errorMessage: true,
        },
    });

    if (outcome !== "clocked_in" || updatedPunch?.status !== "PROCESSED") {
        const failureReason =
            updatedPunch?.errorMessage ??
            `Punch could not be reprocessed (outcome: ${outcome}).`;
        await db.$transaction(async (tx) => {
            await tx.biometricPunch.updateMany({
                where: {
                    id: punch.id,
                    companyId,
                    status: "PENDING",
                },
                data: {
                    status: "FAILED",
                    errorMessage: failureReason,
                },
            });
            await tx.auditLog.create({
                data: {
                    companyId,
                    userId: actorUserId,
                    action: "biometric.punch.reprocess_failed",
                    entity: "BiometricPunch",
                    entityId: punch.id,
                    before: {
                        status: "IGNORED",
                        errorMessage: punch.errorMessage,
                    },
                    after: {
                        status: updatedPunch?.status === "PENDING" ? "FAILED" : (updatedPunch?.status ?? outcome),
                        errorMessage: failureReason,
                    },
                },
            });
        });
        throw new Error(failureReason);
    }

    try {
        await db.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "biometric.punch.reprocess",
                entity: "BiometricPunch",
                entityId: punch.id,
                before: {
                    status: "IGNORED",
                    errorMessage: punch.errorMessage,
                },
                after: {
                    status: updatedPunch.status,
                    attendanceId: updatedPunch.attendanceId,
                    occurredAt: punch.occurredAt.toISOString(),
                },
            },
        });
    } catch (auditError) {
        console.error("Failed to record biometric.punch.reprocess audit log:", auditError);
    }

    return updatedPunch;
}

/**
 * Manually process a single PENDING punch (OWNER/ADMIN).
 * Uses the same canonical `processOnePunch` and P2034 retry behavior as batch processing.
 */
export async function processSinglePendingPunch(
    companyId: string,
    deviceId: string,
    punchId: string,
    actorUserId: string,
) {
    const punch = await db.biometricPunch.findFirst({
        where: {
            id: punchId,
            deviceId,
            companyId,
        },
        select: {
            id: true,
            status: true,
            pin: true,
            occurredAt: true,
            errorMessage: true,
        },
    });

    if (!punch) {
        throw new Error("Biometric punch not found.");
    }

    if (punch.status !== "PENDING") {
        throw new Error(
            `Only PENDING punches can be processed manually (current status: ${punch.status}).`,
        );
    }

    let outcome: Awaited<ReturnType<typeof processOnePunch>> | undefined;
    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            outcome = await processOnePunch(punch.id);
            lastError = undefined;
            break;
        } catch (error) {
            lastError = error;
            if (!isRetryableTransactionError(error) || attempt === MAX_RETRIES) {
                break;
            }
        }
    }

    if (lastError !== undefined) {
        const message =
            lastError instanceof Error
                ? lastError.message
                : "Attendance processing failed. Check server logs.";

        await db.$transaction(async (tx) => {
            const updated = await tx.biometricPunch.updateMany({
                where: {
                    id: punch.id,
                    companyId,
                    status: "PENDING",
                },
                data: {
                    status: "FAILED",
                    errorMessage: "Attendance processing failed. Check server logs.",
                },
            });

            if (updated.count === 1) {
                const dedupeKey = `biometric-punch:${punch.id}:FAILED_BIOMETRIC_PUNCH`;
                await tx.attendanceException.createMany({
                    data: [{
                        companyId,
                        biometricPunchId: punch.id,
                        type: "FAILED_BIOMETRIC_PUNCH",
                        status: "OPEN",
                        dedupeKey,
                        occurredAt: punch.occurredAt,
                        description: `Manual biometric punch processing failed for PIN ${punch.pin}. Check server logs.`,
                    }],
                    skipDuplicates: true,
                });

                await tx.auditLog.create({
                    data: {
                        companyId,
                        userId: actorUserId,
                        action: "biometric.punch.manual_process_failed",
                        entity: "BiometricPunch",
                        entityId: punch.id,
                        before: { status: "PENDING" },
                        after: { status: "FAILED", errorMessage: message },
                    },
                });
            }
        });

        throw lastError;
    }

    const updatedPunch = await db.biometricPunch.findUnique({
        where: { id: punch.id },
        select: {
            id: true,
            pin: true,
            status: true,
            errorMessage: true,
            processedAt: true,
            attendanceId: true,
        },
    });

    try {
        await db.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "biometric.punch.manual_process",
                entity: "BiometricPunch",
                entityId: punch.id,
                before: { status: "PENDING" },
                after: {
                    outcome,
                    status: updatedPunch?.status ?? outcome,
                    attendanceId: updatedPunch?.attendanceId ?? null,
                    errorMessage: updatedPunch?.errorMessage ?? null,
                },
            },
        });
    } catch (auditError) {
        console.error("[biometric] Failed to log manual_process audit:", auditError);
    }

    return {
        outcome,
        punch: updatedPunch,
    };
}
