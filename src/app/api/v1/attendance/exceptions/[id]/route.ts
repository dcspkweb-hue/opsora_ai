
import { route } from "@/server/http";
import {
    updateAttendanceException,
    updateAttendanceExceptionInput,
} from "@/modules/attendance/exceptions";
import { ApiError } from "@/server/http";

export const PATCH = route<{ id: string }>(
    async ({ req, session, params }) => {
        const input = updateAttendanceExceptionInput.parse(
            await req.json(),
        );
        if (session.role === "EMPLOYEE") {
            throw new ApiError(
                403,
                "You cannot manage attendance exceptions.",
            );
        }

        return updateAttendanceException(
            session.companyId,
            params.id,
            session.userId,
            session.role,
            input,
        );
    },
    { minRole: "MANAGER" },
);
