
"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import {
    ArrowRight,
    CheckCircle2,
    Circle,
    Eye,
    EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/primitives";

const passwordSchema = z
    .string()
    .min(12, "At least 12 characters required")
    .max(128, "Password cannot exceed 128 characters")
    .regex(/[a-z]/, "Include a lowercase letter")
    .regex(/[A-Z]/, "Include an uppercase letter")
    .regex(/[0-9]/, "Include a number")
    .regex(/[^A-Za-z0-9]/, "Include a special character");

const resetSchema = z
    .object({
        password: passwordSchema,
        confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
        message: "Passwords do not match",
        path: ["confirmPassword"],
    });

type FormErrors = {
    password?: string;
    confirmPassword?: string;
};

export function ResetPasswordForm() {
    const searchParams = useSearchParams();
    const token = searchParams.get("token");

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [errors, setErrors] = useState<FormErrors>({});
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);
    const [busy, setBusy] = useState(false);

    const field =
        "border border-navy-700/25 bg-silk shadow-[inset_0_1px_2px_rgba(40,36,95,0.06)] w-full rounded-2xl px-4 py-3 pr-12 text-sm outline-none transition placeholder:text-white/60 focus:border-gold-500 focus:shadow-[0_0_0_4px_rgba(251,174,68,0.15)]";

    const passwordChecks = [
        { label: "At least 12 characters", valid: password.length >= 12 },
        { label: "One lowercase letter", valid: /[a-z]/.test(password) },
        { label: "One uppercase letter", valid: /[A-Z]/.test(password) },
        { label: "One number", valid: /[0-9]/.test(password) },
        { label: "One special character", valid: /[^A-Za-z0-9]/.test(password) },
    ];

    function updatePassword(value: string) {
        setPassword(value);
        setErrors((previous) => ({
            ...previous,
            password: undefined,
            confirmPassword: undefined,
        }));
        setError("");
    }

    function updateConfirmPassword(value: string) {
        setConfirmPassword(value);
        setErrors((previous) => ({
            ...previous,
            confirmPassword: undefined,
        }));
        setError("");
    }

    async function submit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();

        setError("");
        setErrors({});

        if (!token || token.length < 20 || token.length > 200) {
            setError("Your reset link is invalid or missing. Please request a new one.");
            return;
        }

        const validation = resetSchema.safeParse({
            password,
            confirmPassword,
        });

        if (!validation.success) {
            const fieldErrors = validation.error.flatten().fieldErrors;

            setErrors({
                password: fieldErrors.password?.[0],
                confirmPassword: fieldErrors.confirmPassword?.[0],
            });

            return;
        }

        setBusy(true);

        try {
            const response = await fetch("/api/v1/auth/reset-password", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    token,
                    password: validation.data.password,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Unable to reset your password.");
            }

            setSuccess(true);
            setPassword("");
            setConfirmPassword("");
            setShowPassword(false);
            setShowConfirmPassword(false);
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

    if (!token || token.length < 20 || token.length > 200) {
        return (
            <div className="mt-8 space-y-5">
                <p role="alert" className="rounded-xl bg-red-400/10 px-4 py-3 text-sm text-red-300">
                    This password reset link is missing or invalid. Please request a new link.
                </p>

                <Link
                    href="/forgot-password"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-gold-700 hover:underline"
                >
                    Request another reset link <ArrowRight size={16} />
                </Link>
            </div>
        );
    }

    if (success) {
        return (
            <div className="mt-8 space-y-5">
                <div className="flex gap-3 rounded-xl bg-emerald-400/10 px-4 py-4 text-sm text-emerald-300">
                    <CheckCircle2 size={20} className="shrink-0" />
                    <div>
                        <p className="font-semibold">Password updated successfully!</p>
                        <p className="mt-1 text-emerald-300/80">
                            Your existing sessions have been revoked. Please sign in again.
                        </p>
                    </div>
                </div>

                <Link
                    href="/login"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 px-5 py-3 font-semibold text-navy-900 transition hover:bg-gold-300"
                >
                    Continue to sign in <ArrowRight size={16} />
                </Link>
            </div>
        );
    }

    return (
        <form onSubmit={submit} noValidate className="mt-8 space-y-4">
            <label className="block text-xs font-medium text-white/70">
                New password

                <div className="relative mt-1.5">
                    <input
                        className={field}
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => updatePassword(e.target.value)}
                        placeholder="Create a strong password"
                        autoComplete="new-password"
                        maxLength={128}
                        required
                    />

                    <button
                        type="button"
                        onClick={() => setShowPassword((previous) => !previous)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-white/65 transition hover:text-gold-700"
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

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <p className="mb-2 text-xs font-medium text-white/70">
                    Password requirements
                </p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {passwordChecks.map((check) => (
                        <div
                            key={check.label}
                            className="flex items-center gap-2 text-xs"
                        >
                            {check.valid ? (
                                <CheckCircle2 size={14} className="text-emerald-400" />
                            ) : (
                                <Circle size={14} className="text-white/60" />
                            )}

                            <span className={check.valid ? "text-emerald-300" : "text-white/65"}>
                                {check.label}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            <label className="block text-xs font-medium text-white/70">
                Confirm new password

                <div className="relative mt-1.5">
                    <input
                        className={field}
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => updateConfirmPassword(e.target.value)}
                        placeholder="Enter your password again"
                        autoComplete="new-password"
                        maxLength={128}
                        required
                    />

                    <button
                        type="button"
                        onClick={() =>
                            setShowConfirmPassword((previous) => !previous)
                        }
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-white/65 transition hover:text-gold-700"
                        aria-label={
                            showConfirmPassword ? "Hide password" : "Show password"
                        }
                        aria-pressed={showConfirmPassword}
                    >
                        {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>

                {errors.confirmPassword && (
                    <span role="alert" className="mt-1.5 block text-xs text-red-300">
                        {errors.confirmPassword}
                    </span>
                )}
            </label>

            {error && (
                <p role="alert" className="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-300">
                    {error}
                </p>
            )}

            <Button
                variant="gold"
                className="w-full py-3"
                disabled={busy}
            >
                {busy ? "Updating password..." : "Reset password"}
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
