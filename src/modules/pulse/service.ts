import "server-only";
import { db } from "@/server/db";

/** Opsora Pulse — Feedback & Reviews. */
export async function listReviews(companyId: string) {
  return db.review.findMany({
    where: { companyId },
    include: { reviewer: { select: { firstName: true, lastName: true } }, reviewee: { select: { firstName: true, lastName: true, jobTitle: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}
