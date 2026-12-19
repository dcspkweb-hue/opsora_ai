import { autoScheduleWeek } from "@/modules/shifts/service";
import { route } from "@/server/http";

export const POST = route(
  async ({ session }) => {
    return autoScheduleWeek({
      companyId: session.companyId,
    });
  },
  { minRole: "MANAGER" },
);
