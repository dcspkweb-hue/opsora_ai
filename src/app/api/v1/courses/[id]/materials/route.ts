import { route } from "@/server/http";
import {
    createCourseMaterial,
    createCourseMaterialInput,
} from "@/modules/academy/service";

export const POST = route(
    async ({ req, params, session }) => {
        const body = createCourseMaterialInput.parse(
            await req.json(),
        );

        return createCourseMaterial(
            session,
            params.id,
            body,
        );
    },
    { minRole: "ADMIN" },
);