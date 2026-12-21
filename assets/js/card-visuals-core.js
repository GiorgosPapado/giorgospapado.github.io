// Pure helpers for the animated card illustrations (no DOM, so they are tested in node).

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/** 0..1 progress of an event that starts at `start` and lasts `dur` seconds. */
export const progress = (t, start, dur) => (dur <= 0 ? (t >= start ? 1 : 0) : clamp01((t - start) / dur));

/** How many of n words are visible at time t when a stream starts at `start` and shows one word per `rate` seconds. */
export function wordsShown(t, start, rate, n) {
  if (t < start) return 0;
  return Math.min(n, Math.floor((t - start) / rate) + 1);
}

/** Next index in a carousel of n panels, wrapping both ways. */
export const nextIndex = (i, n, step = 1) => (((i + step) % n) + n) % n;

/**
 * Lay steps out one after another. A step is { dur } or { n, rate } (a word stream)
 * or { count, gap } (a group whose children appear one by one); `with: true` starts
 * it together with the previous step; `wait` adds a pause before it.
 * Returns the start and duration of every step and the total length.
 */
export function buildTimeline(steps, pause = 0.3) {
  let cursor = 0;
  let prevStart = 0;
  let total = 0;
  const items = steps.map((s) => {
    const dur = s.n ? s.n * s.rate : s.count ? s.count * s.gap : (s.dur ?? 0.3);
    const start = (s.with ? prevStart : cursor) + (s.wait ?? 0);
    prevStart = start;
    cursor = Math.max(cursor, start + dur + pause);
    total = Math.max(total, start + dur);
    return { start, dur };
  });
  return { items, total };
}

export const MONTHS = ["Mar", "Apr", "May", "Jun", "Jul"];

/** Growing-season clock: months advance every `perMonth` seconds, then hold on the last one. */
export function monthState(t, { perMonth = 1.2, hold = 1.8, months = MONTHS.length } = {}) {
  const last = months - 1;
  const cycle = last * perMonth + hold;
  const local = ((t % cycle) + cycle) % cycle;
  const pos = Math.min(last, local / perMonth);
  return { pos, index: Math.min(last, Math.floor(pos + 1e-9)), cycle };
}

// Colours
export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
export const mixColor = (a, b, t) => {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return toHex(x.map((v, i) => lerp(v, y[i], clamp01(t))));
};

/** stops: [[value, "#rrggbb"], ...] sorted by value. */
export function rampColor(stops, v) {
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [v0, c0] = stops[i - 1];
      const [v1, c1] = stops[i];
      return mixColor(c0, c1, (v - v0) / (v1 - v0));
    }
  }
  return stops[stops.length - 1][1];
}

export const LAI_MAX = 6;
export const CHL_MAX = 80; // µg/cm²
export const LAI_STOPS = [[0, "#8a5a2b"], [0.7, "#b98a3a"], [1.5, "#d6c04e"], [2.5, "#a4cf4f"], [3.6, "#5cb347"], [4.8, "#2a8a3e"], [6, "#14602f"]];
export const CHL_STOPS = [[0, "#e4f2c8"], [20, "#bfe39a"], [40, "#86c870"], [60, "#4aa357"], [80, "#176b3a"]];

// Illustrative growth curves: sigmoid rise around `mid` (in months after March), optional harvest drop at `fall`.
export const LAI_CROPS = [
  { max: 5.3, mid: 3.0, w: 0.55, base: 0.3 }, // cotton
  { max: 5.7, mid: 2.5, w: 0.5, base: 0.3 }, // maize
  { max: 4.6, mid: 0.8, w: 0.45, base: 0.4, fall: 3.1 }, // wheat
  { max: 4.1, mid: 0.9, w: 0.5, base: 0.6 }, // alfalfa
  { max: 4.9, mid: 2.1, w: 0.6, base: 0.3 }, // beet
  { max: 1.4, mid: 2.2, w: 0.9, base: 0.3 }, // sparse
];
const sig = (z) => 1 / (1 + Math.exp(-z));

/** Leaf area index of a crop curve p at month position x (0 = March), shifted by o months. */
export function laiAt(p, x, o = 0) {
  const rise = sig((x - p.mid - o) / p.w);
  const drop = p.fall == null ? 0 : 0.9 * sig((x - p.fall - o) / 0.3);
  return p.base + (p.max - p.base) * rise * (1 - drop);
}
export const chlFromLai = (lai) => Math.min(CHL_MAX, Math.max(0, 6 + lai * 12.5));

/** Sparkline points "x,y x,y ..." of the curve over the months inside a w x h box at (x0, y0). */
export function sparkPoints(valueAt, steps, box, max) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * (MONTHS.length - 1);
    pts.push([box.x + (x / (MONTHS.length - 1)) * box.w, box.y + box.h - clamp01(valueAt(x) / max) * box.h]);
  }
  return pts.map((p) => p.map((v) => +v.toFixed(1)).join(",")).join(" ");
}

/** Equirectangular projection scaled by cos(latitude of the centre); y grows downwards. */
export function project(lon, lat, { lat0 = 38.5, scale = 1, x0 = 0, y0 = 0, lon0 = 0, lat1 = 0 } = {}) {
  const k = Math.cos((lat0 * Math.PI) / 180);
  return [x0 + (lon - lon0) * k * scale, y0 + (lat1 - lat) * scale];
}
