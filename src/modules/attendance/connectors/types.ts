import type { NormalizedPunch } from "../core";

/**
 * A CLOUD connector pulls punches from a vendor's cloud (for devices that only
 * talk to their maker's cloud). Each vendor needs its own API access, so each is
 * a separate file registered in ./index.ts. The connector only fetches and
 * normalises; authentication of the device row, tenant scoping, dedupe and
 * attendance pairing all happen in the shared pipeline (service.ts).
 */
export interface CloudConnector {
  /** Registry key stored in AttendanceDevice.cloudProvider. */
  id: string;
  label: string;
  /**
   * Punches for one vendor-side device since `since` (exclusive).
   * Credentials must come from server environment variables, never from the database
   * or the request.
   */
  fetchPunches(input: { externalDeviceId: string; since: Date | null }): Promise<NormalizedPunch[]>;
}
