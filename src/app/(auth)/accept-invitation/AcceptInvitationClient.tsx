
"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
    ArrowRight,
    CheckCircle2,
    Mail,
    ShieldCheck,
    Users,
} from "lucide-react";

type Invitation = {
    email: string;
    role: string;
    companyName: string;
    expiresAt: string;
};

type PageStatus = "loading" | "ready" | "submitting" | "success" | "error";

const inputClass =
    "border border-navy-700/25 bg-silk shadow-[inset_0_1px_2px_rgba(40,36,95,0.06)] mt-1.5 w-full rounded-2xl px-4 py-3 text-sm outline-none transition placeholder:text-white/60 focus:border-gold-500 focus:shadow-[0_0_0_4px_rgba(251,174,68,0.15)]";

export function AcceptInvitationClient() {
    const searchParams = useSearchParams();
    const token = searchParams.get("token");

    const [status, setStatus] = useState<PageStatus>("loading");
    const [invitation, setInvitation] = useState<Invitation | null>(null);
    const [isSignedIn, setIsSignedIn] = useState(false);

    const [name, setName] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [message, setMessage] = useState("");

    useEffect(() => {
        let active = true;

        async function loadInvitation() {
            if (!token) {
                setStatus("error");
                setMessage("The invitation link is missing its token.");
                return;
            }

            try {
                const [invitationResponse, sessionResponse] = await Promise.all([
                    fetch(
                        `/api/v1/invitations/validate?token=${encodeURIComponent(token)}`,
                        { cache: "no-store" },
                    ),
                    fetch("/api/v1/auth/me", { cache: "no-store" }),
                ]);

                const invitationData = await invitationResponse.json();

                if (!invitationResponse.ok) {
                    throw new Error(
                        invitationData.error || "This invitation is invalid or expired.",
                    );
                }

                const sessionData = sessionResponse.ok
                    ? await sessionResponse.json()
                    : null;

                if (!active) return;

                setInvitation(invitationData.invitation);
                setIsSignedIn(Boolean(sessionData));
                setStatus("ready");
            } catch (error) {
                if (!active) return;

                setStatus("error");
                setMessage(
                    error instanceof Error
                        ? error.message
                        : "Unable to load this invitation.",
                );
            }
        }

        loadInvitation();

        return () => {
            active = false;
        };
    }, [token]);

    async function handleAcceptNewAccount(
        event: React.FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        if (!token) return;

        if (password !== confirmPassword) {
            setMessage("Your passwords do not match.");
            return;
        }

        if (
            password.length < 12 ||
            !/[a-z]/.test(password) ||
            !/[A-Z]/.test(password) ||
            !/[0-9]/.test(password) ||
            !/[^A-Za-z0-9]/.test(password)
        ) {
            setMessage(
                "Use at least 12 characters, including uppercase, lowercase, a number, and a special character.",
            );
            return;
        }

        setStatus("submitting");
        setMessage("");

        try {
            const response = await fetch("/api/v1/invitations/accept", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    token,
                    name,
                    password,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Unable to accept this invitation.",
                );
            }

            setStatus("success");
            setMessage(
                data.message || "Your account has been created and the invitation accepted.",
            );
        } catch (error) {
            setStatus("ready");
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Something went wrong. Please try again.",
            );
        }
    }

    async function handleAcceptExisting() {
        if (!token) return;

        setStatus("submitting");
        setMessage("");

        try {
            const response = await fetch(
                "/api/v1/invitations/accept-existing",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ token }),
                },
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Unable to accept this invitation.",
                );
            }

            setStatus("success");
            setMessage(
                data.message || "You have successfully joined this company.",
            );
        } catch (error) {
            setStatus("ready");
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Something went wrong. Please try again.",
            );
        }
    }

    const loginUrl = `/login?next=${encodeURIComponent(
        `/accept-invitation?token=${token ?? ""}`,
    )}`;

    if (status === "loading") {
        return (
            <div className="py-8 text-center">
                <div className="mx-auto mb-4 size-10 animate-spin rounded-full border-2 border-gold-400/20 border-t-gold-400" />
                <p className="text-sm text-white/70">
                    Checking your invitation...
                </p>
            </div>
        );
    }

    if (status === "error") {
        return (
            <div className="text-center">
                <div className="mx-auto mb-6 grid size-16 place-items-center rounded-2xl bg-red-400/10 text-red-300">
                    <ShieldCheck size={32} />
                </div>

                <h1 className="text-2xl font-bold">Invitation unavailable</h1>

                <p className="mt-3 text-sm leading-6 text-white/70">
                    {message}
                </p>

                <Link
                    href="/login"
                    className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 px-5 py-3 font-semibold text-navy-900 transition hover:bg-gold-300"
                >
                    Go to sign in <ArrowRight size={16} />
                </Link>
            </div>
        );
    }

    if (status === "success") {
        return (
            <div className="text-center">
                <div className="mx-auto mb-6 grid size-16 place-items-center rounded-2xl bg-emerald-400/10 text-emerald-300">
                    <CheckCircle2 size={32} />
                </div>

                <h1 className="text-2xl font-bold">
                    Invitation accepted!
                </h1>

                <p className="mt-3 text-sm leading-6 text-white/70">
                    {message}
                </p>

                {isSignedIn ? (
                    <>
                        <p className="mt-3 text-xs leading-5 text-white/65">
                            Your existing session and active workspace have not
                            been changed. You can switch workspaces when the
                            organization switcher is available.
                        </p>

                        <Link
                            href="/dashboard"
                            className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 px-5 py-3 font-semibold text-navy-900 transition hover:bg-gold-300"
                        >
                            Continue to dashboard <ArrowRight size={16} />
                        </Link>
                    </>
                ) : (
                    <Link
                        href="/login"
                        className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 px-5 py-3 font-semibold text-navy-900 transition hover:bg-gold-300"
                    >
                        Sign in to your account <ArrowRight size={16} />
                    </Link>
                )}
            </div>
        );
    }

    if (!invitation) return null;

    return (
        <div>
            <div className="mx-auto mb-6 grid size-16 place-items-center rounded-2xl bg-gold-400/10 text-gold-700">
                <Users size={32} />
            </div>

            <h1 className="text-center text-2xl font-bold">
                You&apos;re invited!
            </h1>

            <p className="mt-2 text-center text-sm leading-6 text-white/70">
                You have been invited to join a workspace on Opsora AI.
            </p>

            <div className="glass-inset mt-6 space-y-3 rounded-2xl p-4">
                <div>
                    <p className="text-xs text-white/65">Company</p>
                    <p className="mt-1 font-semibold">
                        {invitation.companyName}
                    </p>
                </div>

                <div>
                    <p className="text-xs text-white/65">Invited email</p>
                    <p className="mt-1 flex items-center gap-2 text-sm">
                        <Mail size={15} className="text-gold-700" />
                        {invitation.email}
                    </p>
                </div>

                <div>
                    <p className="text-xs text-white/65">Assigned role</p>
                    <p className="mt-1 text-sm font-medium">
                        {invitation.role}
                    </p>
                </div>
            </div>

            {isSignedIn ? (
                <>
                    <p className="mt-6 text-sm leading-6 text-white/70">
                        Accept this invitation using your currently signed-in
                        account. Its email address must match the invited email.
                    </p>

                    <button
                        type="button"
                        onClick={handleAcceptExisting}
                        disabled={status === "submitting"}
                        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 px-5 py-3 font-semibold text-navy-900 transition hover:bg-gold-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {status === "submitting"
                            ? "Accepting invitation..."
                            : "Accept invitation"}
                        {status !== "submitting" && <ArrowRight size={16} />}
                    </button>
                </>
            ) : (
                <form onSubmit={handleAcceptNewAccount} className="mt-6 space-y-4">
                    <div>
                        <label htmlFor="invitation-name" className="text-sm font-medium">
                            Your full name
                        </label>
                        <input
                            id="invitation-name"
                            type="text"
                            autoComplete="name"
                            required
                            minLength={2}
                            maxLength={100}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            placeholder="Enter your name"
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label htmlFor="invitation-password" className="text-sm font-medium">
                            Create password
                        </label>
                        <input
                            id="invitation-password"
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={12}
                            maxLength={128}
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            placeholder="At least 12 characters"
                            className={inputClass}
                        />
                        <p className="mt-2 text-xs leading-5 text-white/60">
                            Include uppercase and lowercase letters, a number,
                            and a special character.
                        </p>
                    </div>

                    <div>
                        <label htmlFor="invitation-confirm-password" className="text-sm font-medium">
                            Confirm password
                        </label>
                        <input
                            id="invitation-confirm-password"
                            type="password"
                            autoComplete="new-password"
                            required
                            value={confirmPassword}
                            onChange={(event) => setConfirmPassword(event.target.value)}
                            placeholder="Enter your password again"
                            className={inputClass}
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={status === "submitting"}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 px-5 py-3 font-semibold text-navy-900 transition hover:bg-gold-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {status === "submitting"
                            ? "Creating account..."
                            : "Create account & accept"}
                        {status !== "submitting" && <ArrowRight size={16} />}
                    </button>

                    <p className="text-center text-sm text-white/65">
                        Already have an account?{" "}
                        <Link
                            href={loginUrl}
                            className="text-gold-700 hover:underline"
                        >
                            Sign in first
                        </Link>
                    </p>
                </form>
            )}

            {message && (
                <p
                    role="alert"
                    className="mt-5 rounded-xl bg-red-400/10 px-4 py-3 text-sm text-red-300"
                >
                    {message}
                </p>
            )}

            <p className="mt-6 text-center text-xs text-white/60">
                Invitation links expire after 7 days.
            </p>
        </div>
    );
}
