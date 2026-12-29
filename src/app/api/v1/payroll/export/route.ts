import { route } from "@/server/http";
import { monthInput, payrollCsv } from "@/modules/payroll/service";

/** GET ?month=2026-12: the month's payroll as a CSV file (managers: their branches). */
export const GET = route(async ({ req, session }) => payrollCsv(session, monthInput.parse({ month: new URL(req.url).searchParams.get("month") }).month), { minRole: "MANAGER" });
