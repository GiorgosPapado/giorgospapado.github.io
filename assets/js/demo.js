// "Draw a gesture" demo UI. The recogniser itself lives in recognizer.js.
import { prefersReducedMotion } from "./motion.js";
import { NAMES, exampleStroke, recognize, resample } from "./recognizer.js";

const MAX_POINTS = 2000;
const MAX_DPR = 2;
const REPLAY_MS = 900;

export function setupDemo(root) {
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
  let box = { w: 0, h: 0, dpr: 0 };

  // Match the canvas to its CSS size and the current pixel ratio. An existing
  // stroke is scaled along, so a rotation or resize does not corrupt it.
  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === box.w && h === box.h && dpr === box.dpr) return;
    if (box.w && w) stroke = stroke.map((p) => ({ x: (p.x * w) / box.w, y: (p.y * h) / box.h }));
    box = { w, h, dpr };
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint();
  }

  // Faint example shape and hint, visible until the first stroke.
  function paintGuide() {
    const { w, h } = box;
    ctx.save();
    ctx.strokeStyle = "rgba(180, 192, 212, 0.28)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(180, 192, 212, 0.75)";
    ctx.font = `600 ${Math.max(14, Math.round(w / 28))}px ${sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Draw here", w / 2, h / 2);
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
  }

  function message(r) {
    if (r.ok) {
      const name = document.createElement("span");
      name.className = "name-hit";
      name.textContent = r.name;
      return ["Looks like: ", name, ` (match ${Math.round(r.score * 100)}%)`];
    }
    if (r.reason === "empty") return ["Nothing drawn yet. Draw one stroke, or use an example."];
    if (r.reason === "too-short") return ["That stroke is too short to tell. Draw a bigger shape."];
    if (r.reason === "invalid") return ["That stroke could not be read. Try again."];
    return [`Not sure (closest: ${r.best}, match ${Math.round(r.score * 100)}%). Try a cleaner shape.`];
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
    show(recognize(stroke));
  });
  canvas.addEventListener("pointercancel", (e) => {
    if (e.pointerId === pointerId) clear();
  });

  function play(name) {
    cancelAnimationFrame(replay);
    pointerId = null;
    forgetResult();
    const size = Math.min(box.w, box.h) * 0.6;
    const offset = { x: (box.w - size) / 2, y: (box.h - size) / 2 };
    const full = resample(exampleStroke(name, size, offset), 90);
    const started = performance.now();
    const instant = prefersReducedMotion();
    const step = (now) => {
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
    b.className = "btn";
    b.textContent = name;
    b.addEventListener("click", () => play(name));
    examples.append(b);
  }

  new ResizeObserver(fit).observe(canvas);
  document.getElementById("demo-fallback")?.remove();
  root.hidden = false;
  fit();
  show(recognize([]));
}
