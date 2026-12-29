import { route } from "@/server/http";
import { lineInput, updateLine } from "@/modules/payroll/service";

/** PATCH { adjustment, note }: a bonus or deduction for one employee this month. */
export const PATCH = route<{ id: string }>(async ({ req, session, params }) => updateLine(session, params.id, lineInput.parse(await req.json())), { minRole: "MANAGER" });
