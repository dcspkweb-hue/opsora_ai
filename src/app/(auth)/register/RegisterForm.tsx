
"use client";

import { useState } from "react";
import Link from "next/link";
import { z } from "zod";
import {
    ArrowRight,
    CheckCircle2,
    Circle,
    Eye,
    EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { useRouter } from "next/navigation";

const passwordSchema = z
    .string()
    .min(12, "At least 12 characters required")
    .max(128, "Password cannot exceed 128 characters")
    .regex(/[a-z]/, "Include a lowercase letter")
    .regex(/[A-Z]/, "Include an uppercase letter")
    .regex(/[0-9]/, "Include a number")
    .regex(/[^A-Za-z0-9]/, "Include a special character");

const registrationSchema = z
    .object({
        name: z.string().trim().min(2, "Enter at least 2 characters").max(100),
        companyName: z.string().trim().min(2, "Enter at least 2 characters").max(150),
        email: z.string().trim().email("Enter a valid email address").max(254),
        password: passwordSchema,
        confirmPassword: z.string(),
    })
    .refine((data) => data.password === data.confirmPassword, {
        message: "Passwords do not match",
        path: ["confirmPassword"],
    });

type FormErrors = Record<string, string>;

export function RegisterForm() {
    const [name, setName] = useState("");
    const [companyName, setCompanyName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [errors, setErrors] = useState<FormErrors>({});
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [busy, setBusy] = useState(false);
    const router = useRouter();

    const field =
        "glass-inset mt-1.5 w-full rounded-2xl px-4 py-3 text-sm outline-none transition placeholder:text-white/30 focus:border-gold-400/70 focus:shadow-[0_0_0_4px_rgba(251,174,68,0.15)]";

    const passwordChecks = [
        { label: "At least 12 characters", valid: password.length >= 12 },
        { label: "One lowercase letter", valid: /[a-z]/.test(password) },
        { label: "One uppercase letter", valid: /[A-Z]/.test(password) },
        { label: "One number", valid: /[0-9]/.test(password) },
        { label: "One special character", valid: /[^A-Za-z0-9]/.test(password) },
    ];

    function updateField(
        fieldName: string,
        value: string,
        setter: (value: string) => void,
    ) {
        setter(value);

        setErrors((previous) => ({
            ...previous,
            [fieldName]: "",
            ...(fieldName === "password" ? { confirmPassword: "" } : {}),
        }));

        setError("");
    }

    async function submit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();

        setError("");
        setSuccess("");
        setErrors({});

        const validation = registrationSchema.safeParse({
            name,
            companyName,
            email,
            password,
            confirmPassword,
        });

        if (!validation.success) {
            const fieldErrors = validation.error.flatten().fieldErrors;
            const formatted: FormErrors = {};

            for (const [key, messages] of Object.entries(fieldErrors)) {
                if (messages?.[0]) formatted[key] = messages[0];
            }

            setErrors(formatted);
            return;
        }

        setBusy(true);

        try {
            const response = await fetch("/api/v1/auth/register", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    name: validation.data.name,
                    companyName: validation.data.companyName,
                    email: validation.data.email.toLowerCase(),
                    password: validation.data.password,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Registration failed.");
            }

            setSuccess(
                data.message ||
                "Your account has been created. Please check your email.",
            );

            setName("");
            setCompanyName("");
            setEmail("");
            setPassword("");
            setConfirmPassword("");
            setShowPassword(false);
            setShowConfirmPassword(false);

            window.setTimeout(() => {
                // window.location.href = "/login";
                router.push("/login");
            }, 4000);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Something went wrong.",
            );
        } finally {
            setBusy(false);
        }
    }

    // function ErrorMessage({ fieldName }: { fieldName: string }) {
    //     if (!errors[fieldName]) return null;

    //     return (
    //         <p className="mt-1.5 text-xs text-red-300" role="alert">
    //             {errors[fieldName]}
    //         </p>
    //     );
    // }

    function renderError(fieldName: string) {
        if (!errors[fieldName]) return null;

        return (
            <p className="mt-1.5 text-xs text-red-300" role="alert">
                {errors[fieldName]}
            </p>
        );
    }
    return (
        <form onSubmit={submit} noValidate className="mt-8 space-y-4">
            <label className="block text-xs font-medium text-white/60">
                Your full name

                <input
                    className={field}
                    value={name}
                    onChange={(e) => updateField("name", e.target.value, setName)}
                    placeholder="John Doe"
                    autoComplete="name"
                    maxLength={100}
                    required
                />

                {/* <ErrorMessage fieldName="name" /> */}
                {renderError("name")}
            </label>

            <label className="block text-xs font-medium text-white/60">
                Company name

                <input
                    className={field}
                    value={companyName}
                    onChange={(e) =>
                        updateField("companyName", e.target.value, setCompanyName)
                    }
                    placeholder="Your company"
                    autoComplete="organization"
                    maxLength={150}
                    required
                />

                {/* <ErrorMessage fieldName="companyName" /> */}
                {renderError("companyName")}
            </label>

            <label className="block text-xs font-medium text-white/60">
                Email address

                <input
                    className={field}
                    type="email"
                    value={email}
                    onChange={(e) => updateField("email", e.target.value, setEmail)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    maxLength={254}
                    required
                />

                {/* <ErrorMessage fieldName="email" /> */}
                {renderError("email")}
            </label>

            <label className="block text-xs font-medium text-white/60">
                Password

                <div className="relative mt-1.5">
                    <input
                        className={`${field.replace("mt-1.5 ", "")} pr-12`}
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) =>
                            updateField("password", e.target.value, setPassword)
                        }
                        placeholder="Create a strong password"
                        autoComplete="new-password"
                        maxLength={128}
                        required
                    />

                    <button
                        type="button"
                        onClick={() => setShowPassword((previous) => !previous)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-white/45 transition hover:text-gold-300"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                    >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>

                {/* <ErrorMessage fieldName="password" /> */}
                {renderError("password")}
            </label>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <p className="mb-2 text-xs font-medium text-white/60">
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
                                <Circle size={14} className="text-white/30" />
                            )}

                            <span
                                className={
                                    check.valid ? "text-emerald-300" : "text-white/45"
                                }
                            >
                                {check.label}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            <label className="block text-xs font-medium text-white/60">
                Confirm password

                <div className="relative mt-1.5">
                    <input
                        className={`${field.replace("mt-1.5 ", "")} pr-12`}
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) =>
                            updateField("confirmPassword", e.target.value, setConfirmPassword)
                        }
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
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-white/45 transition hover:text-gold-300"
                        aria-label={
                            showConfirmPassword ? "Hide password" : "Show password"
                        }
                        aria-pressed={showConfirmPassword}
                    >
                        {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>

                {/* <ErrorMessage fieldName="confirmPassword" /> */}
                {renderError("confirmPassword")}
            </label>

            {error && (
                <p
                    role="alert"
                    className="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-300"
                >
                    {error}
                </p>
            )}

            {success && (
                <p
                    role="status"
                    className="rounded-xl bg-emerald-400/10 px-3 py-2 text-sm text-emerald-300"
                >
                    {success}
                </p>
            )}

            <Button
                variant="gold"
                className="w-full py-3"
                disabled={busy}
            >
                {busy ? "Creating account..." : "Create account"}
                <ArrowRight size={16} />
            </Button>

            <div className="border-t border-white/10 pt-5 text-center">
                <p className="text-sm text-white/55">
                    Already have an account?{" "}
                    <Link
                        href="/login"
                        className="font-semibold text-gold-300 hover:underline"
                    >
                        Sign in
                    </Link>
                </p>
            </div>
        </form>
    );
}


// "use client";

// import { useState } from "react";
// import Link from "next/link";
// import { z } from "zod";
// import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
// import { Button } from "@/components/ui/primitives";

// const passwordSchema = z
//     .string()
//     .min(12, "At least 12 characters required")
//     .max(128, "Password cannot exceed 128 characters")
//     .regex(/[a-z]/, "Include a lowercase letter")
//     .regex(/[A-Z]/, "Include an uppercase letter")
//     .regex(/[0-9]/, "Include a number")
//     .regex(/[^A-Za-z0-9]/, "Include a special character");

// const registrationSchema = z
//     .object({
//         name: z.string().trim().min(2, "Enter at least 2 characters").max(100),
//         companyName: z.string().trim().min(2, "Enter at least 2 characters").max(150),
//         email: z.string().trim().email("Enter a valid email address").max(254),
//         password: passwordSchema,
//         confirmPassword: z.string(),
//     })
//     .refine((data) => data.password === data.confirmPassword, {
//         message: "Passwords do not match",
//         path: ["confirmPassword"],
//     });

// type FormErrors = Record<string, string>;

// export function RegisterForm() {
//     const [name, setName] = useState("");
//     const [companyName, setCompanyName] = useState("");
//     const [email, setEmail] = useState("");
//     const [password, setPassword] = useState("");
//     const [confirmPassword, setConfirmPassword] = useState("");

//     const [errors, setErrors] = useState<FormErrors>({});
//     const [error, setError] = useState("");
//     const [success, setSuccess] = useState("");
//     const [busy, setBusy] = useState(false);

//     const field =
//         "glass-inset mt-1.5 w-full rounded-2xl px-4 py-3 text-sm outline-none transition placeholder:text-white/30 focus:border-gold-400/70 focus:shadow-[0_0_0_4px_rgba(251,174,68,0.15)]";

//     const passwordChecks = [
//         { label: "At least 12 characters", valid: password.length >= 12 },
//         { label: "One lowercase letter", valid: /[a-z]/.test(password) },
//         { label: "One uppercase letter", valid: /[A-Z]/.test(password) },
//         { label: "One number", valid: /[0-9]/.test(password) },
//         { label: "One special character", valid: /[^A-Za-z0-9]/.test(password) },
//     ];

//     function updateField(
//         fieldName: string,
//         value: string,
//         setter: (value: string) => void,
//     ) {
//         setter(value);
//         setErrors((previous) => ({
//             ...previous,
//             [fieldName]: "",
//         }));
//         setError("");
//     }

//     async function submit(e: React.FormEvent<HTMLFormElement>) {
//         e.preventDefault();

//         setError("");
//         setSuccess("");
//         setErrors({});

//         const validation = registrationSchema.safeParse({
//             name,
//             companyName,
//             email,
//             password,
//             confirmPassword,
//         });

//         if (!validation.success) {
//             const fieldErrors = validation.error.flatten().fieldErrors;
//             const formatted: FormErrors = {};

//             for (const [key, messages] of Object.entries(fieldErrors)) {
//                 if (messages?.[0]) formatted[key] = messages[0];
//             }

//             setErrors(formatted);
//             return;
//         }

//         setBusy(true);

//         try {
//             const response = await fetch("/api/v1/auth/register", {
//                 method: "POST",
//                 headers: { "content-type": "application/json" },
//                 body: JSON.stringify({
//                     name: validation.data.name,
//                     companyName: validation.data.companyName,
//                     email: validation.data.email.toLowerCase(),
//                     password: validation.data.password,
//                 }),
//             });

//             const data = await response.json();

//             if (!response.ok) {
//                 throw new Error(data.error || "Registration failed.");
//             }

//             setSuccess(
//                 data.message ||
//                 "Your account has been created. Please check your email.",
//             );

//             setName("");
//             setCompanyName("");
//             setEmail("");
//             setPassword("");
//             setConfirmPassword("");

//             window.setTimeout(() => {
//                 window.location.href = "/login";
//             }, 4000);
//         } catch (err) {
//             setError(
//                 err instanceof Error ? err.message : "Something went wrong.",
//             );
//         } finally {
//             setBusy(false);
//         }
//     }

//     function ErrorMessage({ fieldName }: { fieldName: string }) {
//         if (!errors[fieldName]) return null;

//         return (
//             <p className="mt-1.5 text-xs text-red-300" role="alert">
//                 {errors[fieldName]}
//             </p>
//         );
//     }

//     return (
//         <form onSubmit={submit} noValidate className="mt-8 space-y-4">
//             <label className="block text-xs font-medium text-white/60">
//                 Your full name
//                 <input
//                     className={field}
//                     value={name}
//                     onChange={(e) => updateField("name", e.target.value, setName)}
//                     placeholder="John Doe"
//                     autoComplete="name"
//                     maxLength={100}
//                     required
//                 />
//                 <ErrorMessage fieldName="name" />
//             </label>

//             <label className="block text-xs font-medium text-white/60">
//                 Company name
//                 <input
//                     className={field}
//                     value={companyName}
//                     onChange={(e) =>
//                         updateField("companyName", e.target.value, setCompanyName)
//                     }
//                     placeholder="Your company"
//                     autoComplete="organization"
//                     maxLength={150}
//                     required
//                 />
//                 <ErrorMessage fieldName="companyName" />
//             </label>

//             <label className="block text-xs font-medium text-white/60">
//                 Email address
//                 <input
//                     className={field}
//                     type="email"
//                     value={email}
//                     onChange={(e) => updateField("email", e.target.value, setEmail)}
//                     placeholder="you@example.com"
//                     autoComplete="email"
//                     maxLength={254}
//                     required
//                 />
//                 <ErrorMessage fieldName="email" />
//             </label>

//             <label className="block text-xs font-medium text-white/60">
//                 Password
//                 <input
//                     className={field}
//                     type="password"
//                     value={password}
//                     onChange={(e) =>
//                         updateField("password", e.target.value, setPassword)
//                     }
//                     placeholder="Create a strong password"
//                     autoComplete="new-password"
//                     maxLength={128}
//                     required
//                 />
//                 <ErrorMessage fieldName="password" />
//             </label>

//             <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
//                 <p className="mb-2 text-xs font-medium text-white/60">
//                     Password requirements
//                 </p>

//                 <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
//                     {passwordChecks.map((check) => (
//                         <div
//                             key={check.label}
//                             className="flex items-center gap-2 text-xs"
//                         >
//                             {check.valid ? (
//                                 <CheckCircle2 size={14} className="text-emerald-400" />
//                             ) : (
//                                 <Circle size={14} className="text-white/30" />
//                             )}

//                             <span className={check.valid ? "text-emerald-300" : "text-white/45"}>
//                                 {check.label}
//                             </span>
//                         </div>
//                     ))}
//                 </div>
//             </div>

//             <label className="block text-xs font-medium text-white/60">
//                 Confirm password
//                 <input
//                     className={field}
//                     type="password"
//                     value={confirmPassword}
//                     onChange={(e) =>
//                         updateField("confirmPassword", e.target.value, setConfirmPassword)
//                     }
//                     placeholder="Enter your password again"
//                     autoComplete="new-password"
//                     maxLength={128}
//                     required
//                 />
//                 <ErrorMessage fieldName="confirmPassword" />
//             </label>

//             {error && (
//                 <p
//                     role="alert"
//                     className="rounded-xl bg-red-400/10 px-3 py-2 text-sm text-red-300"
//                 >
//                     {error}
//                 </p>
//             )}

//             {success && (
//                 <p
//                     role="status"
//                     className="rounded-xl bg-emerald-400/10 px-3 py-2 text-sm text-emerald-300"
//                 >
//                     {success}
//                 </p>
//             )}

//             <Button
//                 variant="gold"
//                 className="w-full py-3"
//                 disabled={busy}
//             >
//                 {busy ? "Creating account..." : "Create account"}
//                 <ArrowRight size={16} />
//             </Button>

//             <div className="border-t border-white/10 pt-5 text-center">
//                 <p className="text-sm text-white/55">
//                     Already have an account?{" "}
//                     <Link
//                         href="/login"
//                         className="font-semibold text-gold-300 hover:underline"
//                     >
//                         Sign in
//                     </Link>
//                 </p>
//             </div>
//         </form>
//     );
// }
