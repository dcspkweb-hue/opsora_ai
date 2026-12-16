/**
 * Bridge Agent: config hardening, record normalisation, offline queue and sync state.
 * Run: npm run test:attendance
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { ConfigError, validateConfig } from "../agent/src/config";
import { normalizeRecord, punchKey, reinterpretWallClock, toQueued, type QueuedPunch } from "../agent/src/punch";
import { redact } from "../agent/src/signing";
import { OVERLAP_MS, PunchQueue, emptyState, readJson, selectNewPunches } from "../agent/src/store";

const KEY = "opsk_" + "A".repeat(43);
const device = (extra: Record<string, unknown> = {}) => ({ deviceId: "dev_1", apiKey: KEY, ip: "192.168.18.201", ...extra });

describe("agent config", () => {
  test("a valid config gets safe defaults", () => {
    const c = validateConfig({ apiBaseUrl: "https://opsora.example.com/some/path", devices: [device()] });
    assert.equal(c.apiBaseUrl, "https://opsora.example.com");
    assert.equal(c.devices[0].port, 4370);
    assert.equal(c.devices[0].mode, "poll");
    assert.equal(c.devices[0].syncClock, false);
  });

  test("plain http is refused except for localhost", () => {
    assert.throws(() => validateConfig({ apiBaseUrl: "http://opsora.example.com", devices: [device()] }), ConfigError);
    assert.doesNotThrow(() => validateConfig({ apiBaseUrl: "http://localhost:3000", devices: [device()] }));
    assert.doesNotThrow(() => validateConfig({ apiBaseUrl: "http://10.0.0.5", allowInsecureHttp: true, devices: [device()] }));
  });

  test("credentials in the URL and non-http schemes are refused", () => {
    assert.throws(() => validateConfig({ apiBaseUrl: "https://user:pass@opsora.example.com", devices: [device()] }), ConfigError);
    assert.throws(() => validateConfig({ apiBaseUrl: "ftp://opsora.example.com", devices: [device()] }), ConfigError);
  });

  test("the key can come from an environment variable", () => {
    const c = validateConfig(
      { apiBaseUrl: "https://o.example.com", devices: [device({ apiKey: "env:K40_KEY" })] },
      { env: { K40_KEY: KEY } },
    );
    assert.equal(c.devices[0].apiKey, KEY);
    assert.throws(() => validateConfig({ apiBaseUrl: "https://o.example.com", devices: [device({ apiKey: "env:MISSING" })] }, { env: {} }), ConfigError);
  });

  test("an invalid key is refused unless in dry-run", () => {
    assert.throws(() => validateConfig({ apiBaseUrl: "https://o.example.com", devices: [device({ apiKey: "opsk_test" })] }), ConfigError);
    assert.doesNotThrow(() => validateConfig({ apiBaseUrl: "https://o.example.com", devices: [device({ apiKey: "opsk_test" })] }, { dryRun: true }));
  });

  test("bad device settings are refused", () => {
    const base = { apiBaseUrl: "https://o.example.com" };
    assert.throws(() => validateConfig({ ...base, devices: [] }), ConfigError);
    assert.throws(() => validateConfig({ ...base, devices: [device(), device()] }), /listed twice/);
    assert.throws(() => validateConfig({ ...base, devices: [device({ pollSeconds: 1 })] }), ConfigError);
    assert.throws(() => validateConfig({ ...base, devices: [device({ port: 70000 })] }), ConfigError);
    assert.throws(() => validateConfig({ ...base, devices: [device({ ip: "192.168.1.1; rm -rf /" })] }), ConfigError);
    assert.throws(() => validateConfig({ ...base, devices: [device({ mode: "push" })] }), ConfigError);
  });
});

describe("record normalisation", () => {
  test("zkteco-js stored-log shape (K40)", () => {
    const p = normalizeRecord({ sn: 1, user_id: "4", record_time: "Wed Dec 16 2026 10:23:26 GMT+0500", type: 1, state: 0 });
    assert.equal(p?.pin, "4");
    assert.equal(p?.time.toISOString(), "2026-12-16T05:23:26.000Z");
    assert.equal(p?.verifyMode, 1);
    assert.equal(p?.state, 0);
  });

  test("zkteco-js realtime shape and other library spellings", () => {
    assert.equal(normalizeRecord({ userId: "8", attTime: new Date("2026-12-16T05:00:00Z") })?.pin, "8");
    assert.equal(normalizeRecord({ deviceUserId: 12, recordTime: "2026-12-16T05:00:00Z" })?.pin, "12");
  });

  test("unusable or hostile records are dropped", () => {
    assert.equal(normalizeRecord(null), null);
    assert.equal(normalizeRecord({ user_id: "4" }), null);
    assert.equal(normalizeRecord({ user_id: "4", record_time: "garbage" }), null);
    assert.equal(normalizeRecord({ user_id: "1; DROP TABLE", record_time: "2026-12-16T05:00:00Z" }), null);
    assert.equal(normalizeRecord({ user_id: "4", record_time: "2026-12-16T05:00:00Z", type: 9999 })?.verifyMode, undefined);
  });

  test("NUL padding from the device is stripped", () => {
    assert.equal(normalizeRecord({ user_id: "7\u0000\u0000", record_time: "2026-12-16T05:00:00Z" })?.pin, "7");
  });

  test("realtime events without a time fall back to now", () => {
    const now = new Date("2026-12-16T05:00:00Z");
    assert.equal(normalizeRecord({ userId: "3" }, { fallbackToNow: true, now })?.time, now);
  });

  test("device timezone override reinterprets the wall clock", () => {
    const local = new Date(2026, 11, 16, 10, 23, 26); // 10:23:26 on this computer's clock
    assert.equal(reinterpretWallClock(local, 300).toISOString(), "2026-12-16T05:23:26.000Z");
    assert.equal(reinterpretWallClock(local), local);
  });

  test("queued times drop milliseconds so the same punch always has the same key", () => {
    const q = toQueued("dev_1", { pin: "4", time: new Date("2026-12-16T05:23:26.789Z") });
    assert.equal(q.time, "2026-12-16T05:23:26.000Z");
  });
});

describe("sync state: which punches are new", () => {
  const P = (pin: string, iso: string): QueuedPunch => ({ deviceId: "dev_1", pin, time: iso });
  const now = Date.parse("2026-12-16T06:00:00Z");
  const history = [P("1", "2026-10-01T05:00:00.000Z"), P("4", "2026-12-15T05:00:00.000Z"), P("8", "2026-12-16T05:00:00.000Z")];

  test("first run with backfillDays 0 uploads nothing but remembers the device", () => {
    const { fresh, next } = selectNewPunches(history, emptyState(), { backfillDays: 0, now });
    assert.equal(fresh.length, 0);
    assert.equal(next.initialized, true);
    assert.equal(next.lastTime, "2026-12-16T05:00:00.000Z");
  });

  test("first run uploads only the backfill window", () => {
    const { fresh } = selectNewPunches(history, emptyState(), { backfillDays: 31, now });
    assert.deepEqual(fresh.map((p) => p.pin), ["4", "8"]);
  });

  test("later runs pick up only new punches, including two in the same second", () => {
    const first = selectNewPunches(history, emptyState(), { backfillDays: 0, now }).next;
    const later = [...history, P("5", "2026-12-16T05:10:00.000Z"), P("6", "2026-12-16T05:10:00.000Z")];
    const { fresh, next } = selectNewPunches(later, first, { backfillDays: 0, now });
    assert.deepEqual(fresh.map((p) => p.pin).sort(), ["5", "6"]);
    assert.equal(selectNewPunches(later, next, { backfillDays: 0, now }).fresh.length, 0);
  });

  test("a late-arriving record inside the overlap window is still picked up", () => {
    const first = selectNewPunches(history, emptyState(), { backfillDays: 0, now }).next;
    const late = P("9", new Date(Date.parse("2026-12-16T05:00:00Z") - OVERLAP_MS / 2).toISOString());
    assert.deepEqual(selectNewPunches([...history, late], first, { backfillDays: 0, now }).fresh.map((p) => p.pin), ["9"]);
  });
});

describe("offline queue", () => {
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "opsora-agent-test-"));
  const p = (pin: string): QueuedPunch => ({ deviceId: "dev_1", pin, time: "2026-12-16T05:00:00.000Z" });

  test("dedupes, survives a restart and removes sent punches", () => {
    const file = path.join(tmp(), "queue.json");
    const q = new PunchQueue(file);
    assert.equal(q.add([p("1"), p("2"), p("1")]), 2);
    assert.equal(q.add([p("2")]), 0);

    const reloaded = new PunchQueue(file);
    assert.equal(reloaded.size("dev_1"), 2);
    reloaded.remove([p("1")]);
    assert.deepEqual(new PunchQueue(file).peek("dev_1", 10).map((x) => x.pin), ["2"]);
    assert.equal(punchKey("dev_1", "2", p("2").time), "dev_1|2|2026-12-16T05:00:00.000Z");
  });

  test("refuses to grow past its limit instead of dropping punches", () => {
    const q = new PunchQueue(path.join(tmp(), "queue.json"), 2);
    q.add([p("1"), p("2")]);
    assert.throws(() => q.add([p("3")]), /queue is full/);
    assert.equal(q.size(), 2);
  });

  test("a corrupt file is moved aside, not silently deleted", () => {
    const dir = tmp();
    const file = path.join(dir, "queue.json");
    fs.writeFileSync(file, "{ not json");
    assert.deepEqual(readJson(file, []), []);
    assert.ok(fs.readdirSync(dir).some((f) => f.startsWith("queue.json.corrupt-")));
  });

  test("queue files are owner-only on POSIX systems", { skip: process.platform === "win32" }, () => {
    const file = path.join(tmp(), "queue.json");
    new PunchQueue(file).add([p("1")]);
    assert.equal(fs.statSync(file).mode & 0o077, 0);
  });
});

describe("log redaction", () => {
  test("device keys never reach log output", () => {
    assert.equal(redact(`config apiKey=${KEY} failed`), "config apiKey=opsk_*** failed");
    assert.equal(redact("no secrets here"), "no secrets here");
  });
});
