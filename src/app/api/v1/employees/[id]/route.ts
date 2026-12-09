
import { route } from "@/server/http";
import {
    employeeUpdateInput,
    updateEmployee,
} from "@/modules/people/service";

export const PATCH = route<{ id: string }>(
    async ({ req, session, params }) => {
        const input = employeeUpdateInput.parse(await req.json());

        const canManagePay =
            session.role === "OWNER" || session.role === "ADMIN";

        // Managers cannot change salary.
        if (!canManagePay && "monthlySalary" in input) {
            const {
                monthlySalary: _monthlySalary,
                ...safeInput
            } = input;

            const employee = await updateEmployee(
                session.companyId,
                params.id,
                safeInput,
            );

            const {
                monthlySalary: _hiddenSalary,
                ...safeEmployee
            } = employee;

            return safeEmployee;
        }

        return updateEmployee(
            session.companyId,
            params.id,
            input,
        );
    },
    { minRole: "MANAGER" },
);
