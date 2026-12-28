import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPhone, dayOf, maskPhone, minorHandover, parseStep, needsYou, parseReply, redact, REPLIED, samePhone, saysStop, sendsAlone, triggerWord, withinHours } from "../src/modules/integrations/whatsapp/rules";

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

test("parseStep reads a tool call and nothing else", () => {
  assert.deepEqual(parseStep('{"tool": "create_ticket", "args": {"title": "Late order"}}'), { tool: "create_ticket", args: { title: "Late order" } });
  assert.deepEqual(parseStep('Sure. {"tool":"TICKET_STATUS"}'), { tool: "ticket_status", args: {} });
  assert.equal(parseStep('{"reply": "Hi", "handover": null}'), null);
  assert.equal(parseStep('{"tool": "delete_everything", "args": {}}'), null);
  assert.equal(parseStep("Hello there"), null);
});

test("a tool call is never sent to the contact as a reply", () => {
  assert.deepEqual(parseReply('{"tool": "ticket_status", "args": {}}'), { reply: "", handover: null });
});

test("dayOf takes real calendar days only", () => {
  assert.equal(dayOf("2027-01-05")?.toISOString().slice(0, 10), "2027-01-05");
  assert.equal(dayOf("2027-02-30"), null);
  assert.equal(dayOf("5 Jan"), null);
  assert.equal(dayOf(undefined), null);
});

test("a tool call wrapped in the reply is read as a tool call and never sent", () => {
  const raw = JSON.stringify({ reply: JSON.stringify({ tool: "create_ticket", args: { title: "Internet down" } }), handover: null });
  assert.deepEqual(parseStep(raw), { tool: "create_ticket", args: { title: "Internet down" } });
  assert.equal(parseReply(raw).reply, "");
});

test("parseStep reads a call request", () => {
  assert.deepEqual(parseStep('{"tool": "call_contact", "args": {"minutes": 0, "purpose": "They asked to be called"}}'), { tool: "call_contact", args: { minutes: 0, purpose: "They asked to be called" } });
});
