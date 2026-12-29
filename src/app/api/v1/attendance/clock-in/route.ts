import { ApiError, route } from "@/server/http";
import { clockInEmployee } from "@/modules/shifts/service";
import { clockBody } from "@/modules/attendance/geofence";

/** Body (optional): { position: { latitude, longitude, accuracy } } from the browser's GPS. */
export const POST = route(async ({ req, session }) => {
    const text = await req.text();
    let body: unknown = null;
    try {
        body = text ? JSON.parse(text) : null;
    } catch {
        throw new ApiError(400, "Invalid request body.");
    }
    const position = clockBody.parse(body);
    return clockInEmployee(
        session.companyId,
        session.employeeId,
        position,
    );
});
