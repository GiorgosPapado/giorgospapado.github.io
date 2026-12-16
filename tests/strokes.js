// Stroke generators shared by the tests and the accuracy report.
import { exampleStroke } from "../assets/js/recognizer.js";

export function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

// Interpolate a polyline so it looks like a mouse trace (many points).
export function dense(points, perSegment = 12) {
  const out = [];
  for (let i = 1; i < points.length; i += 1) {
    for (let k = 0; k < perSegment; k += 1) {
      const t = k / perSegment;
      out.push({
        x: points[i - 1].x + t * (points[i].x - points[i - 1].x),
        y: points[i - 1].y + t * (points[i].y - points[i - 1].y),
      });
    }
  }
  out.push({ ...points[points.length - 1] });
  return out;
}

const polyline = (...pts) => pts.map(([x, y]) => ({ x, y }));

// Shapes that are NOT in the template set (all in a 0..1 box).
export const NEGATIVES = {
  diamond: polyline([0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5], [0.5, 0]),
  V: polyline([0, 0], [0.5, 1], [1, 0]),
  L: polyline([0, 0], [0, 1], [1, 1]),
  S: Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    return { x: 0.5 + 0.5 * Math.sin(a), y: i / 40 };
  }),
  semicircle: Array.from({ length: 21 }, (_, i) => {
    const a = (i / 20) * Math.PI;
    return { x: 0.5 - 0.5 * Math.cos(a), y: 0.5 * Math.sin(a) * 2 };
  }),
};

/**
 * Turn a unit-box polyline into a hand-like stroke.
 * wobble: smooth low-frequency drift as a fraction of size (the main hand error)
 * jitter: independent per-point noise as a fraction of size
 * rotate: degrees, aspect: height / width, size/at: scale and shift
 */
export function drawn(points, { size = 200, at = { x: 0, y: 0 }, wobble = 0, jitter = 0, rotate = 0, aspect = 1, seed = 1 } = {}) {
  const rand = rng(seed);
  const wave = () => ({ f: 0.6 + rand() * 2, p: rand() * Math.PI * 2 });
  const [wx1, wx2, wy1, wy2] = [wave(), wave(), wave(), wave()];
  const pts = dense(points);
  const rad = (rotate * Math.PI) / 180;
  return pts.map((p, i) => {
    const s = (i / (pts.length - 1)) * Math.PI * 2;
    const dx = wobble * size * 1.0 * (Math.sin(wx1.f * s + wx1.p) + Math.sin(wx2.f * 1.7 * s + wx2.p));
    const dy = wobble * size * 1.0 * (Math.sin(wy1.f * s + wy1.p) + Math.sin(wy2.f * 1.7 * s + wy2.p));
    const x0 = (p.x - 0.5) * size;
    const y0 = (p.y - 0.5) * size * aspect;
    const x = x0 * Math.cos(rad) - y0 * Math.sin(rad) + dx + (rand() - 0.5) * 2 * jitter * size;
    const y = x0 * Math.sin(rad) + y0 * Math.cos(rad) + dy + (rand() - 0.5) * 2 * jitter * size;
    return { x: x + at.x, y: y + at.y };
  });
}

export const template = (name) => exampleStroke(name, 1);
