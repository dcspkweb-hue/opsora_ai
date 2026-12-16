"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { INDUSTRIES } from "@/modules/leads/industries";
import { cn } from "@/lib/utils";

type Errors = Partial<Record<string, string[]>>;

const field =
  "mt-1.5 w-full rounded-xl border border-navy-900/15 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-navy-900/35 outline-none transition focus:border-gold-500 focus:ring-4 focus:ring-gold-400/25";

function Label({ children, htmlFor, required }: { children: ReactNode; htmlFor: string; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-medium text-navy-800">
      {children}
      {required && <span className="ml-0.5 text-gold-600">*</span>}
    </label>
  );
}

function FieldError({ errors, name }: { errors: Errors; name: string }) {
  const message = errors[name]?.[0];
  return message ? (
    <p id={`${name}-error`} className="mt-1 text-xs font-medium text-red-600">
      {message}
    </p>
  ) : null;
}

/** "Get Opsora for your company" — posts to /api/v1/leads. */
export function ContactForm() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState("");
  // Signed token from the server: proves a real page load and starts the anti-bot fill timer.
  const tokenRef = useRef<string | null>(null);

  const loadToken = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/leads", { cache: "no-store" });
      const body = (await res.json()) as { token?: string };
      tokenRef.current = body.token ?? null;
    } catch {
      tokenRef.current = null;
    }
  }, []);

  useEffect(() => {
    void loadToken();
  }, [loadToken]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    setErrors({});
    setMessage("");

    if (!tokenRef.current) await loadToken();
    const data = { ...Object.fromEntries(new FormData(e.currentTarget).entries()), formToken: tokenRef.current ?? undefined };
    try {
      const res = await fetch("/api/v1/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; details?: Errors };
      if (res.ok) {
        setStatus("sent");
        return;
      }
      if (res.status === 400 && !body.details) {
        // Expired or missing token: fetch a fresh one so the next try works.
        await loadToken();
      }
      setErrors(body.details ?? {});
      setMessage(body.error ?? "Something went wrong. Please try again.");
      setStatus("error");
    } catch {
      setMessage("Could not reach the server. Check your connection and try again.");
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-10 text-center" role="status">
        <span className="grid size-14 place-items-center rounded-full bg-gold-100 text-gold-700">
          <CheckCircle2 className="size-7" />
        </span>
        <h3 className="text-xl font-bold text-navy-800">Thank you, we got it!</h3>
        <p className="max-w-sm text-sm text-navy-900/65">
          Our team will contact you within one working day to understand your branches and set up your workspace.
        </p>
      </div>
    );
  }

  const invalid = (name: string) => (errors[name] ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {});

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <div>
        <Label htmlFor="lead-name" required>Your name</Label>
        <input id="lead-name" name="name" required maxLength={80} autoComplete="name" className={field} placeholder="Ayesha Khan" {...invalid("name")} />
        <FieldError errors={errors} name="name" />
      </div>
      <div>
        <Label htmlFor="lead-email" required>Work email</Label>
        <input id="lead-email" name="email" type="email" required maxLength={160} autoComplete="email" className={field} placeholder="you@company.pk" {...invalid("email")} />
        <FieldError errors={errors} name="email" />
      </div>
      <div>
        <Label htmlFor="lead-phone">Phone / WhatsApp</Label>
        <input id="lead-phone" name="phone" type="tel" maxLength={20} autoComplete="tel" className={field} placeholder="03XX XXXXXXX" {...invalid("phone")} />
        <FieldError errors={errors} name="phone" />
      </div>
      <div>
        <Label htmlFor="lead-company" required>Company name</Label>
        <input id="lead-company" name="companyName" required maxLength={120} autoComplete="organization" className={field} {...invalid("companyName")} />
        <FieldError errors={errors} name="companyName" />
      </div>
      <div>
        <Label htmlFor="lead-industry">Industry</Label>
        <select id="lead-industry" name="industry" defaultValue="" className={field}>
          <option value="" disabled>
            Select…
          </option>
          {INDUSTRIES.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="lead-city">City</Label>
        <input id="lead-city" name="city" maxLength={80} autoComplete="address-level2" className={field} placeholder="Lahore" />
      </div>
      <div>
        <Label htmlFor="lead-locations" required>Number of locations / branches</Label>
        <input id="lead-locations" name="locations" type="number" inputMode="numeric" min={1} max={1000} required defaultValue={1} className={field} {...invalid("locations")} />
        <FieldError errors={errors} name="locations" />
      </div>
      <div>
        <Label htmlFor="lead-employees" required>Number of users / employees</Label>
        <input id="lead-employees" name="employees" type="number" inputMode="numeric" min={1} max={100000} required placeholder="e.g. 45" className={field} {...invalid("employees")} />
        <FieldError errors={errors} name="employees" />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="lead-message">Anything we should know?</Label>
        <textarea id="lead-message" name="message" rows={3} maxLength={1000} className={cn(field, "resize-y")} placeholder="Attendance machines you use, go-live date, questions…" {...invalid("message")} />
        <FieldError errors={errors} name="message" />
      </div>

      {/* Honeypot: hidden from people and assistive tech; bots tend to fill it. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="lead-website">Website</label>
        <input id="lead-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-navy-900/50">We only use these details to contact you about Opsora.</p>
        <button
          type="submit"
          disabled={status === "sending"}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-navy-800 px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-12px_rgba(40,36,95,0.8)] transition hover:bg-navy-700 active:scale-[0.97] disabled:opacity-60"
        >
          {status === "sending" ? <Loader2 className="size-4 animate-spin" /> : null}
          {status === "sending" ? "Sending…" : "Request a call back"}
          {status !== "sending" && <ArrowRight className="size-4" />}
        </button>
      </div>
      {status === "error" && message && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">
          {message}
        </p>
      )}
    </form>
  );
}
