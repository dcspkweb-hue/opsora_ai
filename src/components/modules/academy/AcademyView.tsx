"use client";

import Link from "next/link";
import { BookOpen, GraduationCap, Plus } from "lucide-react";
import type { CourseSummary } from "@/modules/academy/service";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Progress, Stat } from "@/components/ui/kit";

const catTone: Record<string, "gold" | "navy" | "green" | "red"> = {
  Compliance: "gold",
  Skills: "navy",
  Onboarding: "green",
  Safety: "red",
};

type Props = {
  courses: CourseSummary[];
  canManage: boolean;
};

export function AcademyView({ courses, canManage }: Props) {
  const enrolled = courses.reduce((total, course) => total + course.enrolled, 0);
  const completed = courses.reduce((total, course) => total + course.completed, 0);
  const completionRate =
    enrolled > 0 ? Math.round((completed / enrolled) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Course library</h2>
          <p className="text-sm text-white/70">
            Training and knowledge-transfer resources for your company.
          </p>
        </div>

        {canManage && (
          <Button
            variant="gold"
            onClick={() => {
              window.location.assign("/academy/manage");
            }}
          >
            <Plus size={15} /> Manage courses
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Courses" value={courses.length} delay={50} />
        <Stat
          label="Member completions"
          value={completed}
          hint={`${enrolled} course enrollments`}
          delay={100}
        />
        <Stat
          label="Completion rate"
          value={`${completionRate}%`}
          hint="Across recorded enrollments"
          tone="good"
          delay={150}
        />
      </div>

      {courses.length === 0 ? (
        <GlassCard className="py-12 text-center">
          <BookOpen className="mx-auto mb-3 text-gold-700" size={34} />
          <h3 className="text-lg font-semibold">No courses available yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-white/70">
            Published company training courses will appear here. Ask an
            administrator to add the first course.
          </p>
        </GlassCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {courses.map((course, index) => (
            <Link
              key={course.id}
              href={`/academy/${course.id}`}
              className="group"
            >
              <GlassCard
                delay={100 + index * 50}
                className="h-full transition group-hover:-translate-y-0.5 group-hover:!border-gold-400/40"
                bodyClassName="flex flex-col gap-3"
              >
                <div className="glass-inset grid h-28 place-items-center rounded-2xl bg-[radial-gradient(circle_at_30%_20%,rgba(251,174,68,0.25),transparent_60%)]">
                  <BookOpen className="text-gold-700" size={30} />
                </div>

                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[15px] font-semibold leading-snug">
                    {course.title}
                  </h3>
                  <Badge tone={catTone[course.category] ?? "navy"}>
                    {course.category}
                  </Badge>
                </div>

                <p className="line-clamp-2 text-xs text-white/70">
                  {course.description || "Company training course"}
                </p>

                <p className="text-xs text-white/65">
                  {course.lessonCount} lessons · {course.questionCount} quiz
                  questions
                </p>

                {canManage && course.status !== "PUBLISHED" && (
                  <Badge tone={course.status === "DRAFT" ? "gold" : "red"}>
                    {course.status}
                  </Badge>
                )}

                <div className="mt-auto space-y-1.5">
                  <div className="flex justify-between text-xs text-white/70">
                    <span>Your progress</span>
                    <span>{course.myProgress}%</span>
                  </div>
                  <Progress value={course.myProgress} />
                  <div className="flex justify-between text-[11px] text-white/65">
                    <span>{course.completed} completed</span>
                    <span>{course.enrolled} enrolled</span>
                  </div>
                </div>
              </GlassCard>
            </Link>
          ))}
        </div>
      )}

      <GlassCard
        title="Company-wide learning"
        icon={<GraduationCap size={15} />}
        delay={100}
      >
        <p className="text-sm leading-relaxed text-white/80">
          Academy courses are shared across all branches of your active
          company. Employees and managers can access the same published
          knowledge-transfer materials, while owners and administrators manage
          the course library.
        </p>
      </GlassCard>
    </div>
  );
}