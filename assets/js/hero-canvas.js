// Hero background: a field of dots (think satellite pixels) that pulses slowly
// and bends away from the pointer, with a warm "controller trajectory" trail
// that draws the ten VRGestures gestures one after another (draw, hold, fade,
// next). Kept cheap on purpose: 30 fps cap, devicePixelRatio cap, paused when
// off screen, when the tab is hidden or when motion is switched off (then one
// static frame of dots only). The trail only runs in free space to the right of
// the text, so it never crosses a headline.
import { motionAllowed, onMotionChange } from "./motion.js";
import { NAMES, exampleBox, exampleStroke, resample } from "./recognizer.js";

const FPS = 30;
const MAX_DPR = 1.5;
const STEP = 34; // grid spacing in CSS px
const PATH_POINTS = 90; // samples per drawn gesture
const DRAW_MS = 1800;
const HOLD_MS = 800;
const FADE_MS = 700;
const CYCLE_MS = DRAW_MS + HOLD_MS + FADE_MS;
const MAX_GESTURE = 300; // px, longest side of a gesture
const LANE_PAD = 24; // px between the gesture and the text or the edge
const REACH = 150; // pointer influence radius in CSS px
const MIN_LANE = 140; // free width (px) right of the text needed for the trail

export function startField(canvas) {
  const ctx = canvas.getContext("2d");
  const style = getComputedStyle(document.documentElement);
  const accent = style.getPropertyValue("--accent").trim();
  const warm = style.getPropertyValue("--warm").trim();
  const host = canvas.parentElement;
  const text = host.querySelector(".hero-grid");

  let w = 0;
  let h = 0;
  let lane = null; // {x0, x1}: free space right of the text, where gestures are drawn
  let paths = []; // one resampled gesture per name, sized for the current lane
  let visible = false;
  let raf = 0;
  let last = 0;
  let clock = 0;
  const pointer = { x: -9999, y: -9999 };

  // Fit every gesture into the lane once per resize, not once per frame.
  function layout() {
    paths = [];
    if (!lane || h <= 2 * LANE_PAD) lane = null;
    if (!lane) return;
    const cx = (lane.x0 + lane.x1) / 2;
    const maxW = Math.min(lane.x1 - lane.x0, MAX_GESTURE);
    const maxH = Math.min(h - 2 * LANE_PAD, MAX_GESTURE);
    paths = NAMES.map((name) => {
      const box = exampleBox(name, maxW, maxH);
      const pts = exampleStroke(name, Math.max(box.w, box.h), { x: cx - box.w / 2, y: (h - box.h) / 2 });
      return resample(pts, PATH_POINTS);
    });
  }

  // Which gesture is on screen at time t, how much of it is drawn, how visible.
  function trailAt(t) {
    const path = paths[Math.floor(t / CYCLE_MS) % paths.length];
    const local = t % CYCLE_MS;
    const k = Math.min(local / DRAW_MS, 1);
    const eased = k * k * (3 - 2 * k);
    return {
      path,
      count: Math.max(2, Math.ceil(eased * path.length)),
      alpha: local < DRAW_MS + HOLD_MS ? 1 : 1 - (local - DRAW_MS - HOLD_MS) / FADE_MS,
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const right = text.getBoundingClientRect().right - canvas.getBoundingClientRect().left;
    lane = w - right >= MIN_LANE ? { x0: right + LANE_PAD, x1: w - LANE_PAD } : null;
    layout();
    draw(clock, motionAllowed());
  }

  function draw(t, withTrail) {
    ctx.clearRect(0, 0, w, h);
    const trail = withTrail && lane ? trailAt(t) : null;
    const tip = trail && trail.path[trail.count - 1];
    ctx.fillStyle = accent;
    for (let x = STEP / 2; x < w; x += STEP) {
      for (let y = STEP / 2; y < h; y += STEP) {
        let px = x;
        let py = y;
        let glow = 0.08 + 0.1 * Math.sin(x * 0.012 + y * 0.009 + t * 0.0007);
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < REACH) {
          const k = 1 - d / REACH;
          px += (dx / (d || 1)) * k * 12;
          py += (dy / (d || 1)) * k * 12;
          glow += k * 0.55;
        }
        if (tip) {
          const dt = Math.hypot(x - tip.x, y - tip.y);
          if (dt < 110) glow += (1 - dt / 110) * 0.4 * trail.alpha;
        }
        ctx.globalAlpha = Math.min(glow, 0.9);
        ctx.fillRect(px - 1, py - 1, 2.2, 2.2);
      }
    }
    if (trail) drawTrail(trail);
    ctx.globalAlpha = 1;
  }

  function drawTrail({ path, count, alpha }) {
    ctx.strokeStyle = warm;
    ctx.lineWidth = 2.5;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.globalAlpha = alpha * 0.6;
    ctx.beginPath();
    for (let i = 0; i < count; i += 1) {
      if (i === 0) ctx.moveTo(path[i].x, path[i].y);
      else ctx.lineTo(path[i].x, path[i].y);
    }
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(path[count - 1].x, path[count - 1].y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
  }

  const running = () => visible && !document.hidden && motionAllowed();

  function loop(now) {
    raf = 0;
    if (!running()) return;
    raf = requestAnimationFrame(loop);
    if (now - last < 1000 / FPS - 2) return;
    last = now;
    clock = now;
    draw(now, true);
  }

  // Start, stop or freeze depending on visibility, tab state and motion setting.
  function sync() {
    if (running()) {
      if (!raf) raf = requestAnimationFrame(loop);
      return;
    }
    cancelAnimationFrame(raf);
    raf = 0;
    if (!motionAllowed()) draw(clock, false);
  }

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas);
  document.addEventListener("visibilitychange", sync);
  onMotionChange(sync);
  host.addEventListener(
    "pointermove",
    (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
    },
    { passive: true },
  );
  host.addEventListener("pointerleave", () => {
    pointer.x = pointer.y = -9999;
  });
  resize();
}
