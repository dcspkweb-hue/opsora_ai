import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { Logo } from "@/components/brand/Logo";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] shadow-[0_40px_90px_-30px_rgba(40,36,95,0.6)] lg:grid-cols-[1.1fr_1fr]">
        <section className="relative hidden flex-col justify-between gap-10 overflow-hidden rounded-l-[2rem] bg-[linear-gradient(160deg,#2d2968,#13112f)] p-10 text-white [--color-white:#fffdf9] lg:flex animate-reveal">
          <Logo />
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-gold-300">{brand.tagline}</p>
            <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight">
              {brand.shortName} <span className="text-gradient-gold">AI</span>
            </h1>
            <p className="mt-4 max-w-sm text-lg text-white/80">{brand.heroLine}</p>
            <ul className="mt-8 grid grid-cols-2 gap-2 text-sm text-white/80">
              {["Shifts & attendance", "HR & people", "Insights", "Academy", "Connect", "Pulse"].map((m, i) => (
                <li key={m} className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15 animate-reveal" style={{ animationDelay: `${300 + i * 70}ms` }}>
                  <span className="mr-2 inline-block size-1.5 rounded-full bg-gold-400 align-middle" />
                  {m}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-sm text-gold-300">{brand.motto}</p>
        </section>
        <section className="glass-strong rounded-[2rem] p-8 sm:p-10 lg:rounded-l-none animate-reveal [animation-delay:150ms]">
          <div className="lg:hidden">
            <Logo className="mb-8" />
          </div>
          <h2 className="text-2xl font-bold">Sign in</h2>
          <p className="mt-1 text-sm text-white/70">Welcome back to {brand.product}</p>
          <LoginForm />
        </section>
      </div>
    </main>
  );
}
