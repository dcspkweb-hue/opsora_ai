import { validateConfig } from "./config.js";
import { getDriver } from "./drivers/index.js";

/**
 * One-off connectivity test, no Opsora needed:
 *   npm run probe -- 192.168.18.201 [port] [--live]
 * Shows device info and the last 5 stored punches. With --live it also listens
 * 60 s for push events on a fresh connection (punch the device meanwhile).
 */
const args = process.argv.slice(2);
const ip = args.find((a) => !a.startsWith("--") && a.includes("."));
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? 4370);
const live = args.includes("--live");

if (!ip) {
  console.error("usage: npm run probe -- <device-ip> [port] [--live]");
  process.exit(1);
}

const [cfg] = validateConfig(
  { apiBaseUrl: "http://localhost", devices: [{ deviceId: "probe", ip, port, driver: "zkteco" }] },
  { dryRun: true },
).devices;

const driver = getDriver("zkteco")(cfg);
await driver.connect();
console.log("connected", await driver.getInfo());
console.log("device clock:", (await driver.getTime?.())?.toString() ?? "unknown", "| this computer:", new Date().toString());
console.log("stored punches:", await driver.countLogs());
const logs = await driver.fetchLogs();
for (const p of logs.slice(-5)) console.log(`  pin=${p.pin}  ${p.time.toString()}`);
await driver.disconnect();

if (live) {
  const rt = getDriver("zkteco")(cfg);
  await rt.connect();
  await rt.subscribe!((p) => console.log(`LIVE pin=${p.pin} ${p.time.toString()}`));
  console.log("listening 60s for live punches (punch the device now)...");
  await new Promise((r) => setTimeout(r, 60_000));
  await rt.disconnect();
}
process.exit(0);
