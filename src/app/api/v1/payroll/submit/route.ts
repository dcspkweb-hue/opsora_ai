import { route } from "@/server/http";
import { monthInput, submitPayroll } from "@/modules/payroll/service";

/** POST { month }: send the lines (of this manager's branches) to the owner for approval. */
export const POST = route(async ({ req, session }) => submitPayroll(session, monthInput.parse(await req.json()).month), { minRole: "MANAGER" });
