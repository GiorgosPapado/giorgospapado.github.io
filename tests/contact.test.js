// Pins the pure parts of assets/js/contact.js: the Web3Forms payload and
// sendMessage with an injected fetch (success, API failure, non-JSON reply,
// network error, timeout, honeypot). Never makes a real network request.
// Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPayload, sendMessage } from "../assets/js/contact.js";

const form = { name: "  Ada  ", email: " sender-field ", message: " Hello " };
const reply = (body) => async () => ({ json: async () => body });

test("payload carries key, subject, sender and trimmed fields", () => {
  const p = buildPayload(form, "KEY");
  assert.deepEqual(p, {
    access_key: "KEY",
    subject: "Message from giorgospapado.github.io",
    from_name: "Ada",
    name: "Ada",
    email: "sender-field",
    message: "Hello",
    botcheck: false,
  });
});

test("a filled honeypot sends nothing", async () => {
  let calls = 0;
  const r = await sendMessage(buildPayload({ ...form, botcheck: true }, "KEY"), async () => { calls += 1; });
  assert.equal(calls, 0);
  assert.equal(r.ok, true);
});

test("success posts JSON to Web3Forms", async () => {
  let seen;
  const r = await sendMessage(buildPayload(form, "KEY"), async (url, init) => {
    seen = { url, init };
    return { json: async () => ({ success: true, message: "ok" }) };
  });
  assert.deepEqual(r, { ok: true });
  assert.equal(seen.url, "https://api.web3forms.com/submit");
  assert.equal(seen.init.method, "POST");
  assert.equal(seen.init.headers.Accept, "application/json");
  assert.equal(JSON.parse(seen.init.body).access_key, "KEY");
});

test("API-level failure is reported", async () => {
  const r = await sendMessage(buildPayload(form, "KEY"), reply({ success: false, message: "bad key" }));
  assert.deepEqual(r, { ok: false, reason: "rejected" });
});

test("a non-JSON response is reported", async () => {
  const fetchImpl = async () => ({ json: async () => JSON.parse("<html>") });
  const r = await sendMessage(buildPayload(form, "KEY"), fetchImpl);
  assert.deepEqual(r, { ok: false, reason: "response" });
});

test("a network error is reported", async () => {
  const r = await sendMessage(buildPayload(form, "KEY"), async () => { throw new TypeError("fetch failed"); });
  assert.deepEqual(r, { ok: false, reason: "network" });
});

test("a slow request times out and is aborted", async () => {
  const fetchImpl = (url, { signal }) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
  const r = await sendMessage(buildPayload(form, "KEY"), fetchImpl, 20);
  assert.deepEqual(r, { ok: false, reason: "timeout" });
});
