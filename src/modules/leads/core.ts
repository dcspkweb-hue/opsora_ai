/**
 * Landing-page lead form — validation (pure, unit-tested).
 * Pricing will be per location and per user, so both counts are required.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { INDUSTRIES } from "./industries";

export { INDUSTRIES };

/** Removes control characters (incl. CR/LF that could break email headers) and trims. */
export function cleanText(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Same, but keeps line breaks for the free-text message. */
export function cleanMultiline(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Letters (any script), spaces and a few punctuation marks real names use. No ; < > = etc. */
export const PERSON_NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;
/** Company names may also contain digits and & , ( ) / */
export const COMPANY_NAME = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,&'()\/-]*$/u;

/** SQL comment sequences never appear in real names; refuse them outright. */
export const SQL_COMMENT = /--|\/\*|\*\//;

const text = (min: number, max: number, label: string, allowed: RegExp) =>
  z
    .string({ error: `Please enter ${label}` })
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(min, `Please enter ${label}`)
        .max(max, `Please keep ${label} under ${max} characters`)
        .regex(allowed, `Please use only letters, numbers and normal punctuation in ${label}`)
        .refine((v) => !SQL_COMMENT.test(v), `Please use only letters, numbers and normal punctuation in ${label}`),
    );

export const leadInput = z
  .object({
    name: text(2, 80, "your name", PERSON_NAME),
    email: z
      .string({ error: "Please enter your work email" })
      .trim()
      .toLowerCase()
      .pipe(z.email("Please enter a valid email address").max(160)),
    phone: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : undefined))
      .pipe(z.string().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number").optional()),
    companyName: text(2, 120, "your company name", COMPANY_NAME),
    industry: z.enum(INDUSTRIES).optional(),
    city: z
      .string()
      .transform(cleanText)
      .pipe(
        z
          .string()
          .max(80)
          .regex(/^$|^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u, "Please enter a valid city")
          .refine((v) => !SQL_COMMENT.test(v), "Please enter a valid city"),
      )
      .optional()
      .transform((v) => (v ? v : undefined)),
    locations: z.coerce
      .number({ error: "Enter how many locations you have" })
      .int("Use a whole number")
      .min(1, "At least 1 location")
      .max(1000, "For more than 1000 locations, tell us in the message"),
    employees: z.coerce
      .number({ error: "Enter how many users you expect" })
      .int("Use a whole number")
      .min(1, "At least 1 user")
      .max(100000, "For more than 100,000 users, tell us in the message"),
    message: z
      .string()
      .transform(cleanMultiline)
      .pipe(z.string().max(1000, "Please keep the message under 1000 characters"))
      .optional()
      .transform((v) => (v ? v : undefined)),
    /** Honeypot: hidden from people, bots fill it. Must be empty. */
    website: z.string().max(200).optional(),
    /** Signed token the form fetched when it loaded (see issueFormToken). */
    formToken: z.string().max(80).optional(),
  })
  .strict();

export type LeadInput = z.infer<typeof leadInput>;

export function isLikelyBot(input: { website?: string }): boolean {
  return !!input.website && input.website.trim() !== "";
}

// ---------------------------------------------------------------------------
// Bot defences
// ---------------------------------------------------------------------------

/** A human needs at least this long to fill the form. */
export const FORM_MIN_FILL_MS = 2_000;
/** Tokens expire, so a harvested token cannot be replayed forever. */
export const FORM_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

function tokenMac(secret: string, issuedAt: string): string {
  return createHmac("sha256", secret).update(`opsora-lead-form:${issuedAt}`).digest("base64url");
}

/** Token handed to the form when it loads: "<issuedAtMs>.<hmac>". */
export function issueFormToken(secret: string, now: number = Date.now()): string {
  const issuedAt = String(now);
  return `${issuedAt}.${tokenMac(secret, issuedAt)}`;
}

export type FormTokenCheck = "ok" | "missing" | "invalid" | "too_fast" | "expired";

export function verifyFormToken(token: string | undefined, secret: string, now: number = Date.now()): FormTokenCheck {
  if (!token) return "missing";
  const match = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return "invalid";
  const expected = Buffer.from(tokenMac(secret, match[1]));
  const given = Buffer.from(match[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return "invalid";
  const age = now - Number(match[1]);
  if (age < FORM_MIN_FILL_MS) return "too_fast";
  if (age > FORM_TOKEN_TTL_MS) return "expired";
  return "ok";
}

/** Link-stuffed messages are the classic contact-form spam. */
export const MAX_LINKS_IN_MESSAGE = 2;

export function countLinks(text: string | undefined): number {
  if (!text) return 0;
  return (text.match(/(https?:\/\/|www\.)\S+/gi) ?? []).length;
}

export function looksLikeSpam(input: { message?: string }): boolean {
  return countLinks(input.message) > MAX_LINKS_IN_MESSAGE;
}
