
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { Prisma } from "@/generated/prisma/client";
import { sendOrganizationInvitationEmail } from "@/server/auth/email";
import {
    generateSecureToken,
    hashToken,
} from "@/server/auth/tokens";
import { hashPassword } from "@/server/auth/service";

const emailSchema = z
    .string()
    .trim()
    .email("Enter a valid email address")
    .max(254)
    .transform((value) => value.toLowerCase());

export const createInvitationInput = z.object({
    email: emailSchema,
    role: z.enum(["ADMIN", "MANAGER", "EMPLOYEE"]),
});

const INVITATION_EXPIRY_DAYS = 7;

function getInvitationExpiry() {
    return new Date(
        Date.now() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    );
}


async function provisionInvitationEmployee(
    tx: Prisma.TransactionClient,
    input: {
        companyId: string;
        userId: string;
        email: string;
        name: string;
    },
) {
    const linkedEmployee = await tx.employee.findUnique({
        where: {
            userId_companyId: {
                userId: input.userId,
                companyId: input.companyId,
            },
        },
        select: { id: true },
    });

    if (linkedEmployee) {
        return linkedEmployee;
    }

    const matchingEmployees = await tx.employee.findMany({
        where: {
            companyId: input.companyId,
            email: { equals: input.email, mode: "insensitive" },
        },
        select: {
            id: true,
            userId: true,
        },
    });

    if (matchingEmployees.length > 1) {
        throw new ApiError(
            409,
            "Multiple employee records match this invitation email. Ask an administrator to resolve the duplicate records before accepting the invitation.",
        );
    }

    const matchingEmployee = matchingEmployees[0];

    if (matchingEmployee) {
        if (matchingEmployee.userId) {
            throw new ApiError(
                409,
                "An employee record with this email is already linked to another account. Ask an administrator to review it.",
            );
        }

        const linked = await tx.employee.updateMany({
            where: {
                id: matchingEmployee.id,
                companyId: input.companyId,
                userId: null,
            },
            data: { userId: input.userId },
        });

        if (linked.count !== 1) {
            throw new ApiError(
                409,
                "This employee record was changed by another operation. Please try accepting the invitation again.",
            );
        }

        return { id: matchingEmployee.id };
    }

    const nameParts = input.name.trim().split(/\s+/);
    const firstName = nameParts.shift() || input.email.split("@")[0];
    const lastName = nameParts.join(" ") || "Not provided";

    const companyDefaults = await tx.company.findUnique({
        where: { id: input.companyId },
        select: {
            defaultWorkScheduleId: true,
            defaultAttendancePolicyId: true,
        },
    });

    if (!companyDefaults) {
        throw new ApiError(404, "Company not found");
    }

    return tx.employee.create({
        data: {
            companyId: input.companyId,
            userId: input.userId,
            email: input.email,
            firstName,
            lastName,
            status: "ACTIVE",
            workScheduleId: companyDefaults.defaultWorkScheduleId,
            attendancePolicyId: companyDefaults.defaultAttendancePolicyId,
        },
        select: { id: true },
    });
}


export async function listInvitations(companyId: string) {
    return db.invitation.findMany({
        where: { companyId },
        select: {
            id: true,
            email: true,
            role: true,
            expiresAt: true,
            acceptedAt: true,
            revokedAt: true,
            createdAt: true,
            invitedBy: {
                select: {
                    name: true,
                    email: true,
                },
            },
        },
        orderBy: {
            createdAt: "desc",
        },
    });
}

export async function createInvitation(
    companyId: string,
    actorUserId: string,
    actorRole: "OWNER" | "ADMIN",
    input: z.infer<typeof createInvitationInput>,
) {
    if (actorRole !== "OWNER" && actorRole !== "ADMIN") {
        throw new ApiError(403, "You cannot send invitations");
    }

    if (actorRole === "ADMIN" && input.role === "ADMIN") {
        throw new ApiError(403, "Only the company owner can invite administrators");
    }

    const [company, actor, existingUser] = await Promise.all([
        db.company.findUnique({
            where: { id: companyId },
            select: { id: true, name: true },
        }),
        db.user.findUnique({
            where: { id: actorUserId },
            select: { name: true, email: true },
        }),
        db.user.findUnique({
            where: { email: input.email },
            select: {
                id: true,
                memberships: {
                    where: { companyId },
                    select: { id: true, isActive: true },
                },
            },
        }),
    ]);

    if (!company || !actor) {
        throw new ApiError(404, "Company or inviting user not found");
    }

    if (existingUser?.memberships.some((membership) => membership.isActive)) {
        throw new ApiError(409, "This person is already a member of your company");
    }

    const existingInvitation = await db.invitation.findFirst({
        where: {
            companyId,
            email: input.email,
            acceptedAt: null,
            revokedAt: null,
            expiresAt: { gt: new Date() },
        },
        select: { id: true },
    });

    if (existingInvitation) {
        throw new ApiError(409, "An active invitation already exists for this email");
    }

    const rawToken = generateSecureToken();
    const tokenHash = hashToken(rawToken);

    const invitation = await db.$transaction(async (tx) => {
        const created = await tx.invitation.create({
            data: {
                companyId,
                email: input.email,
                role: input.role,
                tokenHash,
                invitedByUserId: actorUserId,
                expiresAt: getInvitationExpiry(),
            },
            select: {
                id: true,
                email: true,
                role: true,
                expiresAt: true,
                createdAt: true,
            },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "organization.invitation.create",
                entity: "Invitation",
                entityId: created.id,
                after: {
                    email: input.email,
                    role: input.role,
                    expiresAt: created.expiresAt.toISOString(),
                },
            },
        });

        return created;
    });

    try {
        await sendOrganizationInvitationEmail(
            input.email,
            actor.name || actor.email,
            company.name,
            input.role,
            rawToken,
        );
    } catch (error) {
        console.error("Organization invitation email delivery failed", error);

        throw new ApiError(
            503,
            "The invitation was created, but its email could not be delivered. You can retry sending it.",
        );
    }

    return {
        ...invitation,
        message: "Invitation created and email sent successfully",
    };
}


export async function revokeInvitation(
    companyId: string,
    actorUserId: string,
    actorRole: "OWNER" | "ADMIN",
    invitationId: string,
) {
    return db.$transaction(async (tx) => {
        const invitation = await tx.invitation.findFirst({
            where: {
                id: invitationId,
                companyId,
            },
        });

        if (!invitation) {
            throw new ApiError(404, "Invitation not found");
        }

        if (invitation.acceptedAt) {
            throw new ApiError(409, "An accepted invitation cannot be revoked");
        }

        if (invitation.revokedAt) {
            throw new ApiError(409, "This invitation has already been revoked");
        }

        if (actorRole === "ADMIN" && invitation.role === "ADMIN") {
            throw new ApiError(
                403,
                "Only the company owner can revoke administrator invitations",
            );
        }

        const now = new Date();

        const updated = await tx.invitation.updateMany({
            where: {
                id: invitationId,
                companyId,
                acceptedAt: null,
                revokedAt: null,
            },
            data: {
                revokedAt: now,
            },
        });

        if (updated.count !== 1) {
            throw new ApiError(409, "Invitation is no longer pending");
        }

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "organization.invitation.revoke",
                entity: "Invitation",
                entityId: invitationId,
                before: {
                    revokedAt: null,
                },
                after: {
                    revokedAt: now.toISOString(),
                },
            },
        });

        return {
            id: invitationId,
            revokedAt: now,
            message: "Invitation revoked successfully",
        };
    });
}


export async function resendInvitation(
    companyId: string,
    actorUserId: string,
    actorRole: "OWNER" | "ADMIN",
    invitationId: string,
) {
    if (actorRole !== "OWNER" && actorRole !== "ADMIN") {
        throw new ApiError(403, "You cannot resend invitations");
    }

    const [company, actor] = await Promise.all([
        db.company.findUnique({
            where: { id: companyId },
            select: { id: true, name: true },
        }),
        db.user.findUnique({
            where: { id: actorUserId },
            select: { name: true, email: true },
        }),
    ]);

    if (!company || !actor) {
        throw new ApiError(404, "Company or inviting user not found");
    }

    const rawToken = generateSecureToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = getInvitationExpiry();

    const invitation = await db.$transaction(async (tx) => {
        const existing = await tx.invitation.findFirst({
            where: {
                id: invitationId,
                companyId,
            },
        });

        if (!existing) {
            throw new ApiError(404, "Invitation not found");
        }

        if (existing.acceptedAt) {
            throw new ApiError(409, "This invitation has already been accepted");
        }

        if (existing.revokedAt) {
            throw new ApiError(409, "This invitation has been revoked");
        }

        if (actorRole === "ADMIN" && existing.role === "ADMIN") {
            throw new ApiError(
                403,
                "Only the company owner can resend administrator invitations",
            );
        }

        const updated = await tx.invitation.updateMany({
            where: {
                id: invitationId,
                companyId,
                acceptedAt: null,
                revokedAt: null,
            },
            data: {
                tokenHash,
                expiresAt,
                invitedByUserId: actorUserId,
            },
        });

        if (updated.count !== 1) {
            throw new ApiError(409, "Invitation is no longer pending");
        }

        await tx.auditLog.create({
            data: {
                companyId,
                userId: actorUserId,
                action: "organization.invitation.resend",
                entity: "Invitation",
                entityId: invitationId,
                before: {
                    expiresAt: existing.expiresAt.toISOString(),
                },
                after: {
                    expiresAt: expiresAt.toISOString(),
                },
            },
        });

        return {
            email: existing.email,
            role: existing.role,
            expiresAt,
        };
    });

    try {
        await sendOrganizationInvitationEmail(
            invitation.email,
            actor.name || actor.email,
            company.name,
            invitation.role,
            rawToken,
        );
    } catch (error) {
        console.error("Organization invitation resend failed", error);

        throw new ApiError(
            503,
            "The invitation was updated, but its email could not be delivered. Please retry.",
        );
    }

    return {
        id: invitationId,
        email: invitation.email,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
        message: "Invitation resent successfully",
    };
}


const invitationTokenSchema = z.object({
    token: z.string().min(20).max(200),
});

export const acceptNewInvitationInput = z.object({
    token: z.string().min(20).max(200),
    name: z.string().trim().min(2).max(100),
    password: z.string()
        .min(12, "Password must contain at least 12 characters")
        .max(128)
        .regex(/[a-z]/)
        .regex(/[A-Z]/)
        .regex(/[0-9]/)
        .regex(/[^A-Za-z0-9]/),
});

/**
 * Validate an invitation link and return safe information
 * for the acceptance page.
 */
export async function getInvitationDetails(token: string) {
    const parsed = invitationTokenSchema.parse({ token });
    const now = new Date();

    const invitation = await db.invitation.findUnique({
        where: {
            tokenHash: hashToken(parsed.token),
        },
        include: {
            company: {
                select: {
                    name: true,
                },
            },
        },
    });

    if (!invitation) {
        throw new ApiError(404, "This invitation is invalid or no longer available.");
    }

    if (invitation.revokedAt) {
        throw new ApiError(410, "This invitation has been revoked.");
    }

    if (invitation.acceptedAt) {
        throw new ApiError(409, "This invitation has already been accepted.");
    }

    if (invitation.expiresAt <= now) {
        throw new ApiError(410, "This invitation has expired.");
    }

    return {
        email: invitation.email,
        role: invitation.role,
        companyName: invitation.company.name,
        expiresAt: invitation.expiresAt,
    };
}

/**
 * Accept an invitation by creating a new, verified user account.
 * The invitation and membership changes happen in one transaction.
 */
export async function acceptNewInvitation(
    input: z.infer<typeof acceptNewInvitationInput>,
) {
    const tokenHash = hashToken(input.token);
    const passwordHash = await hashPassword(input.password);
    const now = new Date();

    try {
        return await db.$transaction(async (tx) => {
            const invitation = await tx.invitation.findUnique({
                where: { tokenHash },
                include: {
                    company: {
                        select: { name: true },
                    },
                },
            });

            if (!invitation) {
                throw new ApiError(404, "This invitation is invalid or no longer available.");
            }

            if (invitation.revokedAt) {
                throw new ApiError(410, "This invitation has been revoked.");
            }

            if (invitation.acceptedAt) {
                throw new ApiError(409, "This invitation has already been accepted.");
            }

            if (invitation.expiresAt <= now) {
                throw new ApiError(410, "This invitation has expired.");
            }

            const existingUser = await tx.user.findUnique({
                where: { email: invitation.email },
                select: { id: true },
            });

            if (existingUser) {
                throw new ApiError(
                    409,
                    "An account with this email already exists. Sign in to accept this invitation.",
                );
            }

            const user = await tx.user.create({
                data: {
                    name: input.name,
                    email: invitation.email,
                    passwordHash,
                    companyId: invitation.companyId,
                    role: invitation.role,
                    isActive: true,
                    emailVerifiedAt: now,
                },
            });

            await tx.organizationMember.create({
                data: {
                    userId: user.id,
                    companyId: invitation.companyId,
                    role: invitation.role,
                    isActive: true,
                },
            });

            await provisionInvitationEmployee(tx, {
                companyId: invitation.companyId,
                userId: user.id,
                email: user.email,
                name: input.name,
            });

            const accepted = await tx.invitation.updateMany({
                where: {
                    id: invitation.id,
                    tokenHash,
                    acceptedAt: null,
                    revokedAt: null,
                    expiresAt: { gt: now },
                },
                data: {
                    acceptedAt: now,
                    acceptedByUserId: user.id,
                },
            });

            if (accepted.count !== 1) {
                throw new ApiError(
                    409,
                    "This invitation is no longer available. Please request a new invitation.",
                );
            }

            await tx.auditLog.create({
                data: {
                    companyId: invitation.companyId,
                    userId: user.id,
                    action: "organization.invitation.accept",
                    entity: "Invitation",
                    entityId: invitation.id,
                    after: {
                        email: invitation.email,
                        role: invitation.role,
                        userId: user.id,
                    },
                },
            });

            return {
                message: "Invitation accepted. You can now sign in.",
                email: user.email,
                companyName: invitation.company.name,
            };
        });
    } catch (error) {
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "P2002"
        ) {
            throw new ApiError(
                409,
                "An account or membership already exists for this invitation.",
            );
        }

        throw error;
    }
}

/**
 * Accept an invitation for an already authenticated user.
 * Never changes the user's legacy companyId.
 * Provisions or links an employee record in the invited company.
 */
export async function acceptInvitationForExistingUser(
    token: string,
    userId: string,
) {
    const parsed = invitationTokenSchema.parse({ token });
    const tokenHash = hashToken(parsed.token);
    const now = new Date();

    return db.$transaction(async (tx) => {
        const [user, invitation] = await Promise.all([
            tx.user.findUnique({
                where: { id: userId },
                select: {
                    id: true,
                    name: true,
                    email: true,
                    isActive: true,
                    emailVerifiedAt: true,
                },
            }),
            tx.invitation.findUnique({
                where: { tokenHash },
                include: {
                    company: {
                        select: { name: true },
                    },
                },
            }),
        ]);

        if (!user || !user.isActive || !user.emailVerifiedAt) {
            throw new ApiError(401, "Your account is not available for this operation.");
        }

        if (!invitation) {
            throw new ApiError(404, "This invitation is invalid or no longer available.");
        }

        if (invitation.revokedAt) {
            throw new ApiError(410, "This invitation has been revoked.");
        }

        if (invitation.acceptedAt) {
            throw new ApiError(409, "This invitation has already been accepted.");
        }

        if (invitation.expiresAt <= now) {
            throw new ApiError(410, "This invitation has expired.");
        }

        if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
            throw new ApiError(
                403,
                "Sign in using the email address that received this invitation.",
            );
        }

        const existingMembership = await tx.organizationMember.findUnique({
            where: {
                userId_companyId: {
                    userId: user.id,
                    companyId: invitation.companyId,
                },
            },
        });

        if (existingMembership?.isActive) {
            throw new ApiError(409, "You are already a member of this company.");
        }

        await tx.organizationMember.upsert({
            where: {
                userId_companyId: {
                    userId: user.id,
                    companyId: invitation.companyId,
                },
            },
            create: {
                userId: user.id,
                companyId: invitation.companyId,
                role: invitation.role,
                isActive: true,
            },
            update: {
                role: invitation.role,
                isActive: true,
            },
        });

        await provisionInvitationEmployee(tx, {
            companyId: invitation.companyId,
            userId: user.id,
            email: user.email,
            name: user.name?.trim() || user.email.split("@")[0],
        });

        const accepted = await tx.invitation.updateMany({
            where: {
                id: invitation.id,
                tokenHash,
                acceptedAt: null,
                revokedAt: null,
                expiresAt: { gt: now },
            },
            data: {
                acceptedAt: now,
                acceptedByUserId: user.id,
            },
        });

        if (accepted.count !== 1) {
            throw new ApiError(
                409,
                "This invitation is no longer available. Please request a new invitation.",
            );
        }

        await tx.auditLog.create({
            data: {
                companyId: invitation.companyId,
                userId: user.id,
                action: "organization.invitation.accept",
                entity: "Invitation",
                entityId: invitation.id,
                after: {
                    email: invitation.email,
                    role: invitation.role,
                    userId: user.id,
                },
            },
        });

        return {
            message: "You have successfully joined the company.",
            companyName: invitation.company.name,
            role: invitation.role,
        };
    });
}

