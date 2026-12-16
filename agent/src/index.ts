import path from "node:path";
import { OpsoraClient } from "./api.js";
import { ConfigError, loadConfig } from "./config.js";
import { detectDriver } from "./drivers/index.js";
import { errorMessage, log } from "./log.js";
import { PunchQueue, SyncStateStore } from "./store.js";
import { DeviceWorker } from "./worker.js";

const VERSION = "0.2.0";

/**
 * Opsora Bridge Agent.
 *   npm start                      run (reads ./agent.config.json)
 *   DRY_RUN=1 npm start            print punches instead of sending them
 *   AGENT_CONFIG=/path npm start   use another config file
 */
async function main() {
  const dryRun = process.env.DRY_RUN === "1";
  const { config, warnings } = loadConfig(process.env.AGENT_CONFIG ?? "agent.config.json", { dryRun });
  for (const w of warnings) log.warn(w);

  const dataDir = path.resolve(config.dataDir);
  const queue = new PunchQueue(path.join(dataDir, "queue.json"));
  const states = new SyncStateStore(path.join(dataDir, "state.json"));
  const client = new OpsoraClient(config.apiBaseUrl);

  log.info(`Opsora agent ${VERSION} -> ${config.apiBaseUrl}${dryRun ? " (DRY RUN: nothing is sent)" : ""}`);
  if (queue.size()) log.info(`${queue.size()} punch(es) waiting in the offline queue`);

  for (const dev of config.devices) {
    if (dev.driver !== "auto") continue;
    for (;;) {
      try {
        const found = await detectDriver(dev);
        dev.driver = found.name;
        log.info(`[${dev.name}] auto-detected driver "${found.name}" (serial ${found.info.serialNumber ?? "unknown"})`);
        break;
      } catch (error) {
        log.warn(`[${dev.name}] auto-detect failed, retrying in 30s: ${errorMessage(error)}`);
        await new Promise((r) => setTimeout(r, 30_000));
      }
    }
  }

  const workers = config.devices.map(
    (dev) => new DeviceWorker(dev, { client, queue, states, dataDir, dryRun, version: VERSION }),
  );

  const shutdown = (signal: string) => {
    log.info(`${signal} received, stopping`);
    for (const w of workers) w.stop();
    setTimeout(() => process.exit(0), 5_000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  await Promise.all(workers.map((w) => w.start()));
}

main().catch((error) => {
  log.error(error instanceof ConfigError ? `Config problem: ${error.message}` : errorMessage(error));
  process.exit(1);
});
