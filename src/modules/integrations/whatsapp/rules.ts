/**
 * Pure rules of the WhatsApp AI: no database, no network. Used by the app, the worker and the tests.
 */

/** ElevenLabs voices that are free to use. The names are what people pick in Settings. */
export const VOICES: Record<string, string> = {
  "Calm female": "EXAVITQu4vr4xnSDxMaL",
  "Warm male": "JBFqnCBsd6RMkjVDRZzb",
  "Clear female": "Xb7hH8MSUJpSbSDYk0k2",
  "Deep male": "nPczCjzI2devNBz1zQrb",
};
export const VOICE_NAMES = Object.keys(VOICES);

/** How far back old chats are brought in when a phone is linked. */
export const HISTORY = { days: 90, chats: 200, messages: 50 };
/** After a person replied, the AI waits only this long before it takes the chat back (the owner wants it to). */
export const QUIET_SECONDS = 3;
/** Marks a chat where a person replied (not a request for help). */
export const REPLIED = "__replied__";
/** AI answers that could not be sent in time are dropped: a late answer confuses more than it helps. */
export const TOO_OLD_MS = { AI: 30 * 60_000, PERSON: 24 * 3_600_000 };

/** "+923001234567" from anything that looks like a phone number, or null. */
export function cleanPhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

/** "•••• 4567": enough to recognise, not enough to copy. */
export const maskPhone = (phone: string | null | undefined) => (phone ? `•••• ${phone.slice(-4)}` : "");

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isClock = (value: string) => HHMM.test(value);

/** The time of day ("14:05") in a time zone. */
export function clockIn(timeZone: string, now: Date | number = Date.now()) {
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  }
}

/** Whether `now` falls in business hours. Hours may run past midnight ("22:00"–"06:00"). */
export function withinHours(timeZone: string, from: string, to: string, now: Date | number = Date.now()) {
  if (!isClock(from) || !isClock(to) || from === to) return true;
  const t = clockIn(timeZone, now);
  return from < to ? t >= from && t < to : t >= from || t < to;
}

export type Mode = "OFF" | "DRAFT" | "AUTO";
export type AnswerWhen = "ALWAYS" | "AFTER_HOURS";

/** The AI may send by itself; otherwise it only writes a draft for a person. */
export function sendsAlone(
  mode: Mode,
  assistant: { answerWhen: AnswerWhen; hoursFrom: string; hoursTo: string },
  timeZone: string,
  now: Date | number = Date.now(),
) {
  if (mode !== "AUTO") return false;
  return assistant.answerWhen === "ALWAYS" || !withinHours(timeZone, assistant.hoursFrom, assistant.hoursTo, now);
}

/** The AI service never gets names, phone numbers or emails. */
export function redact(text: string, names: string[] = []) {
  let out = text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    // At least 9 digits, so a date such as 2027-01-14 stays.
    .replace(/\+?\d[\d\s()-]{7,}\d/g, (n) => (n.replace(/\D/g, "").length >= 9 ? "[number]" : n));
  const parts = names.flatMap((n) => [n, ...n.split(/\s+/)]).map((n) => n.trim()).filter((n) => n.length > 2);
  for (const name of [...new Set(parts)].sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`(?<![\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "giu"), "[contact]");
  }
  return out;
}

/** The first hand-over word (comma separated) found in the text, as whole words. */
export function triggerWord(text: string, words: string) {
  const plain = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  const said = plain(text);
  return words.split(",").map((w) => w.trim()).filter(Boolean).find((w) => plain(w).trim() && said.includes(plain(w)));
}

/** The model is asked for JSON. Free models do not always obey, so plain text is a reply too. */
export function parseReply(raw: string): { reply: string; handover: string | null } {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  if (json) {
    try {
      const data = JSON.parse(json) as { reply?: unknown; handover?: unknown; tool?: unknown };
      // A tool call where a reply was expected: never send the JSON to the contact.
      if (data && typeof data === "object" && "tool" in data && !("reply" in data)) return { reply: "", handover: null };
      const said = typeof data.reply === "string" ? data.reply.trim() : "";
      if (/^\{[\s\S]*"tool"/.test(said)) return { reply: "", handover: null };
      const reply = said;
      const handover = typeof data.handover === "string" && data.handover.trim() && !/^(null|none|no)$/i.test(data.handover.trim()) ? data.handover.trim().slice(0, 200) : null;
      if (reply || handover) return { reply: reply.slice(0, 1500), handover };
    } catch {
      /* not JSON after all: use the text */
    }
  }
  return { reply: text.replace(/^```\w*|```$/g, "").trim().slice(0, 1500), handover: null };
}

export const AGENT_TOOLS = ["create_ticket", "ticket_status", "request_leave", "my_tasks", "call_contact"] as const;
export type AgentTool = (typeof AGENT_TOOLS)[number];

/** The model asked to use a tool: {"tool": "...", "args": {...}}. Null when it replied instead. */
export function parseStep(raw: string): { tool: AgentTool; args: Record<string, unknown> } | null {
  const json = raw.replace(/<think>[\s\S]*?<\/think>/g, "").match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    const data = JSON.parse(json) as { tool?: unknown; args?: unknown; reply?: unknown };
    // Some models wrap the call in the reply: {"reply": "{\"tool\": ...}"}.
    if (typeof data.reply === "string" && /^\s*\{[\s\S]*"tool"/.test(data.reply)) return parseStep(data.reply);
    if (typeof data.tool !== "string" || typeof data.reply === "string") return null;
    const name = data.tool.trim().toLowerCase();
    const tool = AGENT_TOOLS.find((t) => t === name);
    if (!tool) return null;
    const args = data.args && typeof data.args === "object" && !Array.isArray(data.args) ? (data.args as Record<string, unknown>) : {};
    return { tool, args };
  } catch {
    return null;
  }
}

/** A calendar day the model wrote as YYYY-MM-DD, at noon UTC so no time zone moves it to another day. */
export function dayOf(value: unknown): Date | null {
  const m = typeof value === "string" ? value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
  return d.getUTCMonth() === +m[2] - 1 ? d : null;
}

/** A hand-over reason that is only an ordinary question, not something a person must handle. */
export function minorHandover(reason: string): boolean {
  if (/complain|refund|pay|money|salary|hr\b|legal|lawyer|negotiat|emergenc|urgent|person|human|manager|owner|staff|call|angry|threat|stop/i.test(reason)) return false;
  return /general|info|inquir|enquir|question|greet|hello|help|request|unclear|unknown|don'?t know|not sure|clarif/i.test(reason);
}

/** A hand-over reason a person reads: short, and without the replied marker. */
export const needsYou = (handover: string | null | undefined) => (handover && handover !== REPLIED ? handover : null);

/** The contact asked not to be written to any more (English, Urdu / Roman Urdu, Bangla). */
export function saysStop(text: string) {
  if (/^\s*(stop|unsubscribe|band|bas)\s*[.!]*\s*$/i.test(text)) return true;
  return /\b(stop (messaging|texting|sending|calling)|unsubscribe|don'?t (message|text|write|contact) me|no more messages|leave me alone)\b|\b(mat bhejo|mat karo message|band karo|na bhejo|message na karo)\b|মেসেজ দেবেন না|বিরক্ত করবেন না|پیغام نہ بھیجیں|میسج نہ کریں/i.test(text);
}

/** Two numbers are the same person when their last ten digits match ("0300 1234567" and "+92 300 1234567"). */
export const samePhone = (a: string | null | undefined, b: string | null | undefined) => {
  const tail = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "").slice(-10);
  return tail(a).length >= 9 && tail(a) === tail(b);
};

/** Limits on follow-ups, per linked phone. */
export const FOLLOW_UP = { perDay: 20, gapMs: 3 * 60_000, maxAgeMs: 7 * 86_400_000 };
