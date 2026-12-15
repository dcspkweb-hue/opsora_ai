import { route } from "@/server/http";
import {
    createJobDescriptionInput,
    getJobDescription,
    saveJobDescription,
} from "@/modules/people/job-description-service";

export const GET = route<{ id: string }>(
    async ({ session, params }) =>
        Response.json(
            await getJobDescription(session, params.id),
        ),
);

export const POST = route<{ id: string }>(
    async ({ req, session, params }) => {
        const input = createJobDescriptionInput.parse(await req.json());

        return saveJobDescription(session, params.id, input);
    },
    { minRole: "MANAGER" },
);