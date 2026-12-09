import { route } from "@/server/http";
import { listCourses } from "@/modules/academy/service";

/** Opsora Academy — GET /api/v1/courses */
export const GET = route(async ({ session }) => listCourses(session.companyId));
