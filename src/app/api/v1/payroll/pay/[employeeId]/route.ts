import { route } from "@/server/http";
import { payInput, setPay } from "@/modules/payroll/service";

/** PUT { monthlySalary, items }: an employee's salary, allowances and deductions. */
export const PUT = route<{ employeeId: string }>(async ({ req, session, params }) => setPay(session, params.employeeId, payInput.parse(await req.json())), { minRole: "MANAGER" });
