
import { timingSafeEqual } from "node:crypto";
import { runMissingClockOutDetection } from "@/modules/attendance/exceptions";

export async function GET(req: Request) {
    const secret = process.env.CRON_SECRET;

    if (!secret) {
        return Response.json(
            { error: "Cron authentication is not configured." },
            { status: 503 },
        );
    }

    const authorization = req.headers.get("authorization");
    const expected = Buffer.from(`Bearer ${secret}`);
    const received = Buffer.from(authorization ?? "");

    if (
        received.length !== expected.length ||
        !timingSafeEqual(received, expected)
    ) {
        return Response.json(
            { error: "Unauthorized." },
            { status: 401 },
        );
    }

    try {
        const result = await runMissingClockOutDetection();

        return Response.json(
            {
                ok: result.companiesFailed === 0,
                ...result,
            },
            {
                status: result.companiesFailed > 0 ? 207 : 200,
            },
        );
    } catch (error) {
        console.error(
            "[cron] Attendance exception detection failed:",
            error,
        );

        return Response.json(
            { error: "Attendance exception detection failed." },
            { status: 500 },
        );
    }
}
