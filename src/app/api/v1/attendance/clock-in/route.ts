
import { route } from "@/server/http";
import { clockInEmployee } from "@/modules/shifts/service";

export const POST = route(async ({ session }) => {
    return clockInEmployee(
        session.companyId,
        session.employeeId,
    );
});
