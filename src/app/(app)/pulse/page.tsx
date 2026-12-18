import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { PulseView } from "@/components/modules/pulse/PulseView";
import {
  sentimentDemo,
} from "@/modules/pulse/demo";
import {
  listGoalRecipients,
  listGoals,
} from "@/modules/pulse/goals";
import {
  getPulseStats,
  getTeamRatings,
  listReviewRecipients,
  listReviews,
} from "@/modules/pulse/service";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { modules } from "@/config/brand";
import { listReviewCycles } from "@/modules/pulse/cycles";

export const metadata: Metadata = { title: modules.pulse.label };
export const instant = false;

export default async function PulsePage({
  searchParams,
}: {
  searchParams: Promise<{ cycleId?: string }>;
}) {
  const session = await getSession();


  if (!session) redirect("/login");

  if (!hasFeature(session, "pulse")) {
    return <FeatureOff feature="pulse" canManage={hasRole(session, "ADMIN")} />;
  }

  const { cycleId } = await searchParams;
  const selectedCycleId = cycleId?.trim() || undefined;

  const [reviews, recipients, goals, goalRecipients, teamRatings, pulseStats, reviewCycles] = await Promise.all([
    listReviews(session, selectedCycleId),
    listReviewRecipients(session),
    listGoals(session),
    listGoalRecipients(session),
    getTeamRatings(session),
    getPulseStats(session),
    listReviewCycles(session),
  ]);

  const feedback = reviews.map((review) => ({
    id: review.id,
    to: `${review.reviewee.firstName} ${review.reviewee.lastName}`,
    toRole: review.reviewee.jobTitle ?? "",
    from:
      "reviewerName" in review
        ? review.reviewerName
        : `${review.reviewer.firstName} ${review.reviewer.lastName}`,
    when: new Date(review.createdAt).toLocaleDateString(),
    type: (
      {
        MANAGER: "Manager",
        PEER: "Peer",
        SELF: "Self",
        RECOGNITION: "Recognition",
      } as const
    )[review.type as "MANAGER" | "PEER" | "SELF" | "RECOGNITION"],
    rating: review.rating,
    good: review.strengths ?? "",
    better: review.improvements ?? undefined,
  }));

  const goalItems = goals.map((goal) => ({
    id: goal.id,
    employeeId: goal.employeeId,
    employeeName: `${goal.employee.firstName} ${goal.employee.lastName}`,
    title: goal.title,
    progress: goal.progress,
    due: goal.dueDate
      ? new Date(goal.dueDate).toLocaleDateString()
      : "—",
  }));

  return (
    <>
      <PageTitle
        eyebrow={modules.pulse.name}
        title={modules.pulse.label}
        subtitle="Continuous performance, recognition and employee voice."
      />
      <PulseView
        feedback={feedback}
        team={teamRatings}
        goals={goalItems}
        goalRecipients={goalRecipients}
        sentiment={sentimentDemo}
        recipients={recipients}
        pulseStats={pulseStats}
        reviewCycles={reviewCycles.map((cycle) => ({
          id: cycle.id,
          name: cycle.name,
          startsAt: cycle.startsAt.toISOString(),
          endsAt: cycle.endsAt.toISOString(),
          closedAt: cycle.closedAt?.toISOString() ?? null,
          isArchived: cycle.isArchived,
          archivedAt: cycle.archivedAt?.toISOString() ?? null,
          reviewsCount: cycle.reviewsCount,
          employeesReviewed: cycle.employeesReviewed,
          eligibleEmployees: cycle.eligibleEmployees,
        }))}
        selectedCycleId={selectedCycleId ?? ""}
        role={session.role}
      />
    </>
  );
}