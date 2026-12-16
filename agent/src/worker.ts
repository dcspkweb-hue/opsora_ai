import type { DeviceConfig } from "./config.js";
import type { AgentInfo, OpsoraClient } from "./api.js";
import { getDriver } from "./drivers/index.js";
import type { DeviceDriver } from "./drivers/types.js";
import { errorMessage, log } from "./log.js";
import { punchKey, toQueued, type RawPunch } from "./punch.js";
import { appendRejected, selectNewPunches, type PunchQueue, type SyncStateStore } from "./store.js";

const BATCH_SIZE = 500;
const SEND_INTERVAL_MS = 2_000;
const HEARTBEAT_MS = 60_000;
const CLOCK_CHECK_MS = 60 * 60 * 1000;
const CLOCK_MAX_DRIFT_MS = 30_000;
const AUTH_PAUSE_MS = 5 * 60 * 1000;
const MAX_BACKOFF_MS = 5 * 60 * 1000;
/** In realtime mode, still do a full catch-up read this often (covers missed events). */
const REALTIME_CATCHUP_MS = 5 * 60 * 1000;

type Deps = {
  client: OpsoraClient;
  queue: PunchQueue;
  states: SyncStateStore;
  dataDir: string;
  dryRun: boolean;
  version: string;
};

export class DeviceWorker {
  private stopped = false;
  private wakers = new Set<() => void>();
  private deviceOnline = false;
  private info: { serialNumber?: string; model?: string } = {};
  private lastClockCheck = 0;
  private authBlockedUntil = 0;
  private readonly tag: string;

  constructor(
    private readonly cfg: DeviceConfig,
    private readonly deps: Deps,
  ) {
    this.tag = `[${cfg.name}]`;
  }

  start(): Promise<unknown> {
    const loops = [this.cfg.mode === "realtime" ? this.realtimeLoop() : this.pollLoop(), this.sendLoop()];
    if (!this.deps.dryRun) loops.push(this.heartbeatLoop());
    return Promise.all(loops);
  }

  stop() {
    this.stopped = true;
    for (const wake of this.wakers) wake();
  }

  private sleep(ms: number) {
    return new Promise<void>((resolve) => {
      if (this.stopped) return resolve();
      const done = () => {
        clearTimeout(timer);
        this.wakers.delete(done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      this.wakers.add(done);
    });
  }

  private agentInfo(): AgentInfo {
    return { version: this.deps.version, ...this.info };
  }

  // ------------------------------------------------------------------ reading

  /** One full read: open a fresh connection, read only if the log count changed, close. */
  private async readOnce() {
    const driver = getDriver(this.cfg.driver)(this.cfg);
    try {
      await driver.connect();
      this.markOnline(true);
      if (!this.info.serialNumber) this.info = await driver.getInfo();
      await this.maybeSyncClock(driver);
      await this.catchUp(driver);
    } finally {
      // A fresh connection per cycle: zkteco-js leaks socket listeners on long-lived ones.
      await driver.disconnect();
    }
  }

  private async catchUp(driver: DeviceDriver) {
    const state = this.deps.states.get(this.cfg.deviceId);
    const count = await driver.countLogs();
    if (state.initialized && count !== null && count === state.lastCount) return;

    const logs = await driver.fetchLogs();
    const all = logs.map((p) => toQueued(this.cfg.deviceId, p));
    const { fresh, next } = selectNewPunches(all, state, { backfillDays: this.cfg.backfillDays });

    if (!state.initialized) {
      log.info(`${this.tag} first sync: ${all.length} punches on device, uploading ${fresh.length} from the last ${this.cfg.backfillDays} day(s)`);
    }
    if (fresh.length) {
      const added = this.deps.queue.add(fresh);
      log.info(`${this.tag} ${fresh.length} new punch(es), ${added} queued (device holds ${all.length})`);
    }
    // Saved only after the queue write succeeded, so a crash can never skip punches.
    this.deps.states.set(this.cfg.deviceId, { ...next, lastCount: count ?? undefined });
  }

  private async pollLoop() {
    let backoff = 5_000;
    while (!this.stopped) {
      try {
        await this.readOnce();
        backoff = 5_000;
        await this.sleep(this.cfg.pollSeconds * 1000);
      } catch (error) {
        this.markOnline(false, error);
        await this.sleep(backoff);
        backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      }
    }
  }

  private async realtimeLoop() {
    let backoff = 5_000;
    while (!this.stopped) {
      try {
        await this.readOnce(); // catch up first

        const driver = getDriver(this.cfg.driver)(this.cfg);
        if (!driver.subscribe) throw new Error(`driver "${this.cfg.driver}" has no realtime support; use mode "poll"`);
        await driver.connect();
        try {
          await driver.subscribe((p) => this.onLivePunch(p));
          log.info(`${this.tag} listening for live punches`);
          backoff = 5_000;
          await this.sleep(Math.max(REALTIME_CATCHUP_MS, this.cfg.pollSeconds * 1000));
        } finally {
          await driver.disconnect();
        }
      } catch (error) {
        this.markOnline(false, error);
        await this.sleep(backoff);
        backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      }
    }
  }

  private onLivePunch(p: RawPunch) {
    try {
      const q = toQueued(this.cfg.deviceId, p);
      this.deps.queue.add([q]);
      const state = this.deps.states.get(this.cfg.deviceId);
      this.deps.states.set(this.cfg.deviceId, {
        ...state,
        recentKeys: [...state.recentKeys, punchKey(q.deviceId, q.pin, q.time)].slice(-5000),
      });
      log.info(`${this.tag} live punch pin=${q.pin} time=${q.time}`);
    } catch (error) {
      log.error(`${this.tag} could not queue live punch: ${errorMessage(error)}`);
    }
  }

  private async maybeSyncClock(driver: DeviceDriver) {
    if (Date.now() - this.lastClockCheck < CLOCK_CHECK_MS || !driver.getTime) return;
    this.lastClockCheck = Date.now();

    const deviceTime = await driver.getTime();
    if (!deviceTime) return;
    const drift = deviceTime.getTime() - Date.now();
    const seconds = Math.round(drift / 1000);
    if (Math.abs(drift) <= CLOCK_MAX_DRIFT_MS) return;

    if (this.cfg.syncClock && driver.setTime && this.cfg.deviceUtcOffsetMinutes === undefined) {
      await driver.setTime(new Date());
      log.warn(`${this.tag} device clock was ${seconds}s off; corrected from this computer's clock`);
    } else {
      log.warn(`${this.tag} device clock is ${seconds}s off. Fix it on the device, or set "syncClock": true`);
    }
  }

  private markOnline(online: boolean, error?: unknown) {
    if (online && !this.deviceOnline) log.info(`${this.tag} connected to ${this.cfg.ip}:${this.cfg.port}`);
    if (!online) log.warn(`${this.tag} device unreachable: ${errorMessage(error)}`);
    this.deviceOnline = online;
  }

  // ------------------------------------------------------------------ sending

  private async sendLoop() {
    let backoff = 5_000;
    while (!this.stopped) {
      if (Date.now() < this.authBlockedUntil || this.deps.queue.size(this.cfg.deviceId) === 0) {
        await this.sleep(SEND_INTERVAL_MS);
        continue;
      }

      const batch = this.deps.queue.peek(this.cfg.deviceId, BATCH_SIZE);

      if (this.deps.dryRun) {
        for (const p of batch) log.info(`${this.tag} DRY-RUN punch pin=${p.pin} time=${p.time}`);
        this.deps.queue.remove(batch);
        continue;
      }

      const outcome = await this.deps.client.ingest(this.cfg.deviceId, this.cfg.apiKey, batch, this.agentInfo());
      switch (outcome.kind) {
        case "ok": {
          this.deps.queue.remove(batch);
          const r = outcome.body as { stored?: number; duplicates?: number; unmapped?: number; rejected?: number };
          log.info(
            `${this.tag} sent ${batch.length}: stored ${r?.stored ?? "?"}, duplicates ${r?.duplicates ?? "?"}, ` +
              `unlinked PINs ${r?.unmapped ?? "?"}, refused ${r?.rejected ?? "?"}`,
          );
          backoff = 5_000;
          break;
        }
        case "auth":
          log.error(`${this.tag} Opsora refused the device key (revoked, rotated or device disabled). Punches stay queued.`);
          this.authBlockedUntil = Date.now() + AUTH_PAUSE_MS;
          break;
        case "rejected":
          log.error(`${this.tag} Opsora rejected a batch (${outcome.status}: ${outcome.message}). Saved to rejected.jsonl.`);
          appendRejected(this.deps.dataDir, { at: new Date().toISOString(), status: outcome.status, message: outcome.message, batch });
          this.deps.queue.remove(batch);
          break;
        case "retry":
          log.warn(`${this.tag} upload failed (${outcome.message}); ${this.deps.queue.size(this.cfg.deviceId)} punch(es) kept offline`);
          await this.sleep(outcome.retryAfterMs ?? backoff);
          backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
          break;
      }
    }
  }

  private async heartbeatLoop() {
    while (!this.stopped) {
      const outcome = await this.deps.client.heartbeat(this.cfg.deviceId, this.cfg.apiKey, this.agentInfo(), this.deviceOnline);
      if (outcome.kind === "auth") log.error(`${this.tag} heartbeat refused: check the device key in agent.config.json`);
      else if (outcome.kind === "rejected") log.error(`${this.tag} heartbeat rejected: ${outcome.message}`);
      await this.sleep(HEARTBEAT_MS);
    }
  }
}
