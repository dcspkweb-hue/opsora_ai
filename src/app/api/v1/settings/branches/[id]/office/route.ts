import { route } from "@/server/http";
import { officeInput, setBranchOffice } from "@/modules/settings/branches";

/** PUT /api/v1/settings/branches/:id/office — set the office location and geofence (managers: their own branches). */
export const PUT = route(
    async ({ req, params, session }) => {
        const input = officeInput.parse(await req.json());
        return setBranchOffice(session, params.id, input);
    },
    { minRole: "MANAGER" },
);
