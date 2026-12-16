import { signedHeaders } from "./signing.js";
import type { QueuedPunch } from "./punch.js";

export type SendOutcome =
  | { kind: "ok"; body: unknown }
  | { kind: "auth" } // key revoked, rotated or device disabled: stop sending, keep the queue
  | { kind: "rejected"; status: number; message: string } // payload refused: move batch aside
  | { kind: "retry"; message: string; retryAfterMs?: number }; // network, 5xx, 429: try later

export type AgentInfo = { version: string; serialNumber?: string; model?: string };

export class OpsoraClient {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs = 20_000,
  ) {}

  async post(path: string, deviceId: string, apiKey: string, payload: unknown): Promise<SendOutcome> {
    const rawBody = JSON.stringify(payload);
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { ...signedHeaders(deviceId, apiKey, rawBody), "x-client-type": "attendance-agent" },
        body: rawBody,
        redirect: "error", // never follow a redirect with the key attached
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      return { kind: "retry", message: error instanceof Error ? error.message : String(error) };
    }

    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      /* non-JSON body */
    }
    const message = (body as { error?: string } | null)?.error ?? `HTTP ${res.status}`;

    if (res.ok) return { kind: "ok", body };
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after"));
      return { kind: "retry", message, retryAfterMs: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 60_000 };
    }
    if (res.status >= 500) return { kind: "retry", message };
    return { kind: "rejected", status: res.status, message };
  }

  ingest(deviceId: string, apiKey: string, punches: QueuedPunch[], agent: AgentInfo) {
    return this.post("/api/v1/attendance/ingest", deviceId, apiKey, {
      punches: punches.map(({ pin, time, verifyMode, state }) => ({
        pin,
        time,
        ...(verifyMode !== undefined ? { verifyMode } : {}),
        ...(state !== undefined ? { state } : {}),
      })),
      agent,
    });
  }

  heartbeat(deviceId: string, apiKey: string, agent: AgentInfo, deviceOnline: boolean) {
    return this.post("/api/v1/attendance/heartbeat", deviceId, apiKey, { agent, deviceOnline });
  }
}
