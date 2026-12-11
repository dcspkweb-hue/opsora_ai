import { route } from "@/server/http";
import {
    createAcademyUploadSignature,
    createAcademyUploadSignatureInput,
} from "@/modules/academy/service";

export const POST = route(
    async ({ req, params, session }) => {
        const body = createAcademyUploadSignatureInput.parse(
            await req.json(),
        );

        return createAcademyUploadSignature(
            session,
            params.id,
            body,
        );
    },
    { minRole: "ADMIN" },
);