import { route } from "@/server/http";
import { processAllPendingForDevice } from "@/modules/integrations/biometric/punches";

export const POST = route<{ id: string }>(
  async ({ session, params }) => {
    return processAllPendingForDevice(session, params.id);
  },
  { minRole: "ADMIN" },
);
