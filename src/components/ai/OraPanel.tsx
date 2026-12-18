"use client";

import { useEffect, useRef, useState } from "react";
import { ASK_ORA_EVENT } from "@/lib/ask-ora";
import Link from "next/link";
import { Check, CalendarClock, Loader2, Megaphone, RotateCcw, Send, Sparkles, UserCheck, X } from "lucide-react";
import { brand } from "@/config/brand";
import { cn } from "@/lib/utils";
import { useFeatureFlags } from "@/components/layout/FeatureFlags";

/** `token` is Ora's signature: the server only runs a proposal exactly as Ora prepared it. */
type Proposal = { id: string; type: "leave_decision" | "assign_shift" | "announcement"; summary: string; params: Record<string, unknown>; token: string };
type Step = { tool: string; label: string };
type Msg = { from: "me" | "ora"; text: string; actions?: { label: string; href: string }[]; steps?: Step[]; proposals?: Proposal[] };
type ProposalState = "idle" | "running" | "done" | "dismissed" | { error: string };

const managerSuggestions = ["Review pending leaves", "Fill tomorrow's open shifts", "Who is late today?", "Draft an announcement", "Today's brief"];
const employeeSuggestions = ["When is my next shift?", "How much leave do I have left?", "Was I late this week?", "My goals", "Any new announcements?"];
const greeting = (manager: boolean) =>
  manager
    ? `Hi! I'm ${brand.assistant}, your operations copilot. I can look up shifts, attendance, leave and people, then prepare actions like approving leave or filling open shifts for you to confirm.`
    : `Hi! I'm ${brand.assistant}. Ask me about your shifts, attendance, leave balance, goals, training or company announcements.`;
const proposalIcon = { leave_decision: UserCheck, assign_shift: CalendarClock, announcement: Megaphone } as const;

/**
 * Ora: the agentic copilot drawer. Ora looks things up with tools (shown as "steps") and can
 * prepare actions (approve leave, assign a shift, publish an announcement). Each prepared action
 * is a card the user must confirm; nothing changes until they do.
 */
export function OraPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { role } = useFeatureFlags();
  const manager = role !== null && role !== "EMPLOYEE";
  const suggestions = manager ? managerSuggestions : employeeSuggestions;
  // The greeting follows the role; the chat itself only holds real exchanges.
  const [msgs, setMsgs] = useState<Msg[]>([]);
  // When this chat started: the server only uses this chat's earlier turns as context.
  const chatStart = useRef<number | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [states, setStates] = useState<Record<string, ProposalState>>({});
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    chatStart.current ??= Date.now();
    setMsgs((m) => [...m, { from: "me", text: q }]);
    setText("");
    setBusy(true);
    try {
      const r = await fetch("/api/v1/ai/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: q, since: chatStart.current }) });
      const data = await r.json();
      setMsgs((m) => [...m, r.ok ? { from: "ora", text: data.answer, actions: data.actions, steps: data.steps, proposals: data.proposals } : { from: "ora", text: data.error ?? "Something went wrong." }]);
    } catch {
      setMsgs((m) => [...m, { from: "ora", text: "I couldn't reach the server. Please try again." }]);
    } finally {
      setBusy(false);
    }
  };

  // Other pages (task boards, tickets) can hand Ora a question through a window event.
  const askRef = useRef(ask);
  useEffect(() => {
    askRef.current = ask;
  });
  useEffect(() => {
    const onAsk = (e: Event) => {
      const prompt = (e as CustomEvent<{ prompt?: unknown }>).detail?.prompt;
      if (typeof prompt === "string") void askRef.current(prompt.slice(0, 1000));
    };
    window.addEventListener(ASK_ORA_EVENT, onAsk);
    return () => window.removeEventListener(ASK_ORA_EVENT, onAsk);
  }, []);

  const confirm = async (p: Proposal) => {
    setStates((s) => ({ ...s, [p.id]: "running" }));
    try {
      const r = await fetch("/api/v1/ai/actions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: p.type, params: p.params, token: p.token }) });
      const data = await r.json().catch(() => ({}));
      setStates((s) => ({ ...s, [p.id]: r.ok ? "done" : { error: data.error ?? "Could not complete this action." } }));
    } catch {
      setStates((s) => ({ ...s, [p.id]: { error: "Network error. Please try again." } }));
    }
  };

  return (
    <aside
      aria-hidden={!open}
      className={cn(
        "glass fixed inset-y-2 right-2 z-50 flex w-[min(420px,calc(100vw-16px))] flex-col rounded-[var(--radius-glass)] transition duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] sm:inset-y-3 sm:right-3",
        open ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-[110%] opacity-0",
      )}
    >
      <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-2 font-display font-semibold">
          <span className="grid size-8 place-items-center rounded-full bg-gold-400 text-navy-900 shadow-[0_0_20px_rgba(251,174,68,0.6)]">
            <Sparkles size={16} />
          </span>
          {brand.assistant} <span className="text-white/60">· AI Agent</span>
        </div>
        <div className="flex items-center gap-1">
          {msgs.length > 0 && (
            <button
              onClick={() => {
                setMsgs([]);
                setStates({});
                chatStart.current = null;
              }}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-50"
              title="Start a new chat"
            >
              <RotateCcw size={13} /> New chat
            </button>
          )}
          <button onClick={onClose} className="rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Close copilot">
            <X size={18} />
          </button>
        </div>
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
        <div className="glass-strong max-w-[92%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm">{greeting(manager)}</div>
        {msgs.map((m, i) => (
          <div key={i} className={cn("max-w-[92%] animate-reveal", m.from === "me" ? "ml-auto" : "")}>
            {m.steps?.length ? (
              <ul className="mb-1.5 flex flex-wrap gap-1.5" aria-label="What Ora checked">
                {[...new Map(m.steps.map((s) => [s.label, s])).values()].map((s) => (
                  <li key={s.label} className="glass-inset inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-white/80">
                    <Check size={11} className="text-success" /> {s.label}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className={cn("whitespace-pre-line rounded-2xl px-4 py-3 text-sm", m.from === "me" ? "bg-gold-400 text-navy-900" : "glass-strong")}>
              {m.text}
              {m.actions?.length ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.actions.map((a) => (
                    <Link key={a.href} href={a.href} onClick={onClose} className="rounded-full bg-navy-700 px-3 py-1 text-xs font-bold text-silk transition hover:bg-navy-600">
                      {a.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
            {m.proposals?.map((p) => {
              const st = states[p.id] ?? "idle";
              const Icon = proposalIcon[p.type];
              return (
                <div key={p.id} className="mt-2 rounded-2xl border border-gold-400/50 bg-gold-50/80 p-3 text-sm">
                  <p className="flex items-start gap-2 font-medium text-navy-800">
                    <Icon size={15} className="mt-0.5 shrink-0 text-gold-600" /> {p.summary}
                  </p>
                  {p.type === "announcement" && typeof p.params.body === "string" && <p className="mt-1.5 line-clamp-4 whitespace-pre-line text-xs text-navy-700/80">{p.params.body}</p>}
                  {st === "idle" || st === "running" || (typeof st === "object") ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button onClick={() => confirm(p)} disabled={st === "running"} className="inline-flex items-center gap-1.5 rounded-full bg-gold-400 px-3.5 py-1.5 text-xs font-bold text-navy-900 transition hover:bg-gold-300 disabled:opacity-60">
                        {st === "running" ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Confirm
                      </button>
                      <button onClick={() => setStates((s) => ({ ...s, [p.id]: "dismissed" }))} disabled={st === "running"} className="rounded-full px-3 py-1.5 text-xs font-semibold text-navy-700/70 transition hover:bg-navy-700/10">
                        Dismiss
                      </button>
                      {typeof st === "object" && <span className="text-xs font-medium text-red-300">{st.error}</span>}
                    </div>
                  ) : (
                    <p className={cn("mt-2 text-xs font-semibold", st === "done" ? "text-emerald-300" : "text-navy-700/60")}>{st === "done" ? "Done. This has been applied." : "Dismissed. Nothing was changed."}</p>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        {busy && (
          <div className="glass-strong flex w-fit items-center gap-2 rounded-2xl px-4 py-3 text-sm text-white/70">
            <Loader2 size={14} className="animate-spin text-gold-600" /> Working on it…
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="flex gap-2 overflow-x-auto px-4 pb-3 sm:flex-wrap sm:px-5 no-scrollbar">
        {suggestions.map((s) => (
          <button key={s} onClick={() => ask(s)} disabled={busy} className="shrink-0 rounded-full border border-white/15 px-3 py-1 text-xs text-white/80 transition hover:border-gold-400/70 hover:text-white disabled:opacity-50">
            {s}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="flex gap-2 border-t border-white/10 p-3 sm:p-4"
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Ask ${brand.assistant} anything…`} className="border border-navy-700/25 bg-silk shadow-[inset_0_1px_2px_rgba(40,36,95,0.06)] min-w-0 flex-1 rounded-full px-4 py-2.5 text-sm outline-none placeholder:text-white/60 focus:border-gold-500" />
        <button disabled={busy} className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-400 text-navy-900 transition hover:bg-gold-300 disabled:opacity-50" aria-label="Send">
          <Send size={16} />
        </button>
      </form>
    </aside>
  );
}
