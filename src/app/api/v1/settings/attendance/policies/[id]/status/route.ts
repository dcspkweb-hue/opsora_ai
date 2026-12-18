import { route } from "@/server/http";
import {
    attendanceSettingStatusInput,
    updateAttendancePolicyStatus,
} from "@/modules/settings/attendance-settings";

export const PATCH = route(
    async ({ req, params, session }) => {
        const input = attendanceSettingStatusInput.parse(
            await req.json(),
        );

        return updateAttendancePolicyStatus(
            session.companyId,
            session.userId,
            params.id,
            input.isActive,
        );
    },
    { minRole: "ADMIN" },
);