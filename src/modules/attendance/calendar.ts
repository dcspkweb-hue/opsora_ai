/**
 * Pure calendar helpers for attendance, all in the company's time zone.
 * A "date key" is a local calendar day written YYYY-MM-DD.
 */

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_KEY.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** The local calendar day of an instant. */
export function dateKeyIn(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

/** The first instant of a local day (handles any UTC offset and DST). */
export function zonedDayStart(key: string, timezone: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  const target = Date.UTC(y, m - 1, d);
  let low = target - 36 * 60 * 60 * 1000;
  let high = target + 36 * 60 * 60 * 1000;
  while (dateKeyIn(new Date(low), timezone) >= key) low -= 86_400_000;
  while (dateKeyIn(new Date(high), timezone) < key) high += 86_400_000;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (dateKeyIn(new Date(mid), timezone) >= key) high = mid;
    else low = mid;
  }
  return new Date(high);
}

/** [start, end) of a local day. */
export function zonedDayRange(key: string, timezone: string) {
  return { start: zonedDayStart(key, timezone), end: zonedDayStart(addDays(key, 1), timezone) };
}

/** Monday-to-Sunday keys of the week that contains `key`. */
export function weekKeys(key: string): string[] {
  const [y, m, d] = key.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const monday = addDays(key, -((weekday + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/**
 * Minutes worked on one record. Closed records use clock-out; open records
 * count up to `now`, capped at 24 hours so a forgotten clock-out does not
 * inflate totals.
 */
export function workedMinutes(clockIn: Date, clockOut: Date | null, now: Date): number {
  const end = clockOut ?? now;
  const minutes = Math.floor((end.getTime() - clockIn.getTime()) / 60_000);
  return Math.min(Math.max(minutes, 0), 24 * 60);
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

/**
 * Total break duration in minutes across a list of break records.
 * Open breaks (endedAt === null) count up to `now` (never negative).
 */
export function totalBreakMinutes(
  breaks: Array<{ startedAt: Date; endedAt: Date | null; durationMinutes?: number | null }>,
  now: Date,
): number {
  let total = 0;
  for (const b of breaks) {
    if (b.endedAt) {
      total +=
        typeof b.durationMinutes === "number" && b.durationMinutes >= 0
          ? b.durationMinutes
          : Math.max(0, Math.floor((b.endedAt.getTime() - b.startedAt.getTime()) / 60_000));
    } else {
      total += Math.max(0, Math.floor((now.getTime() - b.startedAt.getTime()) / 60_000));
    }
  }
  return total;
}

/** Net working minutes after subtracting actual break duration (never below 0). */
export function netWorkedMinutes(
  clockIn: Date,
  clockOut: Date | null,
  now: Date,
  breaks: Array<{ startedAt: Date; endedAt: Date | null; durationMinutes?: number | null }>,
): number {
  const gross = workedMinutes(clockIn, clockOut, now);
  const breakMins = totalBreakMinutes(breaks, clockOut ?? now);
  return Math.max(0, gross - breakMins);
}
