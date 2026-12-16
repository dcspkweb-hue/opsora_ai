import fs from "node:fs";
import path from "node:path";
import { punchKey, type QueuedPunch } from "./punch.js";

/**
 * Durable local storage for the agent: the offline queue and per-device sync state.
 * Files are written atomically (temp file + rename) with owner-only permissions,
 * so a crash or power cut never leaves a half-written queue.
 */

export function writeJsonAtomic(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    // A corrupt file is kept aside for inspection instead of being silently lost.
    const aside = `${file}.corrupt-${Date.now()}`;
    try {
      fs.renameSync(file, aside);
    } catch {
      /* ignore */
    }
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Offline queue
// ---------------------------------------------------------------------------

export class PunchQueue {
  private items: QueuedPunch[];
  private keys: Set<string>;

  constructor(
    private readonly file: string,
    private readonly maxItems = 200_000,
  ) {
    this.items = readJson<QueuedPunch[]>(file, []).filter((p) => p && typeof p.pin === "string");
    this.keys = new Set(this.items.map((p) => punchKey(p.deviceId, p.pin, p.time)));
  }

  /** Adds punches that are not already queued. Returns how many were added. */
  add(punches: QueuedPunch[]): number {
    let added = 0;
    for (const p of punches) {
      const key = punchKey(p.deviceId, p.pin, p.time);
      if (this.keys.has(key)) continue;
      if (this.items.length >= this.maxItems) {
        throw new Error(`Offline queue is full (${this.maxItems} punches). Check the connection to Opsora.`);
      }
      this.items.push(p);
      this.keys.add(key);
      added += 1;
    }
    if (added) this.persist();
    return added;
  }

  peek(deviceId: string, max: number): QueuedPunch[] {
    return this.items.filter((p) => p.deviceId === deviceId).slice(0, max);
  }

  remove(punches: QueuedPunch[]) {
    const drop = new Set(punches.map((p) => punchKey(p.deviceId, p.pin, p.time)));
    if (!drop.size) return;
    this.items = this.items.filter((p) => !drop.has(punchKey(p.deviceId, p.pin, p.time)));
    for (const key of drop) this.keys.delete(key);
    this.persist();
  }

  size(deviceId?: string): number {
    return deviceId ? this.items.filter((p) => p.deviceId === deviceId).length : this.items.length;
  }

  private persist() {
    writeJsonAtomic(this.file, this.items);
  }
}

/** Batches the server refused as invalid are kept here, never silently dropped. */
export function appendRejected(dataDir: string, entry: unknown) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  fs.appendFileSync(path.join(dataDir, "rejected.jsonl"), JSON.stringify(entry) + "\n", { mode: 0o600 });
}

// ---------------------------------------------------------------------------
// Sync state: which punches on the device have already been queued
// ---------------------------------------------------------------------------

export type DeviceSyncState = {
  initialized: boolean;
  lastTime?: string;
  /** Keys of punches near lastTime, so equal timestamps are never lost or repeated. */
  recentKeys: string[];
  /** Device log count at the last full read; unchanged count = nothing new. */
  lastCount?: number;
};

/** Device logs can arrive slightly out of order; look back this far for unseen punches. */
export const OVERLAP_MS = 10 * 60 * 1000;

export function emptyState(): DeviceSyncState {
  return { initialized: false, recentKeys: [] };
}

/**
 * Picks the punches to queue from everything currently stored on the device.
 * Pure function, unit-tested.
 */
export function selectNewPunches(
  all: QueuedPunch[],
  state: DeviceSyncState,
  opts: { backfillDays: number; now?: number },
): { fresh: QueuedPunch[]; next: DeviceSyncState } {
  const now = opts.now ?? Date.now();
  const sorted = [...all].sort((a, b) => a.time.localeCompare(b.time));

  let fresh: QueuedPunch[];
  if (!state.initialized) {
    const cutoff = now - opts.backfillDays * 24 * 60 * 60 * 1000;
    fresh = opts.backfillDays > 0 ? sorted.filter((p) => Date.parse(p.time) >= cutoff) : [];
  } else {
    const recent = new Set(state.recentKeys);
    const floor = state.lastTime ? Date.parse(state.lastTime) - OVERLAP_MS : -Infinity;
    fresh = sorted.filter(
      (p) => Date.parse(p.time) >= floor && !recent.has(punchKey(p.deviceId, p.pin, p.time)),
    );
  }

  const newest = sorted.length ? sorted[sorted.length - 1].time : state.lastTime;
  const windowStart = newest ? Date.parse(newest) - OVERLAP_MS : -Infinity;
  const recentKeys = sorted
    .filter((p) => Date.parse(p.time) >= windowStart)
    .map((p) => punchKey(p.deviceId, p.pin, p.time))
    .slice(-5000);

  return {
    fresh,
    next: { initialized: true, lastTime: newest, recentKeys, lastCount: state.lastCount },
  };
}

export class SyncStateStore {
  private states: Record<string, DeviceSyncState>;

  constructor(private readonly file: string) {
    this.states = readJson<Record<string, DeviceSyncState>>(file, {});
  }

  get(deviceId: string): DeviceSyncState {
    return this.states[deviceId] ?? emptyState();
  }

  set(deviceId: string, state: DeviceSyncState) {
    this.states[deviceId] = state;
    writeJsonAtomic(this.file, this.states);
  }
}
