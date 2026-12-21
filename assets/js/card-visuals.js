// The four illustrations at the top of the "Selected work" cards.
// The markup in index.html is the finished picture and works without this file;
// here it is animated, but only while the card is on screen, the tab is visible
// and motion is allowed (system setting and the Pause button, see motion.js).
// With motion off every panel shows its finished frame and the controls still work.
import { motionAllowed, onMotionChange } from "./motion.js";
import {
  CHL_MAX, CHL_STOPS, LAI_CROPS, LAI_MAX, LAI_STOPS, MONTHS, buildTimeline, chlFromLai, clamp01, laiAt,
  mixColor, monthState, nextIndex, progress, rampColor, sparkPoints, wordsShown,
} from "./card-visuals-core.js";

const ADVANCE_S = 6; // seconds before a carousel moves on by itself
const PENDING = "#556070"; // parcels before they are classified

// ---------- timeline engine: steps are described by data-a attributes in the markup ----------
function splitWords(el) {
  const words = el.textContent.trim().split(/\s+/);
  el.textContent = "";
  return words.map((word, i) => {
    const span = document.createElement("span");
    span.className = /^\[\d\]/.test(word) ? "vz-w c" : "vz-w";
    span.textContent = word;
    el.append(span, i < words.length - 1 ? " " : "");
    return span;
  });
}

function compile(root) {
  const steps = [...root.querySelectorAll("[data-a]")].map((el) => {
    const d = el.dataset;
    const s = { el, kind: d.a, with: d.with === "1", wait: Number(d.wait || 0), dur: Number(d.dur || 0.3) };
    if (s.kind === "stream") {
      s.words = splitWords(el);
      s.n = s.words.length;
      s.rate = Number(d.rate || 0.1);
    } else if (s.kind === "seq" || s.kind === "classify") {
      s.kids = [...el.children];
      s.count = s.kids.length;
      s.gap = Number(d.gap || 0.25);
      if (s.kind === "classify") s.final = s.kids.map((k) => k.getAttribute("fill"));
      if (d.counter) s.counter = document.getElementById(d.counter);
    } else if (s.kind === "scan") s.h = Number(d.h);
    return s;
  });
  const { items, total } = buildTimeline(steps);
  steps.forEach((s, i) => Object.assign(s, items[i]));
  return { steps, total };
}

function render(plan, t) {
  for (const s of plan.steps) {
    switch (s.kind) {
      case "show":
      case "bars":
        s.el.style.setProperty("--p", progress(t, s.start, s.dur));
        break;
      case "typing":
        s.el.style.setProperty("--p", t >= s.start && t < s.start + s.dur ? 1 : 0);
        break;
      case "stream": {
        const n = wordsShown(t, s.start, s.rate, s.n);
        if (n !== s.shown) {
          s.shown = n;
          s.words.forEach((w, i) => w.classList.toggle("h", i >= n));
        }
        break;
      }
      case "flag": {
        const on = t >= s.start;
        s.el.classList.toggle("on", on);
        if (s.el.dataset.up) s.el.closest(s.el.dataset.up)?.classList.toggle("on", on);
        break;
      }
      case "seq": {
        let shown = 0;
        s.kids.forEach((k, i) => {
          const p = progress(t, s.start + i * s.gap, 0.22);
          k.style.setProperty("--p", p);
          if (p > 0) shown++;
        });
        if (s.counter) s.counter.textContent = shown;
        break;
      }
      case "classify":
        s.kids.forEach((k, i) => k.setAttribute("fill", mixColor(PENDING, s.final[i], progress(t, s.start + i * s.gap, 0.4))));
        break;
      case "scan": {
        const p = progress(t, s.start, s.dur);
        s.el.setAttribute("transform", `translate(0 ${(p * s.h).toFixed(1)})`);
        s.el.setAttribute("opacity", p > 0 && p < 1 ? 1 : 0);
        break;
      }
    }
  }
}

// ---------- visuals: each has restart(), tick(dt) and final() ----------
function clipVisual(root) {
  const plan = compile(root);
  let t = 0;
  return {
    restart() { t = 0; render(plan, 0); },
    tick(dt) { t += dt; if (t < plan.total + 0.8) render(plan, t); },
    final() { render(plan, Infinity); },
  };
}

// Carousel of panels with real dot buttons; moves on by itself unless hovered or focused.
function carouselVisual(root) {
  const panels = [...root.querySelectorAll(".vz-panel")];
  const plans = panels.map(compile);
  const dotBox = root.querySelector(".vz-dots");
  const dots = [...dotBox.querySelectorAll("button")];
  let index = 0;
  let t = 0;
  let since = 0;
  let hovered = false;
  let focused = false;
  let animating = false;
  let settled = false;

  function show(i) {
    index = i;
    panels.forEach((p, k) => p.classList.toggle("is-active", k === i));
    dots.forEach((d, k) => (k === i ? d.setAttribute("aria-current", "true") : d.removeAttribute("aria-current")));
    t = 0;
    since = 0;
    settled = false;
    if (animating) render(plans[i], 0);
    else render(plans[i], Infinity);
  }
  dots.forEach((d, i) => d.addEventListener("click", () => show(i)));
  dotBox.hidden = false;
  root.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hovered = true; });
  root.addEventListener("pointerleave", () => { hovered = false; });
  root.addEventListener("focusin", () => { focused = true; });
  root.addEventListener("focusout", () => { focused = false; });

  return {
    restart() { animating = true; show(index); },
    tick(dt) {
      t += dt;
      if (!hovered && !focused) since += dt;
      if (since >= ADVANCE_S) { show(nextIndex(index, panels.length)); return; }
      if (t <= plans[index].total + 0.8) render(plans[index], t);
      else if (!settled) { settled = true; render(plans[index], Infinity); }
    },
    final() { animating = false; render(plans[index], Infinity); },
  };
}

// Leaf area / chlorophyll: parcels green up from March to July.
const SPARK = { x: 258, y: 134, w: 50, h: 26 };
function laiVisual(root) {
  const $ = (id) => root.querySelector("#" + id);
  const parcels = [...root.querySelectorAll("use[data-k]")].map((el) => ({ el, crop: LAI_CROPS[+el.dataset.k], o: +el.dataset.o, color: "" }));
  const sel = parcels.find((p) => p.el.hasAttribute("data-sel"));
  const [monthEl, pips, spark, dot, title, unit, bar] = ["gl-month", "gl-pips", "gl-spark", "gl-dot", "gl-title", "gl-unit", "gl-bar"].map($);
  const ticks = ["gl-t1", "gl-t2", "gl-t3"].map($);
  const chips = [...root.querySelectorAll(".vz-chip")];
  const LAYERS = {
    lai: { stops: LAI_STOPS, max: LAI_MAX, value: (v) => v, title: "LAI 0 – 6", unit: "m² per m²", ticks: ["6", "3", "0"] },
    chl: { stops: CHL_STOPS, max: CHL_MAX, value: chlFromLai, title: "Chl. 0 – 80", unit: "µg/cm²", ticks: ["80", "40", "0"] },
  };
  let layer = LAYERS.lai;
  let pos = MONTHS.length - 1;
  let t = 0;
  let drawn = -1; // month position last drawn

  function draw() {
    drawn = pos;
    for (const p of parcels) {
      const color = rampColor(layer.stops, layer.value(laiAt(p.crop, pos, p.o)));
      if (color !== p.color) { p.color = color; p.el.setAttribute("fill", color); }
    }
    const index = Math.min(MONTHS.length - 1, Math.floor(pos + 1e-9));
    monthEl.textContent = MONTHS[index];
    [...pips.children].forEach((c, i) => c.setAttribute("fill", i === index ? "#5eead4" : i < index ? "#2f6f68" : "#26324a"));
    const v = clamp01(layer.value(laiAt(sel.crop, pos, sel.o)) / layer.max);
    dot.setAttribute("cx", (SPARK.x + (pos / (MONTHS.length - 1)) * SPARK.w).toFixed(1));
    dot.setAttribute("cy", (SPARK.y + SPARK.h - v * SPARK.h).toFixed(1));
  }
  function setLayer(name) {
    layer = LAYERS[name];
    title.textContent = layer.title;
    unit.textContent = layer.unit;
    ticks.forEach((el, i) => (el.textContent = layer.ticks[i]));
    [...bar.children].forEach((stop, i, all) => stop.setAttribute("stop-color", rampColor(layer.stops, (i / (all.length - 1)) * layer.max)));
    spark.setAttribute("points", sparkPoints((x) => layer.value(laiAt(sel.crop, x, sel.o)), 24, SPARK, layer.max));
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.layer === name)));
    draw();
  }
  chips.forEach((c) => { c.hidden = false; c.addEventListener("click", () => setLayer(c.dataset.layer)); });

  return {
    restart() { t = 0; pos = 0; draw(); },
    tick(dt) {
      t += dt;
      pos = monthState(t).pos;
      if (Math.abs(pos - drawn) > 0.004) draw();
    },
    final() { pos = MONTHS.length - 1; draw(); },
  };
}

// ---------- scheduler ----------
const visuals = [];
let raf = 0;
let last = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (const v of visuals) if (v.running) v.tick(dt);
  raf = visuals.some((v) => v.running) ? requestAnimationFrame(frame) : 0;
}

function sync(v) {
  const allowed = motionAllowed();
  const want = allowed && v.visible && !document.hidden;
  if (want && !v.running) {
    v.running = true;
    v.restart();
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  } else if (!want && v.running) {
    v.running = false;
    if (!allowed) v.final();
  } else if (!allowed) v.final();
}

export function setupCardVisuals(cards) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const v = visuals.find((x) => x.card === e.target);
      v.visible = e.isIntersecting;
      sync(v);
    }
  }, { threshold: 0.25 });
  for (const card of cards) {
    const kind = card.dataset.visual;
    const make = { rag: carouselVisual, cv: carouselVisual, cropmap: clipVisual, lai: laiVisual }[kind];
    if (!make) continue;
    const v = Object.assign(make(card), { card, visible: false, running: false });
    visuals.push(v);
    io.observe(card);
  }
  const syncAll = () => visuals.forEach(sync);
  onMotionChange(syncAll);
  document.addEventListener("visibilitychange", syncAll);
  if (!motionAllowed()) visuals.forEach((v) => v.final());
}
