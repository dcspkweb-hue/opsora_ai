import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageTitle } from "@/components/layout/PageTitle";
import { CoursePlayer } from "@/components/modules/academy/CoursePlayer";
import { getCourse } from "@/modules/academy/service";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { modules } from "@/config/brand";

export async function generateMetadata({
  params,
}: PageProps<"/academy/[id]">): Promise<Metadata> {
  const { id } = await params;
  const session = await getSession();

  if (!session) {
    return { title: "Course" };
  }

  const course = await getCourse(session, id);

  return { title: course?.title ?? "Course" };
}

export default function CoursePage({
  params,
}: PageProps<"/academy/[id]">) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <Course params={params} />
    </Suspense>
  );
}

async function Course({
  params,
}: {
  params: PageProps<"/academy/[id]">["params"];
}) {
  const { id } = await params;
  const session = await getSession();

  if (!session) redirect("/login");

  if (!hasFeature(session, "academy")) {
    return <FeatureOff feature="academy" canManage={hasRole(session, "ADMIN")} />;
  }

  const course = await getCourse(session, id);

  if (!course) notFound();

  return (
    <>
      <PageTitle
        eyebrow={modules.academy.name}
        title={course.title}
        subtitle={course.description}
      />
      <CoursePlayer course={course} />
    </>
  );
}

function CourseSkeleton() {
  return (
    <div className="space-y-4">
      <Link
        href="/academy"
        className="inline-flex items-center gap-1.5 text-sm text-white/70"
      >
        <ArrowLeft size={15} /> All courses
      </Link>
      <div className="skeleton h-9 w-72 rounded-full" />
      <div className="grid grid-cols-12 gap-4">
        <div className="glass col-span-12 h-72 rounded-[var(--radius-glass)] lg:col-span-3" />
        <div className="glass col-span-12 h-72 rounded-[var(--radius-glass)] lg:col-span-9" />
      </div>
    </div>
  );
}