import { route } from "@/server/http";
import {
    updateJobDescriptionInput,
    updateJobDescription,
} from "@/modules/people/job-description-service";

export const PUT = route<{ id: string }>(
    async ({ req, session, params }) => {
        const input = updateJobDescriptionInput.parse(await req.json());

        return updateJobDescription(session, params.id, input);
    },
    { minRole: "MANAGER" },
);