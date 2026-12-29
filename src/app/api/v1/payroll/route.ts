import { route } from "@/server/http";
import { monthInput, payrollPage } from "@/modules/payroll/service";

/** GET ?month=2026-12: the month's payroll lines, pay setup and rules (managers: their branches). */
export const GET = route(async ({ req, session }) => payrollPage(session, monthInput.parse({ month: new URL(req.url).searchParams.get("month") }).month), { minRole: "MANAGER" });
