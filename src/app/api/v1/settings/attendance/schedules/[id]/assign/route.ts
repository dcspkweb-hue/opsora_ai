import { z } from "zod";
import { assignEmployeesToWorkSchedule } from "@/modules/settings/attendance-settings";
import { route } from "@/server/http";

const assignSchema = z.object({
  employeeIds: z.array(z.string().min(1)).min(1),
});

export const POST = route<{ id: string }>(
  async ({ req, session, params }) => {
    const parsed = assignSchema.parse(await req.json());
    return assignEmployeesToWorkSchedule(
      session.companyId,
      session.userId,
      params.id,
      parsed.employeeIds,
    );
  },
  { minRole: "ADMIN" },
);
