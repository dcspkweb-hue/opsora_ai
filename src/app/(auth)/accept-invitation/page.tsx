
import type { Metadata } from "next";
import { Suspense } from "react";
import { AcceptInvitationClient } from "./AcceptInvitationClient";

export const metadata: Metadata = {
    title: "Accept invitation",
};

export default function AcceptInvitationPage() {
    return (
        <main className="grid min-h-dvh place-items-center p-4">
            <section className="glass-strong w-full max-w-lg rounded-[2rem] p-8 sm:p-10 animate-reveal">
                <Suspense
                    fallback={
                        <p className="text-center text-sm text-white/60">
                            Loading invitation...
                        </p>
                    }
                >
                    <AcceptInvitationClient />
                </Suspense>
            </section>
        </main>
    );
}
