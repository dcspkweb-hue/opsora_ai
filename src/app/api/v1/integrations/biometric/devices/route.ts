
import { route } from "@/server/http";
import {
    createBiometricDevice,
    createBiometricDeviceInput,
    listBiometricDevices,
} from "@/modules/integrations/biometric/devices";

export const GET = route(
    async ({ session }) => listBiometricDevices(session),
    { minRole: "ADMIN" },
);

export const POST = route(
    async ({ req, session }) => {
        const input = createBiometricDeviceInput.parse(await req.json());

        return createBiometricDevice(session, input);
    },
    { minRole: "ADMIN" },
);
