import "server-only";
import { z } from "zod";
import type { Session } from "@/server/auth/session";
import { getDashboard } from "@/modules/insights/service";

/**
 * Ora — the AI copilot.
 * Reads a snapshot of live company data (from Insights) and answers in plain language.
 * - With ANTHROPIC_API_KEY set: answers with Claude, grounded ONLY in the snapshot.
 * - Without a key: built-in rule-based answers so the product works offline / in demos.
 */
export const chatInput = z.object({ message: z.string().min(1).max(1000) });
export type OraReply = { answer: string; provider: "openrouter" | "anthropic" | "rules"; actions: { label: string; href: string }[] };

export async function askOra(session: Session, message: string): Promise<OraReply> {
  const data = await getDashboard(session);
  const snapshot = JSON.stringify(data);
  const openRouterReply = await askOpenRouter(message, snapshot, session);
  if (openRouterReply) return { answer: openRouterReply, provider: "openrouter", actions: [{ label: "Open Insights", href: "/insights" }] };
  const ai = await askClaude(message, snapshot, session);
  if (ai) return { answer: ai, provider: "anthropic", actions: [{ label: "Open Insights", href: "/insights" }] };
  return rules(message, data);
}

function rules(q: string, d: Awaited<ReturnType<typeof getDashboard>>): OraReply {
  const t = q.toLowerCase();
  // if (/(late|delay)/.test(t)) return { answer: `${d.kpis[1].value} late arrivals today, ${Math.abs(d.kpis[1].delta)}% fewer than the 7-day average.`, provider: "rules", actions: [{ label: "Attendance", href: "/shifts" }] };
  if (/(late|delay)/.test(t)) {
    return {
      answer: `${d.kpis[1].value} late arrivals recorded today.`,
      provider: "rules",
      actions: [{ label: "Attendance", href: "/shifts" }],
    };
  }
  if (/(shift|cover|uncovered|roster)/.test(t)) return { answer: d.alerts.filter((a) => a.href === "/shifts").map((a) => `${a.title}: ${a.detail}`).join("\n"), provider: "rules", actions: [{ label: "Open Shifts", href: "/shifts" }] };
  if (/(train|course|certificate)/.test(t)) return { answer: `Training completion is ${d.kpis[3].value}%. ${d.alerts.find((a) => a.href === "/academy")?.title ?? ""}.`, provider: "rules", actions: [{ label: "Open Academy", href: "/academy" }] };
  // if (/(branch|location)/.test(t)) return { answer: d.branchShare.map((b) => `${b.name}: ${b.value}% of staff hours`).join(" · "), provider: "rules", actions: [{ label: "Open Insights", href: "/insights" }] };
  if (/(branch|location)/.test(t)) {
    return {
      answer: d.branchShare.length
        ? d.branchShare
          .map((branch) => `${branch.name}: ${branch.value} active employees`)
          .join("\n")
        : "No branch employee data is available for your assigned scope.",
      provider: "rules",
      actions: [{ label: "Open Insights", href: "/insights" }],
    };
  }
  return { answer: ["Good morning! Today's brief:", ...d.brief.map((b) => `• ${b}`)].join("\n"), provider: "rules", actions: [{ label: "Command Centre", href: "/dashboard" }] };
}

async function askOpenRouter(question: string, snapshot: string, s: Session): Promise<string | null> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL ?? "openrouter/free",
        max_tokens: 600,
        messages: [
          {
            role: "system",
            content: `You are Ora, the operations copilot in Opsora AI for ${s.company}. Answer using ONLY the JSON snapshot. Be brief and practical, use real names and numbers, and end with one recommended action. If the data doesn't contain the answer, say so. User role: ${s.role}. Currency: PKR.`,
          },
          { role: "user", content: `Snapshot:\n${snapshot}\n\nQuestion: ${question}` },
        ],
      }),
    });
    if (!r.ok) return null;
    const data = (await r.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

async function askClaude(question: string, snapshot: string, s: Session): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
        max_tokens: 600,
        system: `You are Ora, the operations copilot in Opsora AI for ${s.company}. Answer using ONLY the JSON snapshot. Be brief and practical, use real names and numbers, and end with one recommended action. If the data doesn't contain the answer, say so. User role: ${s.role}. Currency: PKR.`,
        messages: [{ role: "user", content: `Snapshot:\n${snapshot}\n\nQuestion: ${question}` }],
      }),
    });
    if (!r.ok) return null;
    const data = (await r.json()) as { content?: { type: string; text?: string }[] };
    return data.content?.filter((c) => c.type === "text").map((c) => c.text).join("\n").trim() || null;
  } catch {
    return null;
  }
}
