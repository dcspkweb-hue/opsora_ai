import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPhone, maskPhone, minorHandover, needsYou, parseReply, redact, REPLIED, samePhone, saysStop, sendsAlone, triggerWord, withinHours } from "../src/modules/integrations/whatsapp/rules";

const at = (iso: string) => new Date(iso);

test("phone numbers are cleaned, masked and matched across formats", () => {
  assert.equal(cleanPhone("+92 300-123 4567"), "+923001234567");
  assert.equal(cleanPhone("12345"), null);
  assert.equal(maskPhone("+923001234567"), "•••• 4567");
  assert.ok(samePhone("0300 1234567", "+92 300 1234567"));
  assert.ok(!samePhone("0300 1234567", "+92 301 1234567"));
  assert.ok(!samePhone("", "+92 300 1234567"));
});

test("business hours follow the company time zone, also past midnight", () => {
  // 10:00 in Karachi (UTC+5) is 05:00 UTC.
  assert.ok(withinHours("Asia/Karachi", "09:00", "18:00", at("2026-12-28T05:00:00Z")));
  assert.ok(!withinHours("Asia/Karachi", "09:00", "18:00", at("2026-12-28T14:00:00Z"))); // 19:00
  assert.ok(withinHours("Asia/Karachi", "22:00", "06:00", at("2026-12-28T20:00:00Z"))); // 01:00
  assert.ok(withinHours("Asia/Karachi", "bad", "18:00", at("2026-12-28T14:00:00Z")));
});

test("the AI sends by itself only in AUTO, and after hours when asked", () => {
  const hours = { hoursFrom: "09:00", hoursTo: "18:00" };
  const day = at("2026-12-28T05:00:00Z");
  const night = at("2026-12-28T16:00:00Z");
  assert.ok(sendsAlone("AUTO", { answerWhen: "ALWAYS", ...hours }, "Asia/Karachi", day));
  assert.ok(!sendsAlone("DRAFT", { answerWhen: "ALWAYS", ...hours }, "Asia/Karachi", day));
  assert.ok(!sendsAlone("AUTO", { answerWhen: "AFTER_HOURS", ...hours }, "Asia/Karachi", day));
  assert.ok(sendsAlone("AUTO", { answerWhen: "AFTER_HOURS", ...hours }, "Asia/Karachi", night));
});

test("names, numbers and emails never reach the model", () => {
  const out = redact("Hi I am Ali Khan, call 0300 1234567 or ali@x.com on 2027-01-14", ["Ali Khan"]);
  assert.ok(!/Ali|Khan|1234567|ali@x\.com/.test(out), out);
  assert.ok(out.includes("2027-01-14"));
});

test("hand-over words match whole words only", () => {
  assert.equal(triggerWord("I want a REFUND now!", "complaint, refund"), "refund");
  assert.equal(triggerWord("refundable deposit?", "refund"), undefined);
  assert.equal(triggerWord("anything", " , "), undefined);
});

test("model answers are read as JSON, or as plain text when the model ignores the format", () => {
  assert.deepEqual(parseReply('{"reply":"Salam! Hum 10 baje khulte hain.","handover":null}'), { reply: "Salam! Hum 10 baje khulte hain.", handover: null });
  assert.deepEqual(parseReply('```json\n{"reply":"Sure","handover":"price negotiation"}\n```'), { reply: "Sure", handover: "price negotiation" });
  assert.deepEqual(parseReply("<think>hmm</think>Just text"), { reply: "Just text", handover: null });
  assert.equal(parseReply('{"reply":"","handover":"none"}').handover, null);
});

test("stop requests in English, Roman Urdu, Urdu and Bangla stop follow-ups", () => {
  for (const t of ["Please stop messaging me", "unsubscribe", "bhai message mat bhejo", "میسج نہ کریں", "আর মেসেজ দেবেন না"]) assert.ok(saysStop(t), t);
  for (const t of ["Can you stop by tomorrow?", "ok thanks", "kab khulta hai?"]) assert.ok(!saysStop(t), t);
});

test("the replied marker is never shown as a reason", () => {
  assert.equal(needsYou(REPLIED), null);
  assert.equal(needsYou("refund"), "refund");
  assert.equal(needsYou(null), null);
});

test("minorHandover keeps plain questions with the AI and serious ones with a person", () => {
  for (const r of ["info request", "general inquiry", "greeting", "needs help", "unclear request", "asked a question"]) assert.equal(minorHandover(r), true, r);
  for (const r of ["refund request", "complaint about service", "asked for a person", "salary question", "urgent help", "legal question", "payment issue"]) assert.equal(minorHandover(r), false, r);
});
