import "server-only";

import { db } from "@/server/db";
import { ApiError } from "@/server/http";

export async function switchActiveCompany(
    sessionId: string,
    userId: string,
    membershipId: string,
) {
    return db.$transaction(async (tx) => {
        const membership = await tx.organizationMember.findFirst({
            where: {
                id: membershipId,
                userId,
                isActive: true,
            },
            select: {
                id: true,
                companyId: true,
                role: true,
                company: {
                    select: {
                        name: true,
                    },
                },
            },
        });

        if (!membership) {
            throw new ApiError(
                403,
                "You don't have an active membership in this company.",
            );
        }

        const now = new Date();

        const updatedSession = await tx.authSession.updateMany({
            where: {
                id: sessionId,
                userId,
                revokedAt: null,
                expiresAt: {
                    gt: now,
                },
            },
            data: {
                activeMembershipId: membership.id,
            },
        });

        if (updatedSession.count !== 1) {
            throw new ApiError(
                401,
                "Your session is no longer valid. Please sign in again.",
            );
        }

        return {
            success: true,
            membershipId: membership.id,
            companyId: membership.companyId,
            company: membership.company.name,
            role: membership.role,
        };
    });
}