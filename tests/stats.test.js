import test from "node:test";
import assert from "node:assert/strict";
import { drawingEvent, track } from "../assets/js/stats.js";

test("track passes the event on", () => {
  const calls = [];
  track("cv-download", { a: 1 }, { track: (...args) => calls.push(args) });
  assert.deepEqual(calls, [["cv-download", { a: 1 }]]);
});

test("track never throws when Umami is missing, broken or rejects", async () => {
  track("x");
  track("x", {}, { track() { throw new Error("broken"); } });
  track("x", {}, { track: () => Promise.reject(new Error("offline")) });
  await new Promise((resolve) => setImmediate(resolve)); // an unhandled rejection would fail the test
});

test("a drawing event holds the answer only, never the points", () => {
  assert.deepEqual(drawingEvent({ ok: true, name: "S", score: 0.9, points: [1] }), { result: "recognised", gesture: "S" });
  assert.deepEqual(drawingEvent({ ok: false, reason: "no-match", best: "S", score: 0.5 }), { result: "not recognised" });
  assert.equal(drawingEvent({ ok: false, reason: "too-short" }), null);
});
