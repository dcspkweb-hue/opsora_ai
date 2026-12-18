"use client";

import { createContext, useCallback, useContext, useEffect, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ---------- Tabs (pill style, like the reference) ---------- */
export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: readonly { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn("glass-inset inline-flex max-w-full gap-1 overflow-x-auto rounded-full p-1 no-scrollbar", className)}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn("shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition", value === t.id ? "bg-navy-700 text-silk shadow-[0_6px_14px_-6px_rgba(40,36,95,0.7)]" : "text-white/70 hover:bg-white/10 hover:text-white")}
        >
          {t.label}
          {t.count != null && <span className={cn("ml-1.5 rounded-full px-1.5 text-[11px]", value === t.id ? "bg-gold-400 text-navy-900" : "bg-white/10")}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Avatar with initials ---------- */
const avatarTones = ["from-gold-300 to-gold-500 text-navy-900", "from-navy-400 to-navy-600 text-silk", "from-emerald-300 to-emerald-500 text-navy-900", "from-rose-300 to-rose-500 text-navy-900"];
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  const tone = avatarTones[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % avatarTones.length];
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full bg-gradient-to-br font-semibold", tone)} style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden>
      {initials}
    </span>
  );
}

/* ---------- Progress ---------- */
export function Progress({ value, tone = "gold", className }: { value: number; tone?: "gold" | "navy" | "white"; className?: string }) {
  const fill = { gold: "bg-gold-400", navy: "bg-navy-300", white: "bg-white/70" }[tone];
  return (
    <div className={cn("glass-inset h-2 w-full overflow-hidden rounded-full", className)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-[width] duration-700", fill)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/* ---------- Stat tile ---------- */
export function Stat({ label, value, hint, tone = "neutral", delay = 0 }: { label: string; value: ReactNode; hint?: string; tone?: "neutral" | "good" | "bad" | "gold"; delay?: number }) {
  const hintCls = { neutral: "text-white/65", good: "text-emerald-300", bad: "text-red-300", gold: "text-gold-700" }[tone];
  return (
    <div className="glass rounded-3xl p-4 animate-reveal" style={{ animationDelay: `${delay}ms` }}>
      <div className="text-xs text-white/70">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold">{value}</div>
      {hint && <div className={cn("mt-0.5 text-xs", hintCls)}>{hint}</div>}
    </div>
  );
}

/* ---------- Stars ---------- */
export function Stars({ value, onChange, size = 16 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button type="button" key={n} onClick={() => onChange(n)} aria-label={`${n} stars`} className={n <= value ? "text-gold-600" : "text-white/60"} style={{ fontSize: size + 6 }}>
            ★
          </button>
        ) : (
          <span key={n} className={n <= value ? "text-gold-600" : "text-white/60"} style={{ fontSize: size }}>
            ★
          </span>
        ),
      )}
    </span>
  );
}

/* ---------- Form fields ---------- */
const fieldCls = "border border-navy-700/25 bg-silk shadow-[inset_0_1px_2px_rgba(40,36,95,0.06)] w-full rounded-2xl px-4 py-2.5 text-sm text-white outline-none transition placeholder:text-white/60 focus:border-gold-500 focus:shadow-[0_0_0_4px_rgba(251,174,68,0.15)]";
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-white/70">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-white/60">{hint}</span>}
    </label>
  );
}
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cn(fieldCls, className)} {...p} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea className={cn(fieldCls, "min-h-24 resize-y", className)} {...p} />;
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className={cn(fieldCls, "appearance-none bg-silk/80 pr-9", className)} {...p}>
    {children}
  </select>
);

/* ---------- Modal (glass dialog) ---------- */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-navy-950/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal aria-label={title} className={cn("glass max-h-[90dvh] w-full overflow-y-auto rounded-[var(--radius-glass)] !bg-silk/95 p-6 animate-reveal", wide ? "max-w-2xl" : "max-w-lg")} onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- Toasts ---------- */
type Toast = { id: number; text: string };
const ToastCtx = createContext<(text: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-[80] flex -translate-x-1/2 flex-col items-center gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="rounded-full bg-navy-800 px-5 py-2.5 text-sm text-silk shadow-lg animate-reveal">
            <span className="mr-2 inline-block size-2 rounded-full bg-gold-400 align-middle" />
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------- Empty state ---------- */
export function Empty({ text }: { text: string }) {
  return <div className="glass-inset rounded-2xl p-8 text-center text-sm text-white/65">{text}</div>;
}
