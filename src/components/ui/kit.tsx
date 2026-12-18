"use client";

import { createContext, useCallback, useContext, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertTriangle, X } from "lucide-react";
import ReactModal from "react-modal";
import { ToastContainer, toast as toastify } from "react-toastify";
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
export function Avatar({ name, size = 32, src }: { name: string; size?: number; src?: string | null }) {
  if (src) {
    // Cloudinary already serves a 256px square; next/image would need remote-host config.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} aria-hidden />;
  }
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

/* ---------- Modal (react-modal: focus trap, Esc, scroll lock) ---------- */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <ReactModal
      isOpen={open}
      onRequestClose={onClose}
      contentLabel={title}
      // aria-modal on the dialog already tells assistive tech the page behind is inert.
      ariaHideApp={false}
      closeTimeoutMS={180}
      bodyOpenClassName="opsora-modal-open"
      overlayClassName="opsora-modal-overlay"
      className={cn("opsora-modal glass max-h-[90dvh] w-full overflow-y-auto rounded-[var(--radius-glass)] !bg-silk/95 p-6 outline-none", wide ? "max-w-2xl" : "max-w-lg")}
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white">
          <X size={18} />
        </button>
      </div>
      {children}
    </ReactModal>
  );
}

/* ---------- Confirm dialog (replaces window.confirm) ---------- */
export type ConfirmOptions = { title?: string; message: ReactNode; confirmLabel?: string; cancelLabel?: string; danger?: boolean };
type ConfirmState = ConfirmOptions & { resolve: (ok: boolean) => void };
const ConfirmCtx = createContext<(options: ConfirmOptions | string) => Promise<boolean>>(async () => false);

function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConfirmState | null>(null);
  const ask = useCallback(
    (options: ConfirmOptions | string) =>
      new Promise<boolean>((resolve) => {
        const opts = typeof options === "string" ? { message: options } : options;
        setState({ danger: true, ...opts, resolve });
      }),
    [],
  );
  const settle = (ok: boolean) => {
    state?.resolve(ok);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      <ReactModal
        isOpen={state !== null}
        onRequestClose={() => settle(false)}
        contentLabel={state?.title ?? "Please confirm"}
        ariaHideApp={false}
        closeTimeoutMS={180}
        bodyOpenClassName="opsora-modal-open"
        overlayClassName="opsora-modal-overlay"
        className="opsora-modal glass w-full max-w-md rounded-[var(--radius-glass)] !bg-silk/95 p-6 outline-none"
      >
        {state && (
          <>
            <div className="flex items-start gap-3">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl", state.danger ? "bg-red-400/15 text-red-300" : "bg-gold-400/20 text-gold-700")}>
                <AlertTriangle size={18} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold">{state.title ?? "Please confirm"}</h2>
                <div className="mt-1 text-sm text-white/75">{state.message}</div>
              </div>
            </div>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => settle(false)} className="rounded-full border border-navy-700/20 bg-silk px-5 py-2 text-sm font-semibold text-white/85 transition hover:border-navy-700/40">
                {state.cancelLabel ?? "Cancel"}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => settle(true)}
                className={cn("rounded-full px-5 py-2 text-sm font-bold transition", state.danger ? "bg-red-400 text-silk hover:bg-red-300" : "bg-navy-700 text-silk hover:bg-navy-600")}
              >
                {state.confirmLabel ?? "Confirm"}
              </button>
            </div>
          </>
        )}
      </ReactModal>
    </ConfirmCtx.Provider>
  );
}
/** `if (!(await confirm("Delete this?"))) return;` — a branded dialog instead of the browser popup. */
export const useConfirm = () => useContext(ConfirmCtx);

/* ---------- Toasts (react-toastify) ---------- */
export type ToastType = "success" | "error" | "info" | "warning";
const errorWords = /\b(could not|couldn't|cannot|can't|unable|failed|fail|error|wrong|invalid|not allowed|denied|forbidden|try again)\b/i;
const warnWords = /^(please|select|enter|choose)\b|\b(must|required|not available)\b/i;
const successWords = /\b(success|successfully|saved|created|updated|added|published|approved|recorded|downloaded|completed|assigned|archived|closed|submitted|clocked|marked|sent|removed|deleted|uploaded)\b/i;
/** Callers mostly pass plain text; the wording picks the colour unless a type is given. */
function guessType(text: string): ToastType {
  if (errorWords.test(text)) return "error";
  if (warnWords.test(text)) return "warning";
  if (successWords.test(text)) return "success";
  return "info";
}
const ToastCtx = createContext<(text: string, type?: ToastType) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const push = useCallback((text: string, type?: ToastType) => {
    toastify(text, { type: type ?? guessType(text) });
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      <ConfirmProvider>{children}</ConfirmProvider>
      <ToastContainer
        position="top-right"
        autoClose={3600}
        newestOnTop
        closeOnClick
        pauseOnFocusLoss={false}
        limit={4}
        theme="light"
        toastClassName="opsora-toast"
      />
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------- Empty state ---------- */
export function Empty({ text }: { text: string }) {
  return <div className="glass-inset rounded-2xl p-8 text-center text-sm text-white/65">{text}</div>;
}
