import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { notifySafe, userIdsForEmployees } from "@/modules/notifications/service";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";

type PulseRole = Session["role"];

const canManageAll = (role: PulseRole) =>
    role === "OWNER" || role === "ADMIN";

async function getManagerLocationIds(userId: string, companyId: string) {
    const scopes = await db.managerScope.findMany({
        where: { userId, location: { companyId } },
        select: { locationId: true },
    });

    return scopes.map((scope) => scope.locationId);
}

export async function listGoals(session: Session) {
    const { companyId, role, userId, employeeId } = session;

    if (role === "EMPLOYEE" && !employeeId) return [];

    const locationIds =
        role === "MANAGER"
            ? await getManagerLocationIds(userId, companyId)
            : undefined;

    return db.goal.findMany({
        where: {
            companyId,
            ...(role === "EMPLOYEE" ? { employeeId: employeeId! } : {}),
            ...(locationIds
                ? { employee: { locationId: { in: locationIds } } }
                : {}),
        },
        include: {
            employee: {
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    jobTitle: true,
                },
            },
        },
        orderBy: { createdAt: "desc" },
    });
}

export const createGoalInput = z.object({
    employeeId: z.string().min(1),
    title: z.string().trim().min(1).max(160),
    dueDate: z.coerce.date().nullable().optional(),
});

async function createGoalBase(
    session: Session,
    input: z.infer<typeof createGoalInput>,
) {
    const { companyId, userId, role, employeeId } = session;

    const target = await db.employee.findFirst({
        where: {
            id: input.employeeId,
            companyId,
            status: "ACTIVE",
        },
        select: { id: true, locationId: true, userId: true },
    });

    if (!target) {
        throw new ApiError(404, "Employee not found");
    }

    if (role === "EMPLOYEE") {
        if (
            !employeeId ||
            target.id !== employeeId ||
            target.userId !== userId
        ) {
            throw new ApiError(403, "You can only create goals for yourself");
        }
    } else if (role === "MANAGER") {
        const locationIds = await getManagerLocationIds(userId, companyId);

        if (!target.locationId || !locationIds.includes(target.locationId)) {
            throw new ApiError(403, "You can only create goals for employees in your assigned branches");
        }
    }

    return db.$transaction(async (tx) => {
        const goal = await tx.goal.create({
            data: {
                companyId,
                employeeId: target.id,
                title: input.title,
                dueDate: input.dueDate ?? null,
            },
            include: {
                employee: {
                    select: {
                        id: true,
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
                action: "pulse.goal.create",
                entity: "Goal",
                entityId: goal.id,
                after: {
                    employeeId: target.id,
                    title: goal.title,
                    progress: goal.progress,
                    dueDate: goal.dueDate?.toISOString() ?? null,
                },
            },
        });

        return goal;
    });
}

export const updateGoalInput = z
    .object({
        title: z.string().trim().min(1).max(160).optional(),
        progress: z.number().int().min(0).max(100).optional(),
        dueDate: z.coerce.date().nullable().optional(),
    })
    .refine((input) => Object.keys(input).length > 0, {
        message: "At least one field must be provided",
    });

export async function updateGoal(
    session: Session,
    goalId: string,
    input: z.infer<typeof updateGoalInput>,
) {
    const { companyId, userId, role, employeeId } = session;

    const goal = await db.goal.findFirst({
        where: { id: goalId, companyId },
        include: {
            employee: {
                select: { id: true, locationId: true, userId: true },
            },
        },
    });

    if (!goal) {
        throw new ApiError(404, "Goal not found");
    }

    if (role === "EMPLOYEE") {
        if (
            !employeeId ||
            goal.employeeId !== employeeId ||
            goal.employee.userId !== userId
        ) {
            throw new ApiError(404, "Goal not found");
        }
    } else if (role === "MANAGER") {
        const locationIds = await getManagerLocationIds(userId, companyId);

        if (
            !goal.employee.locationId ||
            !locationIds.includes(goal.employee.locationId)
        ) {
            throw new ApiError(404, "Goal not found");
        }
    }

    const before = {
        title: goal.title,
        progress: goal.progress,
        dueDate: goal.dueDate?.toISOString() ?? null,
    };

    return db.$transaction(async (tx) => {
        const updated = await tx.goal.update({
            where: { id: goal.id },
            data: input,
            include: {
                employee: {
                    select: {
                        id: true,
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
                action: "pulse.goal.update",
                entity: "Goal",
                entityId: goal.id,
                before,
                after: {
                    title: updated.title,
                    progress: updated.progress,
                    dueDate: updated.dueDate?.toISOString() ?? null,
                },
            },
        });

        return updated;
    });
}

/**
 * List active employees eligible for goal assignment.
 * EMPLOYEE: own profile only.
 * MANAGER: assigned branches.
 * OWNER / ADMIN: entire company.
 */
export async function listGoalRecipients(session: Session) {
    const { companyId, role, userId, employeeId } = session;

    if (role === "EMPLOYEE") {
        if (!employeeId) return [];

        return db.employee.findMany({
            where: {
                id: employeeId,
                companyId,
                userId,
                status: "ACTIVE",
            },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                jobTitle: true,
            },
        });
    }

    const locationIds =
        role === "MANAGER"
            ? await getManagerLocationIds(userId, companyId)
            : undefined;

    return db.employee.findMany({
        where: {
            companyId,
            status: "ACTIVE",
            ...(locationIds ? { locationId: { in: locationIds } } : {}),
        },
        select: {
            id: true,
            firstName: true,
            lastName: true,
            jobTitle: true,
        },
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    });
}

/* ---------------------------------------------------------------- notifications */

/** Create a goal; when someone else sets it for you, you are told. */
export async function createGoal(...args: Parameters<typeof createGoalBase>) {
    const goal = await createGoalBase(...args);
    const [session] = args;
    await notifySafe(async () => ({
        companyId: session.companyId,
        userIds: await userIdsForEmployees(session.companyId, [goal.employee.id]),
        actorUserId: session.userId,
        type: "goal.assigned",
        title: "A new goal was set for you",
        body: goal.title,
        link: "/pulse",
        entity: "Goal",
        entityId: goal.id,
    }));
    return goal;
}
