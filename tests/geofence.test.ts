import { test } from "node:test";
import assert from "node:assert/strict";
import { checkGeofence, clockBody, distanceM, formatDistance, geofenceMessage, type Office } from "../src/modules/attendance/geofence";

const office: Office = { name: "Gulberg", latitude: 31.5204, longitude: 74.3587, radiusM: 150, geofence: true };
/** About `metres` north of the office (1° latitude ≈ 111,195 m). */
const north = (metres: number, accuracy = 10) => ({ latitude: 31.5204 + metres / 111_195, longitude: 74.3587, accuracy });

test("distanceM measures metres between two points", () => {
  assert.equal(Math.round(distanceM(office as { latitude: number; longitude: number }, north(1000))), 1000);
  assert.equal(distanceM(north(0), north(0)), 0);
});

test("inside the radius is allowed", () => {
  assert.deepEqual(checkGeofence(office, north(80)), { ok: true, distanceM: 80 });
});

test("outside the radius is refused with the distance", () => {
  const r = checkGeofence(office, north(900));
  assert.equal(r.ok, false);
  assert.equal(r.ok === false && r.reason, "OUTSIDE_OFFICE");
  assert.equal(r.distanceM, 900);
  if (!r.ok) assert.match(geofenceMessage(r, office, "in"), /900 m from Gulberg.*within 150 m/);
});

test("GPS accuracy gives up to 100 m of slack", () => {
  assert.equal(checkGeofence(office, north(200, 60)).ok, true); // 200 - 60 <= 150
  assert.equal(checkGeofence(office, north(260, 300)).ok, false); // slack capped at 100
});

test("a very vague reading is refused", () => {
  const r = checkGeofence(office, north(10, 2000));
  assert.equal(r.ok === false && r.reason, "LOCATION_INACCURATE");
});

test("a required office without a position asks for the location", () => {
  const r = checkGeofence(office, null);
  assert.equal(r.ok === false && r.reason, "LOCATION_REQUIRED");
});

test("no geofence, no coordinates or no branch: anything goes", () => {
  assert.equal(checkGeofence({ ...office, geofence: false }, north(50_000)).ok, true);
  assert.equal(checkGeofence({ ...office, latitude: null, longitude: null }, null).ok, true);
  assert.equal(checkGeofence(null, null).ok, true);
});

test("clockBody accepts an empty body or a position", () => {
  assert.equal(clockBody.parse(null), null);
  assert.equal(clockBody.parse({}), null);
  assert.equal(clockBody.parse({ position: null }), null);
  assert.deepEqual(clockBody.parse({ position: { latitude: 1, longitude: 2, accuracy: 5 } }), { latitude: 1, longitude: 2, accuracy: 5 });
  assert.throws(() => clockBody.parse({ position: { latitude: 200, longitude: 2 } }));
});

test("formatDistance", () => {
  assert.equal(formatDistance(80), "80 m");
  assert.equal(formatDistance(2400), "2.4 km");
  assert.equal(formatDistance(25_000), "25 km");
});
