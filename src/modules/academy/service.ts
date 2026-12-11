import "server-only";

import type { Role } from "@/generated/prisma/enums";
import type { Session } from "@/server/auth/session";
import { hasRole } from "@/server/auth/session";
import { db } from "@/server/db";
import { z } from "zod";
import { ApiError } from "@/server/http";
import { randomUUID } from "node:crypto";
import { getCloudinary } from "@/server/cloudinary";

const canManageAcademy = (role: Role) =>
  role === "OWNER" || role === "ADMIN";

export type CourseSummary = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  passScore: number;
  lessonCount: number;
  questionCount: number;
  enrolled: number;
  completed: number;
  myProgress: number;
  createdAt: Date;
  updatedAt: Date;
};

export type CourseDetail = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  passScore: number;
  lessons: {
    id: string;
    title: string;
    content: string;
    durationMinutes: number;
    order: number;
    materials: {
      id: string;
      type: "VIDEO" | "DOCUMENT";
      title: string;
      // secureUrl: string;
      originalFilename: string | null;
      mimeType: string | null;
      durationSeconds: number | null;
    }[];
  }[];
  quiz: {
    id: string;
    question: string;
    options: string[];
  }[];
  materials: {
    id: string;
    type: "VIDEO" | "DOCUMENT";
    title: string;
    // secureUrl: string;
    originalFilename: string | null;
    mimeType: string | null;
    durationSeconds: number | null;
  }[];
  myProgress: number;
  completedLessonIds: string[];
  enrollmentStatus: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  myScore: number | null;
};

export async function listCourses(
  session: Session,
): Promise<CourseSummary[]> {
  const canManage = canManageAcademy(session.role);

  const courses = await db.course.findMany({
    where: {
      companyId: session.companyId,
      ...(canManage ? {} : { status: "PUBLISHED" }),
    },
    include: {
      _count: {
        select: {
          lessons: true,
          questions: true,
          userEnrollments: true,
        },
      },
      userEnrollments: {
        where: {
          companyId: session.companyId,
          userId: session.userId,
        },
        select: {
          progress: true,
        },
        take: 1,
      },
    },
    orderBy: { createdAt: "desc" },
  });

  if (courses.length === 0) return [];

  const completedCounts = await db.courseEnrollment.groupBy({
    by: ["courseId"],
    where: {
      companyId: session.companyId,
      courseId: { in: courses.map((course) => course.id) },
      status: "COMPLETED",
    },
    _count: { _all: true },
  });

  const completedByCourse = new Map(
    completedCounts.map((item) => [item.courseId, item._count._all]),
  );

  return courses.map((course) => ({
    id: course.id,
    title: course.title,
    description: course.description ?? "",
    category: course.category ?? "General",
    status: course.status,
    passScore: course.passScore,
    lessonCount: course._count.lessons,
    questionCount: course._count.questions,
    enrolled: course._count.userEnrollments,
    completed: completedByCourse.get(course.id) ?? 0,
    myProgress: course.userEnrollments[0]?.progress ?? 0,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
  }));
}

export async function getCourse(
  session: Session,
  courseId: string,
): Promise<CourseDetail | null> {
  const canManage = hasRole(session, "ADMIN");

  const course = await db.course.findFirst({
    where: {
      id: courseId,
      companyId: session.companyId,
      ...(canManage ? {} : { status: "PUBLISHED" }),
    },
    include: {
      lessons: {
        orderBy: { order: "asc" },
        include: {
          materials: {
            where: { companyId: session.companyId },
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              type: true,
              title: true,

              originalFilename: true,
              mimeType: true,
              durationSeconds: true,
            },
          },
        },
      },
      questions: {
        select: {
          id: true,
          question: true,
          options: true,
        },
      },
      materials: {
        where: { companyId: session.companyId, lessonId: null },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          type: true,
          title: true,

          originalFilename: true,
          mimeType: true,
          durationSeconds: true,
        },
      },
      userEnrollments: {
        where: {
          companyId: session.companyId,
          userId: session.userId,
        },
        select: {
          progress: true,
          completedLessonIds: true,
          status: true,
          score: true,
        },
        take: 1,
      },
    },
  });

  if (!course) return null;

  const enrollment = course.userEnrollments[0];

  return {
    id: course.id,
    title: course.title,
    description: course.description ?? "",
    category: course.category ?? "General",
    status: course.status,
    passScore: course.passScore,
    lessons: course.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      content: lesson.content,
      durationMinutes: lesson.durationMinutes,
      order: lesson.order,
      materials: lesson.materials,
    })),
    // Never expose correctIndex to the browser.
    quiz: course.questions.map((question) => ({
      id: question.id,
      question: question.question,
      options: question.options,
    })),
    materials: course.materials,
    myProgress: enrollment?.progress ?? 0,
    completedLessonIds: enrollment?.completedLessonIds ?? [],
    enrollmentStatus: enrollment?.status ?? "NOT_STARTED",
    myScore: enrollment?.score ?? null,
  };
}
// -----------------------------------------------------------------------------
// Learner progress and server-side quiz grading
// -----------------------------------------------------------------------------


export const completeLessonInput = z.object({
  lessonId: z.string().min(1),
});

export const submitQuizInput = z.object({
  answers: z.array(
    z.object({
      questionId: z.string().min(1),
      selectedIndex: z.number().int().nonnegative(),
    }),
  ).min(1),
});

export async function completeCourseLesson(
  session: Session,
  courseId: string,
  input: z.infer<typeof completeLessonInput>,
) {
  return db.$transaction(async (tx) => {
    const course = await tx.course.findFirst({
      where: {
        id: courseId,
        companyId: session.companyId,
        ...(canManageAcademy(session.role)
          ? {}
          : { status: "PUBLISHED" }),
      },
      select: {
        id: true,
        lessons: {
          select: { id: true },
        },
      },
    });

    if (!course) {
      throw new ApiError(404, "Course not found");
    }

    const lessonExists = course.lessons.some(
      (lesson) => lesson.id === input.lessonId,
    );

    if (!lessonExists) {
      throw new ApiError(404, "Lesson not found");
    }

    const existing = await tx.courseEnrollment.findUnique({
      where: {
        courseId_userId: {
          courseId,
          userId: session.userId,
        },
      },
    });

    if (existing && existing.companyId !== session.companyId) {
      throw new ApiError(409, "Enrollment company mismatch");
    }

    const completedIds = new Set(
      existing?.completedLessonIds ?? [],
    );

    completedIds.add(input.lessonId);

    const completedLessonIds = [...completedIds];
    const lessonCount = course.lessons.length;

    const progress = lessonCount > 0
      ? Math.round((completedLessonIds.length / lessonCount) * 100)
      : 0;

    const now = new Date();

    const enrollment = existing
      ? await tx.courseEnrollment.update({
        where: { id: existing.id },
        data: {
          completedLessonIds,
          progress,
          status:
            existing.status === "COMPLETED"
              ? "COMPLETED"
              : "IN_PROGRESS",
          lastAccessedAt: now,
        },
      })
      : await tx.courseEnrollment.create({
        data: {
          companyId: session.companyId,
          courseId,
          userId: session.userId,
          completedLessonIds,
          progress,
          status: "IN_PROGRESS",
          lastAccessedAt: now,
        },
      });

    return {
      progress: enrollment.progress,
      completedLessonIds: enrollment.completedLessonIds,
      status: enrollment.status,
    };
  });
}

export async function submitCourseQuiz(
  session: Session,
  courseId: string,
  input: z.infer<typeof submitQuizInput>,
) {
  return db.$transaction(async (tx) => {
    const course = await tx.course.findFirst({
      where: {
        id: courseId,
        companyId: session.companyId,
        ...(canManageAcademy(session.role)
          ? {}
          : { status: "PUBLISHED" }),
      },
      select: {
        id: true,
        passScore: true,
        lessons: {
          select: { id: true },
        },
        questions: {
          select: {
            id: true,
            options: true,
            correctIndex: true,
          },
        },
      },
    });

    if (!course) {
      throw new ApiError(404, "Course not found");
    }

    if (course.questions.length === 0) {
      throw new ApiError(400, "This course has no quiz questions");
    }

    if (input.answers.length !== course.questions.length) {
      throw new ApiError(400, "Please answer every quiz question");
    }

    const answerMap = new Map(
      input.answers.map((answer) => [
        answer.questionId,
        answer.selectedIndex,
      ]),
    );

    if (answerMap.size !== input.answers.length) {
      throw new ApiError(400, "Duplicate quiz answers are not allowed");
    }

    for (const question of course.questions) {
      const selectedIndex = answerMap.get(question.id);

      if (
        selectedIndex === undefined ||
        selectedIndex >= question.options.length
      ) {
        throw new ApiError(400, "Invalid quiz answer");
      }
    }

    const existing = await tx.courseEnrollment.findUnique({
      where: {
        courseId_userId: {
          courseId,
          userId: session.userId,
        },
      },
    });

    if (existing && existing.companyId !== session.companyId) {
      throw new ApiError(409, "Enrollment company mismatch");
    }

    if (existing?.status === "COMPLETED" && existing.score !== null) {
      return {
        score: existing.score,
        passed: true,
        passScore: course.passScore,
        status: existing.status,
        progress: existing.progress,
        completedAt: existing.completedAt,
      };
    }

    const completedIds = new Set(
      existing?.completedLessonIds ?? [],
    );

    const allLessonsCompleted = course.lessons.every(
      (lesson) => completedIds.has(lesson.id),
    );

    if (!allLessonsCompleted) {
      throw new ApiError(
        400,
        "Complete all course lessons before submitting the quiz",
      );
    }

    const correctAnswers = course.questions.reduce(
      (total, question) =>
        total +
        (answerMap.get(question.id) === question.correctIndex ? 1 : 0),
      0,
    );

    const score = Math.round(
      (correctAnswers / course.questions.length) * 100,
    );

    const passed = score >= course.passScore;
    const now = new Date();

    const enrollment = existing
      ? await tx.courseEnrollment.update({
        where: { id: existing.id },
        data: {
          score,
          status: passed ? "COMPLETED" : "IN_PROGRESS",
          progress: passed ? 100 : existing.progress,
          completedAt: passed ? now : null,
          lastAccessedAt: now,
        },
      })
      : await tx.courseEnrollment.create({
        data: {
          companyId: session.companyId,
          courseId,
          userId: session.userId,
          score,
          status: passed ? "COMPLETED" : "IN_PROGRESS",
          progress: passed ? 100 : 0,
          completedAt: passed ? now : null,
          lastAccessedAt: now,
        },
      });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.quiz.submit",
        entity: "CourseEnrollment",
        entityId: enrollment.id,
        ...(existing
          ? {
            before: {
              score: existing.score,
              status: existing.status,
            },
          }
          : {}),
        after: {
          score,
          passed,
          status: enrollment.status,
        },
      },
    });

    return {
      score,
      passed,
      passScore: course.passScore,
      status: enrollment.status,
      progress: enrollment.progress,
      completedAt: enrollment.completedAt,
    };
  });
}



export const createCourseInput = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(5000).optional(),
  category: z.string().trim().max(80).optional(),
  passScore: z.number().int().min(1).max(100).optional(),
});

export async function createCourse(
  session: Session,
  input: z.infer<typeof createCourseInput>,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  return db.$transaction(async (tx) => {
    const course = await tx.course.create({
      data: {
        companyId: session.companyId,
        title: input.title,
        description: input.description || null,
        category: input.category || null,
        passScore: input.passScore ?? 70,
        status: "DRAFT",
        createdByUserId: session.userId,
      },
      select: {
        id: true,
        companyId: true,
        title: true,
        description: true,
        category: true,
        passScore: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.course.create",
        entity: "Course",
        entityId: course.id,
        after: {
          title: course.title,
          category: course.category,
          status: course.status,
          passScore: course.passScore,
        },
      },
    });

    return course;
  });
}

export const updateCourseInput = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    category: z.string().trim().max(80).nullable().optional(),
    passScore: z.number().int().min(1).max(100).optional(),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export async function updateCourse(
  session: Session,
  courseId: string,
  input: z.infer<typeof updateCourseInput>,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  return db.$transaction(async (tx) => {
    const lockedCourses = await tx.$queryRaw<
      Array<{ id: string; status: string }>
    >`
      SELECT "id", "status"
      FROM "Course"
      WHERE "id" = ${courseId}
        AND "companyId" = ${session.companyId}
      FOR UPDATE
    `;

    if (lockedCourses.length === 0) {
      throw new ApiError(404, "Course not found");
    }

    const existing = await tx.course.findFirst({
      where: {
        id: courseId,
        companyId: session.companyId,
      },
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        passScore: true,
        status: true,
        _count: {
          select: {
            lessons: true,
            questions: true,
          },
        },
      },
    });

    if (!existing) {
      throw new ApiError(404, "Course not found");
    }

    const hasMetadataChanges =
      input.title !== undefined ||
      input.description !== undefined ||
      input.category !== undefined ||
      input.passScore !== undefined;

    if (existing.status !== "DRAFT" && hasMetadataChanges) {
      throw new ApiError(
        400,
        "Only draft courses can have their details edited. Unpublish the course first.",
      );
    }

    if (
      input.status === "PUBLISHED" &&
      (existing._count.lessons === 0 || existing._count.questions === 0)
    ) {
      throw new ApiError(
        400,
        "Add at least one lesson and one quiz question before publishing",
      );
    }

    const course = await tx.course.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.category !== undefined
          ? { category: input.category }
          : {}),
        ...(input.passScore !== undefined
          ? { passScore: input.passScore }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      select: {
        id: true,
        companyId: true,
        title: true,
        description: true,
        category: true,
        passScore: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.course.update",
        entity: "Course",
        entityId: course.id,
        before: {
          title: existing.title,
          description: existing.description,
          category: existing.category,
          passScore: existing.passScore,
          status: existing.status,
        },
        after: {
          title: course.title,
          description: course.description,
          category: course.category,
          passScore: course.passScore,
          status: course.status,
        },
      },
    });

    return course;
  });
}


export const createLessonInput = z.object({
  title: z.string().trim().min(2).max(160),
  content: z.string().trim().min(1).max(50000),
  durationMinutes: z.number().int().min(0).max(10000).optional(),
  order: z.number().int().min(1).optional(),
});

export async function createCourseLesson(
  session: Session,
  courseId: string,
  input: z.infer<typeof createLessonInput>,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  return db.$transaction(async (tx) => {
    const lockedCourses = await tx.$queryRaw<
      Array<{ id: string; status: string }>
    >`
      SELECT "id", "status"
      FROM "Course"
      WHERE "id" = ${courseId}
        AND "companyId" = ${session.companyId}
      FOR UPDATE
    `;

    if (lockedCourses.length === 0) {
      throw new ApiError(404, "Course not found");
    }

    const course = await tx.course.findFirst({
      where: {
        id: courseId,
        companyId: session.companyId,
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!course) {
      throw new ApiError(404, "Course not found");
    }

    if (course.status !== "DRAFT") {
      throw new ApiError(400, "Only draft courses can be modified");
    }

    const lastLesson = await tx.lesson.aggregate({
      where: { courseId: course.id },
      _max: { order: true },
    });

    const lesson = await tx.lesson.create({
      data: {
        courseId: course.id,
        title: input.title,
        content: input.content,
        durationMinutes: input.durationMinutes ?? 0,
        order: input.order ?? (lastLesson._max.order ?? 0) + 1,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.lesson.create",
        entity: "Lesson",
        entityId: lesson.id,
        after: {
          courseId: course.id,
          title: lesson.title,
          order: lesson.order,
          durationMinutes: lesson.durationMinutes,
        },
      },
    });

    return lesson;
  });
}

export const updateLessonInput = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    content: z.string().trim().min(1).max(50000).optional(),
    durationMinutes: z.number().int().min(0).max(10000).optional(),
    order: z.number().int().min(1).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export async function updateCourseLesson(
  session: Session,
  courseId: string,
  lessonId: string,
  input: z.infer<typeof updateLessonInput>,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  return db.$transaction(async (tx) => {
    const lockedCourses = await tx.$queryRaw<
      Array<{ id: string; status: string }>
    >`
      SELECT "id", "status"
      FROM "Course"
      WHERE "id" = ${courseId}
        AND "companyId" = ${session.companyId}
      FOR UPDATE
    `;

    if (lockedCourses.length === 0) {
      throw new ApiError(404, "Course not found");
    }

    const course = await tx.course.findFirst({
      where: {
        id: courseId,
        companyId: session.companyId,
      },
      select: { id: true, status: true },
    });

    if (!course) {
      throw new ApiError(404, "Course not found");
    }

    if (course.status !== "DRAFT") {
      throw new ApiError(400, "Only draft courses can be modified");
    }

    const existing = await tx.lesson.findFirst({
      where: {
        id: lessonId,
        courseId: course.id,
      },
    });

    if (!existing) {
      throw new ApiError(404, "Lesson not found");
    }

    const lesson = await tx.lesson.update({
      where: { id: existing.id },
      data: input,
    });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.lesson.update",
        entity: "Lesson",
        entityId: lesson.id,
        before: {
          title: existing.title,
          content: existing.content,
          durationMinutes: existing.durationMinutes,
          order: existing.order,
        },
        after: {
          title: lesson.title,
          content: lesson.content,
          durationMinutes: lesson.durationMinutes,
          order: lesson.order,
        },
      },
    });

    return lesson;
  });
}


export const createQuizQuestionInput = z.object({
  question: z.string().trim().min(5).max(2000),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
  correctIndex: z.number().int().nonnegative(),
}).refine(
  (data) => data.correctIndex < data.options.length,
  { message: "Correct answer index is outside the options range" },
);

export async function createCourseQuizQuestion(
  session: Session,
  courseId: string,
  input: z.infer<typeof createQuizQuestionInput>,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  return db.$transaction(async (tx) => {
    const lockedCourses = await tx.$queryRaw<
      Array<{ id: string; status: string }>
    >`
      SELECT "id", "status"
      FROM "Course"
      WHERE "id" = ${courseId}
        AND "companyId" = ${session.companyId}
      FOR UPDATE
    `;

    if (lockedCourses.length === 0) {
      throw new ApiError(404, "Course not found");
    }

    const course = await tx.course.findFirst({
      where: {
        id: courseId,
        companyId: session.companyId,
      },
      select: { id: true, status: true },
    });

    if (!course) {
      throw new ApiError(404, "Course not found");
    }

    if (course.status !== "DRAFT") {
      throw new ApiError(400, "Only draft courses can be modified");
    }

    const question = await tx.quizQuestion.create({
      data: {
        courseId: course.id,
        question: input.question,
        options: input.options,
        correctIndex: input.correctIndex,
      },
      select: {
        id: true,
        courseId: true,
        question: true,
        options: true,
        correctIndex: true,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.quiz_question.create",
        entity: "QuizQuestion",
        entityId: question.id,
        after: {
          courseId: course.id,
          question: question.question,
          options: question.options,
          correctIndex: question.correctIndex,
        },
      },
    });

    return question;
  });
}


export const updateQuizQuestionInput = z
  .object({
    question: z.string().trim().min(5).max(2000).optional(),
    options: z.array(z.string().trim().min(1).max(500)).min(2).max(6).optional(),
    correctIndex: z.number().int().nonnegative().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export async function updateCourseQuizQuestion(
  session: Session,
  courseId: string,
  questionId: string,
  input: z.infer<typeof updateQuizQuestionInput>,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  return db.$transaction(async (tx) => {
    const lockedCourses = await tx.$queryRaw<
      Array<{ id: string; status: string }>
    >`
      SELECT "id", "status"
      FROM "Course"
      WHERE "id" = ${courseId}
        AND "companyId" = ${session.companyId}
      FOR UPDATE
    `;

    if (lockedCourses.length === 0) {
      throw new ApiError(404, "Course not found");
    }

    const course = await tx.course.findFirst({
      where: {
        id: courseId,
        companyId: session.companyId,
      },
      select: { id: true, status: true },
    });

    if (!course) {
      throw new ApiError(404, "Course not found");
    }

    if (course.status !== "DRAFT") {
      throw new ApiError(400, "Only draft courses can be modified");
    }

    const existing = await tx.quizQuestion.findFirst({
      where: {
        id: questionId,
        courseId: course.id,
      },
    });

    if (!existing) {
      throw new ApiError(404, "Quiz question not found");
    }

    const nextOptions = input.options ?? existing.options;
    const nextCorrectIndex = input.correctIndex ?? existing.correctIndex;

    if (nextCorrectIndex >= nextOptions.length) {
      throw new ApiError(
        400,
        "Correct answer index is outside the options range",
      );
    }

    const question = await tx.quizQuestion.update({
      where: { id: existing.id },
      data: input,
      select: {
        id: true,
        courseId: true,
        question: true,
        options: true,
        correctIndex: true,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.quiz_question.update",
        entity: "QuizQuestion",
        entityId: question.id,
        before: {
          question: existing.question,
          options: existing.options,
          correctIndex: existing.correctIndex,
        },
        after: {
          question: question.question,
          options: question.options,
          correctIndex: question.correctIndex,
        },
      },
    });

    return question;
  });
}


export async function deleteCourseQuizQuestion(
  session: Session,
  courseId: string,
  questionId: string,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  return db.$transaction(async (tx) => {
    const lockedCourses = await tx.$queryRaw<
      Array<{ id: string; status: string }>
    >`
      SELECT "id", "status"
      FROM "Course"
      WHERE "id" = ${courseId}
        AND "companyId" = ${session.companyId}
      FOR UPDATE
    `;

    if (lockedCourses.length === 0) {
      throw new ApiError(404, "Course not found");
    }

    const course = await tx.course.findFirst({
      where: {
        id: courseId,
        companyId: session.companyId,
      },
      select: { id: true, status: true },
    });

    if (!course) {
      throw new ApiError(404, "Course not found");
    }

    if (course.status !== "DRAFT") {
      throw new ApiError(400, "Only draft courses can be modified");
    }

    const question = await tx.quizQuestion.findFirst({
      where: {
        id: questionId,
        courseId: course.id,
      },
    });

    if (!question) {
      throw new ApiError(404, "Quiz question not found");
    }

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.quiz_question.delete",
        entity: "QuizQuestion",
        entityId: question.id,
        before: {
          courseId: course.id,
          question: question.question,
          options: question.options,
          correctIndex: question.correctIndex,
        },
      },
    });

    await tx.quizQuestion.delete({
      where: { id: question.id },
    });

    return { success: true };
  });
}


/**
 * Admin-only course detail for the Academy management interface.
 * Includes quiz answer keys, which must never be returned by learner APIs.
 */
export async function getManageCourse(
  session: Session,
  courseId: string,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  const course = await db.course.findFirst({
    where: {
      id: courseId,
      companyId: session.companyId,
    },
    include: {
      lessons: {
        orderBy: { order: "asc" },
        include: {
          materials: {
            where: { companyId: session.companyId },
            orderBy: { createdAt: "asc" },
          },
        },
      },
      questions: {
        orderBy: { id: "asc" },
      },
      materials: {
        where: { companyId: session.companyId },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!course) {
    throw new ApiError(404, "Course not found");
  }

  return course;
}


export const createAcademyUploadSignatureInput = z.object({
  type: z.enum(["VIDEO", "DOCUMENT"]),
});

export async function createAcademyUploadSignature(
  session: Session,
  courseId: string,
  input: z.infer<typeof createAcademyUploadSignatureInput>,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  const course = await db.course.findFirst({
    where: {
      id: courseId,
      companyId: session.companyId,
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!course) {
    throw new ApiError(404, "Course not found");
  }

  if (course.status !== "DRAFT") {
    throw new ApiError(400, "Only draft courses can be modified");
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new ApiError(500, "Cloudinary is not configured");
  }

  const resourceType =
    input.type === "VIDEO" ? "video" : "raw";

  const allowedFormats =
    input.type === "VIDEO"
      ? ["mp4", "mov", "webm", "m4v"]
      : ["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt"];

  const timestamp = Math.floor(Date.now() / 1000);
  const folder =
    `opsora/academy/${session.companyId}/${course.id}`;

  const publicId = randomUUID();

  const params = {
    timestamp,
    folder,
    public_id: publicId,
    type: "authenticated",
    overwrite: false,
    allowed_formats: allowedFormats.join(","),
  };

  const signature = getCloudinary().utils.api_sign_request(
    params,
    apiSecret,
  );

  return {
    cloudName,
    apiKey,
    timestamp,
    signature,
    folder,
    publicId,
    resourceType,
    deliveryType: "authenticated" as const,
    allowedFormats,
    uploadUrl:
      `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
  };
}



export const createCourseMaterialInput = z.object({
  type: z.enum(["VIDEO", "DOCUMENT"]),
  title: z.string().trim().min(2).max(160),
  publicId: z.string().trim().min(1).max(500),
  lessonId: z.string().trim().min(1).optional(),
  originalFilename: z.string().trim().min(1).max(255).optional(),
});

export async function createCourseMaterial(
  session: Session,
  courseId: string,
  input: z.infer<typeof createCourseMaterialInput>,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }
  const authorizedCourse = await db.course.findFirst({
    where: {
      id: courseId,
      companyId: session.companyId,
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!authorizedCourse) {
    throw new ApiError(404, "Course not found");
  }

  if (authorizedCourse.status !== "DRAFT") {
    throw new ApiError(400, "Only draft courses can be modified");
  }

  const resourceType =
    input.type === "VIDEO" ? "video" : "raw";

  const allowedFormats =
    input.type === "VIDEO"
      ? ["mp4", "mov", "webm", "m4v"]
      : ["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt"];

  const expectedFolder =
    `opsora/academy/${session.companyId}/${courseId}/`;

  if (!input.publicId.startsWith(expectedFolder)) {
    throw new ApiError(400, "Invalid Academy upload reference");
  }

  // Verify the uploaded asset directly with Cloudinary.
  let resource: Awaited<
    ReturnType<ReturnType<typeof getCloudinary>["api"]["resource"]>
  >;

  try {
    resource = await getCloudinary().api.resource(
      input.publicId,
      {
        resource_type: resourceType,
        type: "authenticated",
      },
    );
  } catch {
    throw new ApiError(
      400,
      "Uploaded Cloudinary asset could not be verified",
    );
  }

  const publicIdFilename = resource.public_id.split("/").pop() ?? "";
  const publicIdExtension = publicIdFilename.includes(".")
    ? publicIdFilename.split(".").pop()?.toLowerCase()
    : undefined;

  const verifiedFormat =
    resource.format?.toLowerCase() ??
    (resourceType === "raw" ? publicIdExtension : undefined);

  const mismatches: string[] = [];

  if (resource.public_id !== input.publicId) {
    mismatches.push("public_id");
  }

  if (resource.resource_type !== resourceType) {
    mismatches.push("resource_type");
  }

  if (resource.type !== "authenticated") {
    mismatches.push("delivery_type");
  }

  if (!verifiedFormat || !allowedFormats.includes(verifiedFormat)) {
    mismatches.push("unsupported_or_missing_format");
  }

  if (!resource.secure_url) {
    mismatches.push("missing_secure_url");
  }

  if (mismatches.length > 0) {
    throw new ApiError(
      400,
      `Uploaded asset verification failed: ${mismatches.join(", ")}`,
    );

  }

  return db.$transaction(async (tx) => {
    const lockedCourses = await tx.$queryRaw<
      Array<{ id: string; status: string }>
    >`
      SELECT "id", "status"
      FROM "Course"
      WHERE "id" = ${courseId}
        AND "companyId" = ${session.companyId}
      FOR UPDATE
    `;

    if (lockedCourses.length === 0) {
      throw new ApiError(404, "Course not found");
    }

    const course = await tx.course.findFirst({
      where: {
        id: courseId,
        companyId: session.companyId,
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!course) {
      throw new ApiError(404, "Course not found");
    }

    if (course.status !== "DRAFT") {
      throw new ApiError(400, "Only draft courses can be modified");
    }

    if (input.lessonId) {
      const lesson = await tx.lesson.findFirst({
        where: {
          id: input.lessonId,
          courseId: course.id,
        },
        select: { id: true },
      });

      if (!lesson) {
        throw new ApiError(404, "Lesson not found in this course");
      }
    }

    const material = await tx.courseMaterial.create({
      data: {
        companyId: session.companyId,
        courseId: course.id,
        lessonId: input.lessonId ?? null,
        uploadedByUserId: session.userId,
        type: input.type,
        title: input.title,
        originalFilename: input.originalFilename ?? null,
        cloudinaryPublicId: resource.public_id,
        resourceType: resource.resource_type,
        secureUrl: resource.secure_url,
        format: verifiedFormat,
        fileSize: resource.bytes,
        durationSeconds:
          typeof resource.duration === "number"
            ? Math.round(resource.duration)
            : null,
      },
    });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.material.create",
        entity: "CourseMaterial",
        entityId: material.id,
        after: {
          courseId: course.id,
          lessonId: material.lessonId,
          type: material.type,
          title: material.title,
          cloudinaryPublicId: material.cloudinaryPublicId,
        },
      },
    });

    return material;
  });
}


export async function deleteCourseMaterial(
  session: Session,
  courseId: string,
  materialId: string,
) {
  if (!canManageAcademy(session.role)) {
    throw new ApiError(403, "You cannot manage Academy courses");
  }

  return db.$transaction(async (tx) => {
    // Lock the course row so concurrent status changes must wait.
    const courses = await tx.$queryRaw<
      Array<{ id: string; status: string }>
    >`
      SELECT "id", "status"
      FROM "Course"
      WHERE "id" = ${courseId}
        AND "companyId" = ${session.companyId}
      FOR UPDATE
    `;

    const course = courses[0];

    if (!course) {
      throw new ApiError(404, "Course not found");
    }

    if (course.status !== "DRAFT") {
      throw new ApiError(400, "Only draft courses can be modified");
    }

    const material = await tx.courseMaterial.findFirst({
      where: {
        id: materialId,
        courseId: course.id,
        companyId: session.companyId,
      },
    });

    if (!material) {
      throw new ApiError(404, "Course material not found");
    }

    if (!["video", "raw"].includes(material.resourceType)) {
      throw new ApiError(400, "Unsupported Cloudinary resource type");
    }

    let cloudinaryResult;

    try {
      cloudinaryResult = await getCloudinary().uploader.destroy(
        material.cloudinaryPublicId,
        {
          resource_type: material.resourceType as "video" | "raw",
          type: "authenticated",
          invalidate: true,
        },
      );
    } catch {
      throw new ApiError(
        502,
        "Cloudinary could not delete the uploaded asset",
      );
    }

    if (
      cloudinaryResult.result !== "ok" &&
      cloudinaryResult.result !== "not found"
    ) {
      throw new ApiError(
        502,
        "Cloudinary did not confirm asset deletion",
      );
    }

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "academy.material.delete",
        entity: "CourseMaterial",
        entityId: material.id,
        before: {
          courseId: course.id,
          lessonId: material.lessonId,
          title: material.title,
          type: material.type,
          cloudinaryPublicId: material.cloudinaryPublicId,
        },
      },
    });

    await tx.courseMaterial.delete({
      where: { id: material.id },
    });

    return { success: true };
  });
}


export async function getCourseMaterialDownloadUrl(
  session: Session,
  courseId: string,
  materialId: string,
) {
  const course = await db.course.findFirst({
    where: {
      id: courseId,
      companyId: session.companyId,
      ...(canManageAcademy(session.role)
        ? {}
        : { status: "PUBLISHED" }),
    },
    select: { id: true },
  });

  if (!course) {
    throw new ApiError(404, "Course not found");
  }

  const material = await db.courseMaterial.findFirst({
    where: {
      id: materialId,
      courseId: course.id,
      companyId: session.companyId,
    },
    select: {
      cloudinaryPublicId: true,
      resourceType: true,
      format: true,
    },
  });

  if (!material) {
    throw new ApiError(404, "Course material not found");
  }

  if (!["video", "raw"].includes(material.resourceType)) {
    throw new ApiError(400, "Unsupported material type");
  }

  if (!material.format) {
    throw new ApiError(400, "Material format is unavailable");
  }

  const expiresAt = Math.floor(Date.now() / 1000) + 60;

  try {
    return getCloudinary().utils.private_download_url(
      material.cloudinaryPublicId,
      material.format,
      {
        resource_type: material.resourceType,
        type: "authenticated",
        expires_at: expiresAt,
      },
    );
  } catch {
    throw new ApiError(
      502,
      "Could not generate secure material access",
    );
  }
}
