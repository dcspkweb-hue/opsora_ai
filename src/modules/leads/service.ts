import "server-only";

import { createHash } from "node:crypto";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { getClientIp } from "@/server/auth/auth-rate-limit";
import { sendLeadNotification } from "@/server/auth/email";
import { isLikelyBot, issueFormToken, looksLikeSpam, verifyFormToken, type LeadInput } from "./core";

function formSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
  return secret;
}

/** Token the form fetches on load; proves a real page load and starts the fill timer. */
export function newFormToken() {
  return { token: issueFormToken(formSecret()) };
}

function hashIp(ip: string): string {
  // Salted so the stored value cannot be reversed by hashing all IPv4 addresses.
  return createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}:lead:${ip}`).digest("hex");
}

/**
 * Stores a landing-page lead and notifies the sales inbox.
 * The reply is always the same `{ ok: true }`, so the form cannot be used to
 * learn anything (e.g. whether an email was already submitted).
 */
export async function submitLead(req: Request, input: LeadInput) {
  const ip = getClientIp(req);

  const byIp = await checkRateLimit(`lead:ip:${ip}`, 5, 60 * 60 * 1000);
  if (!byIp.allowed) throw new ApiError(429, "Too many requests. Please try again later.");

  const token = verifyFormToken(input.formToken, formSecret());
  if (token === "missing" || token === "invalid" || token === "expired") {
    throw new ApiError(400, "This form has expired. Please reload the page and try again.");
  }

  // Bots (honeypot filled, submitted faster than a human can type, link-stuffed
  // message) get the normal success reply, but nothing is stored or sent, so
  // they learn nothing about which check caught them.
  if (token === "too_fast" || isLikelyBot(input) || looksLikeSpam(input)) {
    console.warn(`[leads] dropped likely spam (${token === "too_fast" ? "too fast" : isLikelyBot(input) ? "honeypot" : "links"})`);
    return { ok: true };
  }

  const byEmail = await checkRateLimit(`lead:email:${input.email}`, 3, 24 * 60 * 60 * 1000);
  if (!byEmail.allowed) return { ok: true };

  const lead = await db.lead.create({
    data: {
      name: input.name,
      email: input.email,
      phone: input.phone ?? null,
      companyName: input.companyName,
      industry: input.industry ?? null,
      city: input.city ?? null,
      locations: input.locations,
      employees: input.employees,
      message: input.message ?? null,
      ipHash: hashIp(ip),
    },
    select: { id: true, createdAt: true },
  });

  try {
    await sendLeadNotification({ ...input, id: lead.id, createdAt: lead.createdAt });
  } catch (error) {
    // The lead is saved; a mail outage must not lose it or fail the visitor's request.
    console.error("[leads] notification email failed", error instanceof Error ? error.message : error);
  }

  return { ok: true };
}
