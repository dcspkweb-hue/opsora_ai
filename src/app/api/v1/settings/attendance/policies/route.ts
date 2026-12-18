import { route } from "@/server/http";
import {
    attendancePolicyInput,
    createAttendancePolicy,
} from "@/modules/settings/attendance-settings";

export const POST = route(
    async ({ req, session }) => {
        const input = attendancePolicyInput.parse(await req.json());

        return createAttendancePolicy(
            session.companyId,
            session.userId,
            input,
        );
    },
    { minRole: "ADMIN" },
);