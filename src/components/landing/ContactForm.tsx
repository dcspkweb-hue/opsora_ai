"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";

const sizes = ["1-10", "11-50", "51-200", "201-1000", "1000+"];
const interests = ["Starter plan", "Growth plan", "Enterprise plan", "Biometric attendance setup", "Just exploring"];
const field = "mt-1.5 w-full rounded-2xl border border-navy-700/15 bg-silk px-4 py-3 text-sm text-navy-800 outline-none transition placeholder:text-navy-700/40 focus:border-gold-500 focus:shadow-[0_0_0_4px_rgba(251,174,68,0.2)]";

/** Subscription enquiry form. Posts to /api/v1/leads; our team replies by email or phone. */
export function ContactForm() {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setState("sending");
    const body = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      const r = await fetch("/api/v1/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not send your message. Please try again.");
        setState("idle");
        return;
      }
      setState("done");
    } catch {
      setError("Network error. Please check your connection and try again.");
      setState("idle");
    }
  }

  if (state === "done") {
    return (
      <div role="status" className="grid min-h-[360px] place-items-center rounded-3xl bg-silk p-8 text-center shadow-[0_30px_60px_-30px_rgba(40,36,95,0.4)]">
        <div>
          <CheckCircle2 className="mx-auto text-emerald-300" size={44} />
          <h3 className="mt-4 text-2xl font-bold text-navy-800">Thank you! We got your message.</h3>
          <p className="mx-auto mt-2 max-w-sm text-sm text-navy-700/70">Our team will contact you shortly by email or phone to talk about your subscription.</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-3xl bg-silk p-6 text-navy-800 shadow-[0_30px_60px_-30px_rgba(40,36,95,0.4)] sm:p-8" noValidate={false}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-navy-700/80">Full name *<input name="name" required minLength={2} maxLength={100} autoComplete="name" className={field} placeholder="Your name" /></label>
        <label className="text-xs font-semibold text-navy-700/80">Work email *<input name="email" type="email" required maxLength={160} autoComplete="email" className={field} placeholder="you@company.com" /></label>
        <label className="text-xs font-semibold text-navy-700/80">Phone / WhatsApp<input name="phone" type="tel" maxLength={30} autoComplete="tel" className={field} placeholder="03xx xxxxxxx" /></label>
        <label className="text-xs font-semibold text-navy-700/80">Company *<input name="company" required minLength={2} maxLength={160} autoComplete="organization" className={field} placeholder="Company name" /></label>
        <label className="text-xs font-semibold text-navy-700/80">Team size
          <select name="teamSize" defaultValue="" className={field}><option value="">Select…</option>{sizes.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        <label className="text-xs font-semibold text-navy-700/80">I am interested in
          <select name="interest" defaultValue="" className={field}><option value="">Select…</option>{interests.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
      </div>
      <label className="mt-4 block text-xs font-semibold text-navy-700/80">Message
        <textarea name="message" rows={4} maxLength={2000} className={field} placeholder="Tell us about your team, branches and what you want to improve." />
      </label>
      {/* Honeypot: hidden from people, bots fill it in. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>

      {error && <p role="alert" className="mt-4 rounded-xl bg-red-400/10 px-4 py-2.5 text-sm font-medium text-red-300">{error}</p>}
      <button disabled={state === "sending"} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-6 py-3.5 font-semibold text-navy-900 shadow-[0_12px_32px_-10px_rgba(251,174,68,0.8)] transition hover:bg-gold-300 disabled:opacity-60 sm:w-auto">
        {state === "sending" ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />} Contact us
      </button>
      <p className="mt-3 text-xs text-navy-700/55">By sending this form you agree to our <a href="/privacy" className="font-semibold underline">Privacy Policy</a>. We only use your details to reply to you.</p>
    </form>
  );
}
