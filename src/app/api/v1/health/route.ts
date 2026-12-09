import { connection } from "next/server";
import { db } from "@/server/db";

/** GET /api/v1/health — liveness + database check (used by uptime monitors and the mobile app). */
export async function GET() {
  await connection(); // always run at request time
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, service: "opsora-api", version: "v1", database: "up" });
  } catch {
    return Response.json({ ok: false, service: "opsora-api", version: "v1", database: "down" }, { status: 503 });
  }
}
