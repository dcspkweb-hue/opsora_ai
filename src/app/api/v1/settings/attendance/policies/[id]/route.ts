
import { route } from "@/server/http";
import {
    attendancePolicyInput,
    updateAttendancePolicy,
} from "@/modules/settings/attendance-settings";

export const PATCH = route(
    async ({ req, params, session }) => {
        const input = attendancePolicyInput.parse(await req.json());

        return updateAttendancePolicy(
            session.companyId,
            session.userId,
            params.id,
            input,
        );
    },
    { minRole: "ADMIN" },
);
