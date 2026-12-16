import { admsOptionsResponse } from "@/modules/attendance/core";
import { admsError, admsSerial, admsText } from "@/modules/attendance/adms-http";
import { readLimitedBody } from "@/modules/attendance/device-http";
import { authenticateAdms, ingestAdmsAttlog, touchDevice } from "@/modules/attendance/service";

/**
 * ZKTeco ADMS ("Cloud Server Setting") receiver.
 * GET  /iclock/cdata?SN=...&options=all  device asks for its upload options
 * POST /iclock/cdata?SN=...&table=ATTLOG device uploads punches (tab-separated lines)
 * Other tables (OPERLOG, ATTPHOTO, USERINFO, ...) are acknowledged and ignored.
 */
export async function GET(req: Request) {
  try {
    const serial = admsSerial(req);
    const device = await authenticateAdms(req, serial);
    await touchDevice(device);
    return admsText(admsOptionsResponse(device.serialNumber ?? serial ?? "", device.timeZone));
  } catch (err) {
    return admsError(err);
  }
}

export async function POST(req: Request) {
  try {
    const device = await authenticateAdms(req, admsSerial(req));
    const body = await readLimitedBody(req, 512 * 1024);
    const table = new URL(req.url).searchParams.get("table")?.toUpperCase();

    if (table !== "ATTLOG") {
      await touchDevice(device);
      return admsText("OK");
    }

    const result = await ingestAdmsAttlog(device, body);
    return admsText(`OK: ${result.stored + result.duplicates}`);
  } catch (err) {
    return admsError(err);
  }
}
