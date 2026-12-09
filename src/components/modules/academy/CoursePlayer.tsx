"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, PlayCircle, RotateCcw, Trophy } from "lucide-react";
import type { CourseCard } from "@/modules/academy/demo";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Progress, useToast } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

/** Lesson player + quiz. Grading here is for the demo; the real API grades on the server (answers never reach the client). */
export function CoursePlayer({ course }: { course: CourseCard }) {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{ score: number; passed: boolean } | null>(null);
  const onQuiz = step >= course.lessons.length;
  const progress = Math.round(((done.size + (result?.passed ? 1 : 0)) / (course.lessons.length + 1)) * 100);

  const go = (n: number) => {
    if (n > step && step < course.lessons.length) setDone((d) => new Set(d).add(step));
    setStep(n);
  };
  const submit = () => {
    const correct = course.quiz.filter((q) => answers[q.id] === q.correct).length;
    const score = Math.round((correct / course.quiz.length) * 100);
    const passed = score >= course.passScore;
    setResult({ score, passed });
    toast(passed ? "Course completed · certificate issued" : "Not quite. Review the lessons and try again");
  };

  return (
    <div className="space-y-4">
      <Link href="/academy" className="inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white">
        <ArrowLeft size={15} /> All courses
      </Link>
      <div className="grid grid-cols-12 gap-4">
        <GlassCard className="col-span-12 lg:col-span-4 xl:col-span-3" delay={60} title="Lessons" bodyClassName="space-y-2">
          {course.lessons.map((l, i) => (
            <button key={l.id} onClick={() => go(i)} className={cn("flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm transition", step === i ? "bg-white text-navy-900" : "glass-inset hover:bg-white/[0.08]")}>
              {done.has(i) ? <CheckCircle2 size={16} className="text-emerald-400" /> : <PlayCircle size={16} className={step === i ? "text-navy-700" : "text-gold-300"} />}
              <span className="flex-1">{i + 1}. {l.title}</span>
              <span className="flex items-center gap-1 text-[11px] opacity-60"><Clock size={11} />{l.minutes}m</span>
            </button>
          ))}
          <button onClick={() => go(course.lessons.length)} className={cn("flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-sm font-semibold transition", onQuiz ? "border-gold-400 bg-gold-400 text-navy-900" : "border-gold-400/40 text-gold-300 hover:bg-gold-400/10")}>
            <Trophy size={16} /> Final quiz ({course.quiz.length})
          </button>
          <div className="pt-2">
            <div className="mb-1 flex justify-between text-xs text-white/55"><span>Your progress</span><span>{progress}%</span></div>
            <Progress value={progress} />
          </div>
        </GlassCard>

        <GlassCard className="col-span-12 lg:col-span-8 xl:col-span-9" delay={140}>
          {!onQuiz ? (
            <article key={step} className="space-y-5 animate-reveal">
              <div className="glass-inset grid aspect-[16/6] place-items-center rounded-3xl bg-[radial-gradient(circle_at_70%_30%,rgba(251,174,68,0.22),transparent_60%)]">
                <div className="text-center text-sm text-white/60">
                  <PlayCircle className="mx-auto mb-2 text-gold-300" size={40} />
                  Video / voice lesson · English &amp; Urdu audio
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="gold">Lesson {step + 1} of {course.lessons.length}</Badge>
                <span className="text-xs text-white/50">{course.lessons[step].minutes} min read</span>
              </div>
              <h2 className="text-2xl font-bold">{course.lessons[step].title}</h2>
              <p className="max-w-3xl text-[15px] leading-relaxed text-white/80">{course.lessons[step].body}</p>
              <div className="flex justify-between">
                <Button disabled={step === 0} onClick={() => go(step - 1)}>Previous</Button>
                <Button variant="gold" onClick={() => go(step + 1)}>{step + 1 < course.lessons.length ? "Next lesson" : "Start quiz"}</Button>
              </div>
            </article>
          ) : result ? (
            <div className="py-10 text-center animate-reveal">
              <div className={cn("mx-auto grid size-20 place-items-center rounded-full", result.passed ? "bg-emerald-400/20 text-emerald-300" : "bg-gold-400/20 text-gold-300")}>
                {result.passed ? <Trophy size={36} /> : <RotateCcw size={34} />}
              </div>
              <h2 className="mt-4 text-2xl font-bold">{result.passed ? "Course completed!" : "Almost there"}</h2>
              <p className="mt-2 text-white/65">You scored {result.score}%. Pass mark is {course.passScore}%.</p>
              {!result.passed && <Button variant="gold" className="mt-6" onClick={() => { setResult(null); setAnswers({}); }}>Try again</Button>}
            </div>
          ) : (
            <form className="space-y-6 animate-reveal" onSubmit={(e) => { e.preventDefault(); submit(); }}>
              <h2 className="text-2xl font-bold">Final quiz</h2>
              {course.quiz.map((q, i) => (
                <fieldset key={q.id}>
                  <legend className="mb-2 font-medium">{i + 1}. {q.text}</legend>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {q.options.map((o, oi) => (
                      <label key={o} className={cn("flex cursor-pointer items-center gap-2 rounded-2xl border px-4 py-3 text-sm transition", answers[q.id] === oi ? "border-gold-400 bg-gold-400/15" : "border-white/10 bg-white/[0.04] hover:bg-white/[0.08]")}>
                        <input type="radio" name={q.id} className="accent-[#FBAE44]" checked={answers[q.id] === oi} onChange={() => setAnswers({ ...answers, [q.id]: oi })} />
                        {o}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <Button variant="gold" type="submit" disabled={Object.keys(answers).length < course.quiz.length}>Submit answers</Button>
            </form>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
