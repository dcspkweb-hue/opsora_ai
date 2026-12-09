import { z } from "zod";
import { route } from "@/server/http";
import { switchActiveCompany } from "@/modules/auth/switch-company";

const switchCompanyInput = z.object({
    membershipId: z.string().min(1).max(100),
});

export const POST = route(async ({ req, session }) => {
    const body = switchCompanyInput.parse(await req.json());

    return switchActiveCompany(
        session.sessionId,
        session.userId,
        body.membershipId,
    );
});