import { route } from "@/server/http";
import { reprocessIgnoredBiometricPunch } from "@/modules/integrations/biometric/processor";

export const POST = route<{ id: string }>(
  async ({ params, session }) => {
    return reprocessIgnoredBiometricPunch(
      session.companyId,
      session.userId,
      session.role,
      params.id,
    );
  },
  { minRole: "ADMIN" },
);
