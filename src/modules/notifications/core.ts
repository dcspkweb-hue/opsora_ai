import { z } from "zod";

/**
 * Pure helpers for in-app notifications (no database), so they can be unit tested.
 */

export const NOTIFICATION_LIMITS = {
  title: 120,
  body: 280,
  link: 200,
  /** Hard cap on recipients for one event (e.g. a company-wide announcement). */
  recipients: 5000,
  pageSize: 20,
  maxPageSize: 50,
  /** Read notifications older than this are pruned. */
  retentionDays: 90,
} as const;

/**
 * Links are only ever internal app paths. Anything else (absolute URLs,
 * protocol-relative "//evil.com", "javascript:", backslashes, control chars)
 * is dropped, so a notification can never become an open redirect.
 */
const SAFE_PATH = /^\/(?![/\\])[A-Za-z0-9\-._~/?=&#%]*$/;

export function safeLink(link: string | null | undefined): string | null {
  if (!link) return null;
  if (link.length > NOTIFICATION_LIMITS.link) return null;
  return SAFE_PATH.test(link) ? link : null;
}

/** Collapse whitespace, strip control characters and cut to a maximum length. */
export function clip(text: string | null | undefined, max: number): string | null {
  if (!text) return null;
  const clean = text.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** Unique recipients, without the person who caused the event. */
export function recipientsFor(userIds: (string | null | undefined)[], actorUserId?: string | null): string[] {
  const set = new Set<string>();
  for (const id of userIds) {
    if (id && id !== actorUserId) set.add(id);
  }
  return [...set].slice(0, NOTIFICATION_LIMITS.recipients);
}

export const listNotificationsQuery = z.object({
  cursor: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(NOTIFICATION_LIMITS.maxPageSize).default(NOTIFICATION_LIMITS.pageSize),
});

export const markReadInput = z.union([
  z.object({ all: z.literal(true) }).strict(),
  z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(100) }).strict(),
]);

export function formatDateRange(start: Date, end: Date): string {
  const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const sameDay = start.toISOString().slice(0, 10) === end.toISOString().slice(0, 10);
  return sameDay ? fmt(start) : `${fmt(start)} to ${fmt(end)}`;
}

export function roleLabel(role: string): string {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

/** "Tue 17 Dec, 09:00 to 17:00" in the company's time zone. */
export function formatShiftTime(start: Date, end: Date, timeZone: string): string {
  let tz = timeZone;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
  } catch {
    tz = "UTC";
  }
  const day = start.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: tz });
  const time = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
  return `${day}, ${time(start)} to ${time(end)}`;
}
