
import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";

const canManageCycles = (role: Session["role"]) =>
    role === "OWNER" || role === "ADMIN";

export const createReviewCycleInput = z
    .object({
        name: z.string().trim().min(1).max(80),
        startsAt: z.coerce.date(),
        endsAt: z.coerce.date(),
    })
    .refine((data) => data.endsAt > data.startsAt, {
        message: "End date must be after start date",
        path: ["endsAt"],
    });

export type CreateReviewCycleInput = z.infer<
    typeof createReviewCycleInput
>;




export async function listReviewCycles(session: Session) {
    const { companyId, role } = session;
    const canViewCounts = role === "OWNER" || role === "ADMIN";

    const cycles = await db.reviewCycle.findMany({
        where: { companyId },
        orderBy: { startsAt: "desc" },
    });

    if (!canViewCounts) {
        return cycles.map((cycle) => ({
            id: cycle.id,
            name: cycle.name,
            startsAt: cycle.startsAt,
            endsAt: cycle.endsAt,
            reviewsCount: null as number | null,
        }));
    }

    const counts = await db.review.groupBy({
        by: ["cycleId"],
        where: {
            companyId,
            cycleId: { in: cycles.map((cycle) => cycle.id) },
        },
        _count: { id: true },
    });

    const countByCycle = new Map(
        counts.map((item) => [item.cycleId, item._count.id]),
    );

    return cycles.map((cycle) => ({
        id: cycle.id,
        name: cycle.name,
        startsAt: cycle.startsAt,
        endsAt: cycle.endsAt,
        reviewsCount: countByCycle.get(cycle.id) ?? 0,
    }));
}



export async function createReviewCycle(
    session: Session,
    input: CreateReviewCycleInput,
) {
    const { companyId, userId, role } = session;

    if (!canManageCycles(role)) {
        throw new ApiError(403, "You cannot create review cycles");
    }

    const existing = await db.reviewCycle.findFirst({
        where: {
            companyId,
            name: input.name,
        },
        select: { id: true },
    });

    if (existing) {
        throw new ApiError(409, "A review cycle with this name already exists");
    }

    return db.$transaction(async (tx) => {
        const cycle = await tx.reviewCycle.create({
            data: {
                companyId,
                name: input.name,
                startsAt: input.startsAt,
                endsAt: input.endsAt,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action: "pulse.review_cycle.create",
                entity: "ReviewCycle",
                entityId: cycle.id,
                after: {
                    name: cycle.name,
                    startsAt: cycle.startsAt.toISOString(),
                    endsAt: cycle.endsAt.toISOString(),
                },
            },
        });

        return cycle;
    });
}
