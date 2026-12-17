
"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";

type Status = "idle" | "loading" | "success" | "error";

export function VerifyEmailClient() {
    const searchParams = useSearchParams();
    const token = searchParams.get("token");

    const [status, setStatus] = useState<Status>("idle");
    const [message, setMessage] = useState("");

    async function handleVerification() {
        if (!token) {
            setStatus("error");
            setMessage("Verification token is missing.");
            return;
        }

        setStatus("loading");
        setMessage("");

        try {
            const response = await fetch("/api/v1/auth/verify-email", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ token }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Email verification failed.");
            }

            setStatus("success");
            setMessage(data.message || "Your email has been verified.");
        } catch (error) {
            setStatus("error");
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Something went wrong. Please try again.",
            );
        }
    }

    return (
        <div>
            <div className="mx-auto mb-6 grid size-16 place-items-center rounded-2xl bg-gold-400/10 text-gold-700">
                {status === "success" ? (
                    <CheckCircle2 size={32} />
                ) : (
                    <ShieldCheck size={32} />
                )}
            </div>

            <h1 className="text-2xl font-bold">
                {status === "success"
                    ? "Email verified!"
                    : "Verify your email"}
            </h1>

            <p className="mt-3 text-sm leading-6 text-white/70">
                {status === "success"
                    ? "Your Opsora AI account is now verified. You can sign in."
                    : "Confirm your email address to activate your Opsora AI account."}
            </p>

            {message && (
                <p
                    role="status"
                    className={`mt-5 rounded-xl px-4 py-3 text-sm ${status === "success"
                            ? "bg-emerald-400/10 text-emerald-300"
                            : "bg-red-400/10 text-red-300"
                        }`}
                >
                    {message}
                </p>
            )}

            {status === "success" ? (
                <Link
                    href="/login"
                    className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 px-5 py-3 font-semibold text-navy-900 transition hover:bg-gold-300"
                >
                    Continue to sign in <ArrowRight size={16} />
                </Link>
            ) : (
                <button
                    type="button"
                    onClick={handleVerification}
                    disabled={status === "loading" || !token}
                    className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 px-5 py-3 font-semibold text-navy-900 transition hover:bg-gold-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {status === "loading"
                        ? "Verifying..."
                        : "Verify email address"}
                    {status !== "loading" && <ArrowRight size={16} />}
                </button>
            )}

            {status !== "success" && (
                <p className="mt-6 text-sm text-white/65">
                    Already verified?{" "}
                    <Link href="/login" className="text-gold-700 hover:underline">
                        Sign in
                    </Link>
                </p>
            )}
        </div>
    );
}
