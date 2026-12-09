import type { Metadata } from "next";
import { PageTitle } from "@/components/layout/PageTitle";
import { AcademyView } from "@/components/modules/academy/AcademyView";
import { coursesDemo } from "@/modules/academy/demo";
import { modules } from "@/config/brand";

export const metadata: Metadata = { title: modules.academy.label };

export default function AcademyPage() {
  return (
    <>
      <PageTitle eyebrow={modules.academy.name} title={modules.academy.label} subtitle="Short, trackable training that frontline staff actually finish." />
      <AcademyView courses={coursesDemo} />
    </>
  );
}
