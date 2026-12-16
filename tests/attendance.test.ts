/**
 * Biometric attendance: security and pairing logic (no database needed).
 * Run: npm run test:attendance
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import {
  admsOptionsResponse,
  allowedIpEntrySchema,
  checkPunchTime,
  decidePunch,
  deviceKeyDisplayPrefix,
  DOUBLE_TAP_MS,
  generateDeviceKey,
  hashDeviceKey,
  ingestPayloadSchema,
  isIpAllowed,
  isWellFormedDeviceKey,
  MAX_ADMS_LINES,
  MAX_OPEN_RECORD_MS,
  MAX_PUNCHES_PER_BATCH,
  minutesLateFor,
  parseAdmsAttlog,
  parseBearer,
  safeEqualHex,
  signDeviceRequest,
  verifyDeviceSignature,
  zonedLocalToUtc,
} from "../src/modules/attendance/core";
import { hashKey, signBody, signedHeaders } from "../agent/src/signing";

const NOW = Date.parse("2026-12-16T06:00:00.000Z");
const at = (iso: string) => new Date(iso);

describe("device API keys", () => {
  test("keys are random, prefixed and well-formed", () => {
    const a = generateDeviceKey();
    const b = generateDeviceKey();
    assert.notEqual(a, b);
    assert.ok(a.startsWith("opsk_"));
    assert.ok(isWellFormedDeviceKey(a));
  });

  test("malformed keys are refused before any lookup", () => {
    for (const bad of ["", "opsk_", "opsk_short", "sk_" + "a".repeat(43), "opsk_" + "a".repeat(42) + "!", "opsk_" + "a".repeat(44)]) {
      assert.equal(isWellFormedDeviceKey(bad), false, bad);
    }
  });

  test("only a SHA-256 hash is stored, and the display prefix reveals 4 characters", () => {
    const key = generateDeviceKey();
    assert.match(hashDeviceKey(key), /^[0-9a-f]{64}$/);
    assert.equal(hashDeviceKey(key), hashDeviceKey(key));
    assert.equal(deviceKeyDisplayPrefix(key).length, "opsk_".length + 4);
    assert.ok(!hashDeviceKey(key).includes(key.slice(5, 15)));
  });

  test("bearer parsing accepts only a single Bearer token", () => {
    assert.equal(parseBearer("Bearer abc"), "abc");
    assert.equal(parseBearer("  Bearer   abc  "), "abc");
    assert.equal(parseBearer("Basic abc"), null);
    assert.equal(parseBearer("Bearer a b"), null);
    assert.equal(parseBearer(null), null);
  });
});

describe("request signatures (integrity + replay window)", () => {
  const key = generateDeviceKey();
  const keyHash = hashDeviceKey(key);
  const body = JSON.stringify({ punches: [{ pin: "1", time: "2026-12-16T05:00:00.000Z" }] });
  const ts = String(Math.floor(NOW / 1000));
  const sig = signDeviceRequest(keyHash, ts, body);

  test("a correctly signed request passes", () => {
    assert.deepEqual(verifyDeviceSignature({ keyHashHex: keyHash, timestamp: ts, signature: sig, rawBody: body, now: NOW }), { ok: true });
  });

  test("millisecond timestamps are accepted too", () => {
    const msTs = String(NOW);
    const msSig = signDeviceRequest(keyHash, msTs, body);
    assert.equal(verifyDeviceSignature({ keyHashHex: keyHash, timestamp: msTs, signature: msSig, rawBody: body, now: NOW }).ok, true);
  });

  test("a tampered body is rejected", () => {
    const tampered = body.replace('"1"', '"2"');
    assert.deepEqual(verifyDeviceSignature({ keyHashHex: keyHash, timestamp: ts, signature: sig, rawBody: tampered, now: NOW }), { ok: false, reason: "mismatch" });
  });

  test("a signature made with another device's key is rejected", () => {
    const other = hashDeviceKey(generateDeviceKey());
    const forged = signDeviceRequest(other, ts, body);
    assert.equal(verifyDeviceSignature({ keyHashHex: keyHash, timestamp: ts, signature: forged, rawBody: body, now: NOW }).ok, false);
  });

  test("replays outside the 5-minute window are rejected (past and future)", () => {
    for (const offset of [-6 * 60_000, 6 * 60_000]) {
      assert.deepEqual(
        verifyDeviceSignature({ keyHashHex: keyHash, timestamp: ts, signature: sig, rawBody: body, now: NOW + offset }),
        { ok: false, reason: "expired" },
      );
    }
  });

  test("missing or malformed headers are rejected", () => {
    assert.equal(verifyDeviceSignature({ keyHashHex: keyHash, timestamp: null, signature: sig, rawBody: body, now: NOW }).ok, false);
    assert.equal(verifyDeviceSignature({ keyHashHex: keyHash, timestamp: ts, signature: undefined, rawBody: body, now: NOW }).ok, false);
    assert.equal(verifyDeviceSignature({ keyHashHex: keyHash, timestamp: "yesterday", signature: sig, rawBody: body, now: NOW }).ok, false);
    assert.equal(verifyDeviceSignature({ keyHashHex: keyHash, timestamp: ts, signature: "zz" + sig.slice(2), rawBody: body, now: NOW }).ok, false);
  });

  test("constant-time comparison handles different lengths", () => {
    assert.equal(safeEqualHex("abc", "abcd"), false);
    assert.equal(safeEqualHex("abcd", "abcd"), true);
  });

  test("the Bridge Agent signs exactly like the server verifies", () => {
    assert.equal(hashKey(key), keyHash);
    assert.equal(signBody(key, ts, body), sig);
    const headers = signedHeaders("dev_1", key, body, NOW);
    assert.equal(headers["x-opsora-timestamp"], ts);
    assert.equal(headers["x-opsora-signature"], sig);
    assert.equal(headers["x-opsora-device"], "dev_1");
  });
});

describe("ingest payload validation", () => {
  const punch = { pin: "4", time: "2026-12-16T10:23:26+05:00" };

  test("a normal batch is accepted", () => {
    const parsed = ingestPayloadSchema.parse({ punches: [punch, { ...punch, pin: "8", verifyMode: 1, state: 0 }], agent: { version: "0.2.0", serialNumber: "PAS4261400127" } });
    assert.equal(parsed.punches.length, 2);
  });

  test("unknown fields are refused, so a body cannot pick its own company or employee", () => {
    assert.equal(ingestPayloadSchema.safeParse({ punches: [punch], companyId: "other-company" }).success, false);
    assert.equal(ingestPayloadSchema.safeParse({ punches: [{ ...punch, employeeId: "emp_1" }] }).success, false);
    assert.equal(ingestPayloadSchema.safeParse({ punches: [punch], agent: { version: "1", companyId: "x" } }).success, false);
  });

  test("injection-style PINs are refused", () => {
    for (const pin of ["1; DROP TABLE", "../../etc", "<script>", "", "a".repeat(33), "1\u0000"]) {
      assert.equal(ingestPayloadSchema.safeParse({ punches: [{ ...punch, pin }] }).success, false, JSON.stringify(pin));
    }
  });

  test("times must carry an offset so they are never ambiguous", () => {
    assert.equal(ingestPayloadSchema.safeParse({ punches: [{ ...punch, time: "2026-12-16 10:23:26" }] }).success, false);
    assert.equal(ingestPayloadSchema.safeParse({ punches: [{ ...punch, time: "2026-12-16T10:23:26" }] }).success, false);
    assert.equal(ingestPayloadSchema.safeParse({ punches: [{ ...punch, time: "2026-12-16T05:23:26Z" }] }).success, true);
  });

  test("batch size and numeric fields are bounded", () => {
    const tooMany = Array.from({ length: MAX_PUNCHES_PER_BATCH + 1 }, () => punch);
    assert.equal(ingestPayloadSchema.safeParse({ punches: tooMany }).success, false);
    assert.equal(ingestPayloadSchema.safeParse({ punches: [] }).success, false);
    assert.equal(ingestPayloadSchema.safeParse({ punches: [{ ...punch, verifyMode: 999 }] }).success, false);
    assert.equal(ingestPayloadSchema.safeParse({ punches: [{ ...punch, state: -1 }] }).success, false);
  });

  test("punch times far in the future or past are refused", () => {
    assert.equal(checkPunchTime(new Date(NOW), NOW), "ok");
    assert.equal(checkPunchTime(new Date(NOW + 5 * 60_000), NOW), "ok");
    assert.equal(checkPunchTime(new Date(NOW + 60 * 60_000), NOW), "in_future");
    assert.equal(checkPunchTime(new Date(NOW - 200 * 86_400_000), NOW), "too_old");
  });
});

describe("punch pairing", () => {
  const clockIn = at("2026-12-16T04:00:00Z");

  test("first punch opens a record", () => {
    assert.equal(decidePunch({ punchAt: clockIn, openClockIn: null, lastPunchAt: null }), "CLOCK_IN");
  });

  test("next punch within 16 h closes it", () => {
    assert.equal(decidePunch({ punchAt: at("2026-12-16T13:00:00Z"), openClockIn: clockIn, lastPunchAt: clockIn }), "CLOCK_OUT");
  });

  test("a second tap within 60 s is ignored, at exactly 60 s it counts", () => {
    assert.equal(decidePunch({ punchAt: new Date(clockIn.getTime() + 20_000), openClockIn: clockIn, lastPunchAt: clockIn }), "DOUBLE_TAP");
    assert.equal(decidePunch({ punchAt: new Date(clockIn.getTime() + DOUBLE_TAP_MS), openClockIn: clockIn, lastPunchAt: clockIn }), "CLOCK_OUT");
  });

  test("a punch older than the latest record is not applied", () => {
    assert.equal(decidePunch({ punchAt: at("2026-12-16T03:00:00Z"), openClockIn: null, lastPunchAt: clockIn }), "OUT_OF_ORDER");
  });

  test("a forgotten clock-out older than 16 h is closed and a new day starts", () => {
    const next = new Date(clockIn.getTime() + MAX_OPEN_RECORD_MS + 60_000);
    assert.equal(decidePunch({ punchAt: next, openClockIn: clockIn, lastPunchAt: clockIn }), "STALE_CLOSED_CLOCK_IN");
  });

  test("after a closed record the next punch opens a new one", () => {
    assert.equal(decidePunch({ punchAt: at("2026-12-17T04:00:00Z"), openClockIn: null, lastPunchAt: at("2026-12-16T13:00:00Z") }), "CLOCK_IN");
  });

  test("lateness uses the same 5-minute grace as web clock-in", () => {
    const start = at("2026-12-16T04:00:00Z");
    assert.equal(minutesLateFor(at("2026-12-16T03:50:00Z"), start), 0);
    assert.equal(minutesLateFor(at("2026-12-16T04:05:00Z"), start), 0);
    assert.equal(minutesLateFor(at("2026-12-16T04:06:00Z"), start), 1);
    assert.equal(minutesLateFor(at("2026-12-16T04:30:00Z"), start), 25);
    assert.equal(minutesLateFor(at("2026-12-16T04:30:00Z"), null), 0);
  });
});

describe("source IP allowlist", () => {
  test("an empty list does not restrict", () => {
    assert.equal(isIpAllowed("203.0.113.9", []), true);
  });

  test("exact IPs and IPv4 CIDRs match; others do not", () => {
    const list = ["198.51.100.7", "203.0.113.0/24"];
    assert.equal(isIpAllowed("198.51.100.7", list), true);
    assert.equal(isIpAllowed("203.0.113.200", list), true);
    assert.equal(isIpAllowed("::ffff:203.0.113.1", list), true);
    assert.equal(isIpAllowed("203.0.114.1", list), false);
    assert.equal(isIpAllowed("unknown", list), false);
  });

  test("allowlist entries are validated", () => {
    for (const ok of ["10.0.0.1", "10.0.0.0/8", "2001:db8::1"]) assert.equal(allowedIpEntrySchema.safeParse(ok).success, true, ok);
    for (const bad of ["10.0.0.256", "10.0.0.0/33", "example.com", "*"]) assert.equal(allowedIpEntrySchema.safeParse(bad).success, false, bad);
  });
});

describe("ADMS push protocol", () => {
  test("ATTLOG lines are parsed, junk is counted and dropped", () => {
    const body = "4\t2026-12-16 10:23:26\t0\t1\t0\t0\r\n8\t2026-12-16 10:26:23\t1\t15\n\nbad line\n1; DROP\t2026-12-16 10:00:00\t0\t1\n5\t16/12/2026 10:00\t0\t1\n";
    const { records, invalid } = parseAdmsAttlog(body);
    assert.deepEqual(records, [
      { pin: "4", local: "2026-12-16 10:23:26", state: 0, verifyMode: 1 },
      { pin: "8", local: "2026-12-16 10:26:23", state: 1, verifyMode: 15 },
    ]);
    assert.equal(invalid, 3);
  });

  test("oversized uploads are capped", () => {
    const line = "1\t2026-12-16 10:00:00\t0\t1\n";
    const { records, invalid } = parseAdmsAttlog(line.repeat(MAX_ADMS_LINES + 10));
    assert.equal(records.length, MAX_ADMS_LINES);
    assert.equal(invalid, 10);
  });

  test("device wall-clock time is converted using the company timezone", () => {
    assert.equal(zonedLocalToUtc("2026-12-16 10:23:26", "Asia/Karachi")?.toISOString(), "2026-12-16T05:23:26.000Z");
    assert.equal(zonedLocalToUtc("2026-07-01 09:00:00", "Europe/London")?.toISOString(), "2026-07-01T08:00:00.000Z");
    assert.equal(zonedLocalToUtc("2026-01-01 09:00:00", "Europe/London")?.toISOString(), "2026-01-01T09:00:00.000Z");
    assert.equal(zonedLocalToUtc("2026-13-01 09:00:00", "Asia/Karachi"), null);
    assert.equal(zonedLocalToUtc("not a date", "Asia/Karachi"), null);
  });

  test("the options reply names the device and its timezone", () => {
    const reply = admsOptionsResponse("PAS4261400127", "Asia/Karachi", NOW);
    assert.match(reply, /^GET OPTION FROM: PAS4261400127\n/);
    assert.match(reply, /\nTimeZone=5\n/);
    assert.match(reply, /\nTransFlag=TransData AttLog\n/);
  });
});

describe("authorization and data-leak guards (source checks)", () => {
  const root = path.resolve(__dirname, "..");
  const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

  test("device listings never select the key hash", () => {
    const service = read("src/modules/attendance/service.ts");
    const block = service.slice(service.indexOf("const deviceSelect = {"), service.indexOf("} as const;", service.indexOf("const deviceSelect = {")));
    assert.ok(block.length > 0);
    assert.ok(!block.includes("apiKeyHash"), "deviceSelect must not include apiKeyHash");
    assert.ok(!block.includes("cloudExternalId"), "deviceSelect must not include vendor ids");
  });

  test("every admin attendance route requires ADMIN", () => {
    const dir = path.join(root, "src/app/api/v1/attendance");
    const files: string[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.name === "route.ts") files.push(full);
      }
    };
    walk(dir);
    const deviceFacing = new Set(["ingest", "heartbeat"]);
    // Employee self-service clock-in/out predate this module and are session-scoped.
    const employeeSelfService = new Set(["clock-in", "clock-out"]);
    let adminRoutes = 0;
    for (const file of files) {
      const rel = path.relative(dir, file).split(path.sep)[0];
      const src = fs.readFileSync(file, "utf8");
      if (employeeSelfService.has(rel)) continue;
      if (deviceFacing.has(rel)) {
        assert.match(src, /authenticateAgent\(/, `${rel} must authenticate the device`);
        continue;
      }
      const handlers = src.match(/export const (GET|POST|PATCH|PUT|DELETE) =/g) ?? [];
      const guarded = src.match(/minRole: "ADMIN"/g) ?? [];
      assert.ok(handlers.length > 0, file);
      assert.equal(guarded.length, handlers.length, `${path.relative(root, file)}: every handler needs minRole ADMIN`);
      adminRoutes += handlers.length;
    }
    assert.ok(adminRoutes >= 10);
  });

  test("ADMS endpoints authenticate the device serial on every method", () => {
    for (const p of ["src/app/iclock/cdata/route.ts", "src/app/iclock/getrequest/route.ts", "src/app/iclock/devicecmd/route.ts"]) {
      const src = read(p);
      const handlers = (src.match(/export async function (GET|POST)\(/g) ?? []).length;
      const auth = (src.match(/await authenticateAdms\(/g) ?? []).length;
      assert.ok(handlers > 0);
      assert.equal(auth, handlers, p);
    }
  });

  test("ADMS serials are unique across companies in the database", () => {
    const migrations = path.join(root, "prisma/migrations");
    const sql = fs
      .readdirSync(migrations)
      .filter((d) => d.includes("biometric_attendance"))
      .map((d) => fs.readFileSync(path.join(migrations, d, "migration.sql"), "utf8"))
      .join("\n");
    assert.match(sql, /CREATE UNIQUE INDEX "AttendanceDevice_adms_serial_global"/);
    assert.match(sql, /FOREIGN KEY \("employeeId", "companyId"\) REFERENCES "Employee"\("id", "companyId"\)/);
  });
});
