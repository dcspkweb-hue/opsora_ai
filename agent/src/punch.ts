/** One punch as the agent understands it, independent of device brand. */
export type RawPunch = {
  pin: string;
  time: Date;
  verifyMode?: number;
  state?: number;
};

/** What is queued and sent to Opsora. `time` is ISO-8601 UTC. */
export type QueuedPunch = {
  deviceId: string;
  pin: string;
  time: string;
  verifyMode?: number;
  state?: number;
};

const PIN_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

function toInt(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 255 ? value : undefined;
}

/**
 * Libraries return the device clock as a JS Date built in the agent computer's
 * timezone. If the device runs in a different timezone, set
 * `deviceUtcOffsetMinutes` (e.g. 300 for PKT) and the wall-clock fields are
 * reinterpreted in that offset instead.
 */
export function reinterpretWallClock(date: Date, deviceUtcOffsetMinutes?: number): Date {
  if (deviceUtcOffsetMinutes === undefined) return date;
  const utc = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
  );
  return new Date(utc - deviceUtcOffsetMinutes * 60_000);
}

/**
 * Maps a raw record from any ZKTeco-style library into a RawPunch.
 * Tolerant of field-name differences between library versions; returns null
 * for anything unusable instead of throwing.
 */
export function normalizeRecord(
  record: unknown,
  opts: { fallbackToNow?: boolean; deviceUtcOffsetMinutes?: number; now?: Date } = {},
): RawPunch | null {
  if (!record || typeof record !== "object") return null;
  const r = record as Record<string, unknown>;

  const pinValue = r.user_id ?? r.userId ?? r.deviceUserId ?? r.pin;
  if (pinValue === undefined || pinValue === null) return null;
  const pin = String(pinValue).replace(/\0/g, "").trim();
  if (!PIN_PATTERN.test(pin)) return null;

  const t = r.record_time ?? r.recordTime ?? r.attTime ?? r.timestamp;
  let time: Date | null = null;
  if (t instanceof Date || typeof t === "string" || typeof t === "number") {
    const d = t instanceof Date ? t : new Date(t);
    if (!Number.isNaN(d.getTime())) time = reinterpretWallClock(d, opts.deviceUtcOffsetMinutes);
  }
  if (!time && opts.fallbackToNow) time = opts.now ?? new Date();
  if (!time) return null;

  return {
    pin,
    time,
    verifyMode: toInt(r.type ?? r.verifyMode ?? r.verifyType),
    state: toInt(r.state ?? r.attState),
  };
}

export function punchKey(deviceId: string, pin: string, isoTime: string): string {
  return `${deviceId}|${pin}|${isoTime}`;
}

export function toQueued(deviceId: string, p: RawPunch): QueuedPunch {
  // Device clocks have 1-second resolution; drop milliseconds so the same punch
  // always produces the same key and server-side dedupe works.
  const seconds = new Date(Math.floor(p.time.getTime() / 1000) * 1000);
  return {
    deviceId,
    pin: p.pin,
    time: seconds.toISOString(),
    ...(p.verifyMode !== undefined ? { verifyMode: p.verifyMode } : {}),
    ...(p.state !== undefined ? { state: p.state } : {}),
  };
}
