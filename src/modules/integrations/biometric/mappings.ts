
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";
import { processPendingBiometricPunches } from "./processor";

export const createBiometricMappingInput = z.object({
    pin: z.string().trim().min(1).max(80),
    employeeId: z.string().trim().min(1),
});

function assertAdmin(session: Session) {
    if (session.role !== "OWNER" && session.role !== "ADMIN") {
        throw new ApiError(403, "Only owners and admins can manage biometric mappings");
    }
}

export async function listBiometricMappings(
    session: Session,
    deviceId: string,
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

    return db.biometricEmployeeMapping.findMany({
        where: {
            companyId: session.companyId,
            deviceId,
        },
        select: {
            id: true,
            pin: true,
            employeeId: true,
            createdAt: true,
            updatedAt: true,
            employee: {
                select: {
                    firstName: true,
                    lastName: true,
                    jobTitle: true,
                    status: true,
                },
            },
        },
        orderBy: {
            pin: "asc",
        },
    });
}

export async function createBiometricMapping(
    session: Session,
    deviceId: string,
    input: z.infer<typeof createBiometricMappingInput>,
) {
    assertAdmin(session);

    const { companyId, userId } = session;

    const [device, employee] = await Promise.all([
        db.biometricDevice.findFirst({
            where: {
                id: deviceId,
                companyId,
            },
            select: { id: true },
        }),
        db.employee.findFirst({
            where: {
                id: input.employeeId,
                companyId,
                status: "ACTIVE",
            },
            select: {
                id: true,
                firstName: true,
                lastName: true,
            },
        }),
    ]);

    if (!device) {
        throw new ApiError(404, "Biometric device not found");
    }

    if (!employee) {
        throw new ApiError(404, "Active employee not found");
    }

    const mapping = await db.$transaction(async (tx) => {
        const mapping = await tx.biometricEmployeeMapping.create({
            data: {
                companyId,
                deviceId,
                employeeId: employee.id,
                pin: input.pin,
            },
            select: {
                id: true,
                pin: true,
                employeeId: true,
                createdAt: true,
                employee: {
                    select: {
                        firstName: true,
                        lastName: true,
                        jobTitle: true,
                    },
                },
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action: "biometric.mapping.create",
                entity: "BiometricEmployeeMapping",
                entityId: mapping.id,
                after: {
                    deviceId,
                    pin: mapping.pin,
                    employeeId: mapping.employeeId,
                },
            },
        });

        return mapping;
    });
    const processing = await processPendingBiometricPunches(
        companyId,
        deviceId,
    );

    return {
        ...mapping,
        processing,
    };
}

export async function deleteBiometricMapping(
    session: Session,
    deviceId: string,
    mappingId: string,
) {
    assertAdmin(session);

    const { companyId, userId } = session;

    const existing = await db.biometricEmployeeMapping.findFirst({
        where: {
            id: mappingId,
            deviceId,
            companyId,
        },
        select: {
            id: true,
            pin: true,
            employeeId: true,
        },
    });

    if (!existing) {
        throw new ApiError(404, "Biometric mapping not found");
    }

    return db.$transaction(async (tx) => {
        await tx.biometricEmployeeMapping.delete({
            where: { id: existing.id },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action: "biometric.mapping.delete",
                entity: "BiometricEmployeeMapping",
                entityId: existing.id,
                before: {
                    deviceId,
                    pin: existing.pin,
                    employeeId: existing.employeeId,
                },
            },
        });

        return { ok: true };
    });
}
