import ZKLib from "zkteco-js";
import type { DeviceConfig } from "../config.js";
import { normalizeRecord, type RawPunch } from "../punch.js";
import type { DeviceDriver } from "./types.js";

/**
 * ZKTeco "pull" protocol (TCP/UDP 4370) via zkteco-js 1.7.x.
 * Verified on a K40 (serial PAS4261400127): reading stored logs works.
 *
 * Realtime note: zkteco-js only attaches its event listener when the socket has
 * no other `data` listener, but getAttendances() leaves one behind. So realtime
 * must run on a fresh connection that subscribes BEFORE any other command.
 * The worker does exactly that; it still needs to be confirmed on each firmware.
 */
export function createZkteco(cfg: DeviceConfig): DeviceDriver {
  let zk: ZKLib | null = null;
  const offset = { deviceUtcOffsetMinutes: cfg.deviceUtcOffsetMinutes };

  const need = () => {
    if (!zk) throw new Error("not connected");
    return zk;
  };

  return {
    async connect() {
      zk = new ZKLib(cfg.ip, cfg.port, cfg.timeoutMs, 4000);
      await zk.createSocket();
    },

    async disconnect() {
      try {
        await zk?.disconnect();
      } catch {
        /* already closed */
      }
      zk = null;
    },

    async countLogs() {
      const dev = need();
      try {
        const n = await dev.getAttendanceSize();
        if (Number.isInteger(n) && n >= 0) return n;
      } catch {
        /* fall back to getInfo */
      }
      try {
        const info = await dev.getInfo();
        return Number.isInteger(info?.logCounts) ? (info.logCounts as number) : null;
      } catch {
        return null;
      }
    },

    async fetchLogs() {
      const res = await need().getAttendances();
      const list: unknown[] = Array.isArray(res) ? res : ((res as { data?: unknown[] })?.data ?? []);
      return list.map((r) => normalizeRecord(r, offset)).filter((p): p is RawPunch => p !== null);
    },

    async subscribe(onPunch) {
      const dev = need();
      // Defensive: on a fresh connection no command is in flight, so any leftover
      // `data` listener is stale and would stop zkteco-js from attaching its own.
      const socket = (dev as unknown as { ztcp?: { socket?: NodeJS.EventEmitter } }).ztcp?.socket;
      if (socket && socket.listenerCount("data") > 0) socket.removeAllListeners("data");

      await dev.getRealTimeLogs((event: unknown) => {
        const p = normalizeRecord(event, { ...offset, fallbackToNow: true });
        if (p) onPunch(p);
      });
    },

    async getInfo() {
      const dev = need();
      const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\0/g, "").replace(/^[^=]*=/, "").trim() : undefined);
      let serialNumber: string | undefined;
      let model: string | undefined;
      try {
        serialNumber = clean(await dev.getSerialNumber()) || undefined;
      } catch {
        /* optional */
      }
      try {
        model = clean(await dev.getDeviceName()) || undefined;
      } catch {
        /* optional */
      }
      return { serialNumber, model };
    },

    async getTime() {
      try {
        const t = await need().getTime();
        return t instanceof Date && !Number.isNaN(t.getTime()) ? t : null;
      } catch {
        return null;
      }
    },

    async setTime(time: Date) {
      await need().setTime(time);
    },
  };
}
