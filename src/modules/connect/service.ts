
import "server-only";
import { db } from "@/server/db";
import { announcementAudience, notifySafe } from "@/modules/notifications/service";
import type { Session } from "@/server/auth/session";
import { z } from "zod";
import { ApiError } from "@/server/http";

/** Opsora Connect — News & Communication. */
export async function listPosts(session: Session) {
  const { companyId, role, userId, employeeId } = session;

  const employee = employeeId
    ? await db.employee.findFirst({
      where: {
        id: employeeId,
        companyId,
        userId,
      },
      select: {
        id: true,
        locationId: true,
      },
    })
    : null;

  let locationIds: string[] | undefined;

  if (role === "MANAGER") {
    const scopes = await db.managerScope.findMany({
      where: {
        userId,
        location: { companyId },
      },
      select: { locationId: true },
    });

    locationIds = scopes.map((scope) => scope.locationId);
  } else if (role === "EMPLOYEE") {
    locationIds = employee?.locationId
      ? [employee.locationId]
      : [];
  }

  return db.post.findMany({
    where: {
      companyId,
      ...(locationIds !== undefined
        ? {
          OR: [
            { locationId: null },
            { locationId: { in: locationIds } },
          ],
        }
        : {}),
    },
    include: {
      author: {
        select: {
          firstName: true,
          lastName: true,
          jobTitle: true,
        },
      },
      reads: {
        where: {
          employeeId: employee?.id ?? "__no_employee__",
        },
        select: {
          readAt: true,
          acknowledgedAt: true,
        },
      },
      comments: {
        orderBy: { createdAt: "asc" },
        take: 50,
        include: {
          employee: {
            select: {
              firstName: true,
              lastName: true,
              jobTitle: true,
            },
          },
        },
      },
      ...(role !== "EMPLOYEE"
        ? {
          _count: {
            select: {
              reads: true,
              comments: true,
            },
          },
        }
        : {}),
    },
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    take: 50,
  });
}

export const createPostInput = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(1).max(20000),
  locationId: z.string().min(1).nullable(),
  mustAck: z.boolean().default(false),
});

async function createPostBase(
  session: Session,
  input: z.infer<typeof createPostInput>,
) {
  const { companyId, userId, role, employeeId } = session;

  if (role === "EMPLOYEE") {
    throw new ApiError(403, "You cannot publish announcements");
  }

  if (!employeeId) {
    throw new ApiError(403, "Your account is not linked to an employee profile");
  }

  const author = await db.employee.findFirst({
    where: {
      id: employeeId,
      companyId,
      userId,
    },
    select: { id: true },
  });

  if (!author) {
    throw new ApiError(403, "Your employee profile could not be verified");
  }

  if (role === "MANAGER") {
    if (!input.locationId) {
      throw new ApiError(403, "Managers cannot publish company-wide announcements");
    }

    const scope = await db.managerScope.findFirst({
      where: {
        userId,
        locationId: input.locationId,
        location: { companyId },
      },
      select: { id: true },
    });

    if (!scope) {
      throw new ApiError(403, "You can only publish to your assigned branches");
    }
  } else if (input.locationId) {
    const location = await db.location.findFirst({
      where: { id: input.locationId, companyId },
      select: { id: true },
    });

    if (!location) {
      throw new ApiError(400, "Invalid branch selected");
    }
  }

  return db.$transaction(async (tx) => {
    const post = await tx.post.create({
      data: {
        companyId,
        authorId: author.id,
        title: input.title,
        body: input.body,
        locationId: input.locationId,
        mustAck: input.mustAck,
      },
      include: {
        author: {
          select: { firstName: true, lastName: true },
        },
        _count: {
          select: { reads: true, comments: true },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        companyId,
        userId,
        action: "connect.post.create",
        entity: "Post",
        entityId: post.id,
        after: {
          title: post.title,
          locationId: post.locationId,
          mustAck: post.mustAck,
        },
      },
    });

    return post;
  });
}


async function getVisiblePostForInteraction(
  session: Session,
  postId: string,
) {
  const { companyId, userId, role, employeeId } = session;

  if (!employeeId) {
    throw new ApiError(403, "Your account is not linked to an employee profile");
  }

  const employee = await db.employee.findFirst({
    where: {
      id: employeeId,
      companyId,
      userId,
    },
    select: {
      id: true,
      locationId: true,
    },
  });

  if (!employee) {
    throw new ApiError(403, "Your employee profile could not be verified");
  }

  let allowedLocationIds: string[] | undefined;

  if (role === "MANAGER") {
    const scopes = await db.managerScope.findMany({
      where: {
        userId,
        location: { companyId },
      },
      select: { locationId: true },
    });

    allowedLocationIds = scopes.map((scope) => scope.locationId);
  } else if (role === "EMPLOYEE") {
    allowedLocationIds = employee.locationId
      ? [employee.locationId]
      : [];
  }

  const post = await db.post.findFirst({
    where: {
      id: postId,
      companyId,
      ...(allowedLocationIds !== undefined
        ? {
          OR: [
            { locationId: null },
            { locationId: { in: allowedLocationIds } },
          ],
        }
        : {}),
    },
    select: {
      id: true,
      mustAck: true,
    },
  });

  if (!post) {
    throw new ApiError(404, "Announcement not found");
  }

  return {
    post,
    employeeId: employee.id,
  };
}

export async function markPostRead(
  session: Session,
  postId: string,
) {
  const { post, employeeId } =
    await getVisiblePostForInteraction(session, postId);

  return db.postRead.upsert({
    where: {
      postId_employeeId: {
        postId: post.id,
        employeeId,
      },
    },
    create: {
      postId: post.id,
      employeeId,
    },
    update: {},
    select: {
      postId: true,
      readAt: true,
      acknowledgedAt: true,
    },
  });
}

export async function acknowledgePost(
  session: Session,
  postId: string,
) {
  const { post, employeeId } =
    await getVisiblePostForInteraction(session, postId);

  if (!post.mustAck) {
    throw new ApiError(
      400,
      "This announcement does not require acknowledgement",
    );
  }

  const now = new Date();

  return db.$transaction(async (tx) => {
    // Set acknowledgement only if it has not already been recorded.
    await tx.postRead.updateMany({
      where: {
        postId: post.id,
        employeeId,
        acknowledgedAt: null,
      },
      data: {
        acknowledgedAt: now,
      },
    });

    // Create the read record if it does not exist yet.
    await tx.postRead.upsert({
      where: {
        postId_employeeId: {
          postId: post.id,
          employeeId,
        },
      },
      create: {
        postId: post.id,
        employeeId,
        readAt: now,
        acknowledgedAt: now,
      },
      update: {},
    });

    return tx.postRead.findUniqueOrThrow({
      where: {
        postId_employeeId: {
          postId: post.id,
          employeeId,
        },
      },
      select: {
        postId: true,
        readAt: true,
        acknowledgedAt: true,
      },
    });
  });
}

export const createCommentInput = z.object({
  body: z.string().trim().min(1).max(2000),
});

async function createPostCommentBase(
  session: Session,
  postId: string,
  input: z.infer<typeof createCommentInput>,
) {
  const { employeeId } = await getVisiblePostForInteraction(session, postId);

  return db.comment.create({
    data: {
      postId,
      employeeId,
      body: input.body,
    },
    include: {
      employee: {
        select: {
          firstName: true,
          lastName: true,
          jobTitle: true,
        },
      },
    },
  });
}

export async function getPostAnalytics(
  session: Session,
  postId: string,
) {
  const { companyId, userId, role } = session;

  if (role === "EMPLOYEE") {
    throw new ApiError(403, "You cannot view announcement analytics");
  }

  let managerLocationIds: string[] | undefined;

  if (role === "MANAGER") {
    const scopes = await db.managerScope.findMany({
      where: {
        userId,
        location: { companyId },
      },
      select: { locationId: true },
    });

    managerLocationIds = scopes.map((scope) => scope.locationId);
  }

  const post = await db.post.findFirst({
    where: {
      id: postId,
      companyId,
      ...(managerLocationIds !== undefined
        ? {
          OR: [
            { locationId: null },
            { locationId: { in: managerLocationIds } },
          ],
        }
        : {}),
    },
    select: {
      id: true,
      title: true,
      mustAck: true,
      locationId: true,
    },
  });

  if (!post) {
    throw new ApiError(404, "Announcement not found");
  }

  const audienceWhere = {
    companyId,
    status: "ACTIVE" as const,
    ...(post.locationId
      ? { locationId: post.locationId }
      : managerLocationIds !== undefined
        ? { locationId: { in: managerLocationIds } }
        : {}),
  };

  const [audience, readCount, acknowledgedCount, commentCount] =
    await Promise.all([
      db.employee.count({ where: audienceWhere }),
      db.postRead.count({
        where: {
          postId: post.id,
          employee: audienceWhere,
        },
      }),
      post.mustAck
        ? db.postRead.count({
          where: {
            postId: post.id,
            acknowledgedAt: { not: null },
            employee: audienceWhere,
          },
        })
        : Promise.resolve(0),
      db.comment.count({
        where: {
          postId: post.id,
          employee: { companyId },
        },
      }),
    ]);

  return {
    post,
    audience,
    readCount,
    readRate: audience > 0
      ? Math.round((readCount / audience) * 100)
      : 0,
    acknowledgedCount,
    acknowledgementRate: post.mustAck && audience > 0
      ? Math.round((acknowledgedCount / audience) * 100)
      : null,
    commentCount,
  };
}

/* ---------------------------------------------------------------- notifications */

/** Publish an announcement, then notify everyone who can see it. */
export async function createPost(...args: Parameters<typeof createPostBase>) {
  const post = await createPostBase(...args);
  const [session] = args;
  await notifySafe(async () => ({
    companyId: session.companyId,
    userIds: await announcementAudience(session.companyId, post.locationId),
    actorUserId: session.userId,
    type: "post.created",
    title: post.mustAck ? "New announcement: please acknowledge" : "New announcement",
    body: post.title,
    link: "/connect",
    entity: "Post",
    entityId: post.id,
  }));
  return post;
}

/** Comment on an announcement, then tell its author. */
export async function createPostComment(...args: Parameters<typeof createPostCommentBase>) {
  const comment = await createPostCommentBase(...args);
  const [session, postId] = args;
  await notifySafe(async () => {
    const post = await db.post.findFirst({
      where: { id: postId, companyId: session.companyId },
      select: { title: true, author: { select: { userId: true } } },
    });
    if (!post?.author) return null;
    return {
      companyId: session.companyId,
      userIds: [post.author.userId],
      actorUserId: session.userId,
      type: "post.commented",
      title: `${session.name} commented on your announcement`,
      body: post.title,
      link: "/connect",
      entity: "Post",
      entityId: postId,
    };
  });
  return comment;
}
