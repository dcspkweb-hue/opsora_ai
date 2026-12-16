
import "server-only";

import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";
import { processPendingBiometricPunches } from "./processor";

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