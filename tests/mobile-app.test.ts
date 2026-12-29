import { test } from "node:test";
import assert from "node:assert/strict";
import { featuresForClient, isMobileApp, resolveFeatureFlags } from "../src/config/features";

const chrome = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36";
const app = `${chrome} OpsoraApp/1.0.0 (android)`;

test("isMobileApp recognises only the Opsora app user agent", () => {
  assert.equal(isMobileApp(app), true);
  assert.equal(isMobileApp(chrome), false);
  assert.equal(isMobileApp(null), false);
  assert.equal(isMobileApp("OpsoraAppX"), false);
});

test("WhatsApp is web portal only", () => {
  const flags = resolveFeatureFlags({});
  assert.equal(featuresForClient(flags, chrome).whatsapp, true);
  assert.equal(featuresForClient(flags, app).whatsapp, false);
  assert.equal(featuresForClient(flags, app).shifts, true);
  assert.equal(flags.whatsapp, true, "the stored flags are not changed");
});
