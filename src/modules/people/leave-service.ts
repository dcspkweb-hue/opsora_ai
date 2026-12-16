import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { formatDateRange } from "@/modules/notifications/core";
import { notifySafe } from "@/modules/notifications/service";
import { ApiError } from "@/server/http";

type PeopleRole = "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";

export const leaveDecisionInput = z.object({
    status: z.enum(["APPROVED", "REJECTED"]),
});

async function getManagerLocationIds(userId: string, companyId: string) {
    const scopes = await db.managerScope.findMany({
        where: {
            userId,
            location: { companyId },
        },
        select: { locationId: true },
    });

    return scopes.map((scope) => scope.locationId);
}

/**
 * List leave requests within the active company's access scope.
 */
export async function listLeaveRequests(
    companyId: string,
    role: PeopleRole,
    userId: string,
    employeeId?: string,
) {
    if (role === "EMPLOYEE") {
        if (!employeeId) return [];

        return db.leaveRequest.findMany({
            where: { companyId, employeeId },
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                    },
                },
            },
            orderBy: [
                { createdAt: "desc" },
                { startDate: "asc" },
            ],
        });
    }

    if (role === "MANAGER") {
        const locationIds = await getManagerLocationIds(userId, companyId);

        return db.leaveRequest.findMany({
            where: {
                companyId,
                employee: {
                    locationId: { in: locationIds },
                },
            },
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                    },
                },
            },
            orderBy: [
                { createdAt: "desc" },
                { startDate: "asc" },
            ],
        });
    }

    return db.leaveRequest.findMany({
        where: { companyId },
        include: {
            employee: {
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                },
            },
        },
        orderBy: [
            { createdAt: "desc" },
            { startDate: "asc" },
        ],
    });
}

/**
 * Approve or reject a pending request within the actor's company
 * and branch permissions. The status change and audit record are atomic.
 */
async function applyLeaveDecision(
    companyId: string,
    userId: string,
    role: PeopleRole,
    leaveRequestId: string,
    status: z.infer<typeof leaveDecisionInput>["status"],
) {
    const managerLocationIds =
        role === "MANAGER"
            ? await getManagerLocationIds(userId, companyId)
            : [];

    return db.$transaction(async (tx) => {
        const existing = await tx.leaveRequest.findFirst({
            where: {
                id: leaveRequestId,
                companyId,
            },
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        locationId: true,
                    },
                },
            },
        });

        if (!existing) {
            throw new ApiError(404, "Leave request not found");
        }

        if (
            role === "MANAGER" &&
            (!existing.employee.locationId ||
                !managerLocationIds.includes(existing.employee.locationId))
        ) {
            // Do not reveal requests outside this manager's assigned branches.
            throw new ApiError(404, "Leave request not found");
        }

        if (existing.status !== "PENDING") {
            throw new ApiError(
                409,
                "This leave request has already been processed",
            );
        }

        const result = await tx.leaveRequest.updateMany({
            where: {
                id: leaveRequestId,
                companyId,
                status: "PENDING",
                ...(role === "MANAGER"
                    ? {
                        employee: {
                            is: {
                                locationId: {
                                    in: managerLocationIds,
                                },
                            },
                        },
                    }
                    : {}),
            },
            data: { status },
        });

        if (result.count !== 1) {
            throw new ApiError(
                409,
                "This leave request has already been processed or is no longer accessible",
            );
        }

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action:
                    status === "APPROVED"
                        ? "leave.approve"
                        : "leave.reject",
                entity: "LeaveRequest",
                entityId: leaveRequestId,
                before: { status: existing.status },
                after: { status },
            },
        });

        const updatedRequest = await tx.leaveRequest.findFirst({
            where: {
                id: leaveRequestId,
                companyId,
            },
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                    },
                },
            },
        });

        if (!updatedRequest) {
            throw new ApiError(404, "Leave request not found");
        }

        return updatedRequest;
    });
}

/* ---------------------------------------------------------------- notifications */

/** Decide a leave request, then tell the employee the outcome. */
export async function decideLeaveRequest(...args: Parameters<typeof applyLeaveDecision>) {
    const result = await applyLeaveDecision(...args);
    const [companyId, actorUserId, , leaveRequestId, status] = args;

    await notifySafe(async () => {
        const leave = await db.leaveRequest.findFirst({
            where: { id: leaveRequestId, companyId },
            select: { type: true, startDate: true, endDate: true, employee: { select: { userId: true } } },
        });
        if (!leave) return null;
        const approved = status === "APPROVED";
        return {
            companyId,
            userIds: [leave.employee.userId],
            actorUserId,
            type: approved ? "leave.approved" : "leave.rejected",
            title: approved ? "Your leave request was approved" : "Your leave request was declined",
            body: `${leave.type} leave, ${formatDateRange(leave.startDate, leave.endDate)}`,
            link: "/people",
            entity: "LeaveRequest",
            entityId: leaveRequestId,
        };
    });

    return result;
}
