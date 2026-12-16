
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";
import {
    generateSecureToken,
    hashToken,
} from "@/server/auth/tokens";

export const createBiometricAgentInput = z.object({
    name: z.string().trim().min(1).max(120),
    version: z.string().trim().max(80).optional(),
});

function assertAdmin(session: Session) {
    if (session.role !== "OWNER" && session.role !== "ADMIN") {
        throw new ApiError(403, "Only owners and admins can manage biometric agents");
    }
}

export async function listBiometricAgents(session: Session) {
    assertAdmin(session);

    return db.biometricAgent.findMany({
        where: {
            companyId: session.companyId,
        },
        select: {
            id: true,
            name: true,
            version: true,
            status: true,
            lastSeenAt: true,
            createdAt: true,
            updatedAt: true,
            _count: {
                select: {
                    devices: true,
                    punches: true,
                },
            },
        },
        orderBy: {
            createdAt: "desc",
        },
    });
}

export async function createBiometricAgent(
    session: Session,
    input: z.infer<typeof createBiometricAgentInput>,
) {
    assertAdmin(session);

    const token = generateSecureToken();
    const tokenHash = hashToken(token);

    const agent = await db.$transaction(async (tx) => {
        const created = await tx.biometricAgent.create({
            data: {
                companyId: session.companyId,
                name: input.name,
                version: input.version,
                tokenHash,
            },
            select: {
                id: true,
                name: true,
                version: true,
                status: true,
                createdAt: true,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId: session.companyId,
                userId: session.userId,
                action: "biometric.agent.create",
                entity: "BiometricAgent",
                entityId: created.id,
                after: {
                    name: created.name,
                    version: created.version,
                    status: created.status,
                },
            },
        });

        return created;
    });

    // The raw token is returned only once.
    return {
        agent,
        token,
    };
}

export async function revokeBiometricAgent(
    session: Session,
    agentId: string,
) {
    assertAdmin(session);

    const existing = await db.biometricAgent.findFirst({
        where: {
            id: agentId,
            companyId: session.companyId,
        },
        select: {
            id: true,
            name: true,
            status: true,
        },
    });

    if (!existing) {
        throw new ApiError(404, "Biometric agent not found");
    }

    if (existing.status === "REVOKED") {
        return { ok: true, status: "REVOKED" };
    }

    return db.$transaction(async (tx) => {
        const updated = await tx.biometricAgent.update({
            where: {
                id: existing.id,
            },
            data: {
                status: "REVOKED",
            },
            select: {
                id: true,
                name: true,
                status: true,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId: session.companyId,
                userId: session.userId,
                action: "biometric.agent.revoke",
                entity: "BiometricAgent",
                entityId: updated.id,
                before: {
                    name: existing.name,
                    status: existing.status,
                },
                after: {
                    name: updated.name,
                    status: updated.status,
                },
            },
        });

        return updated;
    });
}
