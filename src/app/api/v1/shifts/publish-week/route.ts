import { generateShiftsForWeek } from "@/modules/shifts/service";
import { route } from "@/server/http";

export const POST = route(
  async ({ session }) => {
    return generateShiftsForWeek({
      companyId: session.companyId,
    });
  },
  { minRole: "MANAGER" },
);
