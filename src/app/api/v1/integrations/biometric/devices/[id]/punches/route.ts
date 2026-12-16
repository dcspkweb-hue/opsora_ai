
import { route } from "@/server/http";
import { listBiometricPunches } from "@/modules/integrations/biometric/punches";

export const GET = route<{ id: string }>(
    async ({ req, params, session }) => {
        const searchParams = new URL(req.url).searchParams;

        const page = Number(searchParams.get("page") ?? "1");
        const pageSize = Number(searchParams.get("pageSize") ?? "20");

        return listBiometricPunches(
            session,
            params.id,
            Number.isFinite(page) ? page : 1,
            Number.isFinite(pageSize) ? pageSize : 20,
        );
    },
    { minRole: "ADMIN" },
);
