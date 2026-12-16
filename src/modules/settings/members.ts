
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { roleLabel } from "@/modules/notifications/core";
import { notifySafe } from "@/modules/notifications/service";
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

async function updateCompanyMemberRoleBase(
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


export const managerBranchAssignmentsInput = z.object({
    locationIds: z.array(z.string().min(1).max(64)).max(100)
        .refine(
            (ids) => new Set(ids).size === ids.length,
            "Duplicate branch IDs are not allowed",
        ),
});

async function getActiveManagerMembership(
    companyId: string,
    membershipId: string,
) {
    const membership = await db.organizationMember.findFirst({
        where: {
            id: membershipId,
            companyId,
        },
        select: {
            id: true,
            userId: true,
            role: true,
            isActive: true,
            user: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    isActive: true,
                },
            },
        },
    });

    if (!membership) {
        throw new ApiError(404, "Company member not found");
    }

    if (membership.role !== "MANAGER") {
        throw new ApiError(400, "Branch assignments are only available for managers");
    }

    if (!membership.isActive || !membership.user.isActive) {
        throw new ApiError(400, "This manager account or membership is inactive");
    }

    return membership;
}

export async function getManagerBranchAssignments(
    companyId: string,
    membershipId: string,
) {
    const membership = await getActiveManagerMembership(
        companyId,
        membershipId,
    );

    const branches = await db.managerScope.findMany({
        where: {
            userId: membership.userId,
            location: { companyId },
        },
        select: {
            locationId: true,
            location: {
                select: {
                    id: true,
                    name: true,
                    city: true,
                },
            },
        },
        orderBy: { location: { name: "asc" } },
    });

    return {
        membershipId: membership.id,
        manager: membership.user,
        branches: branches.map((scope) => scope.location),
    };
}

async function replaceManagerBranchAssignmentsBase(
    companyId: string,
    actorUserId: string,
    membershipId: string,
    input: z.infer<typeof managerBranchAssignmentsInput>,
) {
    const membership = await getActiveManagerMembership(
        companyId,
        membershipId,
    );

    const locations = input.locationIds.length
        ? await db.location.findMany({
            where: {
                companyId,
                id: { in: input.locationIds },
            },
            select: { id: true },
        })
        : [];

    if (locations.length !== input.locationIds.length) {
        throw new ApiError(
            400,
            "One or more selected branches do not belong to this company",
        );
    }

    return db.$transaction(async (tx) => {
        const existing = await tx.managerScope.findMany({
            where: {
                userId: membership.userId,
                location: { companyId },
            },
            select: { locationId: true },
        });

        const beforeIds = existing.map((scope) => scope.locationId).sort();
        const afterIds = [...input.locationIds].sort();

        const changed =
            beforeIds.length !== afterIds.length ||
            beforeIds.some((id, index) => id !== afterIds[index]);

        if (changed) {
            await tx.managerScope.deleteMany({
                where: {
                    userId: membership.userId,
                    location: { companyId },
                },
            });

            if (afterIds.length > 0) {
                await tx.managerScope.createMany({
                    data: afterIds.map((locationId) => ({
                        userId: membership.userId,
                        locationId,
                    })),
                });
            }

            await tx.auditLog.create({
                data: {
                    companyId,
                    userId: actorUserId,
                    action: "manager.branch_scopes.replace",
                    entity: "OrganizationMember",
                    entityId: membership.id,
                    before: { locationIds: beforeIds },
                    after: { locationIds: afterIds },
                },
            });
        }

        return {
            membershipId: membership.id,
            userId: membership.userId,
            locationIds: afterIds,
        };
    });
}

/* ---------------------------------------------------------------- notifications */

/** Change a member's role, then tell them. */
export async function updateCompanyMemberRole(...args: Parameters<typeof updateCompanyMemberRoleBase>) {
    const updated = await updateCompanyMemberRoleBase(...args);
    const [companyId, actorUserId, membershipId] = args;
    await notifySafe(async () => ({
        companyId,
        userIds: [updated.user.id],
        actorUserId,
        type: "member.role_changed",
        title: `Your role is now ${roleLabel(updated.role)}`,
        body: "Your access in this workspace has changed.",
        link: "/dashboard",
        entity: "OrganizationMember",
        entityId: membershipId,
    }));
    return updated;
}

/** Replace a manager's branches; tell them only when something actually changed. */
export async function replaceManagerBranchAssignments(...args: Parameters<typeof replaceManagerBranchAssignmentsBase>) {
    const [companyId, actorUserId, membershipId] = args;
    const member = await db.organizationMember.findFirst({ where: { id: membershipId, companyId }, select: { userId: true } });
    const before = member
        ? (await db.managerScope.findMany({ where: { userId: member.userId, location: { companyId } }, select: { locationId: true } }))
              .map((s) => s.locationId)
              .sort()
        : [];

    const result = await replaceManagerBranchAssignmentsBase(...args);
    const changed = before.length !== result.locationIds.length || before.some((id, i) => id !== result.locationIds[i]);

    if (changed) {
        const n = result.locationIds.length;
        await notifySafe(async () => ({
            companyId,
            userIds: [result.userId],
            actorUserId,
            type: "member.branches_changed",
            title: "Your branch access was updated",
            body: n === 0 ? "You are not assigned to any branch right now." : `You now manage ${n} ${n === 1 ? "branch" : "branches"}.`,
            link: "/dashboard",
            entity: "OrganizationMember",
            entityId: membershipId,
        }));
    }
    return result;
}
