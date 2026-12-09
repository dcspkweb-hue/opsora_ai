
import { route } from "@/server/http";
import {
    createEmployee,
    employeeInput,
    listEmployees,
} from "@/modules/people/service";

/** Opsora People — GET /api/v1/employees?q= · POST /api/v1/employees */

export const GET = route(async ({ req, session }) =>
    listEmployees(
        session.companyId,
        new URL(req.url).searchParams.get("q") ?? undefined,
        session.role === "OWNER" || session.role === "ADMIN",
    ),
);

export const POST = route(
    async ({ req, session }) => {
        const input = employeeInput.parse(await req.json());

        const canSeePay =
            session.role === "OWNER" || session.role === "ADMIN";

        if (canSeePay) {
            return createEmployee(session.companyId, input);
        }

        // Managers can create employees but cannot set or receive salary data.
        const { monthlySalary: _monthlySalary, ...safeInput } = input;

        const employee = await createEmployee(
            session.companyId,
            safeInput,
        );

        const { monthlySalary: _hiddenSalary, ...safeEmployee } = employee;

        return safeEmployee;
    },
    { minRole: "MANAGER" },
);


// import { route } from "@/server/http";
// import { createEmployee, employeeInput, listEmployees } from "@/modules/people/service";

// /** Opsora People — GET /api/v1/employees?q=  ·  POST /api/v1/employees (manager+) */
// // export const GET = route(async ({ req, session }) => listEmployees(session.companyId, new URL(req.url).searchParams.get("q") ?? undefined));
// export const GET = route(async ({ req, session }) =>
//     listEmployees(
//         session.companyId,
//         new URL(req.url).searchParams.get("q") ?? undefined,
//         session.role === "OWNER" || session.role === "ADMIN",
//     ),
// );

// export const POST = route(async ({ req, session }) => createEmployee(session.companyId, employeeInput.parse(await req.json())), { minRole: "MANAGER" });
