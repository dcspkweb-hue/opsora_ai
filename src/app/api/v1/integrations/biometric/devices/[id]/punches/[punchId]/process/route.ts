import { route } from "@/server/http";
import { manuallyProcessPendingPunch } from "@/modules/integrations/biometric/punches";

export const POST = route<{ id: string; punchId: string }>(
  async ({ session, params }) => {
    return manuallyProcessPendingPunch(session, params.id, params.punchId);
  },
  { minRole: "ADMIN" },
);
