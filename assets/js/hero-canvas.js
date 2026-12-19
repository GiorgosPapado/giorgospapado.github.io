// Hero background: a field of dots (think satellite pixels) that pulses slowly
// and bends away from the pointer, with a drifting "controller trajectory"
// trail. Kept cheap on purpose: 30 fps cap, devicePixelRatio cap, paused when
// off screen, when the tab is hidden or when motion is switched off (then one
// static frame of dots only). The trail only runs in free space to the right of
// the text, so it never crosses a headline.
import { motionAllowed, onMotionChange } from "./motion.js";

const FPS = 30;
const MAX_DPR = 1.5;
const STEP = 34; // grid spacing in CSS px
const TRAIL = 56; // trail length in samples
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
  let lane = null; // {x0, x1}: where the trail may wander
  let visible = false;
  let raf = 0;
  let last = 0;
  let clock = 0;
  const pointer = { x: -9999, y: -9999 };

  const head = (t) => ({
    x: lane.x0 + (lane.x1 - lane.x0) * (0.5 + 0.5 * Math.sin(t * 0.00031)),
    y: h * (0.5 + 0.32 * Math.sin(t * 0.00047 + 1)),
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const right = text.getBoundingClientRect().right - canvas.getBoundingClientRect().left;
    lane = w - right >= MIN_LANE ? { x0: right + 24, x1: w - 24 } : null;
    draw(clock, motionAllowed());
  }

  function draw(t, withTrail) {
    ctx.clearRect(0, 0, w, h);
    const tip = withTrail && lane ? head(t) : null;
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
          if (dt < 110) glow += (1 - dt / 110) * 0.4;
        }
        ctx.globalAlpha = Math.min(glow, 0.9);
        ctx.fillRect(px - 1, py - 1, 2.2, 2.2);
      }
    }
    if (tip) drawTrail(t);
    ctx.globalAlpha = 1;
  }

  function drawTrail(t) {
    ctx.strokeStyle = warm;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    let prev = head(t - TRAIL * 90);
    for (let i = 1; i <= TRAIL; i += 1) {
      const p = head(t - (TRAIL - i) * 90);
      ctx.globalAlpha = (i / TRAIL) * 0.55;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      prev = p;
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(prev.x, prev.y, 4, 0, Math.PI * 2);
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
