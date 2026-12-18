
"use client";

import { useState, useTransition } from "react";
import { useServerState } from "@/lib/use-server-state";
import { Plus, Save, Pencil, X } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/primitives";

type Lesson = {
    id: string;
    title: string;
    content: string;
    durationMinutes: number;
    order: number;
    materials: { id: string }[];
};

type Props = {
    courseId: string;
    initialLessons: Lesson[];
    courseStatus: "DRAFT" | "PUBLISHED" | "ARCHIVED";
};

const emptyForm = {
    title: "",
    content: "",
    durationMinutes: "0",
    order: "",
};

export function LessonManager({
    courseId,
    initialLessons,
    courseStatus,
}: Props) {
    const [lessons, setLessons] = useServerState(initialLessons);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [isPending, startTransition] = useTransition();

    const isDraft = courseStatus === "DRAFT";

    function resetForm() {
        setEditingId(null);
        setForm(emptyForm);
        setError("");
    }

    function editLesson(lesson: Lesson) {
        setEditingId(lesson.id);
        setForm({
            title: lesson.title,
            content: lesson.content,
            durationMinutes: String(lesson.durationMinutes),
            order: String(lesson.order),
        });
        setError("");
        setSuccess("");
    }

    async function submitLesson(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setSuccess("");

        const durationMinutes = Number(form.durationMinutes);
        const order = form.order.trim() ? Number(form.order) : undefined;

        if (
            !Number.isInteger(durationMinutes) ||
            durationMinutes < 0 ||
            durationMinutes > 10000
        ) {
            setError("Enter a valid duration between 0 and 10000 minutes.");
            return;
        }

        if (
            order !== undefined &&
            (!Number.isInteger(order) || order < 1)
        ) {
            setError("Lesson order must be a positive whole number.");
            return;
        }

        startTransition(async () => {
            try {
                const isEditing = Boolean(editingId);
                const endpoint = isEditing
                    ? `/api/v1/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(editingId!)}`
                    : `/api/v1/courses/${encodeURIComponent(courseId)}/lessons`;

                const response = await fetch(endpoint, {
                    method: isEditing ? "PATCH" : "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        title: form.title,
                        content: form.content,
                        durationMinutes,
                        ...(order !== undefined ? { order } : {}),
                    }),
                });

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.error || result.message || "Unable to save lesson.",
                    );
                }

                if (isEditing) {
                    setLessons((current) =>
                        current.map((lesson) =>
                            lesson.id === editingId
                                ? { ...lesson, ...result }
                                : lesson,
                        ),
                    );
                    setSuccess("Lesson updated successfully.");
                } else {
                    setLessons((current) =>
                        [...current, { ...result, materials: [] }].sort(
                            (a, b) => a.order - b.order,
                        ),
                    );
                    setSuccess("Lesson created successfully.");
                }

                resetForm();
            } catch (err) {
                setError(
                    err instanceof Error ? err.message : "Unable to save lesson.",
                );
            }
        });
    }

    return (
        <GlassCard title="Lesson management" icon={<Plus size={15} />}>
            {!isDraft && (
                <p className="mb-4 rounded-xl border border-gold-400/20 bg-gold-400/10 p-3 text-sm text-gold-700">
                    Only draft courses can be modified. Change the course status to
                    DRAFT before editing lessons.
                </p>
            )}

            {isDraft && (
                <form onSubmit={submitLesson} className="mb-6 space-y-4">
                    <h3 className="font-medium">
                        {editingId ? "Edit lesson" : "Add a lesson"}
                    </h3>

                    <label className="block space-y-2">
                        <span className="text-sm text-white/80">Lesson title</span>
                        <input
                            required
                            minLength={2}
                            maxLength={160}
                            value={form.title}
                            onChange={(e) =>
                                setForm((current) => ({ ...current, title: e.target.value }))
                            }
                            placeholder="Introduction to the course"
                            className="w-full rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                        />
                    </label>

                    <label className="block space-y-2">
                        <span className="text-sm text-white/80">Lesson content</span>
                        <textarea
                            required
                            minLength={1}
                            maxLength={50000}
                            rows={7}
                            value={form.content}
                            onChange={(e) =>
                                setForm((current) => ({ ...current, content: e.target.value }))
                            }
                            placeholder="Write the lesson content..."
                            className="w-full resize-y rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                        />
                    </label>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="space-y-2">
                            <span className="text-sm text-white/80">Duration (minutes)</span>
                            <input
                                type="number"
                                min={0}
                                max={10000}
                                step={1}
                                value={form.durationMinutes}
                                onChange={(e) =>
                                    setForm((current) => ({
                                        ...current,
                                        durationMinutes: e.target.value,
                                    }))
                                }
                                className="w-full rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                            />
                        </label>

                        <label className="space-y-2">
                            <span className="text-sm text-white/80">
                                Display order {editingId ? "" : "(optional)"}
                            </span>
                            <input
                                type="number"
                                min={1}
                                step={1}
                                value={form.order}
                                onChange={(e) =>
                                    setForm((current) => ({ ...current, order: e.target.value }))
                                }
                                placeholder="Automatically assigned"
                                className="w-full rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                            />
                        </label>
                    </div>

                    {error && (
                        <p role="alert" className="text-sm text-red-300">{error}</p>
                    )}

                    {success && (
                        <p className="text-sm text-green-300">{success}</p>
                    )}

                    <div className="flex flex-wrap gap-2">
                        <button
                            type="submit"
                            disabled={isPending}
                            className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-gold-300 disabled:opacity-50"
                        >
                            <Save size={15} />
                            {isPending
                                ? "Saving..."
                                : editingId
                                    ? "Save changes"
                                    : "Create lesson"}
                        </button>

                        {editingId && (
                            <Button variant="glass" onClick={resetForm}>
                                <X size={15} /> Cancel
                            </Button>
                        )}
                    </div>
                </form>
            )}

            <div className="space-y-3">
                {lessons.length === 0 ? (
                    <p className="py-5 text-sm text-white/65">
                        No lessons added yet.
                    </p>
                ) : (
                    lessons
                        .slice()
                        .sort((a, b) => a.order - b.order)
                        .map((lesson) => (
                            <div
                                key={lesson.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-4"
                            >
                                <div className="min-w-0 flex-1">
                                    <h4 className="font-medium">
                                        {lesson.order}. {lesson.title}
                                    </h4>
                                    <p className="mt-1 text-xs text-white/65">
                                        {lesson.durationMinutes} minutes ·{" "}
                                        {lesson.materials.length} materials
                                    </p>
                                    <p className="mt-2 line-clamp-2 text-sm text-white/65">
                                        {lesson.content}
                                    </p>
                                </div>

                                {isDraft && (
                                    <button
                                        type="button"
                                        onClick={() => editLesson(lesson)}
                                        className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-white/80 hover:border-gold-400/40 hover:text-gold-700"
                                    >
                                        <Pencil size={14} /> Edit
                                    </button>
                                )}
                            </div>
                        ))
                )}
            </div>
        </GlassCard>
    );
}
