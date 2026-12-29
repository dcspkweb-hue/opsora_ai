
import "server-only";

import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import type { Role } from "@/generated/prisma/enums";
import { featuresForClient, resolveFeatureFlags, type FeatureFlags, type FeatureKey } from "@/config/features";
import { db } from "@/server/db";

export const SESSION_COOKIE = "opsora_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type Session = {
  sessionId: string;
  membershipId: string;
  userId: string;
  companyId: string;
  role: Role;
  employeeId: string | null;
  name: string;
  company: string;
  avatarUrl: string | null;
  /** Modules the company has on or off (Settings → Features). */
  features: FeatureFlags;
};

function secret() {
  const value = process.env.AUTH_SECRET;

  if (!value || value.length < 32) {
    throw new Error("AUTH_SECRET must be at least 32 characters.");
  }

  return new TextEncoder().encode(value);
}

export async function signSession(
  session: Session,
  sessionId: string,
) {
  return new SignJWT({
    userId: session.userId,
    membershipId: session.membershipId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.userId)
    .setJti(sessionId)
    .setIssuer("opsora-ai")
    .setAudience("opsora-client")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secret());
}

/**
 * Verify the JWT and its corresponding database session.
 * The active membership is the source of truth for company and role.
 */
export async function verifySession(
  token: string | undefined | null,
  /** The request's user agent: inside the mobile app, web-only features are off. */
  userAgent?: string | null,
): Promise<Session | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secret(), {
      issuer: "opsora-ai",
      audience: "opsora-client",
    });

    if (!payload.sub || !payload.jti) return null;

    const authSession = await db.authSession.findUnique({
      where: { id: payload.jti },
      include: {
        activeMembership: {
          include: {
            company: true,
          },
        },
        user: {
          include: {
            employees: true,
          },
        },
      },
    });

    if (!authSession) return null;
    if (authSession.revokedAt) return null;
    if (authSession.expiresAt <= new Date()) return null;

    const user = authSession.user;
    const membership = authSession.activeMembership;

    if (!user.isActive || !user.emailVerifiedAt) return null;
    if (user.id !== payload.sub) return null;

    // Never trust a membership belonging to another user.
    if (!membership) return null;
    if (membership.userId !== user.id) return null;
    if (!membership.isActive) return null;

    // Resolve the employee profile belonging to the active company.
    const employee = user.employees.find(
      (item) => item.companyId === membership.companyId,
    );

    const employeeId = employee?.id ?? null;

    const employeeName = employee
      ? `${employee.firstName} ${employee.lastName}`.trim()
      : null;

    return {
      sessionId: authSession.id,
      membershipId: membership.id,
      userId: user.id,
      companyId: membership.companyId,
      role: membership.role,
      employeeId,
      name: user.name || employeeName || user.email,
      company: membership.company.name,
      avatarUrl: user.avatarUrl ?? null,
      features: featuresForClient(resolveFeatureFlags(membership.company.featureFlags), userAgent),
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const h = await headers();
  const auth = h.get("authorization");
  const userAgent = h.get("user-agent");

  if (auth?.startsWith("Bearer ")) {
    return verifySession(auth.slice(7), userAgent);
  }

  return verifySession(
    (await cookies()).get(SESSION_COOKIE)?.value,
    userAgent,
  );
}

export async function getSessionFromRequest(
  req: Request,
): Promise<Session | null> {
  const auth = req.headers.get("authorization");

  if (auth?.startsWith("Bearer ")) {
    return verifySession(auth.slice(7), req.headers.get("user-agent"));
  }

  const cookieHeader = req.headers.get("cookie") ?? "";

  const cookie = cookieHeader
    .split(/;\s*/)
    .find((item) => item.startsWith(`${SESSION_COOKIE}=`));

  const token = cookie
    ? decodeURIComponent(cookie.slice(SESSION_COOKIE.length + 1))
    : null;

  return verifySession(token, req.headers.get("user-agent"));
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function revokeSession(sessionId: string) {
  await db.authSession.updateMany({
    where: {
      id: sessionId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

export async function revokeAllUserSessions(userId: string) {
  await db.authSession.updateMany({
    where: {
      userId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

const roleRank: Record<Role, number> = {
  EMPLOYEE: 0,
  MANAGER: 1,
  ADMIN: 2,
  OWNER: 3,
};

export function hasFeature(session: Session, key: FeatureKey) {
  return session.features[key] !== false;
}

export function hasRole(session: Session, minimumRole: Role) {
  return roleRank[session.role] >= roleRank[minimumRole];
}
