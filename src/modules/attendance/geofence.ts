import { z } from "zod";

/** A browser GPS reading sent with a web clock-in or clock-out. */
export const positionInput = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  /** Reported accuracy radius in metres. */
  accuracy: z.number().min(0).max(100_000).optional(),
});

export type Position = z.infer<typeof positionInput>;

/** Body of POST /attendance/clock-in and /clock-out; both fields optional. */
export const clockBody = z
  .object({ position: positionInput.nullish() })
  .nullish()
  .transform((body) => body?.position ?? null);

/** Readings vaguer than this are rejected when the office requires a location. */
export const MAX_ACCURACY_M = 500;

/**
 * Phone GPS indoors is often off by tens of metres, so a reading counts as
 * inside when its accuracy circle reaches the office radius, up to this much.
 */
const ACCURACY_ALLOWANCE_M = 100;

/** Great-circle distance in metres (haversine). */
export function distanceM(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type Office = {
  name: string;
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  geofence: boolean;
};

export type GeofenceResult =
  | { ok: true; distanceM: number | null }
  | { ok: false; reason: "LOCATION_REQUIRED" | "LOCATION_INACCURATE" | "OUTSIDE_OFFICE"; distanceM: number | null };

/** Whether a clock-in/out at `position` is allowed for this office. */
export function checkGeofence(office: Office | null, position: Position | null): GeofenceResult {
  const center =
    office && office.latitude !== null && office.longitude !== null
      ? { latitude: office.latitude, longitude: office.longitude }
      : null;
  const distance = center && position ? Math.round(distanceM(center, position)) : null;

  if (!office?.geofence || !center) return { ok: true, distanceM: distance };
  if (!position || distance === null) return { ok: false, reason: "LOCATION_REQUIRED", distanceM: null };

  const accuracy = position.accuracy ?? 0;
  if (accuracy > MAX_ACCURACY_M) return { ok: false, reason: "LOCATION_INACCURATE", distanceM: distance };

  const allowance = Math.min(accuracy, ACCURACY_ALLOWANCE_M);
  if (distance - allowance > office.radiusM) return { ok: false, reason: "OUTSIDE_OFFICE", distanceM: distance };
  return { ok: true, distanceM: distance };
}

/** A short, readable distance: "80 m" or "2.4 km". */
export function formatDistance(metres: number) {
  return metres < 1000 ? `${metres} m` : `${(metres / 1000).toFixed(metres < 10_000 ? 1 : 0)} km`;
}

/** The message an employee sees when a clock-in/out is refused. */
export function geofenceMessage(result: Extract<GeofenceResult, { ok: false }>, office: Office, action: "in" | "out") {
  const verb = action === "in" ? "clock in" : "clock out";
  switch (result.reason) {
    case "LOCATION_REQUIRED":
      return `${office.name} requires your location to ${verb}. Allow location access in your browser and try again.`;
    case "LOCATION_INACCURATE":
      return `Your location is not precise enough to ${verb}. Turn on GPS or move near a window and try again.`;
    case "OUTSIDE_OFFICE":
      return `You are ${formatDistance(result.distanceM ?? 0)} from ${office.name}. You can ${verb} only within ${office.radiusM} m of the office.`;
  }
}
