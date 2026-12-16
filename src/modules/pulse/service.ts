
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
    where: {
      userId,
      location: { companyId },
    },
    select: { locationId: true },
  });

  return scopes.map((scope) => scope.locationId);
}

/**
 * Calculate team ratings from actual received feedback.
 *
 * OWNER / ADMIN: all active company employees.
 * MANAGER: active employees in assigned branches.
 * EMPLOYEE: no team-wide ratings.
 *
 * SELF reviews are excluded.
 */
export async function getTeamRatings(session: Session) {
  const { companyId, role, userId } = session;

  if (role === "EMPLOYEE") return [];

  const locationIds =
    role === "MANAGER"
      ? await getManagerLocationIds(userId, companyId)
      : undefined;

  const employees = await db.employee.findMany({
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

  if (employees.length === 0) return [];

  const reviews = await db.review.findMany({
    where: {
      companyId,
      revieweeId: { in: employees.map((employee) => employee.id) },
      type: { in: ["MANAGER", "PEER", "RECOGNITION"] },
    },
    select: {
      revieweeId: true,
      rating: true,
      createdAt: true,
    },
  });

  const now = new Date();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  const currentStart = new Date(now.getTime() - thirtyDays);
  const previousStart = new Date(now.getTime() - thirtyDays * 2);

  return employees.map((employee) => {
    const received = reviews.filter(
      (review) => review.revieweeId === employee.id,
    );

    const current = received.filter(
      (review) => review.createdAt >= currentStart,
    );

    const previous = received.filter(
      (review) =>
        review.createdAt >= previousStart &&
        review.createdAt < currentStart,
    );

    const average = (items: typeof received) =>
      items.length
        ? items.reduce((sum, review) => sum + review.rating, 0) /
        items.length
        : null;

    const allTimeAverage = average(received);
    const currentAverage = average(current);
    const previousAverage = average(previous);

    return {
      employeeId: employee.id,
      name: `${employee.firstName} ${employee.lastName}`,
      role: employee.jobTitle ?? "Employee",
      avg:
        allTimeAverage === null
          ? null
          : Number(allTimeAverage.toFixed(1)),
      reviews: received.length,
      trend:
        currentAverage === null || previousAverage === null
          ? null
          : Number((currentAverage - previousAverage).toFixed(1)),
    };
  });
}

/**
 * Calculate Pulse statistics from real review records.
 *
 * OWNER / ADMIN: company-wide.
 * MANAGER: assigned branches only.
 * EMPLOYEE: no management statistics.
 */
export async function getPulseStats(session: Session) {
  const { companyId, role, userId } = session;

  if (role === "EMPLOYEE") {
    return null;
  }

  const now = new Date();

  // Current calendar quarter.
  const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
  const quarterStart = new Date(
    now.getFullYear(),
    quarterStartMonth,
    1,
  );

  // Current calendar month.
  const monthStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    1,
  );

  const locationIds =
    role === "MANAGER"
      ? await getManagerLocationIds(userId, companyId)
      : undefined;

  const scope = {
    companyId,
    ...(locationIds
      ? { reviewee: { locationId: { in: locationIds } } }
      : {}),
  };

  const [quarterReviews, monthlyRecognitions] = await Promise.all([
    db.review.findMany({
      where: {
        ...scope,
        createdAt: { gte: quarterStart },
        type: { in: ["MANAGER", "PEER", "RECOGNITION"] },
      },
      select: {
        rating: true,
      },
    }),
    db.review.count({
      where: {
        ...scope,
        createdAt: { gte: monthStart },
        type: "RECOGNITION",
      },
    }),
  ]);

  const averageRating = quarterReviews.length
    ? Number(
      (
        quarterReviews.reduce(
          (sum, review) => sum + review.rating,
          0,
        ) / quarterReviews.length
      ).toFixed(1),
    )
    : null;

  return {
    averageRating,
    reviewsDone: quarterReviews.length,
    recognitions: monthlyRecognitions,
  };
}

/**
 * List reviews according to the current user's role.
 *
 * OWNER / ADMIN: all company reviews, including reviewer identities.
 * MANAGER: reviews for employees in assigned branches.
 * EMPLOYEE: reviews addressed to themselves, with reviewer identity omitted.
 */
export async function listReviews(session: Session, cycleId?: string) {
  const { companyId, role, userId, employeeId } = session;

  if (role === "EMPLOYEE") {
    if (!employeeId) return [];

    const reviews = await db.review.findMany({
      where: {
        companyId,
        revieweeId: employeeId,
        ...(cycleId ? { cycleId } : {}),
      },
      select: {
        id: true,
        revieweeId: true,
        cycleId: true,
        type: true,
        rating: true,
        strengths: true,
        improvements: true,
        period: true,
        createdAt: true,
        reviewee: {
          select: {
            firstName: true,
            lastName: true,
            jobTitle: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return reviews.map((review) => ({
      ...review,
      reviewer: null,
      reviewerName: "Anonymous",
    }));
  }

  const locationIds =
    role === "MANAGER"
      ? await getManagerLocationIds(userId, companyId)
      : undefined;

  return db.review.findMany({
    where: {
      companyId,
      ...(cycleId ? { cycleId } : {}),
      ...(locationIds
        ? { reviewee: { locationId: { in: locationIds } } }
        : {}),
    },
    include: {
      reviewer: {
        select: { firstName: true, lastName: true },
      },
      reviewee: {
        select: {
          firstName: true,
          lastName: true,
          jobTitle: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

/**
 * List active colleagues eligible to receive feedback.
 * Managers are restricted to their assigned branches.
 * Employees can select colleagues across their company.
 */
export async function listReviewRecipients(session: Session) {
  const { companyId, role, userId, employeeId } = session;

  const locationIds =
    role === "MANAGER"
      ? await getManagerLocationIds(userId, companyId)
      : undefined;

  return db.employee.findMany({
    where: {
      companyId,
      status: "ACTIVE",
      ...(employeeId ? { id: { not: employeeId } } : {}),
      ...(locationIds
        ? { locationId: { in: locationIds } }
        : {}),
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

export const createReviewInput = z.object({
  revieweeId: z.string().min(1),
  type: z.enum(["MANAGER", "PEER", "RECOGNITION"]),
  rating: z.number().int().min(1).max(5),
  strengths: z.string().trim().min(1).max(5000),
  improvements: z.string().trim().max(5000).optional(),
  period: z.string().trim().max(40).optional(),
  cycleId: z.string().min(1).optional(),
});

export type CreateReviewInput = z.infer<typeof createReviewInput>;

/**
 * Create feedback with role, company and branch validation.
 * Reviewer identity remains stored for authorized management access.
 */
async function createReviewBase(
  session: Session,
  input: CreateReviewInput,
) {
  const { companyId, userId, role, employeeId } = session;

  if (!employeeId) {
    throw new ApiError(403, "Your account is not linked to an employee profile");
  }

  if (input.type === "MANAGER" && role === "EMPLOYEE") {
    throw new ApiError(403, "Employees cannot submit manager reviews");
  }

  const reviewer = await db.employee.findFirst({
    where: {
      id: employeeId,
      companyId,
      userId,
      status: "ACTIVE",
    },
    select: { id: true },
  });

  if (!reviewer) {
    throw new ApiError(403, "A valid employee profile is required");
  }

  const reviewee = await db.employee.findFirst({
    where: {
      id: input.revieweeId,
      companyId,
      status: "ACTIVE",
    },
    select: {
      id: true,
      locationId: true,
    },
  });

  if (!reviewee) {
    throw new ApiError(400, "Invalid employee selected");
  }

  if (reviewee.id === reviewer.id) {
    throw new ApiError(400, "You cannot submit feedback for yourself");
  }

  if (role === "MANAGER") {
    const locationIds = await getManagerLocationIds(userId, companyId);

    if (
      !reviewee.locationId ||
      !locationIds.includes(reviewee.locationId)
    ) {
      throw new ApiError(
        403,
        "You can only submit feedback for employees in your assigned branches",
      );
    }
  }

  let cycleId: string | null = null;

  if (input.cycleId) {
    const now = new Date();

    const cycle = await db.reviewCycle.findFirst({
      where: {
        id: input.cycleId,
        companyId,
        startsAt: { lte: now },
        endsAt: { gte: now },
        closedAt: null,
        isArchived: false,
      },
      select: { id: true },
    });

    if (!cycle) {
      throw new ApiError(400, "Invalid or inactive review cycle");
    }

    cycleId = cycle.id;
  }

  const review = await db.$transaction(async (tx) => {
    const created = await tx.review.create({
      data: {
        companyId,
        reviewerId: reviewer.id,
        revieweeId: reviewee.id,
        cycleId,
        type: input.type,
        rating: input.rating,
        strengths: input.strengths,
        improvements: input.improvements || null,
        period: input.period || null,
      },
      select: {
        id: true,
        type: true,
        revieweeId: true,
        createdAt: true,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId,
        userId,
        action: "pulse.review.create",
        entity: "Review",
        entityId: created.id,
        after: {
          revieweeId: reviewee.id,
          type: input.type,
          rating: input.rating,
        },
      },
    });

    return created;
  });

  return review;
}

/* ---------------------------------------------------------------- notifications */

const reviewTitles: Record<string, string> = {
  RECOGNITION: "You received recognition",
  MANAGER: "Your manager added a review",
  PEER: "You received new feedback",
};

/** Submit feedback, then tell the person it is about (without naming peer reviewers). */
export async function createReview(...args: Parameters<typeof createReviewBase>) {
  const review = await createReviewBase(...args);
  const [session] = args;
  await notifySafe(async () => ({
    companyId: session.companyId,
    userIds: await userIdsForEmployees(session.companyId, [review.revieweeId]),
    actorUserId: session.userId,
    type: `review.${review.type.toLowerCase()}`,
    title: reviewTitles[review.type] ?? "You received new feedback",
    body: "Open Pulse to read it.",
    link: "/pulse",
    entity: "Review",
    entityId: review.id,
  }));
  return review;
}
