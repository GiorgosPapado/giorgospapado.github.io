import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CHL_STOPS, LAI_CROPS, LAI_STOPS, MONTHS, buildTimeline, chlFromLai, clamp01, laiAt, mixColor, monthState,
  nextIndex, progress, project, rampColor, sparkPoints, wordsShown,
} from "../assets/js/card-visuals-core.js";

test("a carousel wraps in both directions", () => {
  assert.equal(nextIndex(2, 3), 0);
  assert.equal(nextIndex(0, 3, -1), 2);
  assert.equal(nextIndex(0, 2), 1);
  assert.equal(nextIndex(1, 2), 0);
});

test("progress and word streaming stay in range", () => {
  assert.equal(progress(0, 1, 2), 0);
  assert.equal(progress(2, 1, 2), 0.5);
  assert.equal(progress(9, 1, 2), 1);
  assert.equal(progress(1, 1, 0), 1);
  assert.equal(clamp01(-3), 0);
  assert.equal(wordsShown(0.5, 1, 0.1, 8), 0);
  assert.equal(wordsShown(1, 1, 0.1, 8), 1);
  assert.equal(wordsShown(1.35, 1, 0.1, 8), 4);
  assert.equal(wordsShown(Infinity, 1, 0.1, 8), 8);
});

test("a timeline lays steps out one after another, or together", () => {
  const { items, total } = buildTimeline([{ n: 4, rate: 0.5 }, { dur: 0.3 }, { dur: 0.3, with: true, wait: 0.1 }, { count: 3, gap: 0.2, wait: 0.2 }], 0.25);
  assert.equal(items[0].start, 0);
  assert.equal(items[0].dur, 2);
  assert.equal(items[1].start, 2.25);
  assert.equal(items[2].start, 2.35); // together with the previous step, 0.1 s later
  assert.ok(Math.abs(items[3].start - (2.35 + 0.3 + 0.25 + 0.2)) < 1e-9); // after the step that ends last, plus its wait
  assert.ok(total > items[3].start);
});

test("the growing season steps through the months, then holds", () => {
  assert.equal(monthState(0).index, 0);
  assert.equal(monthState(1.3).index, 1);
  assert.equal(monthState(2.5).index, 2);
  assert.equal(monthState(4.79).index, 3);
  const hold = monthState(5.5);
  assert.equal(hold.index, MONTHS.length - 1);
  assert.equal(hold.pos, MONTHS.length - 1);
  assert.equal(monthState(monthState(0).cycle + 0.1).index, 0); // loops
});

test("colours mix and ramps are monotone in the ends", () => {
  assert.equal(mixColor("#000000", "#ffffff", 0.5), "#808080");
  assert.equal(rampColor(LAI_STOPS, -1), LAI_STOPS[0][1]);
  assert.equal(rampColor(LAI_STOPS, 99), LAI_STOPS.at(-1)[1]);
  assert.equal(rampColor(CHL_STOPS, 40), "#86c870");
  const mid = rampColor(LAI_STOPS, 3);
  assert.match(mid, /^#[0-9a-f]{6}$/);
});

test("leaf area follows each crop's season", () => {
  const [cotton, , wheat] = LAI_CROPS;
  assert.ok(laiAt(cotton, 4) > laiAt(cotton, 0) + 3, "cotton greens up by July");
  assert.ok(laiAt(wheat, 1.5) > 3, "wheat is green in spring");
  assert.ok(laiAt(wheat, 4) < 1.5, "wheat is harvested by July");
  assert.ok(laiAt(cotton, 3, 0.6) < laiAt(cotton, 3, -0.6), "a later sowing is behind");
  assert.ok(chlFromLai(0) > 0 && chlFromLai(100) === 80);
});

test("sparkline points stay inside their box", () => {
  const box = { x: 10, y: 20, w: 50, h: 26 };
  const pts = sparkPoints((x) => laiAt(LAI_CROPS[0], x), 8, box, 6).split(" ").map((p) => p.split(",").map(Number));
  assert.equal(pts.length, 9);
  for (const [x, y] of pts) {
    assert.ok(x >= box.x && x <= box.x + box.w);
    assert.ok(y >= box.y && y <= box.y + box.h);
  }
  assert.equal(pts[0][0], 10);
  assert.equal(pts.at(-1)[0], 60);
});

test("the map projection puts north up and shrinks longitude by cos(latitude)", () => {
  const opt = { lat0: 60, scale: 10, lon0: 20, lat1: 42 };
  const [x, y] = project(21, 41, opt);
  assert.ok(Math.abs(x - 5) < 1e-9); // cos(60 deg) = 0.5
  assert.equal(y, 10);
  assert.ok(project(21, 40, opt)[1] > y, "further south is lower on the page");
});

// ---- the markup the script animates ----
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const visuals = [...html.matchAll(/<div class="card-visual" data-visual="(\w+)"/g)].map((m) => m[1]);

test("all four illustrations are in the page and say they are illustrations", () => {
  assert.deepEqual(visuals, ["rag", "cropmap", "lai", "cv"]);
  for (const label of html.matchAll(/(?:role="img"|role="group") aria-label="([^"]+)"/g)) {
    if (/card-visual|Illustration/.test(label[0]) || label[1].startsWith("Illustration")) assert.match(label[1], /^Illustration, not real data/);
  }
  assert.equal([...html.matchAll(/aria-label="Illustration, not real data/g)].length >= 7, true);
});

test("carousel dots are labelled buttons and the first panel is active", () => {
  assert.equal([...html.matchAll(/aria-label="Show example (\d) of 3"/g)].length, 3);
  assert.equal([...html.matchAll(/aria-label="Show example (\d) of 2"/g)].length, 2);
  assert.equal([...html.matchAll(/class="vz-panel is-active"/g)].length, 2);
  assert.equal([...html.matchAll(/class="vz-panel"/g)].length, 3); // 2 more chats, 1 more computer-vision panel
});

test("every element the script looks up by id exists", () => {
  for (const id of ["gl-month", "gl-pips", "gl-spark", "gl-dot", "gl-title", "gl-unit", "gl-bar", "gl-t1", "gl-t2", "gl-t3", "gc-n"]) {
    assert.equal(html.includes(`id="${id}"`), true, id);
  }
  assert.match(html, /data-sel="1"/);
});

test("the chat texts are present, with the Greek question and the grounding footer", () => {
  assert.match(html, /Πότε να ποτίσω το βαμβάκι στο αγροτεμάχιο 12;/);
  assert.match(html, /Αισθητήρας εδάφους · Αγρ\. 12/);
  assert.match(html, /What is the deadline for the 2026 eco-scheme application\?/);
  assert.match(html, /Grounding check: <b>2 of 3<\/b> sentences supported/);
});

test("the page links the new versions of changed files", () => {
  // Any version from 3 on (the release that added these visuals) busts old caches.
  const version = (name) => Number(html.match(new RegExp(`${name}\\?v=(\\d+)`))?.[1] ?? 0);
  assert.ok(version("sections\\.css") >= 3);
  assert.ok(version("main\\.js") >= 3);
});
