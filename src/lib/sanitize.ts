import { z } from "zod";

/**
 * Clean user-written text before it is stored: drops control characters (except tab
 * and newline) and invisible bidi-override marks that can disguise text, e.g. make a
 * link or ticket title read differently from what it is. Then trims.
 * React escapes everything on display, so this is about spoofing, not HTML injection.
 */
export function cleanText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g, "")
    .trim();
}

/** A zod string that is cleaned first, then length-checked. */
export const safeText = (min: number, max: number) => z.string().transform(cleanText).pipe(z.string().min(min).max(max));
