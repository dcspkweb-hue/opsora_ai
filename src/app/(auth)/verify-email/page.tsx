
import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyEmailClient } from "./VerifyEmailClient";

export const metadata: Metadata = {
    title: "Verify your email",
};

export default function VerifyEmailPage() {
    return (
        <main className="grid min-h-dvh place-items-center p-4">
            <section className="glass-strong w-full max-w-lg rounded-[2rem] p-8 text-center sm:p-10 animate-reveal">
                <Suspense
                    fallback={
                        <p className="text-sm text-white/60">Loading verification...</p>
                    }
                >
                    <VerifyEmailClient />
                </Suspense>
            </section>
        </main>
    );
}
