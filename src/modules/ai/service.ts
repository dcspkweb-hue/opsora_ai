import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { hasFeature, type Session } from "@/server/auth/session";
import { getDashboard } from "@/modules/insights/service";
import type { FeatureKey } from "@/config/features";
import { runOraAgent, type AgentStep, type ChatTurn, type Proposal } from "./agent";
import { cleanAnswer, looksLikeInjection } from "./guard";

/**
 * Ora: the AI copilot, for every role.
 * - The agent (free OpenRouter models + role-scoped tools) answers and prepares actions.
 * - The conversation history comes from the server (this user's own AiLog rows in this company),
 *   never from the browser, so a chat can't be forged and one person's chat never reaches another.
 * - If no model answers, a short scoped brief is returned instead.
 */
export const chatInput = z.object({
  message: z.string().trim().min(1).max(1000),
  /** When the open chat started (ms). Only earlier turns of this same chat are used as context. */
  since: z.number().int().positive().optional(),
  // Older clients still send a history array: accepted, but never used.
  history: z.array(z.unknown()).max(40).optional(),
});

export type OraReply = {
  answer: string;
  provider: "openrouter" | "rules";
  actions: { label: string; href: string }[];
  steps?: AgentStep[];
  proposals?: Proposal[];
};

const HISTORY_WINDOW_MS = 2 * 3_600_000;
const HISTORY_TURNS = 6;

/** The last few exchanges of THIS user's chat in THIS company, from the server's own log. */
async function serverHistory(session: Session, since?: number): Promise<ChatTurn[]> {
  const floor = Math.max(since ?? 0, Date.now() - HISTORY_WINDOW_MS);
  const rows = await db.aiLog.findMany({
    where: { companyId: session.companyId, userId: session.userId, createdAt: { gte: new Date(floor) } },
    select: { question: true, answer: true },
    orderBy: { createdAt: "desc" },
    take: HISTORY_TURNS,
  });
  return rows.reverse().flatMap((r): ChatTurn[] => [
    { role: "user", content: r.question.slice(0, 1000) },
    { role: "assistant", content: r.answer.slice(0, 1500) },
  ]);
}

/** Links shown under an answer: only pages this user can actually open. */
function inferActions(q: string, session: Session): { label: string; href: string }[] {
  const t = q.toLowerCase();
  const manager = session.role !== "EMPLOYEE";
  const admin = session.role === "OWNER" || session.role === "ADMIN";
  const on = (f: FeatureKey) => hasFeature(session, f);
  const options: [boolean, RegExp, { label: string; href: string }][] = [
    [admin, /(log|audit|activity|history)/, { label: "Open Audit Logs", href: "/settings?tab=audit-logs" }],
    [on("pulse"), /(goal|pulse|review|okr|target)/, { label: "Open Pulse", href: "/pulse" }],
    [on("people"), /(employee|people|staff|leave|holiday|chutti)/, { label: "Open People", href: "/people" }],
    [on("shifts"), /(shift|roster|attendance|late|clock)/, { label: "Open Shifts", href: "/shifts" }],
    [on("academy"), /(course|academy|training|quiz|lesson)/, { label: "Open Academy", href: "/academy" }],
    [on("connect"), /(post|connect|announcement|news)/, { label: "Open Connect", href: "/connect" }],
    [manager && on("automations"), /(automation|workflow)/, { label: "Open Automations", href: "/automations" }],
    [admin, /(setting|branch|member|role)/, { label: "Open Settings", href: "/settings" }],
  ];
  const hit = options.find(([allowed, re]) => allowed && re.test(t));
  if (hit) return [hit[2]];
  return manager ? [{ label: "Open Command Centre", href: "/dashboard" }] : on("shifts") ? [{ label: "Open Shifts", href: "/shifts" }] : [];
}

export async function askOra(session: Session, message: string, since?: number): Promise<OraReply> {
  const flagged = looksLikeInjection(message);
  const history = await serverHistory(session, since);
  const actions = inferActions(message, session);

  const agent = await runOraAgent(session, message, history, flagged);
  const reply: OraReply = agent
    ? { answer: agent.answer, provider: "openrouter", actions, steps: agent.steps, proposals: agent.proposals }
    : { answer: await fallbackBrief(session), provider: "rules", actions };

  // The log is also this user's chat memory. A failed write must not fail the answer.
  await db.aiLog
    .create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        question: message.slice(0, 1000),
        answer: reply.answer.slice(0, 4000),
        provider: agent ? `openrouter:${agent.model}`.slice(0, 120) : "rules",
      },
    })
    .catch((error) => console.error("Could not log Ora exchange", error));

  return reply;
}

/** When no AI model is reachable: a short brief built only from the user's own scope. */
async function fallbackBrief(session: Session): Promise<string> {
  const intro = "My AI models are busy right now, so here is a quick look instead. Please try again in a minute.";
  try {
    if (session.role !== "EMPLOYEE") {
      const d = await getDashboard(session);
      return cleanAnswer([intro, "", ...d.brief.map((b) => `• ${b}`)].join("\n"));
    }
    if (!session.employeeId) return intro;
    const now = new Date();
    const [next, pending] = await Promise.all([
      hasFeature(session, "shifts")
        ? db.shift.findFirst({
            where: { companyId: session.companyId, employeeId: session.employeeId, status: { not: "CANCELLED" }, startsAt: { gte: now } },
            select: { startsAt: true, location: { select: { name: true } } },
            orderBy: { startsAt: "asc" },
          })
        : Promise.resolve(null),
      hasFeature(session, "people") ? db.leaveRequest.count({ where: { companyId: session.companyId, employeeId: session.employeeId, status: "PENDING" } }) : Promise.resolve(0),
    ]);
    const lines = [intro, ""];
    if (next) lines.push(`• Your next shift: ${next.startsAt.toLocaleString("en-GB", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" })} at ${next.location.name}.`);
    if (pending) lines.push(`• You have ${pending} leave request${pending === 1 ? "" : "s"} waiting for a decision.`);
    if (lines.length === 2) lines.push("• Nothing new for you right now.");
    return lines.join("\n");
  } catch {
    return intro;
  }
}
