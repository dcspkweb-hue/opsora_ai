"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowLeft,
    BookOpen,
    Plus,
    RefreshCw,
} from "lucide-react";

import type { CourseSummary } from "@/modules/academy/service";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";

type Props = {
    courses: CourseSummary[];
};

type CreateCourseResponse = {
    id?: string;
    error?: string;
    message?: string;
};

const statusTone = {
    DRAFT: "gold",
    PUBLISHED: "green",
    ARCHIVED: "red",
} as const;

export function AcademyManageView({ courses }: Props) {
    const router = useRouter();

    const [title, setTitle] = useState("");
    const [category, setCategory] = useState("");
    const [description, setDescription] = useState("");
    const [passScore, setPassScore] = useState("70");

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [isPending, startTransition] = useTransition();

    async function handleCreateCourse(
        event: React.FormEvent<HTMLFormElement>,
    ) {
        event.preventDefault();

        setError("");
        setSuccess("");

        const parsedPassScore = Number(passScore);

        if (
            !Number.isInteger(parsedPassScore) ||
            parsedPassScore < 1 ||
            parsedPassScore > 100
        ) {
            setError("Pass score must be between 1 and 100.");
            return;
        }

        startTransition(async () => {
            try {
                const response = await fetch("/api/v1/courses", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        title,
                        category: category || undefined,
                        description: description || undefined,
                        passScore: parsedPassScore,
                    }),
                });

                const result =
                    (await response.json()) as CreateCourseResponse;

                if (!response.ok) {
                    throw new Error(
                        result.error ||
                        result.message ||
                        "Unable to create course.",
                    );
                }

                setTitle("");
                setCategory("");
                setDescription("");
                setPassScore("70");

                setSuccess(
                    "Course created successfully. It is currently a draft.",
                );

                router.refresh();
            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Something went wrong while creating the course.",
                );
            }
        });
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <Link
                        href="/academy"
                        className="mb-3 inline-flex items-center gap-2 text-sm text-white/55 transition hover:text-gold-300"
                    >
                        <ArrowLeft size={15} />
                        Back to Academy
                    </Link>

                    <h1 className="text-2xl font-semibold">
                        Manage Academy
                    </h1>

                    <p className="mt-1 text-sm text-white/55">
                        Create and manage company-wide training courses.
                    </p>
                </div>

                <Button
                    variant="glass"
                    onClick={() => router.refresh()}
                >
                    <RefreshCw size={14} />
                    Refresh
                </Button>
            </div>

            <GlassCard
                title="Create a course"
                icon={<Plus size={16} />}
            >
                <form
                    onSubmit={handleCreateCourse}
                    className="space-y-4"
                >
                    <div className="grid gap-4 md:grid-cols-2">
                        <label className="space-y-2">
                            <span className="text-sm text-white/70">
                                Course title
                            </span>

                            <input
                                required
                                minLength={2}
                                maxLength={160}
                                value={title}
                                onChange={(event) => setTitle(event.target.value)}
                                placeholder="e.g. Workplace Safety Training"
                                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-gold-400/60"
                            />
                        </label>

                        <label className="space-y-2">
                            <span className="text-sm text-white/70">
                                Category
                            </span>

                            <input
                                maxLength={80}
                                value={category}
                                onChange={(event) => setCategory(event.target.value)}
                                placeholder="e.g. Compliance, Skills, Safety"
                                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-gold-400/60"
                            />
                        </label>
                    </div>

                    <label className="block space-y-2">
                        <span className="text-sm text-white/70">
                            Description
                        </span>

                        <textarea
                            rows={4}
                            maxLength={5000}
                            value={description}
                            onChange={(event) => setDescription(event.target.value)}
                            placeholder="Describe what employees will learn..."
                            className="w-full resize-y rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-gold-400/60"
                        />
                    </label>

                    <label className="block max-w-xs space-y-2">
                        <span className="text-sm text-white/70">
                            Quiz pass score (%)
                        </span>

                        <input
                            type="number"
                            min={1}
                            max={100}
                            step={1}
                            required
                            value={passScore}
                            onChange={(event) => setPassScore(event.target.value)}
                            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white outline-none transition focus:border-gold-400/60"
                        />
                    </label>

                    {error && (
                        <p className="rounded-xl border border-red-400/20 bg-red-400/10 px-3 py-2 text-sm text-red-300">
                            {error}
                        </p>
                    )}

                    {success && (
                        <p className="rounded-xl border border-green-400/20 bg-green-400/10 px-3 py-2 text-sm text-green-300">
                            {success}
                        </p>
                    )}

                    <Button
                        variant="gold"
                        onClick={() => {
                            // Submission is handled by the form.
                        }}
                    >
                        <span className="inline-flex items-center gap-2">
                            <Plus size={15} />
                            Create draft course
                        </span>
                    </Button>

                    <button
                        type="submit"
                        disabled={isPending}
                        className="ml-2 rounded-xl border border-gold-400/30 bg-gold-400/10 px-4 py-2.5 text-sm font-medium text-gold-200 transition hover:bg-gold-400/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isPending ? "Creating..." : "Submit course"}
                    </button>
                </form>
            </GlassCard>

            <GlassCard
                title={`Company courses (${courses.length})`}
                icon={<BookOpen size={16} />}
            >
                {courses.length === 0 ? (
                    <div className="py-8 text-center">
                        <BookOpen
                            size={30}
                            className="mx-auto mb-3 text-gold-300"
                        />

                        <p className="font-medium">
                            No courses created yet
                        </p>

                        <p className="mt-1 text-sm text-white/50">
                            Create your first draft course above.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {courses.map((course) => (
                            <div
                                key={course.id}
                                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.025] p-4"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h3 className="font-medium">
                                            {course.title}
                                        </h3>

                                        <Badge tone={statusTone[course.status]}>
                                            {course.status}
                                        </Badge>
                                        <Link
                                            href={`/academy/manage/${course.id}`}
                                            className="inline-flex items-center gap-2 rounded-lg border border-gold-400/30 px-3 py-2 text-sm text-gold-200 transition hover:bg-gold-400/10"
                                        >
                                            Edit course
                                        </Link>
                                    </div>

                                    <p className="mt-1 text-sm text-white/50">
                                        {course.category || "Uncategorized"}
                                    </p>

                                    <p className="mt-2 text-xs text-white/45">
                                        {course.lessonCount} lessons ·{" "}
                                        {course.questionCount} quiz questions ·{" "}
                                        {course.enrolled} enrollments
                                    </p>
                                </div>

                                <div className="text-right">
                                    <p className="text-sm font-medium">
                                        {course.passScore}% pass score
                                    </p>

                                    <p className="mt-1 text-xs text-white/45">
                                        {course.completed} completed
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </GlassCard>
        </div>
    );
}