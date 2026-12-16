
import { route } from "@/server/http";
import {
    updateBiometricDevice,
    updateBiometricDeviceInput,
} from "@/modules/integrations/biometric/devices";

export const PATCH = route<{ id: string }>(
    async ({ req, params, session }) => {
        const input = updateBiometricDeviceInput.parse(await req.json());

        return updateBiometricDevice(session, params.id, input);
    },
    { minRole: "ADMIN" },
);
