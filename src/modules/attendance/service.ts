import "server-only";

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { AttendanceConnectionType } from "@/generated/prisma/enums";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { getClientIp } from "@/server/auth/auth-rate-limit";
import { getCloudConnector, cloudConnectors } from "./connectors";
import {
  ADMS_SERIAL_PATTERN,
  allowedIpEntrySchema,
  checkPunchTime,
  decidePunch,
  deviceKeyDisplayPrefix,
  generateDeviceKey,
  hashDeviceKey,
  isIpAllowed,
  isWellFormedDeviceKey,
  minutesLateFor,
  parseAdmsAttlog,
  parseBearer,
  pinSchema,
  SHIFT_EARLY_WINDOW_MS,
  verifyDeviceSignature,
  zonedLocalToUtc,
  type IngestPayload,
  type NormalizedPunch,
} from "./core";

/**
 * Opsora Attendance — biometric devices.
 *
 *   AGENT ──┐
 *   ADMS  ──┼──> authenticate (per channel) ──> ingestNormalized() ──> AttendanceRawLog ──> Attendance
 *   CLOUD ──┘
 *
 * Security model
 * - AGENT: bearer API key (only its SHA-256 is stored) + device id header + HMAC body
 *   signature with a 5-minute replay window.
 * - ADMS: the protocol has no credentials, so a device is accepted only if its serial
 *   is registered (globally unique, enforced by a partial unique index), ACTIVE, of
 *   type ADMS, and, when configured, sending from an allowed IP.
 * - CLOUD: runs server-side only, triggered by an admin; vendor credentials come from env.
 * - All channels: IP and per-device rate limits, body size limits, strict validation,
 *   punch-time window, identical 401 for every auth failure (nothing to probe).
 * - Tenant isolation: the company always comes from the authenticated device or the
 *   session, never from the request body. Composite foreign keys make a PIN link or raw
 *   log that points at another company's employee or device impossible.
 * - Data minimisation: device answers contain counts only, never names; listings never
 *   include key hashes; audit entries never include keys.
 */

const ONLINE_WINDOW_MS = 3 * 60 * 1000;

type Tx = Prisma.TransactionClient;

export type AuthenticatedDevice = {
  id: string;
  companyId: string;
  serialNumber: string | null;
};

export type AdmsDevice = AuthenticatedDevice & { timeZone: string };

function unauthorized(): never {
  throw new ApiError(401, "Device authentication failed");
}

function isUniqueError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

async function enforceLimit(identifier: string, limit: number, windowMs: number) {
  const result = await checkRateLimit(identifier, limit, windowMs);
  if (!result.allowed) {
    throw new ApiError(429, `Too many requests. Retry in ${result.retryAfterSeconds}s.`);
  }
}

// ---------------------------------------------------------------------------
// Channel authentication
// ---------------------------------------------------------------------------

/** AGENT channel: key + device id + HMAC signature. */
export async function authenticateAgent(req: Request, rawBody: string): Promise<AuthenticatedDevice> {
  const ip = getClientIp(req);
  // Throttle by IP before touching the database, to slow down key guessing.
  await enforceLimit(`attendance:device:ip:${ip}`, 300, 60_000);

  const key = parseBearer(req.headers.get("authorization"));
  const deviceId = req.headers.get("x-opsora-device")?.trim();
  if (!key || !deviceId || !isWellFormedDeviceKey(key)) unauthorized();

  const device = await db.attendanceDevice.findUnique({
    where: { apiKeyHash: hashDeviceKey(key) },
    select: { id: true, companyId: true, status: true, serialNumber: true, apiKeyHash: true, connectionType: true, allowedIps: true },
  });

  // The key must belong to exactly the device the agent claims to be.
  if (!device?.apiKeyHash || device.id !== deviceId || device.status !== "ACTIVE" || device.connectionType !== "AGENT") {
    unauthorized();
  }

  const signature = verifyDeviceSignature({
    keyHashHex: device.apiKeyHash,
    timestamp: req.headers.get("x-opsora-timestamp"),
    signature: req.headers.get("x-opsora-signature"),
    rawBody,
  });
  if (!signature.ok) {
    console.warn(`[attendance] agent request rejected: ${signature.reason} (device ${device.id})`);
    unauthorized();
  }
  if (!isIpAllowed(ip, device.allowedIps)) {
    console.warn(`[attendance] agent request from non-allowed IP (device ${device.id})`);
    unauthorized();
  }

  await enforceLimit(`attendance:device:${device.id}`, 120, 60_000);
  return { id: device.id, companyId: device.companyId, serialNumber: device.serialNumber };
}

/** ADMS channel: registered serial + optional IP allowlist. */
export async function authenticateAdms(req: Request, serial: string | null): Promise<AdmsDevice> {
  const ip = getClientIp(req);
  await enforceLimit(`attendance:adms:ip:${ip}`, 600, 60_000);

  if (!serial || !ADMS_SERIAL_PATTERN.test(serial)) unauthorized();

  const device = await db.attendanceDevice.findFirst({
    where: { serialNumber: serial, connectionType: "ADMS", status: "ACTIVE" },
    select: { id: true, companyId: true, serialNumber: true, allowedIps: true, company: { select: { timezone: true } } },
  });

  if (!device) {
    console.warn(`[attendance] ADMS push from unregistered or disabled serial ${serial.slice(0, 40)}`);
    unauthorized();
  }
  if (!isIpAllowed(ip, device.allowedIps)) {
    console.warn(`[attendance] ADMS push from non-allowed IP (device ${device.id})`);
    unauthorized();
  }

  await enforceLimit(`attendance:device:${device.id}`, 240, 60_000);
  return { id: device.id, companyId: device.companyId, serialNumber: device.serialNumber, timeZone: device.company.timezone };
}

/**
 * Binds an AGENT device's hardware serial on first contact; afterwards a different
 * serial is refused. Catches a key copied into another branch's agent by mistake.
 */
async function bindSerial(device: AuthenticatedDevice, serial: string | undefined) {
  if (!serial) return;
  if (device.serialNumber) {
    if (device.serialNumber !== serial) {
      throw new ApiError(409, "This API key is registered to a different device serial number.");
    }
    return;
  }
  try {
    await db.attendanceDevice.updateMany({
      where: { id: device.id, companyId: device.companyId, serialNumber: null },
      data: { serialNumber: serial },
    });
    device.serialNumber = serial;
  } catch (error) {
    if (isUniqueError(error)) {
      throw new ApiError(409, "Another device in this company already uses this serial number.");
    }
    throw error;
  }
}

/** Marks the device as seen (agent heartbeat, ADMS poll). */
export async function touchDevice(
  device: AuthenticatedDevice,
  info: { agentVersion?: string; model?: string } = {},
) {
  await db.attendanceDevice.updateMany({
    where: { id: device.id, companyId: device.companyId },
    data: {
      lastSeenAt: new Date(),
      ...(info.agentVersion ? { agentVersion: info.agentVersion } : {}),
      ...(info.model ? { model: info.model } : {}),
    },
  });
}

export async function recordHeartbeat(
  device: AuthenticatedDevice,
  payload: { agent?: { version?: string; serialNumber?: string; model?: string }; deviceOnline?: boolean },
) {
  await bindSerial(device, payload.agent?.serialNumber);
  await touchDevice(device, { agentVersion: payload.agent?.version, model: payload.agent?.model });
  return { ok: true, serverTime: new Date().toISOString() };
}

// ---------------------------------------------------------------------------
// Channel adapters -> shared pipeline
// ---------------------------------------------------------------------------

export type IngestResult = {
  received: number;
  stored: number;
  duplicates: number;
  rejected: number;
  unmapped: number;
};

export async function ingestAgentPayload(device: AuthenticatedDevice, payload: IngestPayload): Promise<IngestResult> {
  await bindSerial(device, payload.agent?.serialNumber);
  const punches = payload.punches.map((p) => ({ pin: p.pin, at: new Date(p.time), verifyMode: p.verifyMode, state: p.state }));
  return ingestNormalized(device, "AGENT", punches);
}

/** ADMS ATTLOG body. Device times are wall-clock in the company's timezone. */
export async function ingestAdmsAttlog(device: AdmsDevice, body: string): Promise<IngestResult> {
  const { records, invalid } = parseAdmsAttlog(body);
  const punches: NormalizedPunch[] = [];
  let badTime = 0;
  for (const r of records) {
    const at = zonedLocalToUtc(r.local, device.timeZone);
    if (!at) {
      badTime += 1;
      continue;
    }
    punches.push({ pin: r.pin, at, verifyMode: r.verifyMode, state: r.state });
  }
  const result = punches.length
    ? await ingestNormalized(device, "ADMS", punches)
    : { received: 0, stored: 0, duplicates: 0, rejected: 0, unmapped: 0 };
  await touchDevice(device);
  return { ...result, received: result.received + invalid + badTime, rejected: result.rejected + invalid + badTime };
}

/** CLOUD channel: admin-triggered pull through the device's connector. */
export async function syncCloudDevice(session: Session, deviceId: string): Promise<IngestResult> {
  const device = await db.attendanceDevice.findFirst({
    where: { id: deviceId, companyId: session.companyId },
    select: { id: true, companyId: true, serialNumber: true, connectionType: true, status: true, cloudProvider: true, cloudExternalId: true, lastPunchAt: true },
  });
  if (!device) throw new ApiError(404, "Device not found");
  if (device.connectionType !== "CLOUD") throw new ApiError(400, "Only cloud devices can be synced from here");
  if (device.status !== "ACTIVE") throw new ApiError(409, "Device is disabled");

  const connector = device.cloudProvider ? getCloudConnector(device.cloudProvider) : null;
  if (!connector || !device.cloudExternalId) throw new ApiError(400, "Cloud connector is not available");

  await enforceLimit(`attendance:cloud-sync:${device.id}`, 6, 60_000);
  const punches = await connector.fetchPunches({ externalDeviceId: device.cloudExternalId, since: device.lastPunchAt });
  const result = await ingestNormalized(device, "CLOUD", punches.slice(0, 5000));
  await touchDevice(device);
  return result;
}

// ---------------------------------------------------------------------------
// Shared pipeline
// ---------------------------------------------------------------------------

async function ingestNormalized(
  device: { id: string; companyId: string },
  channel: AttendanceConnectionType,
  input: NormalizedPunch[],
): Promise<IngestResult> {
  const now = Date.now();
  const result: IngestResult = { received: input.length, stored: 0, duplicates: 0, rejected: 0, unmapped: 0 };

  const punches = input
    .filter((p) => {
      const ok = pinSchema.safeParse(p.pin).success && !Number.isNaN(p.at.getTime()) && checkPunchTime(p.at, now) === "ok";
      if (!ok) result.rejected += 1;
      return ok;
    })
    .map((p) => ({ ...p, at: new Date(Math.floor(p.at.getTime() / 1000) * 1000) }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  // PIN -> employee for this device only, inside this company only.
  const maps = await db.deviceUserMap.findMany({
    where: { deviceId: device.id, companyId: device.companyId },
    select: { pin: true, employeeId: true, employee: { select: { status: true } } },
  });
  const byPin = new Map(maps.map((m) => [m.pin, m]));

  let latestPunch: Date | null = null;

  for (const punch of punches) {
    const map = byPin.get(punch.pin);
    let rawLogId: string;

    try {
      const raw = await db.attendanceRawLog.create({
        data: {
          companyId: device.companyId,
          deviceId: device.id,
          channel,
          pin: punch.pin,
          punchedAt: punch.at,
          verifyMode: punch.verifyMode ?? null,
          deviceState: punch.state ?? null,
          employeeId: map?.employeeId ?? null,
          result: !map ? "UNMAPPED" : map.employee.status === "EXITED" ? "EMPLOYEE_EXITED" : "PENDING",
        },
        select: { id: true },
      });
      rawLogId = raw.id;
    } catch (error) {
      if (isUniqueError(error)) {
        result.duplicates += 1;
        continue;
      }
      throw error;
    }

    result.stored += 1;
    if (!latestPunch || punch.at > latestPunch) latestPunch = punch.at;

    if (!map) {
      result.unmapped += 1;
      continue;
    }
    if (map.employee.status === "EXITED") continue;

    await applyPunch(device.companyId, map.employeeId, rawLogId, punch.at);
  }

  await db.attendanceDevice.updateMany({
    where: { id: device.id, companyId: device.companyId },
    data: { lastSeenAt: new Date(), ...(latestPunch ? { lastPunchAt: latestPunch } : {}) },
  });

  return result;
}

/**
 * Turns one stored punch into an Attendance change for one employee.
 * The employee row is locked for the transaction so two concurrent batches
 * cannot both open a record (the partial unique index is a second safety net).
 */
async function applyPunch(companyId: string, employeeId: string, rawLogId: string, punchAt: Date) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Employee" WHERE "id" = ${employeeId} AND "companyId" = ${companyId} FOR UPDATE`;

    const [open, latest] = await Promise.all([
      tx.attendance.findFirst({
        where: { companyId, employeeId, clockOut: null },
        orderBy: { clockIn: "desc" },
        select: { id: true, clockIn: true },
      }),
      tx.attendance.findFirst({
        where: { companyId, employeeId },
        orderBy: { clockIn: "desc" },
        select: { clockIn: true, clockOut: true },
      }),
    ]);

    const lastPunchAt = latest
      ? latest.clockOut && latest.clockOut > latest.clockIn
        ? latest.clockOut
        : latest.clockIn
      : null;

    const decision = decidePunch({ punchAt, openClockIn: open?.clockIn ?? null, lastPunchAt });
    let attendanceId: string | null = null;

    if (decision === "CLOCK_OUT" && open) {
      await tx.attendance.updateMany({
        where: { id: open.id, companyId, employeeId, clockOut: null },
        data: { clockOut: punchAt },
      });
      attendanceId = open.id;
    }

    if (decision === "STALE_CLOSED_CLOCK_IN" && open) {
      // Forgotten clock-out: close with zero duration rather than invent hours.
      await tx.attendance.updateMany({
        where: { id: open.id, companyId, employeeId, clockOut: null },
        data: { clockOut: open.clockIn },
      });
    }

    if (decision === "CLOCK_IN" || decision === "STALE_CLOSED_CLOCK_IN") {
      attendanceId = await openAttendance(tx, companyId, employeeId, punchAt);
    }

    await tx.attendanceRawLog.updateMany({
      where: { id: rawLogId, companyId },
      data: { result: decision, attendanceId },
    });
  });
}

async function openAttendance(tx: Tx, companyId: string, employeeId: string, punchAt: Date) {
  const shift = await tx.shift.findFirst({
    where: {
      companyId,
      employeeId,
      status: { not: "CANCELLED" },
      startsAt: { lte: new Date(punchAt.getTime() + SHIFT_EARLY_WINDOW_MS) },
      endsAt: { gt: punchAt },
    },
    orderBy: { startsAt: "asc" },
    select: { id: true, startsAt: true },
  });

  const created = await tx.attendance.create({
    data: {
      companyId,
      employeeId,
      shiftId: shift?.id ?? null,
      clockIn: punchAt,
      minutesLate: minutesLateFor(punchAt, shift?.startsAt),
      source: "biometric",
    },
    select: { id: true },
  });

  return created.id;
}

/** After a PIN is linked, replay that PIN's earlier unmapped punches in order. */
async function reprocessUnmapped(companyId: string, deviceId: string, pin: string, employeeId: string) {
  const pending = await db.attendanceRawLog.findMany({
    where: { companyId, deviceId, pin, result: "UNMAPPED" },
    orderBy: { punchedAt: "asc" },
    select: { id: true, punchedAt: true },
    take: 5000,
  });

  for (const raw of pending) {
    await db.attendanceRawLog.updateMany({
      where: { id: raw.id, companyId, result: "UNMAPPED" },
      data: { employeeId, result: "PENDING" },
    });
    await applyPunch(companyId, employeeId, raw.id, raw.punchedAt);
  }

  return pending.length;
}

// ---------------------------------------------------------------------------
// Admin: devices
// ---------------------------------------------------------------------------

const idSchema = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const nameSchema = z.string().trim().min(1).max(80);
const vendorSchema = z.string().trim().regex(/^[a-z0-9-]{2,32}$/).default("zkteco");
const allowedIpsSchema = z.array(allowedIpEntrySchema).max(20);

const commonCreate = {
  name: nameSchema,
  locationId: idSchema.nullable().optional(),
  vendor: vendorSchema,
  model: z.string().trim().max(64).optional(),
  allowedIps: allowedIpsSchema.optional(),
};

export const createDeviceInput = z.discriminatedUnion("connectionType", [
  z.object({ connectionType: z.literal("AGENT"), ...commonCreate }).strict(),
  z
    .object({
      connectionType: z.literal("ADMS"),
      ...commonCreate,
      serialNumber: z.string().trim().regex(ADMS_SERIAL_PATTERN, "Enter the serial number shown on the device"),
    })
    .strict(),
  z
    .object({
      connectionType: z.literal("CLOUD"),
      ...commonCreate,
      cloudProvider: z.string().trim().max(40),
      cloudExternalId: z.string().trim().min(1).max(128),
    })
    .strict(),
]);

export const updateDeviceInput = z
  .object({
    name: nameSchema.optional(),
    locationId: idSchema.nullable().optional(),
    status: z.enum(["ACTIVE", "DISABLED"]).optional(),
    model: z.string().trim().max(64).nullable().optional(),
    allowedIps: allowedIpsSchema.optional(),
  })
  .strict();

export const mapDeviceUserInput = z.object({ pin: pinSchema, employeeId: idSchema }).strict();

const deviceSelect = {
  id: true,
  name: true,
  connectionType: true,
  vendor: true,
  model: true,
  serialNumber: true,
  status: true,
  allowedIps: true,
  apiKeyPrefix: true,
  keyRotatedAt: true,
  cloudProvider: true,
  lastSeenAt: true,
  lastPunchAt: true,
  agentVersion: true,
  createdAt: true,
  location: { select: { id: true, name: true } },
  _count: { select: { userMaps: true } },
} as const;

type DeviceRow = Prisma.AttendanceDeviceGetPayload<{ select: typeof deviceSelect }>;

function setupHint(d: DeviceRow): string {
  switch (d.connectionType) {
    case "AGENT":
      return "Put this device id and its API key in the Bridge Agent's agent.config.json.";
    case "ADMS":
      return "On the device: Comm > Cloud Server Setting > server address = your Opsora domain, port 443 (HTTPS) or 80. It is identified by its serial number.";
    case "CLOUD":
      return "Punches are pulled from the vendor cloud with Sync.";
  }
}

function toDeviceDto(d: DeviceRow) {
  return {
    id: d.id,
    name: d.name,
    connectionType: d.connectionType,
    vendor: d.vendor,
    model: d.model,
    serialNumber: d.serialNumber,
    status: d.status,
    allowedIps: d.allowedIps,
    apiKeyPrefix: d.apiKeyPrefix ? `${d.apiKeyPrefix}…` : null,
    keyRotatedAt: d.keyRotatedAt,
    cloudProvider: d.cloudProvider,
    lastSeenAt: d.lastSeenAt,
    lastPunchAt: d.lastPunchAt,
    agentVersion: d.agentVersion,
    online: !!d.lastSeenAt && Date.now() - d.lastSeenAt.getTime() < ONLINE_WINDOW_MS,
    location: d.location,
    mappedUsers: d._count.userMaps,
    setup: setupHint(d),
    createdAt: d.createdAt,
  };
}

async function assertLocation(companyId: string, locationId: string | null | undefined) {
  if (!locationId) return;
  const location = await db.location.findFirst({ where: { id: locationId, companyId }, select: { id: true } });
  if (!location) throw new ApiError(400, "Branch not found");
}

async function getOwnedDevice(companyId: string, deviceId: string) {
  const device = await db.attendanceDevice.findFirst({
    where: { id: deviceId, companyId },
    select: { id: true, name: true, status: true, locationId: true, model: true, connectionType: true, allowedIps: true },
  });
  // Same 404 for "does not exist" and "belongs to another company".
  if (!device) throw new ApiError(404, "Device not found");
  return device;
}

/** Connection types and cloud connectors this server supports (for the admin UI). */
export function listConnectionOptions() {
  return {
    connectionTypes: ["AGENT", "ADMS", "CLOUD"] as const,
    cloudProviders: Object.values(cloudConnectors).map((c) => ({ id: c.id, label: c.label })),
  };
}

export async function listDevices(session: Session) {
  const devices = await db.attendanceDevice.findMany({
    where: { companyId: session.companyId },
    orderBy: { createdAt: "asc" },
    select: deviceSelect,
  });
  return devices.map(toDeviceDto);
}

export async function createDevice(session: Session, input: z.infer<typeof createDeviceInput>) {
  await assertLocation(session.companyId, input.locationId);

  if (input.connectionType === "CLOUD" && !getCloudConnector(input.cloudProvider)) {
    throw new ApiError(400, "This cloud provider is not supported yet");
  }

  const apiKey = input.connectionType === "AGENT" ? generateDeviceKey() : null;

  let device: DeviceRow;
  try {
    device = await db.$transaction(async (tx) => {
      const created = await tx.attendanceDevice.create({
        data: {
          companyId: session.companyId,
          locationId: input.locationId ?? null,
          name: input.name,
          connectionType: input.connectionType,
          vendor: input.vendor,
          model: input.model ?? null,
          allowedIps: input.allowedIps ?? [],
          serialNumber: input.connectionType === "ADMS" ? input.serialNumber : null,
          cloudProvider: input.connectionType === "CLOUD" ? input.cloudProvider : null,
          cloudExternalId: input.connectionType === "CLOUD" ? input.cloudExternalId : null,
          apiKeyHash: apiKey ? hashDeviceKey(apiKey) : null,
          apiKeyPrefix: apiKey ? deviceKeyDisplayPrefix(apiKey) : null,
          createdByUserId: session.userId,
        },
        select: deviceSelect,
      });

      await tx.auditLog.create({
        data: {
          companyId: session.companyId,
          userId: session.userId,
          action: "attendance.device.create",
          entity: "AttendanceDevice",
          entityId: created.id,
          after: {
            name: created.name,
            connectionType: created.connectionType,
            vendor: created.vendor,
            serialNumber: created.serialNumber,
            locationId: created.location?.id ?? null,
          },
        },
      });

      return created;
    });
  } catch (error) {
    if (isUniqueError(error)) {
      // Deliberately does not say which company holds it.
      throw new ApiError(409, "A device with this serial number is already registered.");
    }
    throw error;
  }

  // The plain key (AGENT only) is returned exactly once and never stored.
  return { device: toDeviceDto(device), apiKey };
}

export async function updateDevice(session: Session, deviceId: string, input: z.infer<typeof updateDeviceInput>) {
  const before = await getOwnedDevice(session.companyId, deviceId);
  await assertLocation(session.companyId, input.locationId);

  return db.$transaction(async (tx) => {
    await tx.attendanceDevice.updateMany({
      where: { id: deviceId, companyId: session.companyId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.model !== undefined ? { model: input.model } : {}),
        ...(input.allowedIps !== undefined ? { allowedIps: input.allowedIps } : {}),
      },
    });

    const after = await tx.attendanceDevice.findFirstOrThrow({
      where: { id: deviceId, companyId: session.companyId },
      select: deviceSelect,
    });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "attendance.device.update",
        entity: "AttendanceDevice",
        entityId: deviceId,
        before: { name: before.name, status: before.status, locationId: before.locationId, model: before.model, allowedIps: before.allowedIps },
        after: { name: after.name, status: after.status, locationId: after.location?.id ?? null, model: after.model, allowedIps: after.allowedIps },
      },
    });

    return toDeviceDto(after);
  });
}

/** Issues a new key (AGENT devices); the old one stops working immediately. */
export async function rotateDeviceKey(session: Session, deviceId: string) {
  const owned = await getOwnedDevice(session.companyId, deviceId);
  if (owned.connectionType !== "AGENT") throw new ApiError(400, "Only agent devices use an API key");

  const apiKey = generateDeviceKey();
  const now = new Date();

  const device = await db.$transaction(async (tx) => {
    await tx.attendanceDevice.updateMany({
      where: { id: deviceId, companyId: session.companyId },
      data: { apiKeyHash: hashDeviceKey(apiKey), apiKeyPrefix: deviceKeyDisplayPrefix(apiKey), keyRotatedAt: now },
    });

    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "attendance.device.rotate_key",
        entity: "AttendanceDevice",
        entityId: deviceId,
        after: { keyRotatedAt: now.toISOString() },
      },
    });

    return tx.attendanceDevice.findFirstOrThrow({ where: { id: deviceId, companyId: session.companyId }, select: deviceSelect });
  });

  return { device: toDeviceDto(device), apiKey };
}

/** Removes the device, its PIN links and raw logs. Attendance rows already created are kept. */
export async function deleteDevice(session: Session, deviceId: string) {
  const device = await getOwnedDevice(session.companyId, deviceId);

  await db.$transaction(async (tx) => {
    await tx.attendanceDevice.deleteMany({ where: { id: deviceId, companyId: session.companyId } });
    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "attendance.device.delete",
        entity: "AttendanceDevice",
        entityId: deviceId,
        before: { name: device.name, status: device.status, connectionType: device.connectionType, locationId: device.locationId },
      },
    });
  });

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Admin: PIN mapping and logs
// ---------------------------------------------------------------------------

export async function listDeviceUsers(session: Session, deviceId: string) {
  await getOwnedDevice(session.companyId, deviceId);

  const [mappings, unmapped] = await Promise.all([
    db.deviceUserMap.findMany({
      where: { deviceId, companyId: session.companyId },
      orderBy: { pin: "asc" },
      select: {
        id: true,
        pin: true,
        createdAt: true,
        employee: { select: { id: true, firstName: true, lastName: true, status: true } },
      },
    }),
    db.attendanceRawLog.groupBy({
      by: ["pin"],
      where: { deviceId, companyId: session.companyId, result: "UNMAPPED" },
      _count: { _all: true },
      _max: { punchedAt: true },
    }),
  ]);

  return {
    mappings: mappings.map((m) => ({
      id: m.id,
      pin: m.pin,
      createdAt: m.createdAt,
      employee: {
        id: m.employee.id,
        name: `${m.employee.firstName} ${m.employee.lastName}`.trim(),
        status: m.employee.status,
      },
    })),
    unmappedPins: unmapped
      .map((u) => ({ pin: u.pin, punches: u._count._all, lastPunchAt: u._max.punchedAt }))
      .sort((a, b) => a.pin.localeCompare(b.pin, undefined, { numeric: true })),
  };
}

export async function mapDeviceUser(session: Session, deviceId: string, input: z.infer<typeof mapDeviceUserInput>) {
  await getOwnedDevice(session.companyId, deviceId);

  const employee = await db.employee.findFirst({
    where: { id: input.employeeId, companyId: session.companyId },
    select: { id: true },
  });
  if (!employee) throw new ApiError(404, "Employee not found");

  let mapping: { id: string };
  try {
    mapping = await db.$transaction(async (tx) => {
      const created = await tx.deviceUserMap.create({
        data: { companyId: session.companyId, deviceId, employeeId: employee.id, pin: input.pin },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          companyId: session.companyId,
          userId: session.userId,
          action: "attendance.device_user.link",
          entity: "DeviceUserMap",
          entityId: created.id,
          after: { deviceId, pin: input.pin, employeeId: employee.id },
        },
      });
      return created;
    });
  } catch (error) {
    if (isUniqueError(error)) {
      throw new ApiError(409, "This PIN or employee is already linked on this device.");
    }
    throw error;
  }

  const reprocessed = await reprocessUnmapped(session.companyId, deviceId, input.pin, employee.id);
  return { id: mapping.id, reprocessedPunches: reprocessed };
}

export async function unmapDeviceUser(session: Session, deviceId: string, mappingId: string) {
  await getOwnedDevice(session.companyId, deviceId);

  const mapping = await db.deviceUserMap.findFirst({
    where: { id: mappingId, deviceId, companyId: session.companyId },
    select: { id: true, pin: true, employeeId: true },
  });
  if (!mapping) throw new ApiError(404, "Mapping not found");

  await db.$transaction(async (tx) => {
    await tx.deviceUserMap.deleteMany({ where: { id: mapping.id, companyId: session.companyId } });
    await tx.auditLog.create({
      data: {
        companyId: session.companyId,
        userId: session.userId,
        action: "attendance.device_user.unlink",
        entity: "DeviceUserMap",
        entityId: mapping.id,
        before: { deviceId, pin: mapping.pin, employeeId: mapping.employeeId },
      },
    });
  });

  return { ok: true };
}

export async function listDeviceLogs(session: Session, deviceId: string, limit = 100) {
  await getOwnedDevice(session.companyId, deviceId);
  const take = Math.min(Math.max(Math.trunc(limit) || 100, 1), 500);

  const logs = await db.attendanceRawLog.findMany({
    where: { deviceId, companyId: session.companyId },
    orderBy: { punchedAt: "desc" },
    take,
    select: { id: true, pin: true, punchedAt: true, result: true, employeeId: true, receivedAt: true },
  });

  const employeeIds = [...new Set(logs.map((l) => l.employeeId).filter((id): id is string => !!id))];
  const employees = employeeIds.length
    ? await db.employee.findMany({
        where: { id: { in: employeeIds }, companyId: session.companyId },
        select: { id: true, firstName: true, lastName: true },
      })
    : [];
  const names = new Map(employees.map((e) => [e.id, `${e.firstName} ${e.lastName}`.trim()]));

  return logs.map((l) => ({
    id: l.id,
    pin: l.pin,
    punchedAt: l.punchedAt,
    receivedAt: l.receivedAt,
    result: l.result,
    employee: l.employeeId ? names.get(l.employeeId) ?? null : null,
  }));
}
