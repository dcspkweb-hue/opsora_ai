import { ApiError, route } from "@/server/http";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { calculatePayroll, monthInput } from "@/modules/payroll/service";

/** POST { month }: work out the month's salaries from attendance and leave. */
export const POST = route(async ({ req, session }) => {
  const limit = await checkRateLimit(`payroll:calc:${session.companyId}:${session.userId}`, 20, 10 * 60_000);
  if (!limit.allowed) throw new ApiError(429, "Too many tries, please wait a moment");
  return calculatePayroll(session, monthInput.parse(await req.json()).month);
}, { minRole: "MANAGER" });
