/**
 * What the WhatsApp AI can do in Opsora, besides writing: open tickets for contacts, tell them how their tickets
 * are going, and, for the company's own staff, send a leave request and list their open tasks.
 * Worker only. Every tool works for this chat's contact alone: nothing about anyone else ever goes back.
 */
import { db } from "@/server/db";
import { TICKET_CATEGORIES } from "@/modules/tickets/categories";
import { PRIORITIES } from "@/modules/work/progress";
import { dayOf, samePhone, type AgentTool } from "./rules";
import type { FullChat } from "./answer";

/** Set by the worker: it can place WhatsApp calls with a voice right now. */
let callsOn = false;
export const setCallsReady = (on: boolean) => void (callsOn = on);
/** The AI may call this contact: the worker can, and the person and the company allow AI calls. */
export const canCall = (chat: FullChat, allowLiveCalls: boolean) => callsOn && chat.link.liveCalls && allowLiveCalls;

/** Queues an AI call to the contact. The worker places it when it is due. */
export async function queueCall(chat: FullChat, data: { purpose: string; dueAt: Date; fallback?: string }) {
  return db.waCall.create({ data: { companyId: chat.companyId, linkId: chat.linkId, chatId: chat.id, byAi: true, outgoing: true, state: "QUEUED", purpose: data.purpose.slice(0, 500), dueAt: data.dueAt, fallback: data.fallback ?? null }, select: { id: true } });
}

/** The contact, when their number belongs to an active employee of this company. */
export type Staff = { id: string; userId: string | null } | null;

export async function staffOf(chat: FullChat): Promise<Staff> {
  const staff = await db.employee.findMany({ where: { companyId: chat.companyId, status: "ACTIVE", phone: { not: null } }, select: { id: true, userId: true, phone: true } });
  const me = staff.find((e) => samePhone(e.phone, chat.phone));
  return me ? { id: me.id, userId: me.userId } : null;
}

const LEAVE_TYPES = ["ANNUAL", "SICK", "CASUAL", "UNPAID"] as const;
const DAY = 86_400_000;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** The tools this contact may use, as the model reads them. Writing tools only when the AI sends by itself. */
export function toolsText(staff: Staff, canAct: boolean, today: string, calls = false): string {
  const lines = [
    `Tools: you can also act in Opsora. To use one, answer with JSON only: {"tool": "<name>", "args": {...}}. You then get the result and continue: use another tool or write your reply. One tool at a time. Never say you did something unless a tool result says so.`,
    `- ticket_status {"number": 12 or null}: how the tickets opened from this chat are going. Only those: you cannot see other tickets.`,
  ];
  if (canAct)
    lines.push(
      `- create_ticket {"title": "short summary", "details": "what happened and what they need, with the details they gave", "category": one of ${TICKET_CATEGORIES.map((c) => `"${c}"`).join(", ")}, "priority": "LOW" | "MEDIUM" | "HIGH" | "URGENT"}: for a complaint, a problem or a request the team must act on. First ask for what is missing (what, where, when, order or account details), then open it and give them the ticket number. A ticket is better than handing over: hand over as well only when a person must step in right now.`,
    );
  if (canAct && calls)
    lines.push(
      `- call_contact {"minutes": 0, "purpose": "why, in English"}: you call the contact on WhatsApp with your voice. Use it when they ask to be called, or when talking is clearly easier for them. "minutes" is how long from now (0 = right away; for "call me at 5 pm" work it out from the time now). Tell them you will call them.`,
    );
  if (staff) {
    if (canAct)
      lines.push(
        `- request_leave {"type": "ANNUAL" | "SICK" | "CASUAL" | "UNPAID", "from": "YYYY-MM-DD", "to": "YYYY-MM-DD", "reason": "..."}: sends a leave request for this team member to their manager (today is ${today}). Ask for the type, the dates and the reason, repeat them back, and send it only after they agree. Tell them it waits for approval.`,
      );
    if (staff.userId) lines.push(`- my_tasks {}: this team member's open tasks in Opsora.`);
  }
  return lines.join("\n");
}

/** Runs one tool for this chat. The answer is plain text for the model; `note` goes in the chat for the person. */
export async function runTool(chat: FullChat, staff: Staff, canAct: boolean, tool: AgentTool, args: Record<string, unknown>, calls = false): Promise<{ result: string; note?: string; done: string }> {
  switch (tool) {
    case "call_contact": {
      if (!canAct || !calls) return { result: "Calls are not possible right now: keep helping them here in the chat, or say the team will call.", done: "call_contact: not possible" };
      const planned = await db.waCall.findFirst({ where: { chatId: chat.id, outgoing: true, state: { in: ["QUEUED", "RINGING", "TALKING"] } }, select: { dueAt: true } });
      if (planned) return { result: "A call to them is already planned: tell them you will call shortly.", done: "call_contact: already planned" };
      if ((await db.waCall.count({ where: { chatId: chat.id, outgoing: true, at: { gt: new Date(Date.now() - DAY) } } })) >= 3)
        return { result: "Enough calls today: keep helping them here in the chat.", done: "call_contact: daily limit" };
      const minutes = Math.min(1440, Math.max(0, Math.round(Number(args.minutes) || 0)));
      const purpose = text(args.purpose, 300) || "The contact asked to be called";
      const dueAt = new Date(Date.now() + minutes * 60_000);
      await queueCall(chat, { purpose, dueAt });
      const tz = chat.link.company.timezone;
      const when = minutes < 2 ? "in about a minute" : `at ${new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(dueAt)}`;
      return { result: `Call planned: you will call them on WhatsApp ${when}.`, note: `will call the contact ${when}: ${purpose}`, done: `call_contact: ${minutes} min` };
    }

    case "ticket_status": {
      const number = Number(args.number);
      const rows = await db.waTicket.findMany({
        where: { chatId: chat.id, ...(Number.isInteger(number) && number > 0 ? { ticket: { number } } : {}) },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { ticket: { select: { number: true, title: true, status: true, updatedAt: true, resolvedAt: true } } },
      });
      if (!rows.length) return { result: Number.isInteger(number) && number > 0 ? `No ticket #${number} was opened from this chat.` : "No tickets were opened from this chat.", done: "ticket_status: none" };
      const tz = chat.link.company.timezone;
      const day = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short" }).format(d);
      return {
        result: rows.map(({ ticket: t }) => `#${t.number} "${t.title}": ${t.status.toLowerCase().replace("_", " ")}, last update ${day(t.updatedAt)}${t.resolvedAt ? `, resolved ${day(t.resolvedAt)}` : ""}`).join("\n"),
        done: `ticket_status: ${rows.length}`,
      };
    }

    case "create_ticket": {
      if (!canAct) return { result: "Not allowed here: tell them the team will look at it.", done: "create_ticket: not allowed" };
      const title = text(args.title, 160);
      const details = text(args.details, 3000);
      if (title.length < 3 || details.length < 3) return { result: "A title and the details are needed: ask the contact for what is missing.", done: "create_ticket: missing details" };
      // A ticket from this chat in the last 30 minutes: the same matter, most likely. Never open a pile of them.
      const recent = await db.waTicket.findFirst({ where: { chatId: chat.id, createdAt: { gt: new Date(Date.now() - 30 * 60_000) } }, orderBy: { createdAt: "desc" }, select: { ticket: { select: { number: true } } } });
      if (recent) return { result: `Ticket #${recent.ticket.number} was already opened from this chat a moment ago: add nothing, give them that number.`, done: `create_ticket: kept #${recent.ticket.number}` };
      if ((await db.waTicket.count({ where: { chatId: chat.id, createdAt: { gt: new Date(Date.now() - DAY) } } })) >= 3)
        return { result: "Enough tickets were opened from this chat today: tell them the team already has their requests.", done: "create_ticket: daily limit" };
      const category = TICKET_CATEGORIES.find((c) => c.toLowerCase() === text(args.category, 20).toLowerCase()) ?? "General";
      const priority = PRIORITIES.find((p) => p === text(args.priority, 10).toUpperCase()) ?? "MEDIUM";
      const who = `${chat.name || "WhatsApp contact"} (+${chat.phone})`;
      const description = `${details}\n\nOpened by the WhatsApp AI for ${who}, who wrote to ${chat.link.user.name ?? "the linked phone"}'s WhatsApp.`;
      for (let attempt = 0; attempt < 4; attempt++) {
        const last = await db.ticket.findFirst({ where: { companyId: chat.companyId }, orderBy: { number: "desc" }, select: { number: true } });
        try {
          const t = await db.$transaction(async (tx) => {
            const t = await tx.ticket.create({
              data: { companyId: chat.companyId, number: (last?.number ?? 0) + 1, title, description, category, priority, createdById: chat.link.userId },
              select: { id: true, number: true },
            });
            await tx.waTicket.create({ data: { ticketId: t.id, chatId: chat.id } });
            await tx.auditLog.create({ data: { companyId: chat.companyId, userId: chat.link.userId, action: "ticket.create", entity: "Ticket", entityId: t.id, after: { number: t.number, title, via: "whatsapp" } } });
            return t;
          });
          return { result: `Ticket #${t.number} opened.`, note: `opened ticket #${t.number}: ${title}`, done: `create_ticket: #${t.number}` };
        } catch (err) {
          if (attempt === 3 || !(err instanceof Error) || !/Unique constraint|P2002/.test(`${err.message} ${(err as { code?: string }).code ?? ""}`)) throw err;
        }
      }
      return { result: "The ticket could not be opened: tell them the team will look at it.", done: "create_ticket: failed" };
    }

    case "request_leave": {
      if (!staff || !canAct) return { result: "Not allowed: they can ask for leave in the Opsora app (People → Leave).", done: "request_leave: not allowed" };
      const type = LEAVE_TYPES.find((t) => t === text(args.type, 10).toUpperCase());
      const from = dayOf(args.from);
      const to = dayOf(args.to) ?? from;
      const reason = text(args.reason, 500);
      if (!type || !from || !to || reason.length < 3) return { result: "The type, the dates (YYYY-MM-DD) and a short reason are needed: ask for what is missing.", done: "request_leave: missing details" };
      if (to < from) return { result: "The last day is before the first day: ask them to check the dates.", done: "request_leave: bad dates" };
      if (from.getTime() < Date.now() - 2 * DAY || to.getTime() - from.getTime() > 60 * DAY || from.getTime() > Date.now() + 365 * DAY)
        return { result: "Those dates cannot be requested here (past, too long or too far ahead): ask them to use the Opsora app.", done: "request_leave: dates refused" };
      const same = await db.leaveRequest.findFirst({ where: { companyId: chat.companyId, employeeId: staff.id, startDate: from, endDate: to, status: { not: "REJECTED" } }, select: { status: true } });
      if (same) return { result: `A request for these dates already exists (${same.status.toLowerCase()}).`, done: "request_leave: already there" };
      if ((await db.leaveRequest.count({ where: { companyId: chat.companyId, employeeId: staff.id, createdAt: { gt: new Date(Date.now() - DAY) } } })) >= 3)
        return { result: "Enough leave requests were sent today: ask them to wait for their manager.", done: "request_leave: daily limit" };
      await db.leaveRequest.create({ data: { companyId: chat.companyId, employeeId: staff.id, type, startDate: from, endDate: to, reason, status: "PENDING" } });
      const span = from.getTime() === to.getTime() ? from.toISOString().slice(0, 10) : `${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)}`;
      return { result: `Leave request sent (${type.toLowerCase()}, ${span}). It waits for their manager's approval.`, note: `sent a ${type.toLowerCase()} leave request (${span})`, done: "request_leave: sent" };
    }

    case "my_tasks": {
      if (!staff?.userId) return { result: "Tasks are only for team members with an Opsora account.", done: "my_tasks: not allowed" };
      const cards = await db.taskCard.findMany({
        where: { companyId: chat.companyId, status: { not: "DONE" }, members: { some: { userId: staff.userId } } },
        orderBy: [{ dueDate: "asc" }, { updatedAt: "desc" }],
        take: 8,
        select: { title: true, status: true, dueDate: true },
      });
      if (!cards.length) return { result: "They have no open tasks.", done: "my_tasks: none" };
      const tz = chat.link.company.timezone;
      const day = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short" }).format(d);
      return { result: cards.map((c) => `- ${c.title} (${c.status.toLowerCase().replace("_", " ")}${c.dueDate ? `, due ${day(c.dueDate)}` : ""})`).join("\n"), done: `my_tasks: ${cards.length}` };
    }
  }
}
