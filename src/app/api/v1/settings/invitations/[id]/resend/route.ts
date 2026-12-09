
import { route, ApiError } from "@/server/http";
import { resendInvitation } from "@/modules/settings/invitations";

export const POST = route(
    async ({ params, session }) => {
        if (session.role !== "OWNER" && session.role !== "ADMIN") {
            throw new ApiError(403, "You cannot resend invitations");
        }

        return resendInvitation(
            session.companyId,
            session.userId,
            session.role,
            params.id,
        );
    },
    { minRole: "ADMIN" },
);
