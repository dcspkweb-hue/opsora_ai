
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";

export const switchCompanyInput = z.object({
    membershipId: z.string().min(1).max(100),
});

export async function switchActiveCompany(
    session: Session,
    membershipId: string,
) {
    const membership = await db.organizationMember.findFirst({
        where: {
            id: membershipId,
            userId: session.userId,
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
            "You don't have access to this company.",
        );
    }

    const result = await db.authSession.updateMany({
        where: {
            id: session.sessionId,
            userId: session.userId,
            revokedAt: null,
            expiresAt: {
                gt: new Date(),
            },
        },
        data: {
            activeMembershipId: membership.id,
        },
    });

    if (result.count !== 1) {
        throw new ApiError(
            401,
            "Your session has expired. Please sign in again.",
        );
    }

    return {
        message: "Company switched successfully.",
        membershipId: membership.id,
        companyId: membership.companyId,
        companyName: membership.company.name,
        role: membership.role,
    };
}


export async function listUserCompanies(
    userId: string,
    activeMembershipId: string,
) {
    const memberships = await db.organizationMember.findMany({
        where: {
            userId,
            isActive: true,
        },
        select: {
            id: true,
            role: true,
            companyId: true,
            company: {
                select: {
                    name: true,
                },
            },
        },
        orderBy: {
            createdAt: "asc",
        },
    });

    return memberships.map((membership) => ({
        membershipId: membership.id,
        companyId: membership.companyId,
        companyName: membership.company.name,
        role: membership.role,
        isActive: membership.id === activeMembershipId,
    }));
}
