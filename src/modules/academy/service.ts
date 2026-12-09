import "server-only";
import { db } from "@/server/db";

/** Opsora Academy — eLearning. */
export async function listCourses(companyId: string) {
  const courses = await db.course.findMany({
    where: { companyId },
    include: { _count: { select: { lessons: true, questions: true, enrollments: true } }, enrollments: { where: { status: "COMPLETED" }, select: { id: true } } },
    orderBy: { createdAt: "desc" },
  });
  return courses.map(({ enrollments, ...c }) => ({ ...c, completed: enrollments.length }));
}
