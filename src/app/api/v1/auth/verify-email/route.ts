
import { z } from "zod";
import { verifyEmail } from "@/server/auth/service";
import { assertSameOrigin, toErrorResponse } from "@/server/http";
import { enforceAuthRateLimit } from "@/server/auth/auth-rate-limit";

const schema = z.object({
    token: z.string().min(20).max(200),
});

export async function POST(req: Request) {
    try {
        assertSameOrigin(req);

        const input = schema.parse(await req.json());

        const rateLimitResponse = await enforceAuthRateLimit(
            req,
            "verify-email",
            input.token,
            {
                ipLimit: 20,
                identityLimit: 5,
                windowMs: 15 * 60 * 1000,
            },
        );

        if (rateLimitResponse) return rateLimitResponse;

        const result = await verifyEmail(input.token);

        return Response.json(result);
    } catch (error) {
        return toErrorResponse(error);
    }
}


// import { z } from "zod";
// import { verifyEmail } from "@/server/auth/service";
// import { toErrorResponse } from "@/server/http";
// import { enforceAuthRateLimit } from "@/server/auth/auth-rate-limit";

// const schema = z.object({
//     token: z.string().min(20).max(200),
// });

// export async function POST(req: Request) {
//     try {
//         const input = schema.parse(await req.json());

//         const rateLimitResponse = await enforceAuthRateLimit(
//             req,
//             "verify-email",
//             input.token,
//             {
//                 ipLimit: 20,
//                 identityLimit: 5,
//                 windowMs: 15 * 60 * 1000,
//             },
//         );

//         if (rateLimitResponse) return rateLimitResponse;

//         const result = await verifyEmail(input.token);

//         return Response.json(result);
//     } catch (error) {
//         return toErrorResponse(error);
//     }
// }


// // import { z } from "zod";
// // import { verifyEmail } from "@/server/auth/service";
// // import { toErrorResponse } from "@/server/http";

// // const schema = z.object({
// //     token: z.string().min(20).max(200),
// // });

// // export async function POST(req: Request) {
// //     try {
// //         const input = schema.parse(await req.json());
// //         const result = await verifyEmail(input.token);

// //         return Response.json(result);
// //     } catch (error) {
// //         return toErrorResponse(error);
// //     }
// // }
