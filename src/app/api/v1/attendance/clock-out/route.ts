
import { route } from "@/server/http";
import { clockOutEmployee } from "@/modules/shifts/service";

export const POST = route(async ({ session }) => {
    return clockOutEmployee(
        session.companyId,
        session.employeeId,
    );
});
