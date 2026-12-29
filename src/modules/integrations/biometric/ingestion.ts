
import "server-only";

import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { hashToken } from "@/server/auth/tokens";
import { createHash } from "node:crypto";
import { z } from "zod";
import { processPendingBiometricPunches } from "@/modules/integrations/biometric/processor";
import { after } from "next/server";

/** How long processing may run after an upload; must stay under the ingest route's maxDuration. */
const PROCESS_BUDGET_MS = 45_000;

export async function authenticateBiometricAgent(
    authorization: string | null,
) {
    if (!authorization?.startsWith("Bearer ")) {
        throw new ApiError(401, "Agent token is required");
    }

    const token = authorization.slice(7).trim();

    if (!token) {
        throw new ApiError(401, "Agent token is required");
    }

    const agent = await db.biometricAgent.findUnique({
        where: {
            tokenHash: hashToken(token),
        },
        select: {
            id: true,
            companyId: true,
            name: true,
            status: true,
        },
    });

    if (!agent || agent.status !== "ACTIVE") {
        throw new ApiError(401, "Invalid or revoked agent token");
    }

    return agent;
}

export async function updateBiometricHeartbeat(
    agentId: string,
    deviceId: string,
    online: boolean,
    serialNumber?: string,
) {
    const agent = await db.biometricAgent.findFirst({
        where: {
            id: agentId,
            status: "ACTIVE",
        },
        select: {
            id: true,
            companyId: true,
        },
    });

    if (!agent) {
        throw new ApiError(401, "Agent is inactive or revoked");
    }

    const device = await db.biometricDevice.findFirst({
        where: {
            id: deviceId,
            companyId: agent.companyId,
            agentId: agent.id,
            connectionType: "LOCAL_AGENT",
            status: "ACTIVE",
        },
        select: {
            id: true,
            serialNumber: true,
        },
    });

    if (!device) {
        throw new ApiError(
            403,
            "Device is not assigned to this active agent",
        );
    }

    const now = new Date();

    await db.$transaction([
        db.biometricAgent.update({
            where: { id: agent.id },
            data: { lastSeenAt: now },
        }),
        db.biometricDevice.update({
            where: { id: device.id },
            data: {
                lastSeenAt: now,
                ...(serialNumber && !device.serialNumber
                    ? { serialNumber }
                    : {}),
            },
        }),
    ]);

    return {
        ok: true,
        online,
        lastSeenAt: now,
    };
}


export const biometricPunchBatchInput = z.object({
    deviceId: z.string().trim().min(1),
    punches: z.array(
        z.object({
            recordId: z.string().trim().min(1).max(100).optional(),
            pin: z.string().trim().min(1).max(80),
            time: z.string().datetime({ offset: true }),
            state: z.number().int().optional(),
            verifyMode: z.number().int().optional(),
        }),
    ).min(1).max(500),
});

export async function ingestBiometricPunches(
    agentId: string,
    input: z.infer<typeof biometricPunchBatchInput>,
) {
    const agent = await db.biometricAgent.findFirst({
        where: {
            id: agentId,
            status: "ACTIVE",
        },
        select: {
            id: true,
            companyId: true,
        },
    });

    if (!agent) {
        throw new ApiError(401, "Agent is inactive or revoked");
    }

    const device = await db.biometricDevice.findFirst({
        where: {
            id: input.deviceId,
            companyId: agent.companyId,
            agentId: agent.id,
            connectionType: "LOCAL_AGENT",
            status: "ACTIVE",
        },
        select: {
            id: true,
        },
    });

    if (!device) {
        throw new ApiError(
            403,
            "Device is not assigned to this active agent",
        );
    }

    const now = new Date();

    const events = input.punches.map((punch) => {
        const occurredAt = new Date(punch.time);

        const eventKey = createHash("sha256")
            .update(
                punch.recordId
                    ? `zkteco:${punch.recordId}`
                    : JSON.stringify([
                        punch.pin,
                        punch.time,
                        punch.state ?? null,
                        punch.verifyMode ?? null,
                    ]),
            )
            .digest("hex");

        return {
            companyId: agent.companyId,
            deviceId: device.id,
            agentId: agent.id,
            eventKey,
            pin: punch.pin,
            occurredAt,
            punchType: punch.state === undefined
                ? null
                : String(punch.state),
            status: "PENDING" as const,
            rawPayload: {
                state: punch.state ?? null,
                verifyMode: punch.verifyMode ?? null,
            },
        };
    });

    // One INSERT for the whole batch. It is atomic by itself, and the unique
    // (deviceId, eventKey) index with skipDuplicates keeps a resent batch from
    // being stored twice. Inserting one punch at a time inside an interactive
    // transaction took one database round trip per punch and ran past the
    // transaction timeout (P2028) on large batches, so nothing was saved.
    const unique = [
        ...new Map(events.map((event) => [event.eventKey, event])).values(),
    ];

    const created = await db.biometricPunch.createMany({
        data: unique,
        skipDuplicates: true,
    });
    const result = created.count;

    await db.$transaction([
        db.biometricAgent.update({
            where: { id: agent.id },
            data: { lastSeenAt: now },
        }),
        db.biometricDevice.update({
            where: { id: device.id },
            data: { lastSeenAt: now },
        }),
    ]);

    // Turning punches into attendance takes several database round trips per
    // punch, which made the agent's upload time out (it waits about 20 s) and
    // resend the same batch. The punches are stored now, so answer the agent
    // and process them after the response. Anything left PENDING is picked up
    // by the next upload.
    const companyId = agent.companyId;
    const deviceId = device.id;
    after(async () => {
        try {
            const processing = await processPendingBiometricPunches(
                companyId,
                deviceId,
                500,
                { budgetMs: PROCESS_BUDGET_MS },
            );
            if (processing.remaining > 0) {
                console.warn(
                    `[biometric] ${processing.remaining} punches left pending for the next upload`,
                );
            }
        } catch (error) {
            console.error("[biometric] Processing after upload failed:", error);
        }
    });

    return {
        ok: true,
        received: events.length,
        inserted: result,
        duplicates: events.length - result,
        processing: { scheduled: true },
    };
}
