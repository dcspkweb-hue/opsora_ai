
import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/brand/Logo";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = {
    title: "Reset password",
};

export default function ResetPasswordPage() {
    return (
        <main className="grid min-h-dvh place-items-center p-4">
            <section className="glass-strong w-full max-w-lg rounded-[2rem] p-8 sm:p-10 animate-reveal">
                <Logo className="mb-8" />

                <h1 className="text-2xl font-bold">Create a new password</h1>

                <p className="mt-2 text-sm leading-6 text-white/55">
                    Choose a strong password to secure your Opsora AI account.
                </p>

                <Suspense
                    fallback={
                        <p className="mt-8 text-sm text-white/60">
                            Loading password reset...
                        </p>
                    }
                >
                    <ResetPasswordForm />
                </Suspense>
            </section>
        </main>
    );
}
