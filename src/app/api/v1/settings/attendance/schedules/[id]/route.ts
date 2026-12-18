
import { route } from "@/server/http";
import {
    updateWorkSchedule,
    workScheduleInput,
} from "@/modules/settings/attendance-settings";

export const PATCH = route(
    async ({ req, params, session }) => {
        const input = workScheduleInput.parse(await req.json());

        return updateWorkSchedule(
            session.companyId,
            session.userId,
            params.id,
            input,
        );
    },
    { minRole: "ADMIN" },
);
