"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CalendarDays, Check, Fingerprint, LayoutDashboard, Sparkles, Wifi } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Animated hero showcase: a mock app window that cycles through four product
 * screens. Each screen remounts when it becomes active (keyed), so its entrance
 * animations replay. Auto-rotation pauses on hover/focus and is off for users
 * who prefer reduced motion; the tabs always work.
 */

const SLIDE_MS = 5200;

const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

/* ------------------------------------------------------------ screens */

function DashboardScreen() {
  const bars = [62, 74, 58, 81, 77, 88, 92];
  const days = ["M", "T", "W", "T", "F", "S", "S"];
  const stats = [
    { k: "On shift", v: "128" },
    { k: "Attendance", v: "94%" },
    { k: "Late today", v: "3" },
  ];
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="grid grid-cols-3 gap-2.5">
        {stats.map((s, i) => (
          <div key={s.k} className="glass-inset animate-reveal rounded-2xl p-3" style={delay(i * 90)}>
            <p className="text-[11px] text-white/50">{s.k}</p>
            <p className="mt-1 font-display text-xl font-bold">{s.v}</p>
          </div>
        ))}
      </div>
      <div className="glass-inset flex flex-1 flex-col rounded-2xl p-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-white/70">Attendance this week</p>
          <p className="text-[11px] text-white/40">all branches</p>
        </div>
        <div className="mt-3 flex flex-1 items-end gap-2">
          {bars.map((h, i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <div
                className={cn("w-full origin-bottom animate-grow rounded-t-md", i === bars.length - 1 ? "bg-gold-400" : "bg-white/25")}
                style={{ height: `${h}%`, ...delay(250 + i * 70) }}
              />
              <span className="text-[10px] text-white/40">{days[i]}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="glass-inset animate-reveal flex items-center gap-2.5 rounded-2xl p-3" style={delay(900)}>
        <Sparkles className="size-4 shrink-0 text-gold-300" />
        <p className="text-xs text-white/75">Saturday is your best day this week, up 6% on last week.</p>
      </div>
    </div>
  );
}

function AttendanceScreen() {
  const feed = [
    { who: "Ayesha Khan", what: "Clock-in", time: "08:57", tone: "text-success" },
    { who: "Bilal Ahmed", what: "Clock-in", time: "09:02", tone: "text-success" },
    { who: "Sana Raza", what: "Late 11 min", time: "09:11", tone: "text-gold-300" },
    { who: "Usman Ali", what: "Clock-out", time: "09:14", tone: "text-white/60" },
  ];
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="glass-inset animate-reveal flex items-center gap-3 rounded-2xl p-3">
        <div className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-gold-400/15">
          <Fingerprint className="size-7 text-gold-300" />
          <span className="absolute inset-x-1.5 h-0.5 animate-scan rounded-full bg-gold-300 shadow-[0_0_10px_2px_rgba(251,174,68,0.6)]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Head Office</p>
          <p className="text-[11px] text-white/50">Attendance machine</p>
        </div>
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-success">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-success" />
          </span>
          Online
        </span>
      </div>
      <div className="glass-inset flex-1 rounded-2xl p-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-white/70">Live punches</p>
          <Wifi className="size-3.5 text-white/40" />
        </div>
        <ul className="mt-2 space-y-1.5">
          {feed.map((f, i) => (
            <li key={f.who} className="flex animate-reveal items-center justify-between rounded-xl bg-white/[0.04] px-2.5 py-2 text-xs" style={delay(350 + i * 420)}>
              <span className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-[10px] text-white/40">{f.time}</span>
                <span className="truncate font-medium">{f.who}</span>
              </span>
              <span className={cn("shrink-0", f.tone)}>{f.what}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ScheduleScreen() {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  // null = uncovered slot that Ora fills during the animation
  const rows: { name: string; shifts: (string | null)[] }[] = [
    { name: "Ayesha", shifts: ["9–5", "9–5", "", "9–5", "9–5"] },
    { name: "Bilal", shifts: ["", "2–10", "2–10", null, "2–10"] },
    { name: "Sana", shifts: ["9–5", "", "9–5", "9–5", ""] },
    { name: "Usman", shifts: ["2–10", "2–10", null, "", "2–10"] },
    { name: "Hira", shifts: ["9–5", "", "9–5", "2–10", "9–5"] },
  ];
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="glass-inset flex-1 rounded-2xl p-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-white/70">Gulberg branch · next week</p>
          <p className="text-[11px] text-white/40">5 staff</p>
        </div>
        <div className="mt-3 grid grid-cols-[3.5rem_repeat(5,1fr)] gap-1.5 text-[10px]">
          <span />
          {days.map((d) => (
            <span key={d} className="text-center text-white/40">
              {d}
            </span>
          ))}
          {rows.map((r, ri) => (
            <Row key={r.name} name={r.name} shifts={r.shifts} index={ri} />
          ))}
        </div>
      </div>
      <div className="glass-inset animate-reveal flex items-center gap-2.5 rounded-2xl border border-gold-400/25 p-3" style={delay(2300)}>
        <Sparkles className="size-4 shrink-0 text-gold-300" />
        <p className="flex-1 text-xs text-white/80">Ora filled 2 uncovered shifts with available staff.</p>
        <Check className="size-4 text-success" />
      </div>
    </div>
  );
}

function Row({ name, shifts, index }: { name: string; shifts: (string | null)[]; index: number }) {
  return (
    <>
      <span className="flex items-center truncate text-[11px] text-white/70">{name}</span>
      {shifts.map((s, i) => {
        const key = `${name}-${i}`;
        if (s === null) {
          return (
            <span key={key} className="relative h-7 rounded-md border border-dashed border-gold-400/50">
              <span className="absolute inset-0 grid animate-pop place-items-center rounded-md bg-gold-400 font-semibold text-navy-900" style={delay(1500 + index * 250)}>
                9–5
              </span>
            </span>
          );
        }
        return (
          <span
            key={key}
            className={cn("grid h-7 animate-reveal place-items-center rounded-md", s ? "bg-white/15 text-white/80" : "bg-white/[0.03]")}
            style={delay(100 + index * 90 + i * 40)}
          >
            {s}
          </span>
        );
      })}
    </>
  );
}

function OraScreen() {
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="glass-inset flex flex-1 flex-col gap-2.5 rounded-2xl p-3 text-xs">
        <p className="flex items-center gap-1.5 font-semibold text-gold-300">
          <Sparkles className="size-3.5" /> Ora
        </p>
        <div className="ml-auto max-w-[80%] animate-reveal rounded-2xl rounded-br-md bg-gold-400 px-3 py-2 font-medium text-navy-900">
          Who was late at Gulberg this week?
        </div>
        <div className="relative">
          {/* typing dots, then the answer covers them */}
          <div className="flex w-fit gap-1 rounded-2xl rounded-bl-md bg-white/10 px-3 py-2.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-1.5 animate-typing rounded-full bg-white" style={delay(i * 150)} />
            ))}
          </div>
          <div className="absolute inset-x-0 top-0 max-w-[88%] animate-reveal rounded-2xl rounded-bl-md bg-navy-800 px-3 py-2 text-white/85" style={delay(1300)}>
            3 people, 5 late arrivals in total:
            <ul className="mt-1.5 space-y-1 text-white/70">
              <li>• Sana Raza: 3 times, 11 min on average</li>
              <li>• Bilal Ahmed: once, 7 min</li>
              <li>• Usman Ali: once, 5 min</li>
            </ul>
          </div>
        </div>
      </div>
      <div className="glass-inset animate-reveal rounded-2xl border border-gold-400/25 p-3" style={delay(2400)}>
        <p className="text-xs text-white/80">Send Sana a reminder about her 9:00 start?</p>
        <div className="mt-2 flex gap-2">
          <span className="rounded-full bg-gold-400 px-3 py-1 text-[11px] font-semibold text-navy-900">Confirm</span>
          <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] text-white/70">Not now</span>
        </div>
      </div>
    </div>
  );
}

const slides: { id: string; label: string; icon: typeof Sparkles; screen: () => ReactNode }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, screen: DashboardScreen },
  { id: "attendance", label: "Attendance", icon: Fingerprint, screen: AttendanceScreen },
  { id: "schedule", label: "Scheduling", icon: CalendarDays, screen: ScheduleScreen },
  { id: "ora", label: "Ora AI", icon: Sparkles, screen: OraScreen },
];

/* ------------------------------------------------------------ showcase */

export function HeroShowcase() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const autoplay = !paused && !reducedMotion;

  useEffect(() => {
    if (!autoplay) return;
    const t = window.setTimeout(() => setActive((a) => (a + 1) % slides.length), SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [active, autoplay]);

  const Screen = slides[active].screen;

  return (
    <div
      className="relative animate-reveal [animation-delay:250ms]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="absolute -inset-6 -z-10 animate-float rounded-[2.5rem] bg-gold-400/10 blur-3xl" />
      <div className="glass rounded-[1.75rem] p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <div className="flex gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
          </div>
          <span className="rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-[11px] font-medium text-success">● Live</span>
        </div>

        <div className="mt-4 h-[20.5rem] sm:h-[21.5rem]" aria-hidden>
          <Screen key={slides[active].id} />
        </div>

        <div role="tablist" aria-label="Product preview" className="mt-3 grid grid-cols-4 gap-1.5">
          {slides.map((s, i) => {
            const on = i === active;
            const I = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActive(i)}
                className={cn(
                  "relative flex items-center justify-center gap-1.5 overflow-hidden rounded-xl px-2 py-2 text-[11px] font-medium transition",
                  on ? "bg-white/10 text-white" : "text-white/50 hover:bg-white/5 hover:text-white/80",
                )}
              >
                <I className={cn("size-3.5", on && "text-gold-300")} />
                <span className="hidden sm:inline">{s.label}</span>
                {on && (
                  <span
                    key={`${s.id}-${autoplay}`}
                    className={cn("absolute inset-x-0 bottom-0 h-0.5 origin-left bg-gold-400", autoplay && "animate-progress")}
                    style={autoplay ? { animationDuration: `${SLIDE_MS}ms` } : undefined}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
