// Small page behaviours: scroll reveal, nav highlight, card glow.
// Each one leaves the page fully readable if it does not run.
import { motionAllowed, onMotionChange, prefersReducedMotion } from "./motion.js";

// Elements already on screen are left alone; the ones below the fold fade in
// once. "in-view" is toggled continuously so animations only run on screen.
export function setupReveal(items) {
  const below = (el) => el.getBoundingClientRect().top > window.innerHeight * 0.92;
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        entry.target.classList.toggle("in-view", entry.isIntersecting);
        if (entry.isIntersecting) entry.target.classList.add("revealed");
      }
    },
    { rootMargin: "0px" },
  );
  for (const el of items) {
    if (!prefersReducedMotion() && below(el)) el.classList.add("will-reveal");
    io.observe(el);
  }
  // Reduced motion switched on while the page is open: show everything now.
  onMotionChange(() => {
    if (prefersReducedMotion()) items.forEach((el) => el.classList.remove("will-reveal"));
  });
}

// Looping clips play only on screen and only while motion is allowed; otherwise
// the poster or the current frame stays.
export function setupClips(videos) {
  for (const video of videos) {
    let visible = false;
    const sync = () => {
      if (visible && motionAllowed()) video.play().catch(() => {}); // blocked or interrupted: the still stays
      else video.pause();
    };
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(video);
    onMotionChange(sync);
  }
}

export function setupNav(nav, sections) {
  const links = new Map([...nav.querySelectorAll("a")].map((a) => [a.hash.slice(1), a]));
  const visible = new Set();
  const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

  function update() {
    // On tall screens the last section never reaches the middle band, so the
    // bottom of the page counts as the last section.
    const current = atBottom() ? sections[sections.length - 1] : sections.find((s) => visible.has(s.id));
    links.forEach((a, id) => {
      const on = current && current.id === id;
      if (on) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
      if (on) nav.scrollTo({ left: a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2, behavior: "auto" });
    });
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) (e.isIntersecting ? visible.add(e.target.id) : visible.delete(e.target.id));
      update();
    },
    { rootMargin: "-30% 0px -60% 0px" },
  );
  sections.forEach((s) => io.observe(s));
  let queued = false;
  window.addEventListener(
    "scroll",
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        update();
      });
    },
    { passive: true },
  );
}

export function setupGlow(cards) {
  for (const card of cards) {
    card.addEventListener(
      "pointermove",
      (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - r.left}px`);
        card.style.setProperty("--my", `${e.clientY - r.top}px`);
      },
      { passive: true },
    );
  }
}
