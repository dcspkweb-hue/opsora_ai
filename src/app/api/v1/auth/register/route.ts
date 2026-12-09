
import {
    registerCompany,
    registerSchema,
} from "@/server/auth/service";
import { assertSameOrigin, toErrorResponse } from "@/server/http";
import { enforceAuthRateLimit } from "@/server/auth/auth-rate-limit";

export async function POST(req: Request) {
    try {
        assertSameOrigin(req);

        const input = registerSchema.parse(await req.json());

        const rateLimitResponse = await enforceAuthRateLimit(
            req,
            "register",
            input.email,
            {
                ipLimit: 10,
                identityLimit: 3,
                windowMs: 60 * 60 * 1000,
            },
        );

        if (rateLimitResponse) return rateLimitResponse;

        const result = await registerCompany(input);

        return Response.json(result, { status: 201 });
    } catch (error) {
        return toErrorResponse(error);
    }
}
