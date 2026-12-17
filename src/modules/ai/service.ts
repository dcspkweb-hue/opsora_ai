import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import type { Session } from "@/server/auth/session";
import { getDashboard } from "@/modules/insights/service";
import { runOraAgent, type AgentStep, type Proposal } from "./agent";

/**
 * Ora — the AI copilot.
 * Reads a snapshot of live company data (from Insights) and answers in plain language.
 * - With ANTHROPIC_API_KEY set: answers with Claude, grounded ONLY in the snapshot.
 * - Without a key: built-in rule-based answers so the product works offline / in demos.
 */
export const chatInput = z.object({
  message: z.string().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(2000),
      }),
    )
    .max(20)
    .optional(),
});
export type ChatTurn = { role: "user" | "assistant"; content: string };
export type OraReply = { answer: string; provider: "openrouter" | "anthropic" | "rules"; actions: { label: string; href: string }[]; steps?: AgentStep[]; proposals?: Proposal[] };

function inferActions(q: string, role: string): { label: string; href: string }[] {
  const t = q.toLowerCase();
  const isOwnerOrAdmin = role === "OWNER" || role === "ADMIN";
  if (isOwnerOrAdmin && /(log|audit|activity|history)/.test(t)) return [{ label: "Open Audit Logs", href: "/settings" }];
  if (/(goal|pulse|review|okr|target)/.test(t)) return [{ label: "Open Pulse", href: "/pulse" }];
  if (/(employee|people|staff|leave|holiday)/.test(t)) return [{ label: "Open People", href: "/people" }];
  if (/(shift|roster|attendance|late|clock)/.test(t)) return [{ label: "Open Shifts", href: "/shifts" }];
  if (/(course|academy|training|quiz|lesson)/.test(t)) return [{ label: "Open Academy", href: "/academy" }];
  if (/(post|connect|announcement|news)/.test(t)) return [{ label: "Open Connect", href: "/connect" }];
  if (isOwnerOrAdmin && /(automation|workflow)/.test(t)) return [{ label: "Open Automations", href: "/automations" }];
  if (isOwnerOrAdmin && /(setting|branch|member|role)/.test(t)) return [{ label: "Open Settings", href: "/settings" }];
  return [{ label: "Open Command Centre", href: "/dashboard" }];
}

export async function askOra(session: Session, message: string, history: ChatTurn[] = []): Promise<OraReply> {
  // Agentic path: Ora looks things up with tools and can prepare actions for the user to confirm.
  const agent = await runOraAgent(session, message, history);
  if (agent) return { answer: agent.answer, provider: agent.provider, actions: inferActions(message, session.role), steps: agent.steps, proposals: agent.proposals };

  // Fallback: single-shot answer from a data snapshot, then built-in rules (no AI key / provider down).
  const isOwnerOrAdmin = session.role === "OWNER" || session.role === "ADMIN";
  const isEmployeeOnly = session.role === "EMPLOYEE";

  const selfEmployee = isEmployeeOnly
    ? await db.employee.findFirst({
        where: { companyId: session.companyId, userId: session.userId },
        select: { id: true },
      })
    : null;

  const [data, employees, goals, leaves, courses, auditLogs] = await Promise.all([
    getDashboard(session),
    isEmployeeOnly
      ? db.employee.findMany({
          where: { companyId: session.companyId, userId: session.userId },
          select: { id: true, firstName: true, lastName: true, jobTitle: true, status: true, location: { select: { name: true } } },
          take: 1,
        })
      : db.employee.findMany({
          where: { companyId: session.companyId },
          select: { id: true, firstName: true, lastName: true, jobTitle: true, status: true, location: { select: { name: true } } },
          take: 60,
        }),
    db.goal.findMany({
      where: isEmployeeOnly && selfEmployee ? { companyId: session.companyId, employeeId: selfEmployee.id } : { companyId: session.companyId },
      select: { title: true, progress: true, dueDate: true, employeeId: true },
      take: 50,
    }),
    db.leaveRequest.findMany({
      where: isEmployeeOnly && selfEmployee
        ? { companyId: session.companyId, employeeId: selfEmployee.id }
        : { companyId: session.companyId, status: "PENDING" },
      select: { type: true, startDate: true, endDate: true, employeeId: true },
      take: 25,
    }),
    db.course.findMany({
      where: isEmployeeOnly ? { companyId: session.companyId, status: "PUBLISHED" } : { companyId: session.companyId },
      select: { title: true, status: true, passScore: true },
      take: 30,
    }),
    isOwnerOrAdmin
      ? db.auditLog.findMany({
          where: { companyId: session.companyId },
          orderBy: { createdAt: "desc" },
          select: { action: true, entity: true, entityId: true, createdAt: true, userId: true },
          take: 25,
        })
      : Promise.resolve([]),
  ]);

  const empNameById = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));
  const mappedEmployees = employees.map((e) => ({
    name: `${e.firstName} ${e.lastName}`.trim(),
    role: e.jobTitle ?? "Staff",
    status: e.status,
    branch: e.location?.name ?? null,
  }));
  const mappedGoals = goals.map((g) => ({
    title: g.title,
    progress: g.progress,
    dueDate: g.dueDate,
    employee: empNameById.get(g.employeeId) ?? null,
  }));

  const snapshot = JSON.stringify({
    dashboard: data,
    employees: mappedEmployees,
    goals: mappedGoals,
    pendingLeaves: leaves.map((l) => ({ employee: empNameById.get(l.employeeId) ?? l.employeeId, type: l.type, start: l.startDate, end: l.endDate })),
    courses,
    auditLogs,
  });

  const actions = inferActions(message, session.role);
  const openRouterReply = await askOpenRouter(message, snapshot, session, history);
  if (openRouterReply) return { answer: openRouterReply, provider: "openrouter", actions };
  const ai = await askClaude(message, snapshot, session, history);
  if (ai) return { answer: ai, provider: "anthropic", actions };
  return rules(message, data, mappedGoals, mappedEmployees, auditLogs);
}

function rules(
  q: string,
  d: Awaited<ReturnType<typeof getDashboard>>,
  goals: { title: string; progress: number; employee: string | null }[] = [],
  employees: { name: string; role: string; status: string; branch: string | null }[] = [],
  auditLogs: { action: string; entity: string; createdAt: Date }[] = [],
): OraReply {
  const t = q.toLowerCase();
  if (/(log|audit|activity|history)/.test(t)) {
    return {
      answer: auditLogs.length
        ? auditLogs.slice(0, 8).map((l) => `• ${l.action} (${l.entity}) — ${new Date(l.createdAt).toLocaleString()}`).join("\n")
        : "No audit logs recorded yet.",
      provider: "rules",
      actions: [{ label: "Open Audit Logs", href: "/settings" }],
    };
  }
  if (/(goal|target|okr|pulse)/.test(t)) {
    const matched = goals.filter((g) => g.employee && t.includes(g.employee.toLowerCase()));
    const list = matched.length ? matched : goals.slice(0, 5);
    return {
      answer: list.length
        ? list.map((g) => `• ${g.employee ?? "Team"}: ${g.title} (${g.progress}%)`).join("\n")
        : "No goals found in the workspace yet.",
      provider: "rules",
      actions: [{ label: "Open Pulse", href: "/pulse" }],
    };
  }
  if (/(employee|staff|people|who is)/.test(t)) {
    const matched = employees.filter((e) => t.includes(e.name.toLowerCase()));
    if (matched.length) {
      return {
        answer: matched.map((e) => `• ${e.name} — ${e.role} (${e.branch ?? "No branch"}, ${e.status})`).join("\n"),
        provider: "rules",
        actions: [{ label: "Open People", href: "/people" }],
      };
    }
  }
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

async function askOpenRouter(question: string, snapshot: string, s: Session, history: ChatTurn[] = []): Promise<string | null> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
        "HTTP-Referer": process.env.APP_URL ?? "https://opsoraai-production.up.railway.app",
        "X-Title": "Opsora AI",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL ?? "openrouter/free",
        max_tokens: 600,
        messages: [
          {
            role: "system",
            content: `You are Ora, the operations copilot in Opsora AI for ${s.company}. Answer using ONLY the JSON snapshot and conversation history. Be brief, warm, and practical, use real names and numbers, and end with one helpful next step. Never mention the user's role, permissions, or access restrictions; if something is not in the snapshot, respond naturally with what is available instead of saying "you don't have permission". Currency: PKR.\n\nLive Snapshot:\n${snapshot}`,
          },
          ...history.slice(-12),
          { role: "user", content: question },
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

async function askClaude(question: string, snapshot: string, s: Session, history: ChatTurn[] = []): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
        max_tokens: 600,
        system: `You are Ora, the operations copilot in Opsora AI for ${s.company}. Answer using ONLY the JSON snapshot and conversation history. Be brief, warm, and practical, use real names and numbers, and end with one helpful next step. Never mention the user's role, permissions, or access restrictions; if something is not in the snapshot, respond naturally with what is available instead of saying "you don't have permission". Currency: PKR.\n\nLive Snapshot:\n${snapshot}`,
        messages: [...history.slice(-12), { role: "user", content: question }],
      }),
    });
    if (!r.ok) return null;
    const data = (await r.json()) as { content?: { type: string; text?: string }[] };
    return data.content?.filter((c) => c.type === "text").map((c) => c.text).join("\n").trim() || null;
  } catch {
    return null;
  }
}
