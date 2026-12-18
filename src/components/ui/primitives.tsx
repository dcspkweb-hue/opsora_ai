"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "gold" | "glass" | "ghost";
const variants: Record<Variant, string> = {
  gold: "bg-gold-400 text-navy-900 shadow-[0_8px_24px_-8px_rgba(251,174,68,0.7)] hover:-translate-y-px hover:bg-gold-300 hover:shadow-[0_14px_28px_-8px_rgba(251,174,68,0.9)]",
  glass: "glass-strong text-white hover:border-gold-500/70 hover:bg-gold-50",
  ghost: "text-white/80 hover:text-white hover:bg-white/10",
};

export function Button({ variant = "glass", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={cn("inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition active:scale-[0.97] disabled:opacity-50", variants[variant], className)}
      {...props}
    />
  );
}

const tones = {
  gold: "bg-gold-400/15 text-gold-700 ring-gold-400/30",
  green: "bg-emerald-400/15 text-emerald-300 ring-emerald-400/30",
  red: "bg-red-400/15 text-red-300 ring-red-400/30",
  navy: "bg-white/10 text-white/90 ring-white/15",
};
export function Badge({ tone = "navy", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1", tones[tone])}>{children}</span>;
}

/** Pill tabs (the "All · 1D · 1W · 1M · 1Y" control from the reference). */
export function Segmented<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="glass-inset inline-flex rounded-full p-1">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={cn("rounded-full px-3.5 py-1 text-xs font-semibold transition", value === o ? "bg-navy-700 text-silk shadow-[0_6px_14px_-6px_rgba(40,36,95,0.7)]" : "text-white/70 hover:bg-white/10 hover:text-white")}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** Number that counts up when it appears. */
export function CountUp({ value, decimals = 0, duration = 1200, prefix = "", suffix = "" }: { value: number; decimals?: number; duration?: number; prefix?: string; suffix?: string }) {
  const [n, setN] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    let raf = 0;
    const tick = (t: number) => {
      start.current ??= t;
      const p = Math.min(1, (t - start.current) / duration);
      setN(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <span className="tabular-nums">
      {prefix}
      {n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

export function Delta({ value, invert = false }: { value: number; invert?: boolean }) {
  const good = invert ? value < 0 : value > 0;
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", good ? "bg-emerald-400/15 text-emerald-300" : "bg-red-400/15 text-red-300")}>
      {value > 0 ? "▲" : "▼"} {Math.abs(value)}%
    </span>
  );
}
