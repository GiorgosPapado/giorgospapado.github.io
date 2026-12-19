// Anonymous event counts in Umami. Its script may be blocked or still loading,
// so counting must never break the page.
export function track(name, data, umami = globalThis.umami) {
  try {
    Promise.resolve(umami?.track(name, data)).catch(() => {});
  } catch {
    // not counted
  }
}

// What is counted for a finished drawing: the recogniser's answer, never the
// stroke. Null for taps and strokes too short to be a drawing.
export function drawingEvent(r) {
  if (r.ok) return { result: "recognised", gesture: r.name };
  return r.reason === "no-match" ? { result: "not recognised" } : null;
}

export function setupCvCount(links) {
  for (const link of links) link.addEventListener("click", () => track("cv-download"));
}
