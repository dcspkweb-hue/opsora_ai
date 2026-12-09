
import { route, ApiError } from "@/server/http";
import { revokeInvitation } from "@/modules/settings/invitations";

export const PATCH = route(
    async ({ params, session }) => {
        if (session.role !== "OWNER" && session.role !== "ADMIN") {
            throw new ApiError(403, "You cannot revoke invitations");
        }

        return revokeInvitation(
            session.companyId,
            session.userId,
            session.role,
            params.id,
        );
    },
    { minRole: "ADMIN" },
);
