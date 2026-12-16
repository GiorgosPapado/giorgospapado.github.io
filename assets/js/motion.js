// One place that decides whether animation may run: the visitor's system
// setting (prefers-reduced-motion, which can change while the page is open)
// and the "Pause animation" button (remembered for this visit only).

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const KEY = "motion-paused";
const listeners = new Set();

function readPaused() {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false; // storage blocked: the choice just is not remembered
  }
}

let userPaused = readPaused();

export const prefersReducedMotion = () => reduced.matches;
export const motionAllowed = () => !reduced.matches && !userPaused;

/** Call fn whenever motionAllowed() may have changed. */
export const onMotionChange = (fn) => listeners.add(fn);

function notify() {
  document.documentElement.classList.toggle("paused", !motionAllowed());
  listeners.forEach((fn) => fn());
}

export function setupPauseButton(button) {
  const sync = () => {
    button.hidden = reduced.matches; // nothing moves, so nothing to pause
    button.setAttribute("aria-pressed", String(userPaused));
    button.textContent = userPaused ? "Play animation" : "Pause animation";
  };
  button.addEventListener("click", () => {
    userPaused = !userPaused;
    try {
      sessionStorage.setItem(KEY, userPaused ? "1" : "0");
    } catch {
      // not remembered, still applied
    }
    sync();
    notify();
  });
  reduced.addEventListener("change", () => {
    sync();
    notify();
  });
  sync();
  notify();
}
