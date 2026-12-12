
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
            closedAt: cycle.closedAt,
            isArchived: cycle.isArchived,
            archivedAt: cycle.archivedAt,
            reviewsCount: null as number | null,
            employeesReviewed: null as number | null,
            eligibleEmployees: null as number | null,
        }));
    }

    if (cycles.length === 0) {
        return [];
    }

    const [counts, reviewedEmployees, eligibleEmployees] =
        await Promise.all([
            db.review.groupBy({
                by: ["cycleId"],
                where: {
                    companyId,
                    cycleId: { in: cycles.map((cycle) => cycle.id) },
                },
                _count: { id: true },
            }),

            db.review.findMany({
                where: {
                    companyId,
                    cycleId: { in: cycles.map((cycle) => cycle.id) },
                    reviewee: {
                        status: {
                            in: ["ACTIVE", "ON_LEAVE"],
                        },
                    },
                },
                select: {
                    cycleId: true,
                    revieweeId: true,
                },
                distinct: ["cycleId", "revieweeId"],
            }),

            db.employee.count({
                where: {
                    companyId,
                    status: {
                        in: ["ACTIVE", "ON_LEAVE"],
                    },
                },
            }),
        ]);

    const countByCycle = new Map(
        counts.map((item) => [item.cycleId, item._count.id]),
    );

    const employeesByCycle = new Map<string, number>();

    for (const review of reviewedEmployees) {
        if (!review.cycleId) continue;

        employeesByCycle.set(
            review.cycleId,
            (employeesByCycle.get(review.cycleId) ?? 0) + 1,
        );
    }

    return cycles.map((cycle) => ({
        id: cycle.id,
        name: cycle.name,
        startsAt: cycle.startsAt,
        endsAt: cycle.endsAt,
        closedAt: cycle.closedAt,
        isArchived: cycle.isArchived,
        archivedAt: cycle.archivedAt,
        reviewsCount: countByCycle.get(cycle.id) ?? 0,
        employeesReviewed: employeesByCycle.get(cycle.id) ?? 0,
        eligibleEmployees,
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

export async function closeReviewCycle(
    session: Session,
    cycleId: string,
) {
    const { companyId, userId, role } = session;

    if (!canManageCycles(role)) {
        throw new ApiError(403, "You cannot close review cycles");
    }

    const cycle = await db.reviewCycle.findFirst({
        where: { id: cycleId, companyId },
    });

    if (!cycle) {
        throw new ApiError(404, "Review cycle not found");
    }

    if (cycle.closedAt) {
        throw new ApiError(409, "Review cycle is already closed");
    }

    if (cycle.isArchived) {
        throw new ApiError(409, "Archived review cycles cannot be closed");
    }

    if (cycle.endsAt > new Date()) {
        throw new ApiError(409, "Only completed review cycles can be closed");
    }

    return db.$transaction(async (tx) => {
        const closedAt = new Date();

        const updated = await tx.reviewCycle.update({
            where: { id: cycle.id },
            data: { closedAt },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action: "pulse.review_cycle.close",
                entity: "ReviewCycle",
                entityId: cycle.id,
                before: {
                    closedAt: null,
                },
                after: {
                    closedAt: closedAt.toISOString(),
                },
            },
        });

        return updated;
    });
}

export async function archiveReviewCycle(
    session: Session,
    cycleId: string,
) {
    const { companyId, userId, role } = session;

    if (!canManageCycles(role)) {
        throw new ApiError(403, "You cannot archive review cycles");
    }

    const cycle = await db.reviewCycle.findFirst({
        where: { id: cycleId, companyId },
    });

    if (!cycle) {
        throw new ApiError(404, "Review cycle not found");
    }

    if (!cycle.closedAt) {
        throw new ApiError(409, "Close the review cycle before archiving it");
    }

    if (cycle.isArchived) {
        throw new ApiError(409, "Review cycle is already archived");
    }

    return db.$transaction(async (tx) => {
        const archivedAt = new Date();

        const updated = await tx.reviewCycle.update({
            where: { id: cycle.id },
            data: {
                isArchived: true,
                archivedAt,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action: "pulse.review_cycle.archive",
                entity: "ReviewCycle",
                entityId: cycle.id,
                before: {
                    isArchived: false,
                    archivedAt: null,
                },
                after: {
                    isArchived: true,
                    archivedAt: archivedAt.toISOString(),
                },
            },
        });

        return updated;
    });
}