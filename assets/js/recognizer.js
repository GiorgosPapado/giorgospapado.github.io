// A small template matcher in the style of the $1 unistroke recogniser:
// resample the stroke, move it to the origin, scale it to a unit box, then
// pick the template with the smallest average point-to-point distance.
// Pure functions only (no DOM), so it can be tested with `node --test`.
//
// Differences from plain $1, added to avoid confident wrong answers:
// - templates are stored with start-point, direction and small rotation
//   variants (a hand never draws a perfectly upright square);
// - a corner count rules out shapes that cannot fit (a circle has none, a
//   diamond has four, so a diamond is never called a circle);
// - among the shapes that fit, the best must beat the next one by a margin,
//   otherwise the answer is "not sure" rather than a guess.
// Rotation is NOT free: a 45 degree diamond is not a square, and a tick stays a tick.

export const RESAMPLE_POINTS = 64;
export const MIN_POINTS = 5;
export const MIN_SIZE = 24; // px, longest side of the stroke's bounding box
export const MIN_SCORE = 0.86; // below this the answer is "no match"
export const MIN_MARGIN = 0.03; // best score minus the best score of another shape
const ROTATIONS = [-15, -8, 0, 8, 15]; // degrees
const CORNER_ANGLE = 55; // degrees of turning over CORNER_SPAN points
const CORNER_SPAN = 4;
const SQUASH_LIMIT = 0.35; // flatter strokes are scaled uniformly, not to a square box

const HALF_DIAGONAL = Math.SQRT1_2;

const polyline = (...pts) => pts.map(([x, y]) => ({ x, y }));

const circle = Array.from({ length: 33 }, (_, i) => {
  const a = (i / 32) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(a), y: Math.sin(a) };
});

// Closed shapes repeat their first point at the end. `corners` is the allowed
// corner count for a stroke to be accepted as that shape.
export const TEMPLATES = {
  circle: { closed: true, corners: [0, 1], points: circle },
  triangle: { closed: true, corners: [2, 4], points: polyline([0.5, 0], [1, 1], [0, 1], [0.5, 0]) },
  square: { closed: true, corners: [3, 5], points: polyline([0, 0], [1, 0], [1, 1], [0, 1], [0, 0]) },
  tick: { closed: false, points: polyline([0, 0.55], [0.3, 1], [1, 0]) },
  zigzag: { closed: false, points: polyline([0, 0], [0.25, 1], [0.5, 0], [0.75, 1], [1, 0]) },
};

export const NAMES = Object.keys(TEMPLATES);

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
// (aspect 0.8) are stretched to a square so they match; very flat ones are not.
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

const prepare = (points) => normalize(resample(points));

const rotate = (points, degrees) => {
  const a = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  return points.map((p) => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos }));
};

function variants(template) {
  const list = [];
  for (const degrees of ROTATIONS) {
    const base = prepare(rotate(resample(template.points), degrees));
    list.push(base, [...base].reverse());
    if (template.closed) {
      const ring = base.slice(0, -1); // drop the repeated end point
      for (let shift = 1; shift < 8; shift += 1) {
        const s = Math.round((shift / 8) * ring.length);
        const shifted = [...ring.slice(s), ...ring.slice(0, s)];
        shifted.push({ ...shifted[0] });
        list.push(shifted, [...shifted].reverse());
      }
    }
  }
  return list;
}

let compiled = null; // built on first use, not at import time
const compiledTemplates = () => {
  compiled ??= NAMES.map((name) => ({ name, variants: variants(TEMPLATES[name]) }));
  return compiled;
};

function averageDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += dist(a[i], b[i]);
  return sum / a.length;
}

const isClosed = (points) => dist(points[0], points[points.length - 1]) < 0.25 * pathLength(points);

/** Number of sharp turns along the (resampled) stroke. A closed stroke wraps around. */
export function countCorners(points) {
  const sampled = resample(points);
  const closed = isClosed(sampled);
  const pts = closed ? sampled.slice(0, -1) : sampled; // a ring has no repeated end point
  const n = pts.length;
  const k = CORNER_SPAN;
  const turn = new Array(n).fill(0);
  const from = closed ? 0 : k;
  const to = closed ? n : n - k;
  for (let i = from; i < to; i += 1) {
    const a = pts[(i - k + n) % n];
    const b = pts[i];
    const c = pts[(i + k) % n];
    const d = Math.atan2(
      (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x),
      (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y),
    );
    turn[i] = (Math.abs(d) * 180) / Math.PI;
  }
  let corners = 0;
  for (let i = from; i < to; i += 1) {
    if (turn[i] < CORNER_ANGLE) continue;
    let peak = true;
    for (let o = -k; o <= k && peak; o += 1) {
      const j = closed ? (i + o + n) % n : i + o;
      if (o === 0 || j < from || j >= to) continue;
      // strictly higher neighbours win; on a tie the later one is kept
      peak = turn[j] < turn[i] || (turn[j] === turn[i] && o < 0);
    }
    if (peak) corners += 1;
  }
  return corners;
}

const finite = (stroke) => stroke.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));

/** Best score per shape name, highest first. Expects a stroke with at least 2 distinct points. */
export function rank(stroke) {
  const candidate = prepare(stroke);
  return compiledTemplates()
    .map(({ name, variants: vs }) => ({
      name,
      score: Math.max(...vs.map((v) => Math.max(0, 1 - averageDistance(candidate, v) / HALF_DIAGONAL))),
    }))
    .sort((a, b) => b.score - a.score);
}

/**
 * @param {{x:number,y:number}[]} stroke
 * @returns {{ok:boolean, reason?:string, name?:string, score:number, best?:string}}
 *   reason is "empty" | "invalid" | "too-short" | "no-match" when ok is false.
 */
export function recognize(stroke) {
  if (!Array.isArray(stroke) || stroke.length === 0) return { ok: false, reason: "empty", score: 0 };
  if (!finite(stroke)) return { ok: false, reason: "invalid", score: 0 };
  if (stroke.length < MIN_POINTS || boundingSize(stroke) < MIN_SIZE) {
    return { ok: false, reason: "too-short", score: 0 };
  }
  const ranked = rank(stroke);
  const corners = countCorners(stroke);
  const fits = ({ name }) => {
    const range = TEMPLATES[name].corners;
    return !range || (corners >= range[0] && corners <= range[1]);
  };
  const [best, second] = ranked.filter(fits);
  const unsure = { ok: false, reason: "no-match", score: ranked[0].score, best: ranked[0].name };
  if (!best || best.score < MIN_SCORE) return unsure;
  if (second && best.score - second.score < MIN_MARGIN) return unsure;
  return { ok: true, name: best.name, score: best.score };
}

/** A clean example stroke for a template, scaled into a size x size box. */
export function exampleStroke(name, size = 200, offset = { x: 0, y: 0 }) {
  return TEMPLATES[name].points.map((p) => ({ x: offset.x + p.x * size, y: offset.y + p.y * size }));
}
