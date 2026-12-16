
import "server-only";

import { db } from "@/server/db";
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

            const openAttendance = await tx.attendance.findFirst({
                where: {
                    companyId: punch.companyId,
                    employeeId,
                    clockOut: null,
                },
                orderBy: { clockIn: "desc" },
                select: {
                    id: true,
                    clockIn: true,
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

                const updated = await tx.attendance.updateMany({
                    where: {
                        id: openAttendance.id,
                        companyId: punch.companyId,
                        employeeId,
                        clockOut: null,
                    },
                    data: {
                        clockOut: punch.occurredAt,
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

            const gracePeriodMs = 5 * 60 * 1000;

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
        },
    );
}

export async function processPendingBiometricPunches(
    companyId: string,
    deviceId: string,
    limit = 500,
) {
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
    };

    for (const item of pending) {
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

                await db.biometricPunch.updateMany({
                    where: {
                        id: item.id,
                        status: "PENDING",
                    },
                    data: {
                        status: "FAILED",
                        errorMessage: "Attendance processing failed. Check server logs.",
                    },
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
