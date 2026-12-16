/**
 * Landing-page lead form: validation and spam/injection guards (no database needed).
 * Run: npm run test:leads
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  cleanMultiline,
  cleanText,
  countLinks,
  FORM_MIN_FILL_MS,
  FORM_TOKEN_TTL_MS,
  INDUSTRIES,
  isLikelyBot,
  issueFormToken,
  leadInput,
  looksLikeSpam,
  verifyFormToken,
} from "../src/modules/leads/core";

const valid = {
  name: "Ayesha Khan",
  email: "Ayesha@Company.pk",
  phone: "0300 1234567",
  companyName: "Khan Retail",
  industry: "Retail",
  city: "Lahore",
  locations: "3",
  employees: 45,
  message: "We use ZKTeco K40 machines.",
  website: "",
};

describe("lead form validation", () => {
  test("a normal submission is accepted and normalised", () => {
    const lead = leadInput.parse(valid);
    assert.equal(lead.email, "ayesha@company.pk");
    assert.equal(lead.locations, 3); // form numbers arrive as strings
    assert.equal(lead.employees, 45);
    assert.equal(lead.industry, "Retail");
  });

  test("only name, email, company, locations and users are required", () => {
    const lead = leadInput.parse({ name: "Ali", email: "ali@x.pk", companyName: "AB", locations: 1, employees: 1 });
    assert.equal(lead.phone, undefined);
    assert.equal(lead.city, undefined);
    assert.equal(lead.message, undefined);
  });

  test("empty optional fields become undefined, not empty strings", () => {
    const lead = leadInput.parse({ ...valid, phone: "", city: "  ", message: "" });
    assert.equal(lead.phone, undefined);
    assert.equal(lead.city, undefined);
    assert.equal(lead.message, undefined);
  });

  test("bad values are refused", () => {
    const bad: Record<string, unknown>[] = [
      { email: "not-an-email" },
      { name: "A" },
      { companyName: "" },
      { locations: 0 },
      { locations: 1001 },
      { employees: 2.5 },
      { employees: -3 },
      { phone: "call me maybe" },
      { industry: "Crypto" },
      { message: "x".repeat(1001) },
    ];
    for (const patch of bad) {
      assert.equal(leadInput.safeParse({ ...valid, ...patch }).success, false, JSON.stringify(patch));
    }
  });

  test("unknown fields are refused (no mass assignment of status, source or ids)", () => {
    for (const extra of [{ status: "ONBOARDED" }, { source: "admin" }, { id: "lead_1" }, { companyId: "c1" }]) {
      assert.equal(leadInput.safeParse({ ...valid, ...extra }).success, false, JSON.stringify(extra));
    }
  });

  test("every industry option in the form is accepted by the server", () => {
    for (const industry of INDUSTRIES) assert.equal(leadInput.safeParse({ ...valid, industry }).success, true, industry);
  });
});

describe("injection and spam guards", () => {
  test("line breaks cannot reach email headers (subject uses the company name)", () => {
    const lead = leadInput.parse({ ...valid, companyName: "Acme\r\nTraders", name: "Eve\nSmith" });
    assert.equal(lead.companyName, "Acme Traders");
    assert.equal(lead.name, "Eve Smith");
    // A header-injection attempt also contains ":" and "@", which are not allowed in names.
    assert.equal(leadInput.safeParse({ ...valid, companyName: "Acme\r\nBcc: victim@example.com" }).success, false);
  });

  test("SQL and script payloads are refused by the character allowlists", () => {
    const payloads = [
      "Robert'); DROP TABLE \"Lead\";--",
      "1 OR 1=1",
      "admin'--",
      "<script>alert(1)</script>",
      "x' UNION SELECT password FROM \"User\"",
      "{{7*7}}",
    ];
    for (const payload of payloads) {
      for (const field of ["name", "companyName", "city"]) {
        assert.equal(leadInput.safeParse({ ...valid, [field]: payload }).success, false, `${field}: ${payload}`);
      }
    }
  });

  test("real names in any language still pass", () => {
    for (const name of ["Ayesha Khan", "Sean O'Brien", "Jean-Luc Picard", "عائشہ خان", "M. Ali"]) {
      assert.equal(leadInput.safeParse({ ...valid, name }).success, true, name);
    }
    for (const companyName of ["Khan & Sons (Pvt) Ltd.", "7-Eleven", "A/B Traders, Lahore"]) {
      assert.equal(leadInput.safeParse({ ...valid, companyName }).success, true, companyName);
    }
  });

  test("link-stuffed messages are treated as spam", () => {
    assert.equal(countLinks("see https://a.example and www.b.example"), 2);
    assert.equal(looksLikeSpam({ message: "visit https://a.example https://b.example https://c.example" }), true);
    assert.equal(looksLikeSpam({ message: "Our site is https://khan.pk" }), false);
    assert.equal(looksLikeSpam({}), false);
  });

  test("control characters are removed, message keeps its paragraphs", () => {
    assert.equal(cleanText("  a\u0000b\tc  "), "a b c");
    assert.equal(cleanMultiline("line 1\r\n\r\n\r\n\r\nline 2\u0007"), "line 1\n\nline 2");
  });

  test("the honeypot flags bots", () => {
    assert.equal(isLikelyBot({ website: "" }), false);
    assert.equal(isLikelyBot({}), false);
    assert.equal(isLikelyBot({ website: "http://spam.example" }), true);
  });
});

describe("signed form token (time trap)", () => {
  const secret = "x".repeat(32);
  const t0 = Date.parse("2026-12-16T10:00:00Z");

  test("a token used after a human-length pause is accepted", () => {
    assert.equal(verifyFormToken(issueFormToken(secret, t0), secret, t0 + 15_000), "ok");
  });

  test("submitting faster than a human can type is caught", () => {
    assert.equal(verifyFormToken(issueFormToken(secret, t0), secret, t0 + FORM_MIN_FILL_MS - 1), "too_fast");
  });

  test("old tokens expire", () => {
    assert.equal(verifyFormToken(issueFormToken(secret, t0), secret, t0 + FORM_TOKEN_TTL_MS + 1), "expired");
  });

  test("missing, malformed, forged or re-dated tokens are refused", () => {
    const token = issueFormToken(secret, t0);
    assert.equal(verifyFormToken(undefined, secret, t0), "missing");
    assert.equal(verifyFormToken("hello", secret, t0), "invalid");
    assert.equal(verifyFormToken(issueFormToken("y".repeat(32), t0), secret, t0 + 10_000), "invalid");
    const [, mac] = token.split(".");
    assert.equal(verifyFormToken(`${t0 - 60_000}.${mac}`, secret, t0 + 10_000), "invalid");
  });
});
