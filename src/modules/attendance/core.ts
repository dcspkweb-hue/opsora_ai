/**
 * Biometric attendance — pure logic (no database, no Next.js).
 *
 * Kept free of `server-only` and path aliases so it can be unit-tested directly.
 * Everything security-relevant for device traffic lives here:
 * key generation/hashing, request signing, payload validation and punch pairing.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Device API keys
// ---------------------------------------------------------------------------

export const DEVICE_KEY_PREFIX = "opsk_";
const DEVICE_KEY_BYTES = 32; // 256 bits of entropy
const DEVICE_KEY_PATTERN = /^opsk_[A-Za-z0-9_-]{43}$/;

/** A new random device key. Shown to the admin once; only its hash is stored. */
export function generateDeviceKey(): string {
  return DEVICE_KEY_PREFIX + randomBytes(DEVICE_KEY_BYTES).toString("base64url");
}

export function isWellFormedDeviceKey(key: string): boolean {
  return DEVICE_KEY_PATTERN.test(key);
}

/**
 * SHA-256 of the key, hex. The key has 256 bits of entropy, so a fast hash is
 * safe here (no dictionary attack is possible) and allows an indexed lookup.
 */
export function hashDeviceKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** Short, non-secret part of the key for display ("opsk_AbCd…"). */
export function deviceKeyDisplayPrefix(key: string): string {
  return key.slice(0, DEVICE_KEY_PREFIX.length + 4);
}

/** Extracts a bearer token from an Authorization header, or null. */
export function parseBearer(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/.exec(header.trim());
  return match ? match[1] : null;
}

// ---------------------------------------------------------------------------
// Request signing (HMAC-SHA256)
// ---------------------------------------------------------------------------
//
// The agent signs `${timestamp}.${rawBody}` with HMAC-SHA256, using the
// SHA-256 hash of its key as the HMAC secret. The server stores exactly that
// hash, so it can verify without ever storing the key. Combined with the
// bearer key this gives: authentication (bearer), body integrity (HMAC) and a
// replay window (timestamp). Ingest is also idempotent, so a replay inside the
// window cannot create duplicate attendance.

export const SIGNATURE_MAX_SKEW_MS = 5 * 60 * 1000;

export function signDeviceRequest(keyHashHex: string, timestamp: string, rawBody: string): string {
  return createHmac("sha256", Buffer.from(keyHashHex, "hex"))
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
}

/** Constant-time string comparison that does not leak length via early exit. */
export function safeEqualHex(a: string, b: string): boolean {
  const left = createHash("sha256").update(a, "utf8").digest();
  const right = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(left, right) && a.length === b.length;
}

export type SignatureCheck =
  | { ok: true }
  | { ok: false; reason: "missing" | "bad_timestamp" | "expired" | "mismatch" };

export function verifyDeviceSignature(input: {
  keyHashHex: string;
  timestamp: string | null | undefined;
  signature: string | null | undefined;
  rawBody: string;
  now?: number;
}): SignatureCheck {
  const { keyHashHex, timestamp, signature, rawBody } = input;
  const now = input.now ?? Date.now();

  if (!timestamp || !signature) return { ok: false, reason: "missing" };
  if (!/^\d{10,13}$/.test(timestamp)) return { ok: false, reason: "bad_timestamp" };

  // Accept seconds or milliseconds since epoch.
  const tsMs = timestamp.length <= 10 ? Number(timestamp) * 1000 : Number(timestamp);
  if (Math.abs(now - tsMs) > SIGNATURE_MAX_SKEW_MS) return { ok: false, reason: "expired" };

  if (!/^[0-9a-f]{64}$/i.test(signature)) return { ok: false, reason: "mismatch" };

  const expected = signDeviceRequest(keyHashHex, timestamp, rawBody);
  return safeEqualHex(expected, signature.toLowerCase()) ? { ok: true } : { ok: false, reason: "mismatch" };
}

// ---------------------------------------------------------------------------
// Payload validation
// ---------------------------------------------------------------------------

export const MAX_INGEST_BODY_BYTES = 256 * 1024;
export const MAX_PUNCHES_PER_BATCH = 500;
/** Punches older than this are refused (keeps a stolen key from rewriting history). */
export const MAX_PUNCH_AGE_MS = 120 * 24 * 60 * 60 * 1000;
/** Device clocks drift; allow a little future time, refuse anything beyond. */
export const MAX_PUNCH_FUTURE_MS = 10 * 60 * 1000;

/** Device user numbers: digits/letters only, so nothing odd reaches logs or queries. */
export const pinSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,32}$/, "Invalid device PIN");

export const punchSchema = z
  .object({
    pin: pinSchema,
    // ISO-8601 with an explicit offset or Z, so the instant is never ambiguous.
    time: z.iso.datetime({ offset: true }),
    verifyMode: z.number().int().min(0).max(255).optional(),
    state: z.number().int().min(0).max(255).optional(),
  })
  .strict();

const agentInfoSchema = z
  .object({
    version: z.string().trim().max(40).regex(/^[\w.+-]*$/).optional(),
    serialNumber: z.string().trim().max(64).regex(/^[\w.:-]*$/).optional(),
    model: z.string().trim().max(64).optional(),
  })
  .strict();

export const ingestPayloadSchema = z
  .object({
    punches: z.array(punchSchema).min(1).max(MAX_PUNCHES_PER_BATCH),
    agent: agentInfoSchema.optional(),
  })
  .strict();

export const heartbeatPayloadSchema = z
  .object({
    agent: agentInfoSchema.optional(),
    deviceOnline: z.boolean().optional(),
  })
  .strict();

export type IngestPayload = z.infer<typeof ingestPayloadSchema>;
export type PunchInput = z.infer<typeof punchSchema>;

export type PunchTimeCheck = "ok" | "too_old" | "in_future";

export function checkPunchTime(time: Date, now: number = Date.now()): PunchTimeCheck {
  const t = time.getTime();
  if (t > now + MAX_PUNCH_FUTURE_MS) return "in_future";
  if (t < now - MAX_PUNCH_AGE_MS) return "too_old";
  return "ok";
}

// ---------------------------------------------------------------------------
// Punch pairing
// ---------------------------------------------------------------------------
//
// Devices do not reliably report "in" vs "out" (the state flag is often
// random), so direction is derived from the employee's open attendance:
// - a second punch within 60 s is a double tap and is ignored;
// - an open record younger than 16 h is closed by the punch (clock-out);
// - otherwise the punch opens a new record (clock-in). An open record older
//   than 16 h is a forgotten clock-out: it is closed with zero duration (never
//   inventing worked hours) and the punch starts a new record.

export const DOUBLE_TAP_MS = 60 * 1000;
export const MAX_OPEN_RECORD_MS = 16 * 60 * 60 * 1000;
export const LATE_GRACE_MS = 5 * 60 * 1000;

export type PunchDecision =
  | "CLOCK_IN"
  | "CLOCK_OUT"
  | "DOUBLE_TAP"
  | "OUT_OF_ORDER"
  | "STALE_CLOSED_CLOCK_IN";

export function decidePunch(input: {
  punchAt: Date;
  /** clockIn of the employee's currently open record, if any. */
  openClockIn: Date | null;
  /** Latest known punch instant for the employee (max of clockIn/clockOut). */
  lastPunchAt: Date | null;
}): PunchDecision {
  const punch = input.punchAt.getTime();

  if (input.lastPunchAt) {
    const last = input.lastPunchAt.getTime();
    if (punch < last) return "OUT_OF_ORDER";
    if (punch - last < DOUBLE_TAP_MS) return "DOUBLE_TAP";
  }

  if (input.openClockIn) {
    const age = punch - input.openClockIn.getTime();
    return age <= MAX_OPEN_RECORD_MS ? "CLOCK_OUT" : "STALE_CLOSED_CLOCK_IN";
  }

  return "CLOCK_IN";
}

/** Minutes late against the shift start, after the same 5-minute grace as web clock-in. */
export function minutesLateFor(punchAt: Date, shiftStartsAt: Date | null | undefined): number {
  if (!shiftStartsAt) return 0;
  return Math.max(0, Math.ceil((punchAt.getTime() - shiftStartsAt.getTime() - LATE_GRACE_MS) / 60000));
}

/** A shift matches a clock-in punch from 2 h before its start until its end. */
export const SHIFT_EARLY_WINDOW_MS = 2 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Channel-independent punch shape
// ---------------------------------------------------------------------------

/** What every channel (agent, ADMS, cloud) is reduced to before the shared pipeline. */
export type NormalizedPunch = { pin: string; at: Date; verifyMode?: number; state?: number };

// ---------------------------------------------------------------------------
// Source IP allowlist
// ---------------------------------------------------------------------------

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const v = Number(part);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

export const allowedIpEntrySchema = z
  .string()
  .trim()
  .max(64)
  .refine((v) => {
    const [ip, bits] = v.split("/");
    if (bits !== undefined) return ipv4ToInt(ip) !== null && /^\d{1,2}$/.test(bits) && Number(bits) <= 32;
    return ipv4ToInt(ip) !== null || /^[0-9a-fA-F:]{2,39}$/.test(ip);
  }, "Use an IPv4/IPv6 address or an IPv4 CIDR such as 203.0.113.0/24");

/** True when the list is empty (no restriction) or the IP matches an entry. */
export function isIpAllowed(ip: string, allowed: readonly string[]): boolean {
  if (allowed.length === 0) return true;
  const clean = ip.trim().replace(/^::ffff:/i, "");
  const ipInt = ipv4ToInt(clean);
  return allowed.some((entry) => {
    const [base, bits] = entry.split("/");
    if (bits === undefined) return base.toLowerCase() === clean.toLowerCase();
    const baseInt = ipv4ToInt(base);
    if (baseInt === null || ipInt === null) return false;
    const n = Number(bits);
    const mask = n === 0 ? 0 : (0xffffffff << (32 - n)) >>> 0;
    return ((ipInt & mask) >>> 0) === ((baseInt & mask) >>> 0);
  });
}

// ---------------------------------------------------------------------------
// ADMS (ZKTeco push protocol, /iclock/*)
// ---------------------------------------------------------------------------

export const ADMS_SERIAL_PATTERN = /^[A-Za-z0-9_-]{4,40}$/;
export const MAX_ADMS_LINES = 5000;

export type AdmsRecord = { pin: string; local: string; state?: number; verifyMode?: number };

function smallInt(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d{1,3}$/.test(value.trim())) return undefined;
  const n = Number(value.trim());
  return n <= 255 ? n : undefined;
}

/**
 * Parses an ATTLOG upload. Each line: PIN \t YYYY-MM-DD HH:MM:SS \t status \t verify \t ...
 * Times are the device's local wall clock, without an offset.
 */
export function parseAdmsAttlog(body: string): { records: AdmsRecord[]; invalid: number } {
  const records: AdmsRecord[] = [];
  let invalid = 0;
  const lines = body.split(/\r?\n/).filter((l) => l.trim() !== "");

  for (const line of lines.slice(0, MAX_ADMS_LINES)) {
    const [pinRaw, when, status, verify] = line.split("\t");
    const pin = pinSchema.safeParse(pinRaw ?? "");
    if (!pin.success || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test((when ?? "").trim())) {
      invalid += 1;
      continue;
    }
    records.push({ pin: pin.data, local: when.trim(), state: smallInt(status), verifyMode: smallInt(verify) });
  }

  invalid += Math.max(0, lines.length - MAX_ADMS_LINES);
  return { records, invalid };
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds. */
export function timeZoneOffsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** "YYYY-MM-DD HH:MM:SS" wall-clock time in an IANA zone -> UTC Date (null if invalid). */
export function zonedLocalToUtc(local: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(local.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let result = guess - timeZoneOffsetMs(guess, timeZone);
  const second = timeZoneOffsetMs(result, timeZone);
  if (guess - second !== result) result = guess - second; // DST edge
  return new Date(result);
}

/** Reply to the device's initial GET /iclock/cdata?options=all. */
export function admsOptionsResponse(serial: string, timeZone: string, now: number = Date.now()): string {
  const hours = Math.round(timeZoneOffsetMs(now, timeZone) / 3_600_000);
  return [
    `GET OPTION FROM: ${serial}`,
    "ATTLOGStamp=None",
    "OPERLOGStamp=9999",
    "ATTPHOTOStamp=None",
    "ErrorDelay=30",
    "Delay=10",
    "TransTimes=00:00;14:05",
    "TransInterval=1",
    "TransFlag=TransData AttLog",
    `TimeZone=${hours}`,
    "Realtime=1",
    "Encrypt=None",
    "",
  ].join("\n");
}
