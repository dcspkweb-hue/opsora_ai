
import { route } from "@/server/http";
import {
    createEmployee,
    employeeInput,
    listEmployees,
} from "@/modules/people/service";

export const GET = route(async ({ req, session }) =>
    listEmployees(
        session.companyId,
        new URL(req.url).searchParams.get("q") ?? undefined,
        session.role,
        session.userId,
        session.employeeId ?? undefined,
    ),
);

export const POST = route(
    async ({ req, session }) => {
        const input = employeeInput.parse(await req.json());

        return createEmployee(
            session.companyId,
            session.userId,
            session.role,
            input,
        );
    },
    { minRole: "MANAGER" },
);
