
import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { Logo } from "@/components/brand/Logo";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = {
    title: "Create your account",
};

export default function RegisterPage() {
    return (
        <main className="grid min-h-dvh place-items-center p-4">
            <div className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] shadow-[0_40px_90px_-30px_rgba(40,36,95,0.6)] lg:grid-cols-[1.1fr_1fr]">
                <section className="relative hidden flex-col justify-between gap-10 overflow-hidden rounded-l-[2rem] bg-[linear-gradient(160deg,#2d2968,#13112f)] p-10 text-white [--color-white:#fffdf9] lg:flex animate-reveal">
                    <Logo />

                    <div>
                        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-gold-300">
                            {brand.tagline}
                        </p>

                        <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight">
                            Build your workspace with{" "}
                            <span className="text-gradient-gold">Opsora AI</span>
                        </h1>

                        <p className="mt-4 max-w-sm text-lg text-white/80">
                            Bring your people, operations, insights and workflows together
                            in one intelligent workspace.
                        </p>
                    </div>

                    <p className="text-sm text-gold-300">{brand.motto}</p>
                </section>

                <section className="glass-strong rounded-[2rem] p-8 sm:p-10 lg:rounded-l-none animate-reveal [animation-delay:150ms]">
                    <div className="lg:hidden">
                        <Logo className="mb-8" />
                    </div>

                    <h2 className="text-2xl font-bold">Create your account</h2>

                    <p className="mt-1 text-sm text-white/70">
                        Start your Opsora AI workspace today.
                    </p>

                    <RegisterForm />
                </section>
            </div>
        </main>
    );
}
