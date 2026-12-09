import type { Metadata } from "next";
import { PageTitle } from "@/components/layout/PageTitle";
import { PulseView } from "@/components/modules/pulse/PulseView";
import { feedbackDemo, goalsDemo, sentimentDemo, teamRatingsDemo } from "@/modules/pulse/demo";
import { peopleDemo } from "@/modules/people/demo";
import { modules } from "@/config/brand";

export const metadata: Metadata = { title: modules.pulse.label };

export default function PulsePage() {
  return (
    <>
      <PageTitle eyebrow={modules.pulse.name} title={modules.pulse.label} subtitle="Continuous performance, recognition and employee voice." />
      <PulseView feedback={feedbackDemo} team={teamRatingsDemo} goals={goalsDemo} sentiment={sentimentDemo} people={peopleDemo.map((p) => p.name)} />
    </>
  );
}
