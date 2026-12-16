import "server-only";

import { unstable_rethrow } from "next/navigation";
import { ApiError } from "@/server/http";

/**
 * ADMS devices speak plain text, not JSON. Errors are reduced to a status line,
 * so nothing about other devices or companies is ever echoed back.
 */
export function admsText(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

export function admsError(err: unknown): Response {
  // Let Next.js control-flow errors (e.g. prerender bail-out) through untouched.
  unstable_rethrow(err);
  if (err instanceof ApiError) return admsText(err.status === 401 ? "UNAUTHORIZED" : "ERROR", err.status);
  console.error("[attendance] ADMS handler failed", err);
  return admsText("ERROR", 500);
}

export function admsSerial(req: Request): string | null {
  return new URL(req.url).searchParams.get("SN")?.trim() || null;
}
