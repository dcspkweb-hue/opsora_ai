import { admsError, admsSerial, admsText } from "@/modules/attendance/adms-http";
import { readLimitedBody } from "@/modules/attendance/device-http";
import { authenticateAdms } from "@/modules/attendance/service";

/** POST /iclock/devicecmd?SN=... — ADMS device reports command results. Acknowledged only. */
export async function POST(req: Request) {
  try {
    await authenticateAdms(req, admsSerial(req));
    await readLimitedBody(req, 64 * 1024);
    return admsText("OK");
  } catch (err) {
    return admsError(err);
  }
}
