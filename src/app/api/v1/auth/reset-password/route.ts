
import {
    resetPassword,
    resetPasswordSchema,
} from "@/server/auth/service";
import { assertSameOrigin, toErrorResponse } from "@/server/http";
import { enforceAuthRateLimit } from "@/server/auth/auth-rate-limit";

export async function POST(req: Request) {
    try {
        assertSameOrigin(req);

        const input = resetPasswordSchema.parse(await req.json());

        const rateLimitResponse = await enforceAuthRateLimit(
            req,
            "reset-password",
            input.token,
            {
                ipLimit: 10,
                identityLimit: 5,
                windowMs: 15 * 60 * 1000,
            },
        );

        if (rateLimitResponse) return rateLimitResponse;

        const result = await resetPassword(input);

        return Response.json(result);
    } catch (error) {
        return toErrorResponse(error);
    }
}

// import {
//     resetPassword,
//     resetPasswordSchema,
// } from "@/server/auth/service";
// import { toErrorResponse } from "@/server/http";
// import { enforceAuthRateLimit } from "@/server/auth/auth-rate-limit";

// export async function POST(req: Request) {
//     try {
//         const input = resetPasswordSchema.parse(await req.json());

//         const rateLimitResponse = await enforceAuthRateLimit(
//             req,
//             "reset-password",
//             input.token,
//             {
//                 ipLimit: 10,
//                 identityLimit: 5,
//                 windowMs: 15 * 60 * 1000,
//             },
//         );

//         if (rateLimitResponse) return rateLimitResponse;

//         const result = await resetPassword(input);

//         return Response.json(result);
//     } catch (error) {
//         return toErrorResponse(error);
//     }
// }

// // import {
// //     resetPassword,
// //     resetPasswordSchema,
// // } from "@/server/auth/service";
// // import { toErrorResponse } from "@/server/http";

// // export async function POST(req: Request) {
// //     try {
// //         const input = resetPasswordSchema.parse(await req.json());
// //         const result = await resetPassword(input);

// //         return Response.json(result);
// //     } catch (error) {
// //         return toErrorResponse(error);
// //     }
// // }
