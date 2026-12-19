import { z } from "zod";
import { route } from "@/server/http";
import {
    assignShift,
    assignShiftInput,
    updateShift,
} from "@/modules/shifts/service";

const updateShiftSchema = z.object({
    employeeId: z.string().min(1).nullable().optional(),
    locationId: z.string().min(1).optional(),
    role: z.string().trim().max(120).nullable().optional(),
    startsAt: z.coerce.date().optional(),
    endsAt: z.coerce.date().optional(),
    breakMinutes: z.number().int().min(0).max(240).nullable().optional(),
    status: z.enum(["SCHEDULED", "PUBLISHED", "CANCELLED"]).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
});

/** PATCH /api/v1/shifts/:id — edit a shift or assign an employee */
export const PATCH = route<{ id: string }>(
    async ({ req, params, session }) => {
        const { id } = params;
        const raw = await req.json();

        const keys = Object.keys(raw ?? {});
        if (keys.length === 1 && keys[0] === "employeeId" && typeof raw.employeeId === "string") {
            const body = assignShiftInput.parse(raw);
            return assignShift(
                session.companyId,
                session.userId,
                session.role,
                id,
                body.employeeId,
            );
        }

        const parsed = updateShiftSchema.parse(raw);
        return updateShift({
            companyId: session.companyId,
            actorUserId: session.userId,
            actorRole: session.role,
            shiftId: id,
            ...parsed,
        });
    },
    { minRole: "MANAGER" },
);
