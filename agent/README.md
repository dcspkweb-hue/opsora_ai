# Opsora Bridge Agent

A small program that runs on an always-on computer at a branch. It reads attendance machines on the local network and sends every punch to Opsora.

Use it for machines that have **no ADMS / Cloud Server setting**, like the ZKTeco K40. Machines that do have ADMS do not need this agent (see `docs/ATTENDANCE-DEVICES.md`).

```
Machine (LAN, port 4370) --> Bridge Agent --(HTTPS, signed)--> Opsora
```

## What you need

- A computer on the same network as the machine, switched on all the time. Windows, Mac, Linux or a Raspberry Pi all work. A laptop that sleeps will stop sending.
- Node.js 20.9 or newer (`node -v`).
- The machine's IP address and port (on the machine: Menu > Comm. > Ethernet). Give the machine a fixed IP.

## 1. Install

```bash
cd agent
npm install
```

npm may say that esbuild's install script was not run. That is fine. You can ignore it.

## 2. Test the machine (no Opsora needed)

```bash
npm run probe -- 192.168.18.201
```

You should see the serial number, the machine clock, the number of stored punches, and the last 5 punches.

Also check that the machine clock and the computer clock match. If they differ by more than a few seconds, fix the time on the machine, or set `"syncClock": true` (step 4).

To test live push events (optional):

```bash
npm run probe -- 192.168.18.201 --live
```

Punch the machine during the 60 seconds. If `LIVE` lines appear, you can use `"mode": "realtime"`. If not, keep `"mode": "poll"`. Poll mode picks up a punch within `pollSeconds` (10 seconds by default).

## 3. Register the machine in Opsora

An Owner or Admin registers the machine with connection type **AGENT**:

`POST /api/v1/attendance/devices` with `{ "connectionType": "AGENT", "name": "Head Office K40" }`

The response contains:

- `device.id` goes into `deviceId` in the config.
- `apiKey` goes into the config. **It is shown only once.** If you lose it, rotate the key (`POST /api/v1/attendance/devices/<id>/rotate-key`).

## 4. Configure

```bash
cp agent.config.example.json agent.config.json
chmod 600 agent.config.json     # Mac/Linux: only you can read it
```

Edit `agent.config.json`:

| Field | What to put |
|---|---|
| `apiBaseUrl` | Your Opsora address, e.g. `https://opsora.example.com`. Must be `https` (`http://localhost:3000` is allowed for testing). |
| `deviceId` | `device.id` from step 3 |
| `apiKey` | Best: `"env:OPSORA_KEY_HEAD_OFFICE"`, then set that environment variable. You can also paste the key directly. |
| `driver` | `"auto"` detects the protocol. `"zkteco"` forces ZKTeco. |
| `ip`, `port` | The machine's address (port is usually 4370) |
| `mode` | `"poll"` (default, reliable) or `"realtime"` (only if the `--live` test worked) |
| `pollSeconds` | How often to check the machine (5–3600, default 10) |
| `backfillDays` | On the very first run, how many days of old punches to upload (0–120, default 31) |
| `syncClock` | `true` sets the machine clock from this computer when it is more than 30 s off |
| `deviceUtcOffsetMinutes` | Only if the machine's timezone is different from this computer's (e.g. `300` for Pakistan) |

Several machines? Add more entries to `devices`. Each one needs its own registration and key.

## 5. Try it without sending

```bash
DRY_RUN=1 npm start
```

(Windows PowerShell: `$env:DRY_RUN=1; npm start`)

Punch the machine. Within about 10 seconds you will see `DRY-RUN punch pin=… time=…`. Press Ctrl+C.

## 6. Run it for real, 24/7

```bash
npm install -g pm2
pm2 start npm --name opsora-agent -- start
pm2 save
pm2 startup        # then run the command it prints, so it starts after a reboot
pm2 logs opsora-agent
```

## 7. Link machine users to employees

In Opsora, link each machine user number (PIN) to an employee:

`POST /api/v1/attendance/devices/<id>/users` with `{ "pin": "4", "employeeId": "…" }`

Punches from PINs that are not linked yet are kept. They are applied automatically as soon as you link the PIN. `GET /api/v1/attendance/devices/<id>/users` lists unlinked PINs.

## How it works

- Each check opens a fresh connection, reads the punch count, and downloads punches only when the count has changed.
- New punches go into an offline queue (`data/queue.json`) first, then they are sent. If the internet is down, they wait there and are sent when it comes back. Nothing is lost on a restart.
- Every request is signed (HMAC-SHA256) with a timestamp, so it cannot be altered or replayed later. Opsora also ignores duplicates, so resending is always safe.
- Batches that Opsora refuses as invalid are saved in `data/rejected.jsonl`, never thrown away.
- The key never appears in logs.
- The agent never deletes punches from the machine.

## Troubleshooting

| Message | Meaning / fix |
|---|---|
| `device unreachable` | Wrong IP or port, the machine is off, or it is on another network. Check with `ping`. |
| `Opsora refused the device key` | The key was rotated, or the device was disabled or deleted. Put the current key in the config. |
| `registered to a different device serial number` | This key belongs to another machine. Each machine needs its own key. |
| `device clock is …s off` | Fix the time on the machine, or set `"syncClock": true`. |
| `Offline queue is full` | Opsora has been unreachable for a long time. Check the internet and `apiBaseUrl`. |
| Only one program at a time | Most machines accept one connection at a time. Close ZKTeco software or other agents that read the same machine. |

## Adding another machine brand

Write a driver in `src/drivers/` that implements `DeviceDriver` (`src/drivers/types.ts`), then add it to `src/drivers/index.ts`. Nothing else changes, and `"driver": "auto"` will try it.
