import { route } from "@/server/http";
import {
    defaultAttendanceSettingsInput,
    getAttendanceSettings,
    updateDefaultAttendanceSettings,
    workScheduleInput,
    createWorkSchedule,
} from "@/modules/settings/attendance-settings";

export const GET = route(async ({ session }) =>
    getAttendanceSettings(session.companyId),
);

export const PATCH = route(
    async ({ req, session }) => {
        const input = defaultAttendanceSettingsInput.parse(
            await req.json(),
        );

        return updateDefaultAttendanceSettings(
            session.companyId,
            session.userId,
            input,
        );
    },
    { minRole: "ADMIN" },
);

export const POST = route(
    async ({ req, session }) => {
        const input = workScheduleInput.parse(await req.json());

        return createWorkSchedule(
            session.companyId,
            session.userId,
            input,
        );
    },
    { minRole: "ADMIN" },
);