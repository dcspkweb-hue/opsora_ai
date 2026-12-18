import "./ora-env";
import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanText, safeText } from "../src/lib/sanitize";
import { looksLikeImage } from "../src/modules/profile/service";
import { getClientIp } from "../src/server/auth/auth-rate-limit";
import { assertBodySize, assertSameOrigin } from "../src/server/http";

const req = (headers: Record<string, string>, method = "POST") => new Request("https://app.example.com/api/v1/x", { method, headers });

test("text cleaning removes control and bidi-override characters", () => {
  assert.equal(cleanText("  hi\u202Eevil\u0000 "), "hievil");
  assert.equal(cleanText("line1\r\nline2"), "line1\nline2");
  assert.equal(safeText(1, 5).safeParse("\u202E\u202E").success, false);
  assert.equal(safeText(1, 5).parse(" ok "), "ok");
});

test("avatar uploads must really be images", () => {
  assert.ok(looksLikeImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])));
  assert.ok(looksLikeImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])));
  assert.ok(looksLikeImage(new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")])));
  assert.equal(looksLikeImage(new Uint8Array(Buffer.from("<svg onload=alert(1)>"))), false);
  assert.equal(looksLikeImage(new Uint8Array(Buffer.from("<html><script>"))), false);
});

test("rate-limit IP can't be forged with a left-most X-Forwarded-For", () => {
  assert.equal(getClientIp(req({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" })), "203.0.113.7");
  assert.equal(getClientIp(req({ "x-vercel-forwarded-for": "198.51.100.2", "x-forwarded-for": "1.1.1.1" })), "198.51.100.2");
  assert.equal(getClientIp(req({ "x-real-ip": "not an ip; drop table" })), "unknown");
});

test("cross-site browser writes are refused, even when claiming to be the mobile app", () => {
  assert.throws(() => assertSameOrigin(req({ origin: "https://evil.example" })));
  assert.throws(() => assertSameOrigin(req({ "x-client-type": "mobile", cookie: "opsora_session=abc" })));
  assert.doesNotThrow(() => assertSameOrigin(req({ origin: "https://app.example.com" })));
  assert.doesNotThrow(() => assertSameOrigin(req({ "x-client-type": "mobile" })));
  assert.doesNotThrow(() => assertSameOrigin(req({ authorization: "Bearer t" })));
  assert.doesNotThrow(() => assertSameOrigin(req({ origin: "https://evil.example" }, "GET")));
});

test("oversized JSON bodies are refused before reading", () => {
  assert.throws(() => assertBodySize(req({ "content-type": "application/json", "content-length": String(10 * 1024 * 1024) })));
  assert.doesNotThrow(() => assertBodySize(req({ "content-type": "application/json", "content-length": "500" })));
});
