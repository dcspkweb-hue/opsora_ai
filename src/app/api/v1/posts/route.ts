import { route } from "@/server/http";
import { listPosts } from "@/modules/connect/service";

/** Opsora Connect — GET /api/v1/posts */
export const GET = route(async ({ session }) => listPosts(session.companyId));
