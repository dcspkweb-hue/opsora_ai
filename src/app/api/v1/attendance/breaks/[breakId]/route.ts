import { route } from "@/server/http";
import { correctBreak, updateBreakInput } from "@/modules/attendance/breaks";

export const PATCH = route<{ breakId: string }>(
  async ({ req, session, params }) => {
    const parsed = updateBreakInput.parse(await req.json());
    return correctBreak({
      companyId: session.companyId,
      actorUserId: session.userId,
      actorRole: session.role,
      breakId: params.breakId,
      ...parsed,
    });
  },
  { minRole: "MANAGER" },
);
