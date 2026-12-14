"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send, Sparkles, X } from "lucide-react";
import { brand } from "@/config/brand";
import { cn } from "@/lib/utils";

type Msg = { from: "me" | "ora"; text: string; actions?: { label: string; href: string }[] };
const suggestions = ["Today's brief", "Who is late today?", "Pending leaves", "Latest company logs", "Training status"];

/** Ora — the AI copilot drawer. Talks to POST /api/v1/ai/chat (same endpoint the mobile app will use). */
export function OraPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ from: "ora", text: `Hi! I'm ${brand.assistant}, your operations copilot. Ask me about shifts, attendance, training or any branch.` }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    const history = msgs.slice(-12).map((m) => ({
      role: (m.from === "me" ? "user" : "assistant") as "user" | "assistant",
      content: m.text,
    }));
    setMsgs((m) => [...m, { from: "me", text: q }]);
    setText("");
    setBusy(true);
    try {
      const r = await fetch("/api/v1/ai/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: q, history }) });
      const data = await r.json();
      setMsgs((m) => [...m, r.ok ? { from: "ora", text: data.answer, actions: data.actions } : { from: "ora", text: data.error ?? "Something went wrong." }]);
    } catch {
      setMsgs((m) => [...m, { from: "ora", text: "I couldn't reach the server. Please try again." }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      aria-hidden={!open}
      className={cn(
        "glass fixed inset-y-3 right-3 z-50 !bg-navy-900/75 flex w-[min(400px,calc(100vw-24px))] flex-col rounded-[var(--radius-glass)] transition duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
        open ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-[110%] opacity-0",
      )}
    >
      <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-2 font-display font-semibold">
          <span className="grid size-8 place-items-center rounded-full bg-gold-400 text-navy-900 shadow-[0_0_20px_rgba(251,174,68,0.6)]">
            <Sparkles size={16} />
          </span>
          {brand.assistant} <span className="text-white/40">· AI Copilot</span>
        </div>
        <button onClick={onClose} className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Close copilot">
          <X size={18} />
        </button>
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
        {msgs.map((m, i) => (
          <div key={i} className={cn("max-w-[88%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm animate-reveal", m.from === "me" ? "ml-auto bg-gold-400 text-navy-900" : "glass-strong")}>
            {m.text}
            {m.actions?.length ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {m.actions.map((a) => (
                  <Link key={a.href} href={a.href} onClick={onClose} className="rounded-full bg-gold-400 px-3 py-1 text-xs font-bold text-navy-900">
                    {a.label}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        ))}
        {busy && <div className="glass-strong w-24 rounded-2xl px-4 py-3 text-sm text-white/60">Thinking…</div>}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-2 px-5 pb-3">
        {suggestions.map((s) => (
          <button key={s} onClick={() => ask(s)} className="rounded-full border border-white/15 px-3 py-1 text-xs text-white/70 transition hover:border-gold-400/60 hover:text-white">
            {s}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="flex gap-2 border-t border-white/10 p-4"
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Ask ${brand.assistant} anything…`} className="glass-inset flex-1 rounded-full px-4 py-2.5 text-sm outline-none placeholder:text-white/40 focus:border-gold-400/60" />
        <button disabled={busy} className="grid size-10 place-items-center rounded-full bg-gold-400 text-navy-900 transition hover:bg-gold-300 disabled:opacity-50" aria-label="Send">
          <Send size={16} />
        </button>
      </form>
    </aside>
  );
}
