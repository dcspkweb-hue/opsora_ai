import fs from "node:fs";
import path from "node:path";

export type DeviceConfig = {
  name: string;
  deviceId: string;
  apiKey: string;
  driver: string;
  ip: string;
  port: number;
  mode: "poll" | "realtime";
  pollSeconds: number;
  timeoutMs: number;
  /** On first run, how many days of history stored on the device to upload. 0 = none. */
  backfillDays: number;
  /** Set the device clock from this computer's clock when it drifts more than 30 s. */
  syncClock: boolean;
  /** Only if the device timezone differs from this computer's timezone. */
  deviceUtcOffsetMinutes?: number;
};

export type AgentConfig = {
  apiBaseUrl: string;
  dataDir: string;
  allowInsecureHttp: boolean;
  devices: DeviceConfig[];
};

const KEY_PATTERN = /^opsk_[A-Za-z0-9_-]{43}$/;
const HOST_PATTERN = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[A-Za-z0-9.-]{1,253})$/;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export class ConfigError extends Error {}

function fail(message: string): never {
  throw new ConfigError(message);
}

/** `"env:NAME"` reads the value from the environment, so keys need not live in the file. */
function resolveSecret(value: unknown, env: Record<string, string | undefined>): string {
  if (typeof value !== "string") return "";
  if (value.startsWith("env:")) return env[value.slice(4)]?.trim() ?? "";
  return value.trim();
}

function int(value: unknown, fallback: number, min: number, max: number, field: string): number {
  const n = value === undefined ? fallback : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) {
    fail(`${field} must be a whole number between ${min} and ${max}`);
  }
  return n;
}

/** Validates a parsed config object. Pure: no file access, so it is unit-tested. */
export function validateConfig(
  raw: unknown,
  opts: { dryRun?: boolean; env?: Record<string, string | undefined> } = {},
): AgentConfig {
  const env = opts.env ?? process.env;
  if (!raw || typeof raw !== "object") fail("Config must be a JSON object");
  const c = raw as Record<string, unknown>;

  const allowInsecureHttp = c.allowInsecureHttp === true;
  let base: URL;
  try {
    base = new URL(String(c.apiBaseUrl ?? ""));
  } catch {
    fail("apiBaseUrl must be a full URL, e.g. https://opsora.example.com");
  }
  if (base.protocol !== "https:" && base.protocol !== "http:") fail("apiBaseUrl must use https");
  if (base.protocol === "http:" && !LOOPBACK.has(base.hostname) && !allowInsecureHttp) {
    fail("apiBaseUrl must use https (plain http is only allowed for localhost)");
  }
  if (base.username || base.password) fail("apiBaseUrl must not contain credentials");

  if (!Array.isArray(c.devices) || c.devices.length === 0) fail("devices must list at least one device");

  const seen = new Set<string>();
  const devices = c.devices.map((d: unknown, i: number): DeviceConfig => {
    const f = (name: string) => `devices[${i}].${name}`;
    if (!d || typeof d !== "object") fail(`devices[${i}] must be an object`);
    const dev = d as Record<string, unknown>;

    const deviceId = String(dev.deviceId ?? "").trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(deviceId)) fail(`${f("deviceId")} is missing or invalid`);
    if (seen.has(deviceId)) fail(`${f("deviceId")} is listed twice`);
    seen.add(deviceId);

    const apiKey = resolveSecret(dev.apiKey, env);
    if (!opts.dryRun && !KEY_PATTERN.test(apiKey)) {
      fail(`${f("apiKey")} is missing or not a valid Opsora device key`);
    }

    const ip = String(dev.ip ?? "").trim();
    if (!HOST_PATTERN.test(ip)) fail(`${f("ip")} is missing or invalid`);

    const mode = dev.mode ?? "poll";
    if (mode !== "poll" && mode !== "realtime") fail(`${f("mode")} must be "poll" or "realtime"`);

    const offset = dev.deviceUtcOffsetMinutes;
    if (offset !== undefined) int(offset, 0, -720, 840, f("deviceUtcOffsetMinutes"));

    return {
      name: String(dev.name ?? deviceId).slice(0, 80),
      deviceId,
      apiKey,
      driver: String(dev.driver ?? "zkteco"),
      ip,
      port: int(dev.port, 4370, 1, 65535, f("port")),
      mode,
      pollSeconds: int(dev.pollSeconds, 10, 5, 3600, f("pollSeconds")),
      timeoutMs: int(dev.timeoutMs, 10000, 1000, 120000, f("timeoutMs")),
      backfillDays: int(dev.backfillDays, 31, 0, 120, f("backfillDays")),
      syncClock: dev.syncClock === true,
      ...(offset !== undefined ? { deviceUtcOffsetMinutes: offset as number } : {}),
    };
  });

  return {
    apiBaseUrl: base.origin,
    dataDir: String(c.dataDir ?? "./data"),
    allowInsecureHttp,
    devices,
  };
}

export function loadConfig(file: string, opts: { dryRun?: boolean } = {}): { config: AgentConfig; warnings: string[] } {
  const warnings: string[] = [];
  const full = path.resolve(file);
  if (!fs.existsSync(full)) {
    fail(`Config file not found: ${full}. Copy agent.config.example.json to agent.config.json and fill it in.`);
  }

  if (process.platform !== "win32") {
    const mode = fs.statSync(full).mode & 0o777;
    if (mode & 0o077) {
      warnings.push(`${file} is readable by other users (mode ${mode.toString(8)}). Run: chmod 600 ${file}`);
    }
  }

  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(full, "utf8"));
  } catch {
    fail(`${file} is not valid JSON`);
  }

  const config = validateConfig(raw, { dryRun: opts.dryRun });
  if (config.allowInsecureHttp) warnings.push("allowInsecureHttp is on: punches and the device key travel unencrypted.");
  return { config, warnings };
}
