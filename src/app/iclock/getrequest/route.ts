import { admsError, admsSerial, admsText } from "@/modules/attendance/adms-http";
import { authenticateAdms, touchDevice } from "@/modules/attendance/service";

/** GET /iclock/getrequest?SN=... — ADMS device polls for commands (acts as its heartbeat). No commands are sent. */
export async function GET(req: Request) {
  try {
    const device = await authenticateAdms(req, admsSerial(req));
    await touchDevice(device);
    return admsText("OK");
  } catch (err) {
    return admsError(err);
  }
}
