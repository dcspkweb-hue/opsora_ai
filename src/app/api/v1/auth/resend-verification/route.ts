
import {
    emailOnlySchema,
    resendVerificationEmail,
} from "@/server/auth/service";
import { assertSameOrigin, toErrorResponse } from "@/server/http";
import { enforceAuthRateLimit } from "@/server/auth/auth-rate-limit";

export async function POST(req: Request) {
    try {
        assertSameOrigin(req);

        const input = emailOnlySchema.parse(await req.json());

        const rateLimitResponse = await enforceAuthRateLimit(
            req,
            "resend-verification",
            input.email,
            {
                ipLimit: 10,
                identityLimit: 3,
                windowMs: 60 * 60 * 1000,
            },
        );

        if (rateLimitResponse) return rateLimitResponse;

        const result = await resendVerificationEmail(input.email);

        return Response.json(result);
    } catch (error) {
        return toErrorResponse(error);
    }
}

// import {
//     emailOnlySchema,
//     resendVerificationEmail,
// } from "@/server/auth/service";
// import { toErrorResponse } from "@/server/http";
// import { enforceAuthRateLimit } from "@/server/auth/auth-rate-limit";

// export async function POST(req: Request) {
//     try {
//         const input = emailOnlySchema.parse(await req.json());

//         const rateLimitResponse = await enforceAuthRateLimit(
//             req,
//             "resend-verification",
//             input.email,
//             {
//                 ipLimit: 10,
//                 identityLimit: 3,
//                 windowMs: 60 * 60 * 1000,
//             },
//         );

//         if (rateLimitResponse) return rateLimitResponse;

//         const result = await resendVerificationEmail(input.email);

//         return Response.json(result);
//     } catch (error) {
//         return toErrorResponse(error);
//     }
// }


// // import {
// //     emailOnlySchema,
// //     resendVerificationEmail,
// // } from "@/server/auth/service";
// // import { toErrorResponse } from "@/server/http";

// // export async function POST(req: Request) {
// //     try {
// //         const input = emailOnlySchema.parse(await req.json());
// //         const result = await resendVerificationEmail(input.email);

// //         return Response.json(result);
// //     } catch (error) {
// //         return toErrorResponse(error);
// //     }
// // }
