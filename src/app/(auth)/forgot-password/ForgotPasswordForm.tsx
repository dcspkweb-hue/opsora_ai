
"use client";

import { useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/primitives";

const emailSchema = z
    .string()
    .trim()
    .email("Enter a valid email address")
    .max(254, "Email address is too long");

export function ForgotPasswordForm() {
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [busy, setBusy] = useState(false);

    const field =
        "border border-navy-700/25 bg-silk shadow-[inset_0_1px_2px_rgba(40,36,95,0.06)] mt-1.5 w-full rounded-2xl px-4 py-3 text-sm outline-none transition placeholder:text-white/60 focus:border-gold-500 focus:shadow-[0_0_0_4px_rgba(251,174,68,0.15)]";

    async function submit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();

        setError("");
        setSuccess("");

        const validation = emailSchema.safeParse(email);

        if (!validation.success) {
            setError(validation.error.issues[0]?.message || "Enter a valid email.");
            return;
        }

        setBusy(true);

        try {
            const response = await fetch("/api/v1/auth/forgot-password", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email: validation.data.toLowerCase(),
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to process your request.");
            }

            setSuccess(
                data.message ||
                "If an eligible account exists, a password reset link will be sent.",
            );
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Something went wrong. Please try again.",
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <form onSubmit={submit} noValidate className="mt-8 space-y-5">
            <label className="block text-xs font-medium text-white/70">
                Email address

                <input
                    className={field}
                    type="email"
                    value={email}
                    onChange={(e) => {
                        setEmail(e.target.value);
                        setError("");
                        setSuccess("");
                    }}
                    placeholder="you@example.com"
                    autoComplete="email"
                    maxLength={254}
                    required
                />
            </label>

            {error && (
                <p role="alert" className="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-300">
                    {error}
                </p>
            )}

            {success && (
                <div
                    role="status"
                    className="flex gap-2 rounded-xl bg-emerald-400/10 px-3 py-3 text-sm text-emerald-300"
                >
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                    <span>{success}</span>
                </div>
            )}

            <Button
                variant="gold"
                className="w-full py-3"
                disabled={busy}
            >
                {busy ? "Sending request..." : "Send reset link"}
                <ArrowRight size={16} />
            </Button>

            <div className="border-t border-white/10 pt-5 text-center">
                <Link
                    href="/login"
                    className="text-sm font-semibold text-gold-700 hover:underline"
                >
                    Back to sign in
                </Link>
            </div>
        </form>
    );
}
