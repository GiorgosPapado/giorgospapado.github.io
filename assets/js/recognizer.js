// A small template matcher for the ten VRGestures gestures (C, e, S, L, D, V,
// M, O, > and the infinity sign), in the spirit of the $1 unistroke recogniser:
// resample the stroke, move it to the origin, scale it to a unit box, then
// compare it with every template point by point.
// Pure functions only (no DOM), so it can be tested with `node --test`.
//
// Differences from plain $1, added to avoid confident wrong answers:
// - the score combines where the points are with which way the stroke is
//   heading at each point, so "V" and "N" or "L" and "U" do not blur together;
// - a gesture can have several templates (people draw "e" and "D" in different
//   ways), plus rotation variants, either drawing direction, and, for the closed
//   shapes O and infinity, any start point;
// - look-alikes that are NOT gestures (U, N, Z, <, lines, squares, triangles) have hidden
//   "reject" templates. If one of them wins, the answer is "no match", and it is
//   never shown to the user;
// - the best gesture must score high enough and beat the runner-up by a margin,
//   otherwise the answer is "not sure" rather than a guess.
// Rotation is NOT free: only small tilts are tolerated.

export const RESAMPLE_POINTS = 64;
export const MIN_POINTS = 5;
export const MIN_SIZE = 24; // px, longest side of the stroke's bounding box
export const MIN_SCORE = 0.74; // below this the answer is "no match"
export const MIN_MARGIN = 0.01; // best score minus the runner-up's score
const DIRECTION_WEIGHT = 0.5; // share of the score that comes from heading, not position
const TANGENT_SPAN = 2; // points on each side used to estimate the heading
const TILTS = [-12, 0, 12]; // degrees
const START_STEP = 4; // closed shapes: a variant for every 4th start point
const SQUASH_LIMIT = 0.25; // flatter strokes are scaled uniformly, not to a square box

const HALF_DIAGONAL = Math.SQRT1_2;

const polyline = (...pts) => pts.map(([x, y]) => ({ x, y }));

// Arc of an ellipse in a 0..1 box. Angles in degrees, screen coordinates:
// increasing angles turn clockwise, so a negative sweep runs counter-clockwise.
const arc = (from, to, count = 32, rx = 0.5, ry = 0.5, cx = 0.5, cy = 0.5) =>
  Array.from({ length: count + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / count) * Math.PI) / 180;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });

// Catmull-Rom spline through the points, for the curved letters.
function smooth(points, steps = 8) {
  const out = [];
  const last = points.length - 1;
  for (let i = 0; i < last; i += 1) {
    const [a, b, c, d] = [points[Math.max(i - 1, 0)], points[i], points[i + 1], points[Math.min(i + 2, last)]];
    for (let j = 0; j < steps; j += 1) {
      const t = j / steps;
      const at = (k) =>
        0.5 *
        (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push({ x: at("x"), y: at("y") });
    }
  }
  out.push({ ...points[last] });
  return out;
}

const infinity = Array.from({ length: 65 }, (_, i) => {
  const t = (i / 64) * 2 * Math.PI;
  return { x: 0.5 - 0.5 * Math.sin(t), y: 0.5 + 0.5 * Math.sin(2 * t) };
});

/**
 * The ten gestures, in the order of the paper's figure. `shapes` are templates
 * in a 0..1 box; the FIRST one is the canonical shape, drawn in the paper's
 * direction, and is the one used for examples. The others are other ways people
 * draw the same gesture. `aspect` is width / height of the canonical shape as
 * shown to the user; matching ignores it. `label` is what is displayed,
 * `spoken` what a screen reader should say.
 */
export const GESTURES = {
  C: { label: "C", spoken: "letter C", aspect: 0.85, shapes: [arc(-50, -310), arc(-30, -290)] },
  e: {
    label: "e",
    spoken: "letter e",
    aspect: 0.9,
    shapes: [
      [...polyline([0.02, 0.5]), ...arc(0, -310)],
      smooth(polyline([0.12, 0.5], [0.5, 0.62], [0.95, 0.4], [0.75, 0.06], [0.4, 0.02], [0.05, 0.4], [0.15, 0.85], [0.55, 1], [1, 0.93])),
      smooth(polyline([0, 0.55], [0.5, 0.5], [0.9, 0.3], [0.75, 0.04], [0.45, 0.02], [0.12, 0.3], [0.05, 0.7], [0.3, 0.97], [0.7, 1], [1, 0.9])),
      smooth(polyline([0.3, 0.5], [0.65, 0.52], [0.95, 0.3], [0.7, 0.03], [0.35, 0.03], [0.05, 0.35], [0.08, 0.75], [0.4, 1], [0.9, 1])),
    ],
  },
  S: {
    label: "S",
    spoken: "letter S",
    aspect: 0.7,
    shapes: [smooth(polyline([0.95, 0.12], [0.7, 0], [0.35, 0], [0.05, 0.2], [0.2, 0.4], [0.5, 0.5], [0.85, 0.62], [1, 0.8], [0.7, 1], [0.3, 1], [0, 0.9]))],
  },
  L: { label: "L", spoken: "letter L", aspect: 0.7, shapes: [polyline([0, 0], [0, 1], [0.65, 1])] },
  D: {
    label: "D",
    spoken: "letter D",
    aspect: 0.8,
    shapes: [
      [...polyline([0, 1], [0, 0]), ...smooth(polyline([0.35, 0], [0.8, 0.15], [1, 0.5], [0.8, 0.85], [0.35, 1], [0, 1]))],
      [...polyline([0, 1], [0, 0]), ...smooth(polyline([0.45, 0.02], [0.9, 0.2], [1, 0.5], [0.8, 0.8], [0.3, 0.95]))],
      [...polyline([0, 1], [0.02, 0.15]), ...smooth(polyline([0.12, 0.02], [0.5, 0], [0.92, 0.2], [1, 0.5], [0.8, 0.78], [0.25, 0.9]))],
      [...polyline([0, 1], [0, 0]), ...smooth(polyline([0.5, 0.03], [0.95, 0.2], [0.95, 0.5], [0.5, 0.7], [0.05, 0.78]))],
    ],
  },
  V: { label: "V", spoken: "letter V", aspect: 0.8, shapes: [polyline([0, 0], [0.5, 1], [1, 0])] },
  M: { label: "M", spoken: "letter M", aspect: 0.9, shapes: [polyline([0, 1], [0.12, 0], [0.5, 0.65], [0.88, 0], [1, 1])] },
  O: { label: "O", spoken: "letter O", aspect: 0.75, shapes: [arc(180, 540)], closed: true },
  ">": { label: ">", spoken: "greater than", aspect: 0.6, shapes: [polyline([0, 0], [1, 0.5], [0, 1])] },
  INFINITY: { label: "∞", spoken: "infinity", aspect: 2, shapes: [infinity], closed: true },
};

export const NAMES = Object.keys(GESTURES);

// Look-alikes that must NOT be reported. Never shown to the user.
// Closed look-alikes, matched from any start point like O.
const CLOSED_REJECTS = new Set(["square", "triangle"]);
const REJECTS = {
  U: [smooth(polyline([0, 0], [0.02, 0.5], [0.15, 0.88], [0.5, 1], [0.85, 0.88], [0.98, 0.5], [1, 0]))],
  N: [polyline([0, 1], [0, 0], [1, 1], [1, 0])],
  Z: [polyline([0, 0], [1, 0], [0, 1], [1, 1])],
  "<": [polyline([1, 0], [0, 0.5], [1, 1])],
  vertical: [polyline([0.5, 0], [0.5, 1])],
  horizontal: [polyline([0, 0.5], [1, 0.5])],
  square: [polyline([0, 0], [1, 0], [1, 1], [0, 1], [0, 0])],
  triangle: [polyline([0.5, 0], [1, 1], [0, 1], [0.5, 0])],
};

/** Display and spoken names for a gesture name returned by `recognize`. */
export function describe(name) {
  const { label, spoken } = GESTURES[name];
  return { label, spoken };
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function pathLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) total += dist(points[i - 1], points[i]);
  return total;
}

export function resample(points, n = RESAMPLE_POINTS) {
  const step = pathLength(points) / (n - 1);
  const src = points.map((p) => ({ ...p }));
  const out = [{ ...src[0] }];
  let acc = 0;
  for (let i = 1; i < src.length; i += 1) {
    const d = dist(src[i - 1], src[i]);
    if (d > 0 && acc + d >= step) {
      const t = (step - acc) / d;
      const q = {
        x: src[i - 1].x + t * (src[i].x - src[i - 1].x),
        y: src[i - 1].y + t * (src[i].y - src[i - 1].y),
      };
      out.push(q);
      src.splice(i, 0, q); // q becomes the start of the next segment
      acc = 0;
    } else {
      acc += d;
    }
  }
  while (out.length < n) out.push({ ...src[src.length - 1] });
  return out.slice(0, n);
}

function extent(points) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { minX, minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
}

export function boundingSize(points) {
  const { w, h } = extent(points);
  return Math.max(w, h);
}

// Centre on the bounding box and fit it into a unit box. Moderately flat shapes
// are stretched to a square so they match; very flat ones (a line) are not.
function normalize(points) {
  const { minX, minY, w, h } = extent(points);
  const size = Math.max(w, h) || 1;
  const flat = Math.min(w, h) / size < SQUASH_LIMIT;
  const sx = flat ? size : w || 1;
  const sy = flat ? size : h || 1;
  const cx = minX + w / 2;
  const cy = minY + h / 2;
  return points.map((p) => ({ x: (p.x - cx) / sx, y: (p.y - cy) / sy }));
}

// Normalised points plus the unit heading at each point.
function prepare(points) {
  const pts = normalize(resample(points));
  const last = pts.length - 1;
  const headings = pts.map((_, i) => {
    const a = pts[Math.max(i - TANGENT_SPAN, 0)];
    const b = pts[Math.min(i + TANGENT_SPAN, last)];
    const d = dist(a, b) || 1;
    return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
  });
  return { pts, headings };
}

const rotate = (points, degrees) => {
  const a = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  return points.map((p) => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos }));
};

// Every way a template may be drawn: tilted, either direction and, for closed
// shapes, from several start points.
function variants(shapes, closed) {
  const list = [];
  for (const shape of shapes) {
    const base = resample(shape);
    for (const tilt of TILTS) {
      const starts = closed ? Array.from({ length: RESAMPLE_POINTS / START_STEP }, (_, i) => i * START_STEP) : [0];
      for (const start of starts) {
        // a ring repeats its first point at the end: drop it, then wrap round
        const ring = closed ? [...base.slice(start, -1), ...base.slice(0, start + 1)] : base;
        const tilted = rotate(ring, tilt);
        list.push(prepare(tilted), prepare([...tilted].reverse()));
      }
    }
  }
  return list;
}

let compiled = null; // built on first use, not at import time
const compiledTemplates = () => {
  compiled ??= [
    ...Object.entries(GESTURES).map(([name, g]) => ({ name, reject: false, variants: variants(g.shapes, g.closed) })),
    ...Object.entries(REJECTS).map(([name, shapes]) => ({ name, reject: true, variants: variants(shapes, CLOSED_REJECTS.has(name)) })),
  ];
  return compiled;
};

// 1 is a perfect match: close in place and heading the same way.
function similarity(candidate, template) {
  const n = candidate.pts.length;
  let distance = 0;
  let heading = 0;
  for (let i = 0; i < n; i += 1) {
    distance += dist(candidate.pts[i], template.pts[i]);
    heading += candidate.headings[i].x * template.headings[i].x + candidate.headings[i].y * template.headings[i].y;
  }
  const place = 1 - distance / n / HALF_DIAGONAL;
  return (1 - DIRECTION_WEIGHT) * place + DIRECTION_WEIGHT * Math.max(0, heading / n);
}

const finite = (stroke) => stroke.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));

/**
 * Best score per template name, highest first, reject templates included
 * (`reject: true`). Expects a stroke with at least 2 distinct points.
 */
export function rank(stroke) {
  const candidate = prepare(stroke);
  return compiledTemplates()
    .map(({ name, reject, variants: vs }) => ({
      name,
      reject,
      score: vs.reduce((best, v) => Math.max(best, similarity(candidate, v)), -Infinity),
    }))
    .sort((a, b) => b.score - a.score);
}

/**
 * @param {{x:number,y:number}[]} stroke
 * @returns {{ok:boolean, reason?:string, name?:string, score:number, best?:string}}
 *   reason is "empty" | "invalid" | "too-short" | "no-match" when ok is false.
 *   `name` and `best` are always one of NAMES, never a reject template.
 */
export function recognize(stroke) {
  if (!Array.isArray(stroke) || stroke.length === 0) return { ok: false, reason: "empty", score: 0 };
  if (!finite(stroke)) return { ok: false, reason: "invalid", score: 0 };
  if (stroke.length < MIN_POINTS || boundingSize(stroke) < MIN_SIZE) {
    return { ok: false, reason: "too-short", score: 0 };
  }
  const ranked = rank(stroke);
  const [top, next] = ranked;
  const closest = ranked.find((r) => !r.reject);
  if (top.reject || top.score < MIN_SCORE || top.score - next.score < MIN_MARGIN) {
    return { ok: false, reason: "no-match", score: closest.score, best: closest.name };
  }
  return { ok: true, name: top.name, score: top.score };
}

/** The largest box with the gesture's natural proportions that fits in maxW x maxH. */
export function exampleBox(name, maxW, maxH) {
  const { aspect } = GESTURES[name];
  const w = Math.min(maxW, maxH * aspect);
  return { w, h: w / aspect };
}

/**
 * A clean example stroke: the canonical shape, in the paper's drawing direction,
 * with its natural proportions. `size` is the longest side, `offset` the top-left
 * corner of the stroke's box.
 */
export function exampleStroke(name, size = 200, offset = { x: 0, y: 0 }) {
  const { aspect, shapes } = GESTURES[name];
  const { minX, minY, w, h } = extent(shapes[0]);
  const [width, height] = aspect >= 1 ? [size, size / aspect] : [size * aspect, size];
  return shapes[0].map((p) => ({
    x: offset.x + ((p.x - minX) / w) * width,
    y: offset.y + ((p.y - minY) / h) * height,
  }));
}
