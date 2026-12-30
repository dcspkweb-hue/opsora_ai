
import "server-only";

import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";
import {
    processPendingBiometricPunches,
    processSinglePendingPunch,
} from "./processor";
import { z } from "zod";

function assertAdmin(session: Session) {
    if (session.role !== "OWNER" && session.role !== "ADMIN") {
        throw new ApiError(
            403,
            "Only owners and admins can view biometric punch history",
        );
    }
}

export async function listBiometricPunches(
    session: Session,
    deviceId: string,
    page = 1,
    pageSize = 20,
) {
    assertAdmin(session);

    const device = await db.biometricDevice.findFirst({
        where: {
            id: deviceId,
            companyId: session.companyId,
        },
        select: { id: true },
    });

    if (!device) {
        throw new ApiError(404, "Biometric device not found");
    }

    const safePage = Math.max(1, Math.floor(page));
    const safePageSize = Math.min(100, Math.max(1, Math.floor(pageSize)));

    const where = {
        companyId: session.companyId,
        deviceId,
    };

    const [items, total] = await Promise.all([
        db.biometricPunch.findMany({
            where,
            select: {
                id: true,
                pin: true,
                occurredAt: true,
                receivedAt: true,
                punchType: true,
                status: true,
                errorMessage: true,
                processedAt: true,
                attendanceId: true,
                agent: {
                    select: {
                        name: true,
                    },
                },
                device: {
                    select: {
                        name: true,
                    },
                },
            },
            orderBy: [
                { occurredAt: "desc" },
                { receivedAt: "desc" },
            ],
            skip: (safePage - 1) * safePageSize,
            take: safePageSize,
        }),
        db.biometricPunch.count({ where }),
    ]);

    const pendingPunches = await db.biometricPunch.findMany({
        where: {
            companyId: session.companyId,
            deviceId,
            status: "PENDING",
        },
        select: {
            pin: true,
            occurredAt: true,
        },
        orderBy: {
            occurredAt: "asc",
        },
    });

    const pendingPins = [...new Set(
        pendingPunches.map((punch) => punch.pin),
    )];

    const pendingMappings = pendingPins.length
        ? await db.biometricEmployeeMapping.findMany({
            where: {
                companyId: session.companyId,
                deviceId,
                pin: { in: pendingPins },
            },
            select: { pin: true },
        })
        : [];

    const mappedPins = new Set(
        pendingMappings.map((mapping) => mapping.pin),
    );

    const unmappedPinMap = new Map<
        string,
        { count: number; firstPunchAt: Date; lastPunchAt: Date }
    >();

    for (const punch of pendingPunches) {
        if (mappedPins.has(punch.pin)) continue;

        const existing = unmappedPinMap.get(punch.pin);

        if (!existing) {
            unmappedPinMap.set(punch.pin, {
                count: 1,
                firstPunchAt: punch.occurredAt,
                lastPunchAt: punch.occurredAt,
            });
        } else {
            existing.count += 1;
            existing.lastPunchAt = punch.occurredAt;
        }
    }

    const unmappedPins = [...unmappedPinMap.entries()].map(
        ([pin, data]) => ({
            pin,
            pendingCount: data.count,
            firstPunchAt: data.firstPunchAt,
            lastPunchAt: data.lastPunchAt,
        }),
    );

    const pins = [...new Set(items.map((item) => item.pin))];

    const mappings = pins.length
        ? await db.biometricEmployeeMapping.findMany({
            where: {
                companyId: session.companyId,
                deviceId,
                pin: { in: pins },
            },
            select: {
                pin: true,
                employee: {
                    select: {
                        firstName: true,
                        lastName: true,
                        jobTitle: true,
                    },
                },
            },
        })
        : [];

    const employeeByPin = new Map(
        mappings.map((mapping) => [mapping.pin, mapping.employee]),
    );

    return {
        items: items.map((item) => ({
            ...item,
            employee: employeeByPin.get(item.pin) ?? null,
        })),
        pagination: {
            page: safePage,
            pageSize: safePageSize,
            total,
            totalPages: Math.ceil(total / safePageSize),
        },
        unmappedPins,
    };
}

export async function retryFailedBiometricPunch(
    session: Session,
    deviceId: string,
    punchId: string,
) {
    assertAdmin(session);

    const result = await db.biometricPunch.updateMany({
        where: {
            id: punchId,
            deviceId,
            companyId: session.companyId,
            status: "FAILED",
        },
        data: {
            status: "PENDING",
            errorMessage: null,
            processedAt: null,
        },
    });

    if (result.count !== 1) {
        throw new ApiError(
            409,
            "Punch is not available for retry. It may already have been processed or changed.",
        );
    }

    const processing = await processPendingBiometricPunches(
        session.companyId,
        deviceId,
    );

    const punch = await db.biometricPunch.findFirst({
        where: {
            id: punchId,
            deviceId,
            companyId: session.companyId,
        },
        select: {
            id: true,
            pin: true,
            status: true,
            errorMessage: true,
            processedAt: true,
            attendanceId: true,
        },
    });

    return {
        punch,
        processing,
    };
}

export const ignorePunchInput = z.object({
    reason: z.string().trim().min(3, "Please provide a reason (at least 3 characters).").max(500),
});

export async function manuallyProcessPendingPunch(
    session: Session,
    deviceId: string,
    punchId: string,
) {
    assertAdmin(session);

    try {
        return await processSinglePendingPunch(
            session.companyId,
            deviceId,
            punchId,
            session.userId,
        );
    } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(
            409,
            error instanceof Error ? error.message : "Failed to process biometric punch.",
        );
    }
}

export async function processAllPendingForDevice(
    session: Session,
    deviceId: string,
) {
    assertAdmin(session);

    const device = await db.biometricDevice.findFirst({
        where: { id: deviceId, companyId: session.companyId },
        select: { id: true },
    });

    if (!device) {
        throw new ApiError(404, "Biometric device not found");
    }

    const processing = await processPendingBiometricPunches(
        session.companyId,
        deviceId,
        500,
    );

    try {
        await db.auditLog.create({
            data: {
                companyId: session.companyId,
                userId: session.userId,
                action: "biometric.punch.process_pending_batch",
                entity: "BiometricDevice",
                entityId: deviceId,
                after: processing,
            },
        });
    } catch (auditError) {
        console.error("[biometric] Failed to log batch process audit:", auditError);
    }

    return processing;
}

export async function ignoreBiometricPunch(
    session: Session,
    deviceId: string,
    punchId: string,
    reason: string,
) {
    assertAdmin(session);

    return db.$transaction(async (tx) => {
        const existing = await tx.biometricPunch.findFirst({
            where: {
                id: punchId,
                deviceId,
                companyId: session.companyId,
            },
            select: {
                id: true,
                status: true,
                pin: true,
                errorMessage: true,
            },
        });

        if (!existing) {
            throw new ApiError(404, "Biometric punch not found");
        }

        if (existing.status !== "PENDING" && existing.status !== "FAILED") {
            throw new ApiError(
                409,
                "Only PENDING or FAILED punches can be ignored.",
            );
        }

        const updated = await tx.biometricPunch.updateMany({
            where: {
                id: punchId,
                deviceId,
                companyId: session.companyId,
                status: { in: ["PENDING", "FAILED"] },
            },
            data: {
                status: "IGNORED",
                errorMessage: reason,
                processedAt: new Date(),
            },
        });

        if (updated.count !== 1) {
            throw new ApiError(409, "Punch status changed concurrently. Please refresh.");
        }

        await tx.attendanceException.updateMany({
            where: {
                companyId: session.companyId,
                biometricPunchId: punchId,
                status: { in: ["OPEN", "UNDER_REVIEW"] },
            },
            data: {
                status: "DISMISSED",
                resolvedByUserId: session.userId,
                resolvedAt: new Date(),
                resolutionNote: reason,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId: session.companyId,
                userId: session.userId,
                action: "biometric.punch.manual_ignore",
                entity: "BiometricPunch",
                entityId: punchId,
                before: {
                    status: existing.status,
                    errorMessage: existing.errorMessage,
                },
                after: {
                    status: "IGNORED",
                    errorMessage: reason,
                    pin: existing.pin,
                },
            },
        });

        return tx.biometricPunch.findUnique({
            where: { id: punchId },
            select: {
                id: true,
                pin: true,
                status: true,
                errorMessage: true,
                processedAt: true,
                attendanceId: true,
            },
        });
    });
}