"use client";

type Position = { latitude: number; longitude: number; accuracy: number };

/** Server reasons (see modules/attendance/geofence.ts) that a fresh GPS reading can fix. */
const NEEDS_FRESH_POSITION = new Set(["LOCATION_REQUIRED", "LOCATION_INACCURATE", "OUTSIDE_OFFICE"]);

/** Reads the device location; `null` when unsupported, denied or too slow. */
export function readPosition(options: { fresh?: boolean; timeoutMs?: number } = {}): Promise<Position | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: options.timeoutMs ?? 15_000, maximumAge: options.fresh ? 0 : 60_000 },
    );
  });
}

/** True when the browser already allows location, so reading it shows no prompt. */
async function locationAllowed() {
  try {
    const status = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    return status?.state === "granted";
  } catch {
    return false;
  }
}

/** Why a location could not be read, in words an employee can act on. */
async function noPositionMessage() {
  try {
    const status = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    if (status?.state === "denied") {
      return "Location is blocked for this site. Allow location in your browser settings (the icon next to the address bar) and try again.";
    }
  } catch {
    /* fall through */
  }
  return "Could not read your location. Turn on location (GPS) on your device and try again.";
}

async function post(action: "clock-in" | "clock-out", position: Position | null) {
  const res = await fetch(`/api/v1/attendance/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ position }),
  });
  const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
  return { res, data };
}

/**
 * Clocks the signed-in person in or out. Sends the device location when the
 * browser already allows it; if the office requires a location (geofence),
 * asks for it and tries once more with a fresh reading.
 * Throws an Error with a readable message on failure.
 */
export async function clockAction(action: "clock-in" | "clock-out") {
  const verb = action === "clock-in" ? "clock in" : "clock out";
  let { res, data } = await post(action, (await locationAllowed()) ? await readPosition({ timeoutMs: 8_000 }) : null);

  if (!res.ok && res.status === 403 && data?.code && NEEDS_FRESH_POSITION.has(data.code)) {
    const position = await readPosition({ fresh: true });
    if (!position) throw new Error(await noPositionMessage());
    ({ res, data } = await post(action, position));
  }

  if (!res.ok) throw new Error(data?.error || `Could not ${verb}.`);
  return data;
}
