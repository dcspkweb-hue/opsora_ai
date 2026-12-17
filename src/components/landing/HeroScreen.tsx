"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, Sparkles } from "lucide-react";
import { NavIcon } from "@/components/layout/icons";
import { landingModules } from "@/config/site";
import { brand } from "@/config/brand";
import { cn } from "@/lib/utils";

/**
 * Hero product screen, built in code: a mini Opsora app that cycles through the six modules
 * by itself (click a tab to jump), with Ora "typing" an insight for each one.
 */
const oraLines = [
  "3 shifts open tomorrow in Lahore. I can assign 3 free staff.",
  "2 leave requests are waiting. Both fit the roster. Approve?",
  "Attendance is up to 94%. Late arrivals fell 18% this week.",
  "Fire-safety course: 12 people have not finished. Send a nudge?",
  "Your policy post has 87% read rate. 9 still need to acknowledge.",
  "Q4 reviews are 64% done. 5 goals are due this week.",
];

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const roster = [
  ["bg-gold-400", "bg-navy-500", "bg-gold-400", "bg-navy-500", "bg-gold-400", "bg-navy-200"],
  ["bg-navy-500", "bg-gold-400", "bg-navy-200", "bg-gold-400", "bg-navy-500", "bg-gold-400"],
  ["bg-gold-400", "bg-navy-200", "bg-navy-500", "bg-gold-400", "bg-navy-200", "bg-navy-500"],
  ["bg-navy-200", "bg-gold-400", "bg-gold-400", "bg-navy-500", "bg-gold-400", "bg-navy-200"],
];

function Bar({ w, delay = 0, tone = "gold" }: { w: number; delay?: number; tone?: "gold" | "navy" }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-navy-700/10">
      <div className={cn("h-full origin-left rounded-full animate-[grow-x_1.2s_cubic-bezier(0.22,1,0.36,1)_both]", tone === "gold" ? "bg-gold-400" : "bg-navy-500")} style={{ width: `${w}%`, animationDelay: `${delay}ms` }} />
    </div>
  );
}

const views: ReactNode[] = [
  // Shifts
  <div key="shifts" className="space-y-2">
    <div className="grid grid-cols-6 gap-1.5 text-center text-[10px] font-semibold text-navy-700/60">{days.map((d) => <span key={d}>{d}</span>)}</div>
    {roster.map((row, r) => (
      <div key={r} className="grid grid-cols-6 gap-1.5">
        {row.map((c, i) => <span key={i} className={cn("h-7 rounded-lg animate-reveal", c)} style={{ animationDelay: `${(r * 6 + i) * 35}ms` }} />)}
      </div>
    ))}
    <p className="flex items-center gap-3 text-[10px] text-navy-700/70"><i className="size-2 rounded-full bg-gold-400" />Day <i className="size-2 rounded-full bg-navy-500" />Evening <i className="size-2 rounded-full bg-navy-200" />Open</p>
  </div>,
  // People
  <ul key="people" className="space-y-2">
    {[["Ayesha Khan", "Branch Manager", "Active"], ["Bilal Ahmed", "Cashier", "On leave"], ["Sara Malik", "HR Officer", "Active"], ["Hamza Ali", "Supervisor", "Leave pending"]].map(([n, r, s], i) => (
      <li key={n} className="flex items-center gap-3 rounded-xl bg-navy-700/[0.05] px-3 py-2 animate-reveal" style={{ animationDelay: `${i * 90}ms` }}>
        <span className="grid size-8 place-items-center rounded-full bg-gold-400 text-xs font-bold text-navy-900">{n.split(" ").map((p) => p[0]).join("")}</span>
        <span className="min-w-0 flex-1 leading-tight"><b className="block truncate text-xs">{n}</b><span className="text-[10px] text-navy-700/60">{r}</span></span>
        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", s === "Active" ? "bg-emerald-400/15 text-emerald-300" : "bg-gold-400/25 text-gold-700")}>{s}</span>
      </li>
    ))}
  </ul>,
  // Insights
  <div key="insights" className="space-y-3">
    <div className="grid grid-cols-3 gap-2">
      {[["94%", "Attendance"], ["12", "Late today"], ["PKR 4.2M", "Labour cost"]].map(([v, l], i) => (
        <div key={l} className="rounded-xl bg-navy-700/[0.05] p-2 animate-reveal" style={{ animationDelay: `${i * 100}ms` }}><p className="font-display text-base font-bold text-gradient-gold sm:text-lg">{v}</p><p className="text-[10px] text-navy-700/60">{l}</p></div>
      ))}
    </div>
    <svg viewBox="0 0 300 100" className="h-24 w-full" aria-hidden>
      <defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FBAE44" stopOpacity="0.35" /><stop offset="1" stopColor="#FBAE44" stopOpacity="0" /></linearGradient></defs>
      <path d="M0 78 C30 70 50 40 85 48 S140 80 175 44 S250 20 300 30 V100 H0Z" fill="url(#hg)" />
      <path d="M0 78 C30 70 50 40 85 48 S140 80 175 44 S250 20 300 30" fill="none" stroke="#F59A1F" strokeWidth="3" strokeLinecap="round" pathLength={1} strokeDasharray="1" className="animate-draw" style={{ ["--len" as string]: 1 }} />
      <path d="M0 60 C60 56 120 58 180 54 S260 50 300 52" fill="none" stroke="#4A4391" strokeWidth="1.5" strokeDasharray="4 5" opacity="0.5" />
    </svg>
  </div>,
  // Academy
  <ul key="academy" className="space-y-2.5">
    {[["Fire safety basics", 88], ["Customer service", 64], ["Data privacy 101", 35], ["New hire onboarding", 100]].map(([t, p], i) => (
      <li key={t as string} className="rounded-xl bg-navy-700/[0.05] p-2.5 animate-reveal" style={{ animationDelay: `${i * 90}ms` }}>
        <div className="mb-1.5 flex justify-between text-xs"><b>{t}</b><span className="text-navy-700/60">{p}%</span></div>
        <Bar w={p as number} delay={i * 120} tone={i % 2 ? "navy" : "gold"} />
      </li>
    ))}
  </ul>,
  // Connect
  <ul key="connect" className="space-y-2">
    {[["New attendance policy", "87% read", 87], ["Eid holiday schedule", "100% read", 100], ["Safety drill on Friday", "54% read", 54]].map(([t, m, p], i) => (
      <li key={t as string} className="rounded-xl bg-navy-700/[0.05] p-2.5 animate-reveal" style={{ animationDelay: `${i * 110}ms` }}>
        <div className="flex items-center justify-between text-xs"><b>{t}</b><span className="inline-flex items-center gap-1 text-[10px] text-emerald-300"><Check size={10} />{m}</span></div>
        <div className="mt-1.5"><Bar w={p as number} delay={i * 140} /></div>
      </li>
    ))}
  </ul>,
  // Pulse
  <ul key="pulse" className="space-y-2.5">
    {[["Reduce late arrivals", 72], ["Complete Q4 reviews", 64], ["Launch buddy program", 41]].map(([t, p], i) => (
      <li key={t as string} className="rounded-xl bg-navy-700/[0.05] p-2.5 animate-reveal" style={{ animationDelay: `${i * 100}ms` }}>
        <div className="mb-1.5 flex justify-between text-xs"><b>{t}</b><span className="text-navy-700/60">{p}%</span></div>
        <Bar w={p as number} delay={i * 130} tone="navy" />
      </li>
    ))}
    <li className="flex items-center gap-1 pt-1 text-xs text-navy-700/70">Team sentiment <span className="ml-1 text-gold-500">★★★★</span><span className="text-navy-700/25">★</span></li>
  </ul>,
];

/** Types its text out, then stays. Remounted (via key) for each new line so it needs no reset logic. */
function TypedText({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((v) => Math.min(v + 2, text.length)), 28);
    return () => clearInterval(t);
  }, [text]);
  return (
    <>
      {text.slice(0, n)}
      <span className="ml-0.5 inline-block h-3 w-px animate-pulse bg-navy-700 align-middle" />
    </>
  );
}

export function HeroScreen() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((n) => (n + 1) % landingModules.length), 4200);
    return () => clearInterval(t);
  }, [paused]);

  const m = landingModules[i];
  return (
    <div className="relative mx-auto w-full max-w-[600px]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div aria-hidden className="absolute -inset-2 -z-10 sm:-inset-6 rounded-[3rem] bg-[radial-gradient(circle_at_30%_20%,rgba(251,174,68,0.35),transparent_60%),radial-gradient(circle_at_80%_90%,rgba(74,67,145,0.28),transparent_60%)] blur-2xl" />

      <div className="overflow-hidden rounded-3xl border border-navy-700/15 bg-silk shadow-[0_40px_80px_-30px_rgba(40,36,95,0.55)]" role="img" aria-label="Opsora AI app preview cycling through its modules">
        {/* browser bar */}
        <div className="flex items-center gap-2 bg-navy-800 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-red-400/90" /><span className="size-2.5 rounded-full bg-gold-400" /><span className="size-2.5 rounded-full bg-emerald-400" />
          <span className="ml-3 truncate rounded-full bg-silk/10 px-3 py-0.5 text-[11px] text-silk/70">opsora.ai / {m.key}</span>
        </div>

        <div className="grid sm:grid-cols-[132px_1fr]">
          {/* module tabs: sidebar on sm+, scroll row on mobile */}
          <nav aria-label="Modules" className="flex gap-1 overflow-x-auto border-b border-navy-700/10 bg-navy-700/[0.04] p-2 sm:flex-col sm:border-b-0 sm:border-r [&::-webkit-scrollbar]:hidden">
            {landingModules.map((mod, idx) => (
              <button key={mod.key} onClick={() => setI(idx)} aria-pressed={idx === i} className={cn("flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[11px] font-semibold transition", idx === i ? "bg-navy-700 text-silk shadow-md" : "text-navy-700/70 hover:bg-navy-700/10")}>
                <span className={cn("grid size-6 place-items-center rounded-lg", idx === i ? "bg-gold-400 text-navy-900 animate-tab-glow" : "bg-navy-700/10")}><NavIcon name={mod.icon} size={13} /></span>
                <span className="whitespace-nowrap">{mod.name.replace("Opsora ", "")}</span>
              </button>
            ))}
          </nav>

          {/* module screen */}
          <div className="min-h-[300px] p-4 text-navy-800">
            <div className="mb-3 flex items-center justify-between">
              <div><h3 className="font-display text-sm font-bold">{m.name}</h3><p className="text-[10px] text-navy-700/60">{m.label}</p></div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300"><i className="size-1.5 animate-pulse rounded-full bg-emerald-400" />Live</span>
            </div>
            <div key={i} className="animate-reveal">{views[i]}</div>

            {/* Ora */}
            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-gold-400/40 bg-gold-50 p-2.5">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-gold-400 text-navy-900"><Sparkles size={12} /></span>
              <p className="min-h-[2.4em] text-[11px] leading-snug text-navy-800"><b>{brand.assistant}:</b> <TypedText key={i} text={oraLines[i]} /></p>
            </div>
          </div>
        </div>
      </div>

      {/* floating chips */}
      <div className="glass-strong animate-bob absolute -bottom-5 -left-5 hidden text-white [--color-white:#1b1845] items-center gap-2 rounded-2xl px-3 py-2 lg:flex">
        <span className="grid size-7 place-items-center rounded-lg bg-emerald-400/15 text-emerald-300"><Check size={14} /></span>
        <span className="text-[11px] leading-tight"><b className="block">Clock-in synced</b><span className="text-navy-700/60">ZKTeco · Karachi</span></span>
      </div>
      <div className="glass-strong animate-bob absolute -right-5 -top-5 hidden text-white [--color-white:#1b1845] items-center gap-2 rounded-2xl px-3 py-2 [animation-delay:-3s] lg:flex">
        <span className="grid size-7 place-items-center rounded-lg bg-gold-400/25 text-gold-700"><Sparkles size={14} /></span>
        <span className="text-[11px] leading-tight"><b className="block">3 shifts filled</b><span className="text-navy-700/60">by Ora in 2 sec</span></span>
      </div>
    </div>
  );
}
