// Pins the template matcher in assets/js/recognizer.js for the ten VRGestures
// gestures (C, e, S, L, D, V, M, O, >, infinity): each is recognised when clean,
// scaled, shifted, reversed, rotated by 10 degrees, squashed, noisy and wobbly;
// O and infinity from any start point; look-alikes (U, N, Z, <, lines, scribbles)
// are never named as a gesture; empty, tiny and NaN strokes are reported.
// Pure, needs only Node. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { GESTURES, NAMES, describe, exampleBox, exampleStroke, pathLength, recognize, resample } from "../assets/js/recognizer.js";
import { REJECTS, dense, drawn, rng, template } from "./strokes.js";

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const at = { x: 50, y: 80 };
const make = (name, options) => drawn(template(name), { size: 220, at, ...options });

// Count right names and wrong names over many seeds ("not sure" is neither).
function tally(name, options) {
  let right = 0;
  let wrong = 0;
  for (const seed of SEEDS) {
    const r = recognize(make(name, { seed, ...options(seed) }));
    if (r.ok && r.name === name) right += 1;
    else if (r.ok) wrong += 1;
  }
  return { right: right / SEEDS.length, wrong };
}

test("the ten gestures of the paper, in order", () => {
  assert.deepEqual(NAMES, ["C", "e", "S", "L", "D", "V", "M", "O", ">", "INFINITY"]);
});

test("display and spoken names", () => {
  assert.deepEqual(describe("INFINITY"), { label: "∞", spoken: "infinity" });
  assert.equal(describe(">").spoken, "greater than");
  assert.equal(describe("C").label, "C");
  for (const name of NAMES) assert.ok(describe(name).spoken.length > 0, name);
});

for (const name of NAMES) {
  test(`${name}: clean canonical shape`, () => {
    const r = recognize(drawn(template(name)));
    assert.equal(r.name, name);
    assert.ok(r.score > 0.9, `score ${r.score}`);
  });

  test(`${name}: scaled and shifted`, () => {
    for (const [size, shift] of [[40, { x: 500, y: 20 }], [90, { x: -300, y: 700 }], [600, { x: 12, y: 12 }]]) {
      const r = recognize(drawn(template(name), { size, at: shift }));
      assert.equal(r.name, name, `size ${size}`);
    }
  });

  test(`${name}: slightly noisy`, () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const r = recognize(make(name, { jitter: 0.02, seed }));
      assert.equal(r.name, name, `seed ${seed} gave ${r.name} (${r.score})`);
    }
  });

  test(`${name}: drawn in the opposite direction`, () => {
    assert.equal(recognize(drawn(template(name)).reverse()).name, name);
  });

  for (const wobble of [0.03, 0.05]) {
    test(`${name}: smooth hand wobble of ${wobble * 100}%`, () => {
      const { right, wrong } = tally(name, () => ({ wobble }));
      assert.equal(wrong, 0, `${name} was called another gesture`);
      assert.ok(right >= (wobble > 0.03 ? 0.7 : 0.85), `only ${right * 100}% recognised`);
    });
  }

  for (const rotate of [-10, 10]) {
    test(`${name}: rotated by ${rotate} degrees`, () => {
      const { right, wrong } = tally(name, () => ({ rotate, wobble: 0.02 }));
      assert.equal(wrong, 0);
      assert.ok(right >= 0.9, `only ${right * 100}% recognised`);
    });
  }

  for (const aspect of [0.8, 1.25]) {
    test(`${name}: aspect changed by ${aspect}`, () => {
      const { right, wrong } = tally(name, () => ({ aspect, wobble: 0.02 }));
      assert.equal(wrong, 0);
      assert.ok(right >= 0.9, `only ${right * 100}% recognised`);
    });
  }
}

for (const name of ["O", "INFINITY"]) {
  test(`${name}: any start point and direction`, () => {
    const ring = drawn(template(name)).slice(0, -1);
    for (let start = 0; start < ring.length; start += 7) {
      const shifted = [...ring.slice(start), ...ring.slice(0, start)];
      shifted.push({ ...shifted[0] });
      assert.equal(recognize(shifted).name, name, `start ${start}`);
      assert.equal(recognize([...shifted].reverse()).name, name, `start ${start}, reversed`);
    }
  });
}

for (const [shape, points] of Object.entries(REJECTS)) {
  test(`look-alike ${shape} is never named as a gesture`, () => {
    const r = recognize(drawn(points, { size: 220, at }));
    assert.equal(r.ok, false, `called ${r.name} (${r.score})`);
    assert.equal(r.reason, "no-match");
    assert.ok(NAMES.includes(r.best), `closest was ${r.best}, which is not a gesture`);
  });

  test(`look-alike ${shape}: a shaky version is not named as a gesture either`, () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const r = recognize(drawn(points, { size: 220, at, wobble: 0.02, seed }));
      assert.ok(!r.ok, `seed ${seed} gave ${r.name} (${r.score})`);
      if (r.best) assert.ok(NAMES.includes(r.best), `closest was ${r.best}`);
    }
  });
}

test("the replay tiles' own strokes are recognised", () => {
  for (const name of NAMES) assert.equal(recognize(resample(exampleStroke(name, 200), 90)).name, name);
});

test("a straight line, in any direction, is not named as a gesture", () => {
  for (const [a, b] of [[{ x: 0, y: 0 }, { x: 300, y: 10 }], [{ x: 0, y: 0 }, { x: 10, y: 300 }], [{ x: 0, y: 0 }, { x: 200, y: 200 }]]) {
    assert.equal(recognize(dense([a, b])).ok, false);
  }
});

test("random scribbles are rarely accepted, and never as a non-gesture", () => {
  let accepted = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    const rand = rng(seed);
    const scribble = Array.from({ length: 80 }, () => ({ x: rand() * 300, y: rand() * 300 }));
    const r = recognize(scribble);
    accepted += r.ok;
    assert.ok(NAMES.includes(r.name ?? r.best), `named ${r.name ?? r.best}`);
  }
  assert.ok(accepted <= 5, `${accepted} of 100 scribbles accepted`);
});

test("L, V and > are told apart, and so are V and N", () => {
  assert.equal(recognize(drawn(template("V"))).name, "V");
  assert.equal(recognize(drawn(template("L"))).name, "L");
  assert.equal(recognize(drawn(template(">"))).name, ">");
  assert.equal(recognize(drawn(REJECTS.N)).ok, false);
});

test("canonical shapes follow the paper's drawing directions", () => {
  const first = (name) => template(name)[0];
  const last = (name) => template(name).at(-1);
  assert.ok(first("L").y < last("L").y && first("L").x < last("L").x + 1e-9, "L goes down, then right");
  assert.ok(first("V").y < 0.01 && first("V").x < 0.5, "V starts top left");
  assert.ok(first(">").x < 0.01 && last(">").x < 0.01, "> starts and ends on the left");
  assert.ok(first("M").y > 0.99, "M starts at the bottom");
  assert.ok(first("C").x > 0.5 && first("C").y < 0.5, "C starts top right");
  assert.ok(first("e").x < 0.1 && Math.abs(first("e").y - 0.5) < 0.1 * 1.5, "e starts with the middle bar");
  assert.ok(Math.abs(first("O").x) < 0.01, "O starts at its left side");
});

test("examples keep natural proportions", () => {
  const sides = (name) => {
    const pts = exampleStroke(name, 100);
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  };
  const inf = sides("INFINITY");
  assert.ok(Math.abs(inf.w / inf.h - 2) < 0.05, `infinity is ${inf.w} x ${inf.h}`);
  for (const name of ["L", "D", "V", "O"]) {
    const { w, h } = sides(name);
    assert.ok(w / h > 0.5 && w / h < 0.9, `${name} is ${w} x ${h}`);
  }
  for (const name of NAMES) {
    const { w, h } = sides(name);
    assert.ok(Math.abs(Math.max(w, h) - 100) < 1e-6, `${name} longest side`);
    assert.ok(Math.abs(w / h - GESTURES[name].aspect) < 1e-6, `${name} aspect`);
  }
});

test("exampleBox fits the largest natural box into the given space", () => {
  const wide = exampleBox("INFINITY", 300, 300);
  assert.deepEqual([wide.w, wide.h], [300, 150]);
  const tall = exampleBox("L", 300, 100);
  assert.ok(Math.abs(tall.h - 100) < 1e-9 && Math.abs(tall.w - 70) < 1e-9);
});

test("empty stroke is reported, not thrown", () => {
  assert.deepEqual(recognize([]), { ok: false, reason: "empty", score: 0 });
  assert.equal(recognize(undefined).reason, "empty");
});

test("one-point and tiny strokes are too short", () => {
  assert.equal(recognize([{ x: 5, y: 5 }]).reason, "too-short");
  const tap = Array.from({ length: 10 }, (_, i) => ({ x: 100 + i * 0.5, y: 100 }));
  assert.equal(recognize(tap).reason, "too-short");
});

test("NaN, Infinity and malformed points are rejected without throwing", () => {
  const good = drawn(template("O"));
  for (const bad of [{ x: NaN, y: 1 }, { x: 1, y: Infinity }, { x: "a", y: 1 }, null, {}]) {
    const stroke = [...good.slice(0, 20), bad, ...good.slice(20)];
    const r = recognize(stroke);
    assert.equal(r.ok, false);
    assert.equal(r.reason, "invalid");
  }
});

test("a stationary stroke does not produce NaN", () => {
  const still = Array.from({ length: 20 }, () => ({ x: 10, y: 10 }));
  const r = recognize(still);
  assert.equal(r.ok, false);
  assert.ok(Number.isFinite(r.score));
});

test("resample returns the requested number of points on the same path", () => {
  const pts = drawn(template("O")); // smooth: a resample cuts sharp corners, so a polyline would drift
  const r = resample(pts, 64);
  assert.equal(r.length, 64);
  assert.ok(Math.abs(pathLength(r) - pathLength(pts)) / pathLength(pts) < 0.02);
});
