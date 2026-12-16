import "server-only";

import { ApiError, toErrorResponse } from "@/server/http";
import { MAX_INGEST_BODY_BYTES } from "./core";

export const NO_STORE = { "cache-control": "no-store" } as const;

/** Reads the raw body (needed for the HMAC) and refuses anything over the limit. */
export async function readLimitedBody(req: Request, maxBytes = MAX_INGEST_BODY_BYTES): Promise<string> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new ApiError(413, "Payload too large");

  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new ApiError(413, "Payload too large");
    }
    chunks.push(value);
  }

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    throw new ApiError(400, "Body must be UTF-8");
  }
}

export function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, "Body must be valid JSON");
  }
}

/** Error response for device endpoints; never cached, never echoes the request. */
export function deviceErrorResponse(err: unknown): Response {
  const res = toErrorResponse(err);
  res.headers.set("cache-control", "no-store");
  return res;
}
