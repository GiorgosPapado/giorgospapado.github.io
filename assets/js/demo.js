// "Draw a gesture" demo UI. The recogniser itself lives in recognizer.js.
import { prefersReducedMotion } from "./motion.js";
import { GESTURES, NAMES, describe, exampleBox, exampleStroke, recognize, resample } from "./recognizer.js";
import { drawingEvent } from "./stats.js";

const MAX_POINTS = 2000;
const MAX_DPR = 2;
const REPLAY_MS = 1100;
const GUIDE = "S"; // the gesture shown, dashed, on an empty pad
const SVG_NS = "http://www.w3.org/2000/svg";

// The canonical gesture, fitted and centred in a box of the given centre and maximum size.
function fitted(name, cx, cy, maxW, maxH) {
  const box = exampleBox(name, maxW, maxH);
  return exampleStroke(name, Math.max(box.w, box.h), { x: cx - box.w / 2, y: cy - box.h / 2 });
}

// A gesture name for display, with the spoken name for screen readers.
function nameNode(name, className) {
  const { label, spoken } = describe(name);
  const node = document.createElement("span");
  const shown = document.createElement("span");
  const heard = document.createElement("span");
  shown.textContent = label;
  shown.setAttribute("aria-hidden", "true");
  heard.className = "sr";
  heard.textContent = spoken;
  node.className = className;
  node.append(shown, heard);
  return node;
}

// Small inline drawing of a gesture: the stroke, a dot where it starts and an
// arrowhead a little way along it that points in the drawing direction.
function tileIcon(name) {
  const view = 100;
  const pts = resample(fitted(name, view / 2, view / 2, view * 0.72, view * 0.72), 60);
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${view} ${view}`);
  svg.setAttribute("aria-hidden", "true");
  const make = (tag, attrs) => {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
  };
  make("path", { class: "tile-stroke", d: pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("") });
  const i = Math.round(pts.length * 0.2);
  const [a, b] = [pts[i - 2], pts[i + 2]];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [ux, uy] = [(b.x - a.x) / len, (b.y - a.y) / len];
  const c = pts[i];
  const tip = [c.x + ux * 7, c.y + uy * 7];
  const corner = (s) => [c.x - ux * 5 - uy * 6 * s, c.y - uy * 5 + ux * 6 * s];
  make("polygon", { class: "tile-arrow", points: [tip, corner(1), corner(-1)].map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ") });
  make("circle", { class: "tile-start", cx: pts[0].x.toFixed(1), cy: pts[0].y.toFixed(1), r: 5 });
  return svg;
}

export function setupDemo(root, track = () => {}) {
  const canvas = root.querySelector("#pad");
  const result = root.querySelector("#result");
  const meter = root.querySelector("#meter-fill");
  const ctx = canvas.getContext("2d");
  const style = getComputedStyle(document.documentElement);
  const accent = style.getPropertyValue("--accent").trim();
  const sans = style.getPropertyValue("--sans").trim();
  let stroke = [];
  let pointerId = null; // only the first finger or pen draws
  let replay = 0;
  let showStart = false; // mark where a replayed example begins
  let box = { w: 0, h: 0, dpr: 0 };

  // Match the canvas to its CSS size and the current pixel ratio. An existing
  // stroke is scaled along, so a rotation or resize does not corrupt it.
  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return; // hidden: keep the last real size
    if (w === box.w && h === box.h && dpr === box.dpr) return;
    if (box.w) stroke = stroke.map((p) => ({ x: (p.x * w) / box.w, y: (p.y * h) / box.h }));
    box = { w, h, dpr };
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint();
  }

  // Faint example gesture with its start dot, and a hint below it, visible
  // until the first stroke.
  function paintGuide() {
    const { w, h } = box;
    const shape = fitted(GUIDE, w / 2, h * 0.4, w * 0.5, h * 0.5);
    ctx.save();
    ctx.strokeStyle = "rgba(180, 192, 212, 0.28)";
    ctx.lineWidth = 3;
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    shape.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(180, 192, 212, 0.55)";
    ctx.beginPath();
    ctx.arc(shape[0].x, shape[0].y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(180, 192, 212, 0.75)";
    ctx.font = `600 ${Math.max(14, Math.round(w / 28))}px ${sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Draw here", w / 2, h * 0.88);
    ctx.restore();
  }

  function paint() {
    ctx.clearRect(0, 0, box.w, box.h);
    if (stroke.length === 0) return paintGuide();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.beginPath();
    stroke.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    if (stroke.length === 1) ctx.lineTo(stroke[0].x + 0.1, stroke[0].y);
    ctx.stroke();
    if (showStart) {
      ctx.strokeStyle = "rgba(180, 192, 212, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(stroke[0].x, stroke[0].y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function message(r) {
    if (r.ok) {
      return ["Looks like: ", nameNode(r.name, "name-hit"), ` (match ${Math.round(r.score * 100)}%)`];
    }
    if (r.reason === "empty") return ["Nothing drawn yet. Draw one stroke, or use an example."];
    if (r.reason === "too-short") return ["That stroke is too short to tell. Draw a bigger shape."];
    if (r.reason === "invalid") return ["That stroke could not be read. Try again."];
    return ["Not sure (closest: ", nameNode(r.best, "name-near"), `, match ${Math.round(r.score * 100)}%). Try a cleaner shape.`];
  }

  // One DOM update per result, so the live region announces it once.
  function show(r) {
    result.classList.toggle("miss", !r.ok && r.reason === "no-match");
    result.replaceChildren(...message(r));
    meter.style.width = `${r.ok || r.reason === "no-match" ? Math.round(r.score * 100) : 0}%`;
  }

  // Forget the previous answer without announcing anything.
  function forgetResult() {
    result.replaceChildren();
    meter.style.width = "0%";
  }

  function clear() {
    cancelAnimationFrame(replay);
    pointerId = null;
    showStart = false;
    stroke = [];
    paint();
    show(recognize(stroke));
  }

  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  canvas.addEventListener("pointerdown", (e) => {
    if (pointerId !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    cancelAnimationFrame(replay);
    fit();
    showStart = false;
    canvas.setPointerCapture(e.pointerId);
    pointerId = e.pointerId;
    stroke = [at(e)];
    forgetResult();
    paint();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pointerId || stroke.length >= MAX_POINTS) return;
    const p = at(e);
    const q = stroke[stroke.length - 1];
    if (Math.hypot(p.x - q.x, p.y - q.y) < 1.5) return;
    stroke.push(p);
    paint();
  });
  canvas.addEventListener("pointerup", (e) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    const answer = recognize(stroke);
    show(answer);
    const event = drawingEvent(answer);
    if (event) track("gesture-drawn", event);
  });
  canvas.addEventListener("pointercancel", (e) => {
    if (e.pointerId === pointerId) clear();
  });

  function play(name) {
    cancelAnimationFrame(replay);
    pointerId = null;
    forgetResult();
    showStart = true;
    let sized = null; // the box `full` was made for; rebuilt if the pad resizes mid-replay
    let full = [];
    const started = performance.now();
    const instant = prefersReducedMotion();
    const step = (now) => {
      if (sized !== box) {
        sized = box;
        full = resample(fitted(name, box.w / 2, box.h / 2, box.w * 0.6, box.h * 0.6), 90);
      }
      const k = instant ? 1 : Math.min((now - started) / REPLAY_MS, 1);
      stroke = full.slice(0, Math.max(2, Math.ceil(k * full.length)));
      paint();
      if (k < 1) replay = requestAnimationFrame(step);
      else show(recognize(stroke));
    };
    replay = requestAnimationFrame(step);
  }

  root.querySelector("#clear").addEventListener("click", clear);
  const examples = root.querySelector("#examples");
  for (const name of NAMES) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tile";
    b.setAttribute("aria-label", `Replay ${GESTURES[name].spoken}`);
    b.append(tileIcon(name));
    b.addEventListener("click", () => play(name));
    examples.append(b);
  }

  new ResizeObserver(fit).observe(canvas);
  document.getElementById("demo-fallback")?.remove();
  root.hidden = false;
  fit();
  show(recognize([]));
}
