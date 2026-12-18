
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useConfirm } from "@/components/ui/kit";
import {
    Archive,
    CheckCircle2,
    EyeOff,
    Loader2,
    RotateCcw,
} from "lucide-react";

type CourseStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

type Props = {
    courseId: string;
    status: CourseStatus;
    lessonCount: number;
    questionCount: number;
};

type ApiResponse = {
    error?: string;
    message?: string;
};

export function PublishCourseButton({
    courseId,
    status,
    lessonCount,
    questionCount,
}: Props) {
    const router = useRouter();
    const askConfirm = useConfirm();
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [isPending, startTransition] = useTransition();

    const canPublish = lessonCount > 0 && questionCount > 0;

    async function changeStatus(nextStatus: CourseStatus) {
        if (nextStatus === "PUBLISHED" && !canPublish) return;

        const confirmations: Record<CourseStatus, string> = {
            PUBLISHED:
                "Publish this course for all active members of this company?",
            DRAFT:
                "Unpublish this course? Learners will lose access, but all existing progress, quiz scores and enrollments will be preserved.",
            ARCHIVED:
                "Archive this course? It will become unavailable to learners. All existing progress, quiz scores and enrollments will be preserved.",
        };

        if (!(await askConfirm({ title: nextStatus === "PUBLISHED" ? "Publish course?" : nextStatus === "DRAFT" ? "Unpublish course?" : "Archive course?", message: confirmations[nextStatus], confirmLabel: nextStatus === "PUBLISHED" ? "Publish" : nextStatus === "DRAFT" ? "Unpublish" : "Archive", danger: nextStatus !== "PUBLISHED" }))) return;

        setError("");
        setSuccess("");

        startTransition(async () => {
            try {
                const response = await fetch(
                    `/api/v1/courses/${encodeURIComponent(courseId)}`,
                    {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({ status: nextStatus }),
                    },
                );

                const result = (await response.json()) as ApiResponse;

                if (!response.ok) {
                    throw new Error(
                        result.error ||
                        result.message ||
                        "Unable to update course status.",
                    );
                }

                const messages: Record<CourseStatus, string> = {
                    PUBLISHED: "Course published successfully.",
                    DRAFT: "Course unpublished. Learner records are preserved.",
                    ARCHIVED: "Course archived. Learner records are preserved.",
                };

                setSuccess(messages[nextStatus]);
                router.refresh();
            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to update course status.",
                );
            }
        });
    }

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-end gap-2">
                {status === "DRAFT" && (
                    <>
                        <button
                            type="button"
                            onClick={() => changeStatus("PUBLISHED")}
                            disabled={!canPublish || isPending}
                            className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-sm font-semibold text-navy-900 transition hover:bg-gold-300 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            {isPending ? (
                                <Loader2 size={16} className="animate-spin" />
                            ) : (
                                <CheckCircle2 size={16} />
                            )}
                            Publish course
                        </button>

                        <button
                            type="button"
                            onClick={() => changeStatus("ARCHIVED")}
                            disabled={isPending}
                            className="inline-flex items-center gap-2 rounded-xl border border-red-400/30 px-3 py-2.5 text-sm text-red-300 transition hover:bg-red-400/10 disabled:opacity-40"
                        >
                            <Archive size={15} />
                            Archive
                        </button>
                    </>
                )}

                {status === "PUBLISHED" && (
                    <>
                        <button
                            type="button"
                            onClick={() => changeStatus("DRAFT")}
                            disabled={isPending}
                            className="inline-flex items-center gap-2 rounded-xl border border-gold-400/30 px-3 py-2.5 text-sm text-gold-700 transition hover:bg-gold-400/10 disabled:opacity-40"
                        >
                            <EyeOff size={15} />
                            Unpublish
                        </button>

                        <button
                            type="button"
                            onClick={() => changeStatus("ARCHIVED")}
                            disabled={isPending}
                            className="inline-flex items-center gap-2 rounded-xl border border-red-400/30 px-3 py-2.5 text-sm text-red-300 transition hover:bg-red-400/10 disabled:opacity-40"
                        >
                            <Archive size={15} />
                            Archive
                        </button>
                    </>
                )}

                {status === "ARCHIVED" && (
                    <button
                        type="button"
                        onClick={() => changeStatus("DRAFT")}
                        disabled={isPending}
                        className="inline-flex items-center gap-2 rounded-xl border border-gold-400/30 px-3 py-2.5 text-sm text-gold-700 transition hover:bg-gold-400/10 disabled:opacity-40"
                    >
                        <RotateCcw size={15} />
                        Restore to draft
                    </button>
                )}
            </div>

            {status === "DRAFT" && !canPublish && (
                <p className="text-xs text-white/65">
                    Add at least one lesson and one quiz question to publish.
                </p>
            )}

            {error && (
                <p className="text-sm text-red-300">{error}</p>
            )}

            {success && (
                <p className="text-sm text-green-300">{success}</p>
            )}
        </div>
    );
}
