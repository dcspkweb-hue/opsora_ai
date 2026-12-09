import "server-only";
import { db } from "@/server/db";

/** Opsora Connect — News & Communication. */
export async function listPosts(companyId: string) {
  return db.post.findMany({
    where: { companyId },
    include: { author: { select: { firstName: true, lastName: true } }, _count: { select: { reads: true, comments: true } } },
    orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
    take: 50,
  });
}
