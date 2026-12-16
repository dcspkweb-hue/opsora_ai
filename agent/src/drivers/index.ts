import type { DeviceConfig } from "../config.js";
import type { DeviceDriver, DriverFactory } from "./types.js";
import { createZkteco } from "./zkteco.js";

/**
 * Registered drivers, tried in this order by "driver": "auto".
 * "zkteco" covers K40 and most ZKTeco-protocol (port 4370) terminals, including
 * many rebranded models. To support a new brand, add a driver file and list it here.
 */
export const drivers: Record<string, DriverFactory> = {
  zkteco: createZkteco,
};

export function getDriver(name: string): DriverFactory {
  const factory = drivers[name];
  if (!factory) {
    throw new Error(`Unknown driver "${name}". Available: auto, ${Object.keys(drivers).join(", ")}`);
  }
  return factory;
}

/**
 * Auto-detection: connects with each driver in turn and keeps the first one
 * that can read the device's identity and log count.
 */
export async function detectDriver(cfg: DeviceConfig): Promise<{ name: string; info: { serialNumber?: string; model?: string } }> {
  const failures: string[] = [];
  for (const [name, factory] of Object.entries(drivers)) {
    const driver: DeviceDriver = factory(cfg);
    try {
      await driver.connect();
      const info = await driver.getInfo();
      const count = await driver.countLogs();
      if (info.serialNumber || count !== null) return { name, info };
      failures.push(`${name}: no response`);
    } catch (error) {
      failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      await driver.disconnect();
    }
  }
  throw new Error(`No driver could talk to ${cfg.ip}:${cfg.port} (${failures.join("; ")})`);
}
