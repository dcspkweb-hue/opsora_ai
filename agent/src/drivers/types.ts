import type { DeviceConfig } from "../config.js";
import type { RawPunch } from "../punch.js";

/**
 * One driver per device brand/protocol. The rest of the agent (queue, upload,
 * retry, heartbeat) never changes when a new brand is added: write a driver
 * file and register it in drivers/index.ts.
 */
export interface DeviceDriver {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  /** Number of punches stored on the device, or null if the device cannot tell cheaply. */
  countLogs(): Promise<number | null>;
  /** All punches stored on the device. */
  fetchLogs(): Promise<RawPunch[]>;
  /** Push events, if the device supports them. Must be called on a fresh connection. */
  subscribe?(onPunch: (p: RawPunch) => void): Promise<void>;
  getInfo(): Promise<{ serialNumber?: string; model?: string }>;
  getTime?(): Promise<Date | null>;
  setTime?(time: Date): Promise<void>;
}

export type DriverFactory = (cfg: DeviceConfig) => DeviceDriver;
