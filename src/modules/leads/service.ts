import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { sendLeadNotificationEmail } from "@/server/auth/email";

const clean = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);

export const leadInput = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(160),
  phone: clean(30),
  company: z.string().trim().min(2, "Please enter your company name").max(160),
  teamSize: clean(40),
  interest: clean(120),
  message: clean(2000),
  /** Honeypot: real people never fill this in. */
  website: z.string().max(200).optional(),
});

/** Saves the enquiry, then emails the sales inbox. The email is best-effort: the lead is kept even if SMTP is down. */
export async function createLead(input: z.infer<typeof leadInput>) {
  if (input.website) return { ok: true }; // bot: pretend success, store nothing

  const { website: _website, ...data } = input;
  void _website;
  const lead = await db.lead.create({ data });

  try {
    await sendLeadNotificationEmail(lead);
  } catch (error) {
    console.error("Lead notification email failed", error instanceof Error ? error.message : error);
  }
  return { ok: true };
}
