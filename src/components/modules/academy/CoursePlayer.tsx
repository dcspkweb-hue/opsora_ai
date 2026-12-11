
"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  PlayCircle,
  RotateCcw,
  Trophy,
} from "lucide-react";
import type { CourseDetail } from "@/modules/academy/service";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Progress, useToast } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

type QuizResult = {
  score: number;
  passed: boolean;
};

type ApiResponse = {
  error?: string;
  message?: string;
  progress?: number;
  completedLessonIds?: string[];
  score?: number;
  passed?: boolean;
};

export function CoursePlayer({ course }: { course: CourseDetail }) {
  const toast = useToast();

  const [step, setStep] = useState(() => {
    const firstIncomplete = course.lessons.findIndex(
      (lesson) => !course.completedLessonIds.includes(lesson.id),
    );
    return firstIncomplete === -1 ? 0 : firstIncomplete;
  });

  const [done, setDone] = useState<Set<string>>(
    () => new Set(course.completedLessonIds),
  );

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [isSavingLesson, setIsSavingLesson] = useState(false);
  const [isSubmittingQuiz, setIsSubmittingQuiz] = useState(false);

  const onQuiz = step >= course.lessons.length;
  const allLessonsCompleted = course.lessons.every((lesson) =>
    done.has(lesson.id),
  );

  const progress =
    course.lessons.length > 0
      ? Math.round((done.size / course.lessons.length) * 100)
      : course.myProgress;

  const go = (nextStep: number) => {
    setStep(Math.max(0, Math.min(nextStep, course.lessons.length)));
  };

  const currentLesson = course.lessons[step];

  async function completeCurrentLesson() {
    if (!currentLesson || isSavingLesson || done.has(currentLesson.id)) {
      return;
    }

    setIsSavingLesson(true);

    try {
      const response = await fetch(
        `/api/v1/courses/${encodeURIComponent(course.id)}/progress`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            lessonId: currentLesson.id,
          }),
        },
      );

      const data = (await response.json().catch(() => null)) as ApiResponse | null;

      if (!response.ok) {
        throw new Error(
          data?.error || data?.message || "Could not save lesson progress.",
        );
      }

      setDone((previous) => {
        const next = new Set(previous);
        next.add(currentLesson.id);

        if (data?.completedLessonIds) {
          return new Set(data.completedLessonIds);
        }

        return next;
      });

      toast("Lesson progress saved.");

      go(step + 1);
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Something went wrong while saving progress.",
      );
    } finally {
      setIsSavingLesson(false);
    }
  }

  async function submitQuiz() {
    if (
      isSubmittingQuiz ||
      course.quiz.length === 0 ||
      !allLessonsCompleted ||
      course.quiz.some((question) => answers[question.id] === undefined)
    ) {
      return;
    }

    setIsSubmittingQuiz(true);

    try {
      const response = await fetch(
        `/api/v1/courses/${encodeURIComponent(course.id)}/quiz`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            answers: course.quiz.map((question) => ({
              questionId: question.id,
              selectedIndex: answers[question.id],
            })),
          }),
        },
      );

      const data = (await response.json().catch(() => null)) as ApiResponse | null;

      if (!response.ok) {
        throw new Error(
          data?.error || data?.message || "Could not submit your quiz.",
        );
      }

      if (
        typeof data?.score !== "number" ||
        typeof data.passed !== "boolean"
      ) {
        throw new Error("The server returned an invalid quiz result.");
      }

      setResult({
        score: data.score,
        passed: data.passed,
      });

      if (data.passed) {
        toast("Congratulations! You completed the course.");
      } else {
        toast("Quiz submitted. You can try again.");
      }
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Something went wrong while submitting the quiz.",
      );
    } finally {
      setIsSubmittingQuiz(false);
    }
  }

  return (
    <div className="space-y-4">
      <Link
        href="/academy"
        className="inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white"
      >
        <ArrowLeft size={15} /> All courses
      </Link>

      <div className="grid grid-cols-12 gap-4">
        <GlassCard
          className="col-span-12 lg:col-span-4 xl:col-span-3"
          delay={60}
          title="Lessons"
          bodyClassName="space-y-2"
        >
          {course.lessons.map((lesson, index) => (
            <button
              key={lesson.id}
              onClick={() => go(index)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm transition",
                step === index
                  ? "bg-white text-navy-900"
                  : "glass-inset hover:bg-white/[0.08]",
              )}
            >
              {done.has(lesson.id) ? (
                <CheckCircle2 size={16} className="text-emerald-400" />
              ) : (
                <PlayCircle
                  size={16}
                  className={
                    step === index ? "text-navy-700" : "text-gold-300"
                  }
                />
              )}

              <span className="flex-1">
                {index + 1}. {lesson.title}
              </span>

              <span className="flex items-center gap-1 text-[11px] opacity-60">
                <Clock size={11} />
                {lesson.durationMinutes}m
              </span>
            </button>
          ))}

          <button
            onClick={() => go(course.lessons.length)}
            disabled={!allLessonsCompleted}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40",
              onQuiz
                ? "border-gold-400 bg-gold-400 text-navy-900"
                : "border-gold-400/40 text-gold-300 hover:bg-gold-400/10",
            )}
          >
            <Trophy size={16} /> Final quiz ({course.quiz.length})
          </button>

          <div className="pt-2">
            <div className="mb-1 flex justify-between text-xs text-white/55">
              <span>Your progress</span>
              <span>{progress}%</span>
            </div>
            <Progress value={progress} />
          </div>
        </GlassCard>

        <GlassCard
          className="col-span-12 lg:col-span-8 xl:col-span-9"
          delay={140}
        >
          {!onQuiz && currentLesson ? (
            <article key={currentLesson.id} className="space-y-5 animate-reveal">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="gold">
                  Lesson {step + 1} of {course.lessons.length}
                </Badge>

                <span className="text-xs text-white/50">
                  {currentLesson.durationMinutes} min
                </span>

                {done.has(currentLesson.id) && (
                  <Badge tone="green">Completed</Badge>
                )}
              </div>

              {course.materials.length > 0 && (
                <section className="mb-6 space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div>
                    <h3 className="font-semibold">Course resources</h3>
                    <p className="mt-1 text-xs text-white/45">
                      Shared documents and videos for this entire course.
                    </p>
                  </div>

                  <div className="space-y-2">
                    {course.materials.map((material) => (
                      <a
                        key={material.id}
                        href={`/api/v1/courses/${encodeURIComponent(course.id)}/materials/${encodeURIComponent(material.id)}/download`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm transition hover:bg-white/[0.08]"
                      >
                        {material.type === "VIDEO" ? (
                          <PlayCircle size={18} className="text-gold-300" />
                        ) : (
                          <BookOpenIcon />
                        )}

                        <span className="min-w-0 flex-1 truncate">
                          {material.title}
                        </span>

                        <span className="text-xs text-white/45">
                          {material.type}
                        </span>
                      </a>
                    ))}
                  </div>
                </section>
              )}

              <h2 className="text-2xl font-bold">{currentLesson.title}</h2>

              <div className="max-w-3xl whitespace-pre-wrap text-[15px] leading-relaxed text-white/80">
                {currentLesson.content}
              </div>

              {currentLesson.materials.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-semibold">Lesson materials</h3>

                  {currentLesson.materials.map((material) => (
                    <a
                      key={material.id}
                      // href={material.secureUrl}
                      href={`/api/v1/courses/${encodeURIComponent(course.id)}/materials/${encodeURIComponent(material.id)}/download`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-sm transition hover:bg-white/[0.08]"
                    >
                      {material.type === "VIDEO" ? (
                        <PlayCircle size={18} className="text-gold-300" />
                      ) : (
                        <BookOpenIcon />
                      )}

                      <span className="flex-1">{material.title}</span>

                      <span className="text-xs text-white/45">
                        {material.type}
                      </span>
                    </a>
                  ))}
                </div>
              )}

              <div className="flex justify-between">
                <Button
                  disabled={step === 0 || isSavingLesson}
                  onClick={() => go(step - 1)}
                >
                  Previous
                </Button>

                <Button
                  variant="gold"
                  disabled={isSavingLesson}
                  onClick={completeCurrentLesson}
                >
                  {isSavingLesson
                    ? "Saving..."
                    : done.has(currentLesson.id)
                      ? step + 1 < course.lessons.length
                        ? "Next lesson"
                        : "Start quiz"
                      : step + 1 < course.lessons.length
                        ? "Complete & next"
                        : "Complete & start quiz"}
                </Button>
              </div>
            </article>
          ) : result ? (
            <div className="py-10 text-center animate-reveal">
              <div
                className={cn(
                  "mx-auto grid size-20 place-items-center rounded-full",
                  result.passed
                    ? "bg-emerald-400/20 text-emerald-300"
                    : "bg-gold-400/20 text-gold-300",
                )}
              >
                {result.passed ? (
                  <Trophy size={36} />
                ) : (
                  <RotateCcw size={34} />
                )}
              </div>

              <h2 className="mt-4 text-2xl font-bold">
                {result.passed ? "Course completed!" : "Almost there"}
              </h2>

              <p className="mt-2 text-white/65">
                You scored {result.score}%. Pass mark is {course.passScore}%.
              </p>

              {!result.passed && (
                <Button
                  variant="gold"
                  className="mt-6"
                  onClick={() => {
                    setResult(null);
                    setAnswers({});
                  }}
                >
                  Try again
                </Button>
              )}
            </div>
          ) : (
            <form
              className="space-y-6 animate-reveal"
              onSubmit={(event) => {
                event.preventDefault();
                submitQuiz();
              }}
            >
              <h2 className="text-2xl font-bold">Final quiz</h2>

              {course.quiz.map((question, index) => (
                <fieldset key={question.id}>
                  <legend className="mb-2 font-medium">
                    {index + 1}. {question.question}
                  </legend>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {question.options.map((option, optionIndex) => (
                      <label
                        key={`${question.id}-${optionIndex}`}
                        className={cn(
                          "flex cursor-pointer items-center gap-2 rounded-2xl border px-4 py-3 text-sm transition",
                          answers[question.id] === optionIndex
                            ? "border-gold-400 bg-gold-400/15"
                            : "border-white/10 bg-white/[0.04] hover:bg-white/[0.08]",
                        )}
                      >
                        <input
                          type="radio"
                          name={question.id}
                          className="accent-[#FBAE44]"
                          checked={answers[question.id] === optionIndex}
                          onChange={() =>
                            setAnswers((previous) => ({
                              ...previous,
                              [question.id]: optionIndex,
                            }))
                          }
                        />

                        {option}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}

              <Button
                variant="gold"
                type="submit"
                disabled={
                  isSubmittingQuiz ||
                  course.quiz.length === 0 ||
                  !allLessonsCompleted ||
                  Object.keys(answers).length !== course.quiz.length
                }
              >
                {isSubmittingQuiz ? "Submitting..." : "Submit answers"}
              </Button>
            </form>
          )}
        </GlassCard>
      </div>
    </div>
  );
}

function BookOpenIcon() {
  return <PlayCircle size={18} className="text-gold-300" />;
}
