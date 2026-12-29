import { route } from "@/server/http";
import { rulesInput, updateRules } from "@/modules/payroll/service";

/** PUT: how salaries are worked out (day basis, absences, unpaid leave, lates, weekend). Owners and admins. */
export const PUT = route(async ({ req, session }) => updateRules(session, rulesInput.parse(await req.json())), { minRole: "ADMIN" });
