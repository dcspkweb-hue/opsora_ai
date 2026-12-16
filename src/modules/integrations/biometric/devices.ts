
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";

const connectionTypes = ["ADMS", "CLOUD", "LOCAL_AGENT"] as const;
const deviceStatuses = ["ACTIVE", "INACTIVE"] as const;

const deviceFields = {
    name: z.string().trim().min(1).max(120),
    vendor: z.string().trim().min(1).max(80).optional(),
    deviceModel: z.string().trim().max(120).nullable().optional(),
    serialNumber: z.string().trim().max(160).nullable().optional(),
    externalDeviceId: z.string().trim().max(160).nullable().optional(),
    connectionType: z.enum(connectionTypes),
    status: z.enum(deviceStatuses).optional(),
    locationId: z.string().trim().min(1).nullable().optional(),
    agentId: z.string().trim().min(1).nullable().optional(),
    ipAddress: z.string().trim().max(100).nullable().optional(),
    port: z.number().int().min(1).max(65535).nullable().optional(),
};

export const createBiometricDeviceInput = z.object(deviceFields);

export const updateBiometricDeviceInput = z
    .object({
        name: deviceFields.name.optional(),
        vendor: deviceFields.vendor,
        deviceModel: deviceFields.deviceModel,
        serialNumber: deviceFields.serialNumber,
        externalDeviceId: deviceFields.externalDeviceId,
        connectionType: deviceFields.connectionType.optional(),
        status: deviceFields.status,
        locationId: deviceFields.locationId,
        agentId: deviceFields.agentId,
        ipAddress: deviceFields.ipAddress,
        port: deviceFields.port,
    })
    .refine((input) => Object.keys(input).length > 0, {
        message: "At least one field must be provided",
    });

type CreateDeviceInput = z.infer<typeof createBiometricDeviceInput>;
type UpdateDeviceInput = z.infer<typeof updateBiometricDeviceInput>;

function assertAdmin(session: Session) {
    if (session.role !== "OWNER" && session.role !== "ADMIN") {
        throw new ApiError(403, "Only owners and admins can manage biometric devices");
    }
}

async function validateRelations(
    companyId: string,
    input: {
        locationId?: string | null;
        agentId?: string | null;
        connectionType?: (typeof connectionTypes)[number];
    },
) {
    if (input.locationId) {
        const location = await db.location.findFirst({
            where: {
                id: input.locationId,
                companyId,
            },
            select: { id: true },
        });

        if (!location) {
            throw new ApiError(400, "Selected branch does not belong to this company");
        }
    }

    if (input.agentId) {
        if (input.connectionType && input.connectionType !== "LOCAL_AGENT") {
            throw new ApiError(400, "Only local-agent devices can be assigned to an agent");
        }

        const agent = await db.biometricAgent.findFirst({
            where: {
                id: input.agentId,
                companyId,
                status: "ACTIVE",
            },
            select: { id: true },
        });

        if (!agent) {
            throw new ApiError(400, "Selected agent was not found or is inactive");
        }
    }
}

function auditSnapshot(device: {
    id: string;
    name: string;
    vendor: string;
    deviceModel: string | null;
    serialNumber: string | null;
    externalDeviceId: string | null;
    connectionType: string;
    status: string;
    locationId: string | null;
    agentId: string | null;
    ipAddress: string | null;
    port: number | null;
}) {
    return {
        name: device.name,
        vendor: device.vendor,
        deviceModel: device.deviceModel,
        serialNumber: device.serialNumber,
        externalDeviceId: device.externalDeviceId,
        connectionType: device.connectionType,
        status: device.status,
        locationId: device.locationId,
        agentId: device.agentId,
        ipAddress: device.ipAddress,
        port: device.port,
    };
}

const deviceSelect = {
    id: true,
    name: true,
    vendor: true,
    deviceModel: true,
    serialNumber: true,
    externalDeviceId: true,
    connectionType: true,
    status: true,
    locationId: true,
    agentId: true,
    ipAddress: true,
    port: true,
    lastSeenAt: true,
    createdAt: true,
    updatedAt: true,
    location: {
        select: {
            id: true,
            name: true,
        },
    },
    agent: {
        select: {
            id: true,
            name: true,
            status: true,
            lastSeenAt: true,
        },
    },
    _count: {
        select: {
            mappings: true,
            punches: true,
        },
    },
} as const;

export async function listBiometricDevices(session: Session) {
    assertAdmin(session);

    return db.biometricDevice.findMany({
        where: {
            companyId: session.companyId,
        },
        select: deviceSelect,
        orderBy: {
            createdAt: "desc",
        },
    });
}

export async function createBiometricDevice(
    session: Session,
    input: CreateDeviceInput,
) {
    assertAdmin(session);

    const { companyId, userId } = session;

    await validateRelations(companyId, input);

    const device = await db.$transaction(async (tx) => {
        const created = await tx.biometricDevice.create({
            data: {
                companyId,
                name: input.name,
                vendor: input.vendor ?? "ZKTECO",
                deviceModel: input.deviceModel ?? null,
                serialNumber: input.serialNumber ?? null,
                externalDeviceId: input.externalDeviceId ?? null,
                connectionType: input.connectionType,
                ...(input.status ? { status: input.status } : {}),
                locationId: input.locationId ?? null,
                agentId: input.agentId ?? null,
                ipAddress: input.ipAddress ?? null,
                port: input.port ?? null,
            },
            select: deviceSelect,
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action: "biometric.device.create",
                entity: "BiometricDevice",
                entityId: created.id,
                after: auditSnapshot(created),
            },
        });

        return created;
    });

    return device;
}

export async function updateBiometricDevice(
    session: Session,
    deviceId: string,
    input: UpdateDeviceInput,
) {
    assertAdmin(session);

    const { companyId, userId } = session;

    const existing = await db.biometricDevice.findFirst({
        where: {
            id: deviceId,
            companyId,
        },
        select: deviceSelect,
    });

    if (!existing) {
        throw new ApiError(404, "Biometric device not found");
    }

    const nextConnectionType = input.connectionType ?? existing.connectionType;

    await validateRelations(companyId, {
        locationId:
            input.locationId !== undefined
                ? input.locationId
                : existing.locationId,
        agentId:
            input.agentId !== undefined
                ? input.agentId
                : existing.agentId,
        connectionType: nextConnectionType,
    });

    const before = auditSnapshot(existing);

    return db.$transaction(async (tx) => {
        const updated = await tx.biometricDevice.update({
            where: { id: existing.id },
            data: {
                ...input,
            },
            select: deviceSelect,
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action: "biometric.device.update",
                entity: "BiometricDevice",
                entityId: updated.id,
                before,
                after: auditSnapshot(updated),
            },
        });

        return updated;
    });
}
