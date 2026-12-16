# Biometric attendance devices

Fingerprint, card and face machines feed the existing `Attendance` table (`source: "biometric"`). Shifts, the Command Centre and Insights show their punches without any UI change.

## Three ways in, one pipeline

```
          Company settings (OWNER / ADMIN register each device + its connection type)
   ┌──────────────────────┬─────────────────────────┬──────────────────────┐
   │ AGENT                │ ADMS                    │ CLOUD                │
   │ Bridge Agent on LAN  │ device pushes itself    │ vendor cloud API     │
   │ polls the device     │ to /iclock/*            │ (connector per cloud)│
   └──────────┬───────────┴────────────┬────────────┴──────────┬───────────┘
              ▼                        ▼                       ▼
   authenticateAgent()        authenticateAdms()        syncCloudDevice()
   key + HMAC + device id     registered serial + IP    admin-triggered, server-side
              └────────────────────────┼───────────────────────┘
                                       ▼
                ingestNormalized()  (src/modules/attendance/service.ts)
                time window · PIN → employee (same company only) · dedupe
                                       ▼
                AttendanceRawLog  (every punch as reported, with channel + result)
                                       ▼
                Attendance  (clock-in / clock-out pairing, shift + lateness)
```

| Machine has… | Use | Setup |
|---|---|---|
| Only LAN / TCP 4370 (e.g. ZKTeco K40) | **AGENT** | Run `agent/` on a branch PC (see `agent/README.md`) |
| "Cloud Server Setting" / ADMS / PUSH | **ADMS** | Register the serial, then point the device at Opsora |
| Only the vendor's own cloud | **CLOUD** | Needs a connector for that vendor (none ship yet) |

The device is identified automatically on every request: AGENT by its key, ADMS by its serial number. The agent detects the device protocol itself (`"driver": "auto"`).

## Punch pairing

Machines do not reliably report "in" or "out", so direction is derived for each employee:

- A punch within **60 s** of the previous one is a double tap and is ignored (`DOUBLE_TAP`).
- If the employee has an open record younger than **16 h**, the punch closes it (`CLOCK_OUT`).
- Otherwise the punch opens a new record (`CLOCK_IN`) and links the matching shift. A shift matches from 2 h before its start until its end. Lateness uses the same 5-minute grace as web clock-in.
- An open record older than 16 h is a forgotten clock-out. It is closed with **zero duration**, so no hours are invented, and the punch starts a new record (`STALE_CLOSED_CLOCK_IN`).
- A punch older than the employee's latest record is stored but not applied (`OUT_OF_ORDER`).
- An unlinked PIN is stored as `UNMAPPED` and replayed in order once the PIN is linked.
- Web clock-ins and machine punches share these rules, so either one can close the other's open record.

## Security

| Threat | Control |
|---|---|
| Forged punches (AGENT) | 256-bit device key; only its SHA-256 is stored. The key must match the `x-opsora-device` id. |
| Tampering / replay (AGENT) | HMAC-SHA256 over `timestamp.body`, ±5 min window, constant-time compare. Ingest is idempotent (`@@unique([deviceId, pin, punchedAt])`). |
| Forged punches (ADMS) | The protocol has no credentials. Only a registered, ACTIVE, ADMS-type serial is accepted, and only from `allowedIps` when set (**strongly advised**: the branch's public IP). |
| Cross-tenant data bleed | The company always comes from the authenticated device or session, never from the body. Payloads are `.strict()`, so `companyId` or `employeeId` cannot be injected. Composite foreign keys `(employeeId, companyId)` and `(deviceId, companyId)` make cross-company links impossible in the database. An ADMS serial is unique across **all** companies (partial unique index), so a push can never land in two tenants. |
| Enumeration / probing | Every device-auth failure gives the same `401`. An unknown device and another company's device give the same `404`. A duplicate serial gives `409` without naming the holder. |
| Data leakage | Device replies contain counts only, never names. Listings never select key hashes or vendor ids. Keys are shown once and never logged or audited. `Cache-Control: no-store` is set on device and key responses. The agent redacts keys from its logs and refuses plain-http servers. |
| Abuse / DoS | IP and per-device rate limits (PostgreSQL buckets). Body caps: 256 KB ingest, 512 KB ADMS. At most 500 punches per batch and 5000 ADMS lines. |
| History rewriting with a stolen key | Punches older than 120 days or more than 10 min in the future are refused. Raw logs are never edited except for their result. Rotating or disabling a key takes effect immediately. |
| Privilege | Every device-management route needs **ADMIN**. Every change is written to the audit log (`attendance.device.*`, `attendance.device_user.*`). |

Tests: `npm run test:attendance` (`tests/attendance.test.ts`, `tests/attendance-agent.test.ts`).

## API

Agent-facing (device key + signature, no session):

| Method & path | Purpose |
|---|---|
| `POST /api/v1/attendance/ingest` | `{ punches: [{ pin, time (ISO with offset), verifyMode?, state? }], agent? }` |
| `POST /api/v1/attendance/heartbeat` | Liveness. Returns `serverTime`. |

ADMS-facing (registered serial, plain text):

| Method & path | Purpose |
|---|---|
| `GET /iclock/cdata?SN=…&options=all` | Device asks for its options |
| `POST /iclock/cdata?SN=…&table=ATTLOG` | Punch upload (device local time, converted with `Company.timezone`) |
| `GET /iclock/getrequest?SN=…` | Device poll and heartbeat (no commands sent) |
| `POST /iclock/devicecmd?SN=…` | Acknowledged |

Admin (session, ADMIN+):

| Method & path | Purpose |
|---|---|
| `GET /api/v1/attendance/options` | Supported connection types and cloud connectors |
| `GET` / `POST /api/v1/attendance/devices` | List / register (`connectionType` `AGENT`, `ADMS` + `serialNumber`, or `CLOUD` + `cloudProvider` + `cloudExternalId`) |
| `PATCH` / `DELETE /api/v1/attendance/devices/:id` | Rename, change branch, enable/disable, `allowedIps` / remove |
| `POST /api/v1/attendance/devices/:id/rotate-key` | New AGENT key (shown once) |
| `POST /api/v1/attendance/devices/:id/sync` | Pull now (CLOUD) |
| `GET` / `POST /api/v1/attendance/devices/:id/users` | PIN links and unlinked PINs / link `{ pin, employeeId }` |
| `DELETE /api/v1/attendance/devices/:id/users/:mappingId` | Unlink |
| `GET /api/v1/attendance/devices/:id/logs?limit=100` | Recent raw punches and how each was processed |

Cookie-authenticated `POST` / `PATCH` / `DELETE` requests pass the existing same-origin (CSRF) check, so call them from the Opsora web app or send a matching `Origin` header.

## ADMS setup

1. Register the device: `POST /api/v1/attendance/devices` with `{ "connectionType": "ADMS", "name": "…", "serialNumber": "<serial from the device>", "allowedIps": ["<branch public IP>"] }`.
2. On the device, open Comm. > Cloud Server Setting (or ADMS). Set the server address to your Opsora domain, the port to 443 with HTTPS on if the firmware supports it (otherwise 80), and turn the proxy off.
3. The device appears online once it polls `/iclock/getrequest`.

Many older firmwares speak plain HTTP only. Check that the hosting platform serves `/iclock/*` over HTTP without redirecting to HTTPS. Otherwise use a small reverse proxy, or use the Bridge Agent instead.

## Adding a cloud vendor

Implement `CloudConnector` (`src/modules/attendance/connectors/types.ts`). Read its credentials from server environment variables, then register it in `connectors/index.ts`. Device auth, tenant scoping, dedupe and pairing are already handled by the pipeline.

## Deploying

`npm run db:migrate` (dev) or `prisma migrate deploy` (prod) applies `20261216100000_add_biometric_attendance_devices`. Do **not** run `db:seed` on a database with real data: it wipes everything.
