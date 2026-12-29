import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { PayrollView } from "@/components/modules/payroll/PayrollView";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { db } from "@/server/db";
import { dateKeyIn } from "@/modules/attendance/calendar";
import { MONTH, dueMonth } from "@/modules/payroll/calc";
import { payrollPage } from "@/modules/payroll/service";

export const metadata: Metadata = { title: "Payroll" };
export const instant = false;

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasRole(session, "MANAGER")) redirect("/dashboard");
  if (!hasFeature(session, "payroll")) return <FeatureOff feature="payroll" canManage={hasRole(session, "ADMIN")} />;

  const { month: asked } = await searchParams;
  const company = await db.company.findUniqueOrThrow({ where: { id: session.companyId }, select: { timezone: true } });
  const today = dateKeyIn(new Date(), company.timezone || "Asia/Karachi");
  // The month that is due (month end or the first week after it), otherwise this month.
  const month = asked && MONTH.test(asked) && asked <= today.slice(0, 7) ? asked : (dueMonth(today) ?? today.slice(0, 7));
  const data = await payrollPage(session, month);

  return (
    <>
      <PageTitle eyebrow="Opsora People" title="Payroll" subtitle="Month-end salaries worked out from attendance and leave. Check them, send them for approval and export a CSV." />
      <PayrollView initial={data} thisMonth={today.slice(0, 7)} isAdmin={hasRole(session, "ADMIN")} />
    </>
  );
}
