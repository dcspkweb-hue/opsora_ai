
import type { Metadata } from "next";
import { Logo } from "@/components/brand/Logo";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const metadata: Metadata = {
    title: "Forgot password",
};

export default function ForgotPasswordPage() {
    return (
        <main className="grid min-h-dvh place-items-center p-4">
            <section className="glass-strong w-full max-w-lg rounded-[2rem] p-8 sm:p-10 animate-reveal">
                <Logo className="mb-8" />

                <h1 className="text-2xl font-bold">Forgot your password?</h1>

                <p className="mt-2 text-sm leading-6 text-white/55">
                    Enter the email address associated with your Opsora AI account.
                    We&apos;ll send you a link to reset your password.
                </p>

                <ForgotPasswordForm />
            </section>
        </main>
    );
}
