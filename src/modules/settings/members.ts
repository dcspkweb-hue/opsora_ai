
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

export const updateMemberRoleInput = z.object({
    role: z.enum(["ADMIN", "MANAGER", "EMPLOYEE"]),
});

export async function listCompanyMembers(companyId: string) {
    return db.organizationMember.findMany({
        where: {
            companyId,
        },
        select: {
            id: true,
            role: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
            user: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    isActive: true,
                    emailVerifiedAt: true,
                    lastLoginAt: true,
                },
            },
        },
        orderBy: [
            { role: "asc" },
            { createdAt: "asc" },
        ],
    });
}

export async function updateCompanyMemberRole(
    companyId: string,
    actorUserId: string,
    membershipId: string,
    role: z.infer<typeof updateMemberRoleInput>["role"],
) {
    const membership = await db.organizationMember.findFirst({
        where: {
            id: membershipId,
            companyId,
        },
        include: {
            user: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                },
            },
        },
    });

    if (!membership) {
        throw new ApiError(404, "Company member not found");
    }

    if (membership.userId === actorUserId) {
        throw new ApiError(400, "You cannot change your own role");
    }

    if (membership.role === "OWNER") {
        throw new ApiError(400, "The company owner's role cannot be changed here");
    }

    if (!membership.isActive) {
        throw new ApiError(400, "This membership is inactive");
    }

    const updated = await db.$transaction(async (tx) => {
        const result = await tx.organizationMember.update({
            where: {
                id: membership.id,
            },
            data: {
                role,
            },
            select: {
                id: true,
                role: true,
                isActive: true,
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "user.role.change",
                entity: "OrganizationMember",
                entityId: membership.id,
                before: {
                    role: membership.role,
                },
                after: {
                    role,
                },
            },
        });

        return result;
    });

    return updated;
}
