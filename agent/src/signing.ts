import { createHash, createHmac } from "node:crypto";

/**
 * Request signing. Must stay byte-for-byte compatible with
 * src/modules/attendance/core.ts in the Opsora app (a test checks this).
 *
 * signature = HMAC-SHA256(key = sha256(apiKey), message = `${timestamp}.${rawBody}`)
 */
export function hashKey(apiKey: string): string {
  return createHash("sha256").update(apiKey, "utf8").digest("hex");
}

export function signBody(apiKey: string, timestamp: string, rawBody: string): string {
  return createHmac("sha256", Buffer.from(hashKey(apiKey), "hex"))
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
}

export function signedHeaders(deviceId: string, apiKey: string, rawBody: string, now = Date.now()) {
  const timestamp = String(Math.floor(now / 1000));
  return {
    authorization: `Bearer ${apiKey}`,
    "content-type": "application/json",
    "x-opsora-device": deviceId,
    "x-opsora-timestamp": timestamp,
    "x-opsora-signature": signBody(apiKey, timestamp, rawBody),
  };
}

/** Removes anything that looks like a device key from a string before it is logged. */
export function redact(text: string): string {
  return text.replace(/opsk_[A-Za-z0-9_-]{4,}/g, "opsk_***");
}
