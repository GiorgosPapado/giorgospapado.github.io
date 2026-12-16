// Pins the template matcher in assets/js/recognizer.js: every template is
// recognised when clean, scaled, shifted, reversed, rotated by 10 degrees,
// squashed and wobbly; look-alike shapes are never called circle or square;
// empty, tiny and NaN strokes are reported. Pure, needs only Node.
// Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { NAMES, TEMPLATES, countCorners, recognize, resample, pathLength } from "../assets/js/recognizer.js";
import { NEGATIVES, dense, drawn, rng } from "./strokes.js";

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const at = { x: 50, y: 80 };

// Count right names and wrong names over many seeds ("not sure" is neither).
function tally(name, options) {
  let right = 0;
  let wrong = 0;
  for (const seed of SEEDS) {
    const r = recognize(drawn(TEMPLATES[name].points, { size: 220, at, seed, ...options(seed) }));
    if (r.ok && r.name === name) right += 1;
    else if (r.ok) wrong += 1;
  }
  return { right: right / SEEDS.length, wrong };
}

for (const name of NAMES) {
  test(`${name}: clean template`, () => {
    const r = recognize(drawn(TEMPLATES[name].points));
    assert.equal(r.name, name);
    assert.ok(r.score > 0.95, `score ${r.score}`);
  });

  test(`${name}: scaled and shifted`, () => {
    for (const [size, shift] of [[40, { x: 500, y: 20 }], [90, { x: -300, y: 700 }], [600, { x: 12, y: 12 }]]) {
      const r = recognize(drawn(TEMPLATES[name].points, { size, at: shift }));
      assert.equal(r.name, name, `size ${size}`);
    }
  });

  test(`${name}: slightly noisy`, () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const r = recognize(drawn(TEMPLATES[name].points, { size: 220, at, jitter: 0.03, seed }));
      assert.equal(r.name, name, `seed ${seed} gave ${r.name} (${r.score})`);
    }
  });

  test(`${name}: drawn in the opposite direction`, () => {
    assert.equal(recognize(drawn(TEMPLATES[name].points).reverse()).name, name);
  });

  for (const wobble of [0.04, 0.05]) {
    test(`${name}: smooth hand wobble of ${wobble * 100}%`, () => {
      const { right, wrong } = tally(name, () => ({ wobble }));
      assert.equal(wrong, 0, `${name} was called another shape`);
      // at 5% the wobble peaks near 10% of the size: "not sure" is allowed, a wrong name is not
      assert.ok(right >= (wobble > 0.04 ? 0.75 : 0.85), `only ${right * 100}% recognised`);
    });
  }

  for (const rotate of [-10, 10]) {
    test(`${name}: rotated by ${rotate} degrees`, () => {
      const { right, wrong } = tally(name, () => ({ rotate, wobble: 0.02 }));
      assert.equal(wrong, 0);
      assert.ok(right >= 0.95, `only ${right * 100}% recognised`);
    });
  }

  test(`${name}: aspect 1:0.8`, () => {
    const { right, wrong } = tally(name, () => ({ aspect: 0.8, wobble: 0.02 }));
    assert.equal(wrong, 0);
    assert.ok(right >= 0.95, `only ${right * 100}% recognised`);
  });
}

test("closed shapes: start point does not matter", () => {
  for (const name of ["circle", "square", "triangle"]) {
    const ring = drawn(TEMPLATES[name].points).slice(0, -1);
    const shifted = [...ring.slice(37), ...ring.slice(0, 37)];
    assert.equal(recognize(shifted).name, name);
  }
});

for (const [shape, points] of Object.entries(NEGATIVES)) {
  test(`look-alike ${shape} is never called circle or square`, () => {
    for (const seed of SEEDS) {
      const r = recognize(drawn(points, { size: 220, at, wobble: 0.02, seed }));
      assert.ok(!(r.ok && (r.name === "circle" || r.name === "square")), `seed ${seed} gave ${r.name} (${r.score})`);
    }
  });
}

test("corner counts: circle none, triangle three, square four", () => {
  assert.equal(countCorners(drawn(TEMPLATES.circle.points)), 0);
  assert.equal(countCorners(drawn(TEMPLATES.triangle.points)), 3);
  assert.equal(countCorners(drawn(TEMPLATES.square.points)), 4);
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
  const good = drawn(TEMPLATES.circle.points);
  for (const bad of [{ x: NaN, y: 1 }, { x: 1, y: Infinity }, { x: "a", y: 1 }, null, {}]) {
    const stroke = [...good.slice(0, 20), bad, ...good.slice(20)];
    const r = recognize(stroke);
    assert.equal(r.ok, false);
    assert.equal(r.reason, "invalid");
  }
});

test("a stationary stroke does not produce NaN", () => {
  const still = Array.from({ length: 20 }, () => ({ x: 10, y: 10 }));
  assert.equal(recognize(still).ok, false);
});

test("a straight line is not named as a shape", () => {
  assert.equal(recognize(dense([{ x: 0, y: 0 }, { x: 300, y: 10 }])).ok, false);
});

test("scribble is rejected", () => {
  const rand = rng(7);
  const scribble = Array.from({ length: 80 }, () => ({ x: rand() * 300, y: rand() * 300 }));
  assert.equal(recognize(scribble).ok, false);
});

test("resample returns the requested number of points on the same path", () => {
  const pts = drawn(TEMPLATES.square.points);
  const r = resample(pts, 64);
  assert.equal(r.length, 64);
  assert.ok(Math.abs(pathLength(r) - pathLength(pts)) / pathLength(pts) < 0.02);
});
