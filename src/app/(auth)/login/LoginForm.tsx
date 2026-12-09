
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/primitives";

const demo = [
  "owner@demo.pk",
  "manager@demo.pk",
  "employee@demo.pk",
];

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required")
    .email("Enter a valid email address")
    .max(254, "Email address is too long"),
  password: z
    .string()
    .min(1, "Password is required")
    .max(128, "Password cannot exceed 128 characters"),
});

type FormErrors = {
  email?: string;
  password?: string;
};

export function LoginForm() {
  const router = useRouter();

  const [email, setEmail] = useState("manager@demo.pk");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const field =
    "glass-inset mt-1.5 w-full rounded-2xl px-4 py-3 text-sm outline-none transition placeholder:text-white/30 focus:border-gold-400/70 focus:shadow-[0_0_0_4px_rgba(251,174,68,0.15)]";

  function updateEmail(value: string) {
    setEmail(value);
    setErrors((previous) => ({
      ...previous,
      email: undefined,
    }));
    setError("");
  }

  function updatePassword(value: string) {
    setPassword(value);
    setErrors((previous) => ({
      ...previous,
      password: undefined,
    }));
    setError("");
  }

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setErrors({});

    const validation = loginSchema.safeParse({
      email,
      password,
    });

    if (!validation.success) {
      const fieldErrors = validation.error.flatten().fieldErrors;

      setErrors({
        email: fieldErrors.email?.[0],
        password: fieldErrors.password?.[0],
      });

      return;
    }

    setBusy(true);

    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          email: validation.data.email.toLowerCase(),
          password: validation.data.password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Sign in failed");
      }

      const next = new URLSearchParams(
        window.location.search,
      ).get("next");

      router.push(
        next?.startsWith("/") && !next.startsWith("//")
          ? next
          : "/dashboard",
      );

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="mt-8 space-y-4">
      <label className="block text-xs font-medium text-white/60">
        Email address

        <input
          className={field}
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => updateEmail(e.target.value)}
          maxLength={254}
          required
          aria-invalid={!!errors.email}
        />

        {errors.email && (
          <span role="alert" className="mt-1.5 block text-xs text-red-300">
            {errors.email}
          </span>
        )}
      </label>

      <label className="block text-xs font-medium text-white/60">
        Password

        <div className="relative mt-1.5">
          <input
            className={`${field.replace("mt-1.5 ", "")} pr-12`}
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => updatePassword(e.target.value)}
            maxLength={128}
            required
            aria-invalid={!!errors.password}
          />

          <button
            type="button"
            onClick={() => setShowPassword((previous) => !previous)}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white/45 transition hover:text-gold-300"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        {errors.password && (
          <span role="alert" className="mt-1.5 block text-xs text-red-300">
            {errors.password}
          </span>
        )}
      </label>

      <div className="flex justify-end">
        <Link
          href="/forgot-password"
          className="text-xs font-medium text-gold-300 transition hover:text-gold-200 hover:underline"
        >
          Forgot password?
        </Link>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      <Button
        variant="gold"
        className="w-full py-3"
        disabled={busy}
      >
        {busy ? "Signing in..." : "Sign in"}
        <ArrowRight size={16} />
      </Button>

      <div className="border-t border-white/10 pt-4">
        <p className="mb-2 text-xs text-white/45">
          Demo accounts (after running the seed) · password Opsora@123
        </p>

        <div className="flex flex-wrap gap-2">
          {demo.map((d) => (
            <button
              type="button"
              key={d}
              disabled={busy}
              onClick={() => updateEmail(d)}
              className={`rounded-full px-3 py-1 text-xs transition ${email === d
                ? "bg-gold-400 font-semibold text-navy-900"
                : "glass-inset text-white/70 hover:text-white"
                }`}
            >
              {d.split("@")[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-white/10 pt-4 text-center">
        <p className="text-sm text-white/55">
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className="font-semibold text-gold-300 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </form>
  );
}


// "use client";

// import { useState } from "react";
// import { useRouter } from "next/navigation";
// import { ArrowRight } from "lucide-react";
// import { Button } from "@/components/ui/primitives";

// const demo = ["owner@demo.pk", "manager@demo.pk", "employee@demo.pk"];

// export function LoginForm() {
//   const router = useRouter();
//   const [email, setEmail] = useState("manager@demo.pk");
//   const [password, setPassword] = useState("");
//   const [error, setError] = useState("");
//   const [busy, setBusy] = useState(false);

//   const submit = async (e: React.FormEvent) => {
//     e.preventDefault();
//     setBusy(true);
//     setError("");
//     try {
//       const r = await fetch("/api/v1/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
//       if (!r.ok) throw new Error((await r.json()).error ?? "Sign in failed");
//       const next = new URLSearchParams(window.location.search).get("next");
//       router.push(next?.startsWith("/") ? next : "/dashboard");
//       router.refresh();
//     } catch (err) {
//       setError(err instanceof Error ? err.message : "Sign in failed");
//     } finally {
//       setBusy(false);
//     }
//   };

//   const field = "glass-inset mt-1.5 w-full rounded-2xl px-4 py-3 text-sm outline-none transition placeholder:text-white/30 focus:border-gold-400/70 focus:shadow-[0_0_0_4px_rgba(251,174,68,0.15)]";
//   return (
//     <form onSubmit={submit} className="mt-8 space-y-4">
//       <label className="block text-xs font-medium text-white/60">
//         Email
//         <input className={field} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
//       </label>
//       <label className="block text-xs font-medium text-white/60">
//         Password
//         <input className={field} type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
//       </label>
//       {error && <p className="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-300">{error}</p>}
//       <Button variant="gold" className="w-full py-3" disabled={busy}>
//         {busy ? "Signing in…" : "Sign in"} <ArrowRight size={16} />
//       </Button>
//       <div className="border-t border-white/10 pt-4">
//         <p className="mb-2 text-xs text-white/45">Demo accounts (after running the seed) · password Opsora@123</p>
//         <div className="flex flex-wrap gap-2">
//           {demo.map((d) => (
//             <button type="button" key={d} onClick={() => setEmail(d)} className={`rounded-full px-3 py-1 text-xs transition ${email === d ? "bg-gold-400 font-semibold text-navy-900" : "glass-inset text-white/70 hover:text-white"}`}>
//               {d.split("@")[0]}
//             </button>
//           ))}
//         </div>
//       </div>
//       <div className="border-t border-white/10 pt-4 text-center">
//         <p className="text-sm text-white/55">
//           Don't have an account?{" "}
//           <a
//             href="/register"
//             className="font-semibold text-gold-300 hover:underline"
//           >
//             Create an account
//           </a>
//         </p>
//       </div>
//     </form>
//   );
// }
