
"use client";

import { useState, type FormEvent } from "react";
import { useServerState } from "@/lib/use-server-state";
import {
    Plus,
    Save,
    Pencil,
    Trash2,
    X,
    FileQuestion,
} from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { useConfirm } from "@/components/ui/kit";

type QuizQuestion = {
    id: string;
    courseId: string;
    question: string;
    options: string[];
    correctIndex: number;
};

type Props = {
    courseId: string;
    initialQuestions: QuizQuestion[];
    courseStatus: "DRAFT" | "PUBLISHED" | "ARCHIVED";
};

const emptyForm = {
    question: "",
    options: ["", ""],
    correctIndex: 0,
};

export function QuizManager({
    courseId,
    initialQuestions,
    courseStatus,
}: Props) {
    const askConfirm = useConfirm();
    const [questions, setQuestions] = useServerState(initialQuestions);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const isDraft = courseStatus === "DRAFT";

    function resetForm() {
        setEditingId(null);
        setForm({
            ...emptyForm,
            options: ["", ""],
        });
        setError("");
    }

    function editQuestion(question: QuizQuestion) {
        setEditingId(question.id);
        setForm({
            question: question.question,
            options: [...question.options],
            correctIndex: question.correctIndex,
        });
        setError("");
        setSuccess("");
    }

    function addOption() {
        if (form.options.length >= 6) return;

        setForm((current) => ({
            ...current,
            options: [...current.options, ""],
        }));
    }

    function removeOption(index: number) {
        if (form.options.length <= 2) return;

        setForm((current) => {
            const nextOptions = current.options.filter(
                (_, optionIndex) => optionIndex !== index,
            );

            let nextCorrectIndex = current.correctIndex;

            if (index === current.correctIndex) {
                nextCorrectIndex = 0;
            } else if (index < current.correctIndex) {
                nextCorrectIndex -= 1;
            }

            return {
                ...current,
                options: nextOptions,
                correctIndex: nextCorrectIndex,
            };
        });
    }

    function updateOption(index: number, value: string) {
        setForm((current) => ({
            ...current,
            options: current.options.map((option, optionIndex) =>
                optionIndex === index ? value : option,
            ),
        }));
    }

    async function submitQuestion(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setSuccess("");

        const question = form.question.trim();
        const options = form.options.map((option) => option.trim());

        if (question.length < 5 || question.length > 2000) {
            setError("Question must contain between 5 and 2000 characters.");
            return;
        }

        if (options.length < 2 || options.length > 6) {
            setError("A question must have between 2 and 6 options.");
            return;
        }

        if (options.some((option) => !option || option.length > 500)) {
            setError("Every option must contain between 1 and 500 characters.");
            return;
        }

        if (
            !Number.isInteger(form.correctIndex) ||
            form.correctIndex < 0 ||
            form.correctIndex >= options.length
        ) {
            setError("Please select a valid correct answer.");
            return;
        }

        setIsSaving(true);

        try {
            const isEditing = Boolean(editingId);

            const endpoint = isEditing
                ? `/api/v1/courses/${encodeURIComponent(courseId)}/questions/${encodeURIComponent(editingId!)}`
                : `/api/v1/courses/${encodeURIComponent(courseId)}/questions`;

            const response = await fetch(endpoint, {
                method: isEditing ? "PATCH" : "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    question,
                    options,
                    correctIndex: form.correctIndex,
                }),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.error || result.message || "Unable to save quiz question.",
                );
            }

            const savedQuestion = result as QuizQuestion;

            if (isEditing) {
                setQuestions((current) =>
                    current.map((item) =>
                        item.id === editingId ? savedQuestion : item,
                    ),
                );
                setSuccess("Quiz question updated successfully.");
            } else {
                setQuestions((current) => [...current, savedQuestion]);
                setSuccess("Quiz question created successfully.");
            }

            resetForm();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to save quiz question.",
            );
        } finally {
            setIsSaving(false);
        }
    }

    async function deleteQuestion(questionId: string) {
        if (!(await askConfirm({ title: "Delete question?", message: "Are you sure you want to delete this question?", confirmLabel: "Delete" }))) {
            return;
        }

        setError("");
        setSuccess("");
        setDeletingId(questionId);

        try {
            const response = await fetch(
                `/api/v1/courses/${encodeURIComponent(courseId)}/questions/${encodeURIComponent(questionId)}`,
                {
                    method: "DELETE",
                },
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.error || result.message || "Unable to delete question.",
                );
            }

            setQuestions((current) =>
                current.filter((item) => item.id !== questionId),
            );

            if (editingId === questionId) {
                resetForm();
            }

            setSuccess("Quiz question deleted successfully.");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to delete question.",
            );
        } finally {
            setDeletingId(null);
        }
    }

    return (
        <GlassCard
            title="Quiz management"
            icon={<FileQuestion size={15} />}
        >
            {!isDraft && (
                <p className="mb-4 rounded-xl border border-gold-400/20 bg-gold-400/10 p-3 text-sm text-gold-700">
                    Only draft courses can be modified. Change the course status to
                    DRAFT before editing quiz questions.
                </p>
            )}

            {isDraft && (
                <form onSubmit={submitQuestion} className="mb-6 space-y-4">
                    <h3 className="font-medium">
                        {editingId ? "Edit quiz question" : "Add a quiz question"}
                    </h3>

                    <label className="block space-y-2">
                        <span className="text-sm text-white/80">Question</span>
                        <textarea
                            required
                            minLength={5}
                            maxLength={2000}
                            rows={3}
                            value={form.question}
                            onChange={(event) =>
                                setForm((current) => ({
                                    ...current,
                                    question: event.target.value,
                                }))
                            }
                            placeholder="What does HTML stand for?"
                            className="w-full rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                        />
                    </label>

                    <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium text-white/90">
                                Answer options
                            </span>
                            <span className="text-xs text-white/60">
                                {form.options.length}/6 options
                            </span>
                        </div>

                        {form.options.map((option, index) => (
                            <div
                                key={index}
                                className="flex items-center gap-2"
                            >
                                <input
                                    type="radio"
                                    name="correctAnswer"
                                    checked={form.correctIndex === index}
                                    onChange={() =>
                                        setForm((current) => ({
                                            ...current,
                                            correctIndex: index,
                                        }))
                                    }
                                    aria-label={`Mark option ${index + 1} as correct`}
                                    className="h-4 w-4 accent-yellow-400"
                                />

                                <input
                                    required
                                    maxLength={500}
                                    value={option}
                                    onChange={(event) =>
                                        updateOption(index, event.target.value)
                                    }
                                    placeholder={`Option ${index + 1}`}
                                    className="min-w-0 flex-1 rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-gold-500"
                                />

                                <button
                                    type="button"
                                    disabled={form.options.length <= 2}
                                    onClick={() => removeOption(index)}
                                    title="Remove option"
                                    className="rounded-lg p-2 text-white/65 hover:bg-red-400/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-25"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                        ))}

                        <p className="text-xs text-white/60">
                            Select the radio button beside the correct answer.
                        </p>

                        {form.options.length < 6 && (
                            <button
                                type="button"
                                onClick={addOption}
                                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-white/80 transition hover:border-gold-400/40 hover:text-gold-700"
                            >
                                <Plus size={14} />
                                Add option
                            </button>
                        )}
                    </div>

                    {error && (
                        <p role="alert" className="text-sm text-red-300">
                            {error}
                        </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex items-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-gold-300 disabled:opacity-50"
                        >
                            <Save size={15} />
                            {isSaving
                                ? "Saving..."
                                : editingId
                                    ? "Save changes"
                                    : "Create question"}
                        </button>

                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                disabled={isSaving}
                                className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-white/80 hover:border-white/25"
                            >
                                <X size={15} />
                                Cancel
                            </button>
                        )}
                    </div>
                </form>
            )}

            {error && !isDraft && (
                <p role="alert" className="mb-3 text-sm text-red-300">
                    {error}
                </p>
            )}

            {success && (
                <p className="mb-4 text-sm text-green-300">
                    {success}
                </p>
            )}

            <div className="space-y-3">
                {questions.length === 0 ? (
                    <p className="py-5 text-sm text-white/65">
                        No quiz questions have been added yet.
                    </p>
                ) : (
                    questions.map((question, index) => (
                        <div
                            key={question.id}
                            className="rounded-xl border border-white/10 bg-white/[0.025] p-4"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <p className="min-w-0 flex-1 font-medium">
                                    {index + 1}. {question.question}
                                </p>

                                {isDraft && (
                                    <div className="flex shrink-0 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => editQuestion(question)}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-sm text-white/80 hover:border-gold-400/40 hover:text-gold-700"
                                        >
                                            <Pencil size={14} />
                                            Edit
                                        </button>

                                        <button
                                            type="button"
                                            disabled={deletingId === question.id}
                                            onClick={() => deleteQuestion(question.id)}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/20 px-3 py-2 text-sm text-red-300 hover:bg-red-400/10 disabled:opacity-50"
                                        >
                                            <Trash2 size={14} />
                                            {deletingId === question.id ? "Deleting..." : "Delete"}
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                {question.options.map((option, optionIndex) => (
                                    <p
                                        key={optionIndex}
                                        className={`rounded-lg px-3 py-2 text-sm ${optionIndex === question.correctIndex
                                                ? "border border-green-400/20 bg-green-400/10 text-green-300"
                                                : "bg-white/5 text-white/70"
                                            }`}
                                    >
                                        {option}
                                        {optionIndex === question.correctIndex
                                            ? " · Correct answer"
                                            : ""}
                                    </p>
                                ))}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </GlassCard>
    );
}
