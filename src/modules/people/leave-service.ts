
import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

export const leaveDecisionInput = z.object({
    status: z.enum(["APPROVED", "REJECTED"]),
});

/**
 * List leave requests for one organization.
 * Pass employeeId to restrict results to a single employee.
 */
export async function listLeaveRequests(
    companyId: string,
    employeeId?: string,
) {
    return db.leaveRequest.findMany({
        where: {
            companyId,
            ...(employeeId ? { employeeId } : {}),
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

/**
 * Approve or reject a pending request belonging to the active company.
 * The conditional update prevents two managers from deciding the same
 * request concurrently.
 */
export async function decideLeaveRequest(
    companyId: string,
    leaveRequestId: string,
    status: z.infer<typeof leaveDecisionInput>["status"],
) {
    const result = await db.leaveRequest.updateMany({
        where: {
            id: leaveRequestId,
            companyId,
            status: "PENDING",
        },
        data: {
            status,
        },
    });

    if (result.count === 0) {
        const existing = await db.leaveRequest.findFirst({
            where: {
                id: leaveRequestId,
                companyId,
            },
            select: {
                id: true,
                status: true,
            },
        });

        if (!existing) {
            throw new ApiError(404, "Leave request not found");
        }

        throw new ApiError(
            409,
            "This leave request has already been processed",
        );
    }

    const updatedRequest = await db.leaveRequest.findFirst({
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
}

// import "server-only";
// import { db } from "@/server/db";

// /**
//  * List leave requests for one organization.
//  * Pass employeeId to restrict results to a single employee.
//  */
// export async function listLeaveRequests(
//     companyId: string,
//     employeeId?: string,
// ) {
//     return db.leaveRequest.findMany({
//         where: {
//             companyId,
//             ...(employeeId ? { employeeId } : {}),
//         },
//         include: {
//             employee: {
//                 select: {
//                     id: true,
//                     firstName: true,
//                     lastName: true,
//                 },
//             },
//         },
//         orderBy: [
//             { createdAt: "desc" },
//             { startDate: "asc" },
//         ],
//     });
// }
