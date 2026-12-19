import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

type PeopleRole = "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";

export const leaveDecisionInput = z.object({
    status: z.enum(["APPROVED", "REJECTED"]),
});

export const leaveCreateInput = z.object({
    kind: z.enum(["ANNUAL", "SICK", "CASUAL", "UNPAID"]).default("ANNUAL"),
    startDate: z.string().min(1),
    endDate: z.string().min(1),
    reason: z.string().trim().min(3, "Please provide a brief reason").max(500),
});

export async function createLeaveRequest(
    companyId: string,
    employeeId: string | undefined,
    input: z.infer<typeof leaveCreateInput>,
) {
    if (!employeeId) {
        throw new ApiError(400, "No employee profile is linked to your account.");
    }

    const start = new Date(input.startDate);
    const end = new Date(input.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        throw new ApiError(400, "Invalid leave dates.");
    }
    if (end < start) {
        throw new ApiError(400, "End date must be on or after start date.");
    }

    const msPerDay = 1000 * 60 * 60 * 24;
    const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / msPerDay) + 1);

    return db.leaveRequest.create({
        data: {
            companyId,
            employeeId,
            type: input.kind,
            startDate: start,
            endDate: end,
            reason: input.reason,
            status: "PENDING",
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
}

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
export async function decideLeaveRequest(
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