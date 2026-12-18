import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import {
    ArrowLeft,
    BookOpen,
    FileQuestion,
    Video,
} from "lucide-react";

import { Badge } from "@/components/ui/primitives";
import { GlassCard } from "@/components/ui/GlassCard";
import { getManageCourse } from "@/modules/academy/service";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { LessonManager } from "@/components/modules/academy/LessonManager";
import { QuizManager } from "@/components/modules/academy/QuizManager";
import { CourseMaterialManager } from "@/components/modules/academy/CourseMaterialManager";
import { PublishCourseButton } from "@/components/modules/academy/PublishCourseButton";

export const metadata: Metadata = {
    title: "Course Editor",
};
export const instant = false;

type Props = {
    params: Promise<{ id: string }>;
};

export default async function AcademyCourseManagePage({
    params,
}: Props) {
    const session = await getSession();

    if (!session) {
        redirect("/login");
    }

    if (!hasFeature(session, "academy")) {
      return <FeatureOff feature="academy" canManage={hasRole(session, "ADMIN")} />;
    }

    if (session.role !== "OWNER" && session.role !== "ADMIN") {
        redirect("/academy");
    }

    const { id } = await params;

    let course;

    try {
        course = await getManageCourse(session, id);
    } catch {
        notFound();
    }

    return (
        <div className="space-y-6">
            <Link
                href="/academy/manage"
                className="inline-flex items-center gap-2 text-sm text-white/70 transition hover:text-gold-700"
            >
                <ArrowLeft size={15} />
                Back to course management
            </Link>

            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-xs uppercase tracking-wider text-gold-700">
                        Academy course editor
                    </p>

                    <h1 className="mt-2 text-2xl font-semibold">
                        {course.title}
                    </h1>

                    <p className="mt-1 text-sm text-white/70">
                        {course.description || "No course description provided."}
                    </p>
                </div>

                <div className="flex flex-col items-end gap-3">
                    <Badge
                        tone={
                            course.status === "PUBLISHED"
                                ? "green"
                                : course.status === "DRAFT"
                                    ? "gold"
                                    : "red"
                        }
                    >
                        {course.status}
                    </Badge>

                    <PublishCourseButton
                        courseId={course.id}
                        status={course.status}
                        lessonCount={course.lessons.length}
                        questionCount={course.questions.length}
                    />
                </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <GlassCard title="Lessons" icon={<BookOpen size={15} />}>
                    <p className="text-2xl font-semibold">
                        {course.lessons.length}
                    </p>
                </GlassCard>

                <GlassCard
                    title="Quiz questions"
                    icon={<FileQuestion size={15} />}
                >
                    <p className="text-2xl font-semibold">
                        {course.questions.length}
                    </p>
                </GlassCard>

                <GlassCard title="Materials" icon={<Video size={15} />}>
                    <p className="text-2xl font-semibold">
                        {course.materials.length}
                    </p>
                </GlassCard>

                <GlassCard title="Pass score">
                    <p className="text-2xl font-semibold">
                        {course.passScore}%
                    </p>
                </GlassCard>
            </div>

            <GlassCard title="Course lessons" icon={<BookOpen size={15} />}>
                {course.lessons.length === 0 ? (
                    <p className="py-5 text-sm text-white/65">
                        No lessons have been added yet.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {course.lessons.map((lesson) => (
                            <div
                                key={lesson.id}
                                className="rounded-xl border border-white/10 bg-white/[0.025] p-4"
                            >
                                <div className="flex flex-wrap justify-between gap-2">
                                    <h3 className="font-medium">
                                        {lesson.order}. {lesson.title}
                                    </h3>

                                    <span className="text-xs text-white/65">
                                        {lesson.durationMinutes} minutes
                                    </span>
                                </div>

                                <p className="mt-2 line-clamp-2 text-sm text-white/65">
                                    {lesson.content}
                                </p>

                                <p className="mt-2 text-xs text-white/60">
                                    {lesson.materials.length} attached materials
                                </p>
                            </div>
                        ))}
                    </div>
                )}
            </GlassCard>

            <LessonManager
                courseId={course.id}
                initialLessons={course.lessons}
                courseStatus={course.status}
            />
            <QuizManager
                courseId={course.id}
                initialQuestions={course.questions}
                courseStatus={course.status}
            />

            <CourseMaterialManager
                courseId={course.id}
                initialMaterials={course.materials}
                lessons={course.lessons.map((lesson) => ({
                    id: lesson.id,
                    title: lesson.title,
                    order: lesson.order,
                }))}
                courseStatus={course.status}
            />

            {/* <GlassCard
                title="Quiz questions"
                icon={<FileQuestion size={15} />}
            >
                {course.questions.length === 0 ? (
                    <p className="py-5 text-sm text-white/65">
                        No quiz questions have been added yet.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {course.questions.map((question, index) => (
                            <div
                                key={question.id}
                                className="rounded-xl border border-white/10 bg-white/[0.025] p-4"
                            >
                                <p className="font-medium">
                                    {index + 1}. {question.question}
                                </p>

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
                        ))}
                    </div>
                )}
            </GlassCard> */}
        </div>
    );
}