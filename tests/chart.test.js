// Pins the pure chart functions: data taken from a results table, the SVG
// (every number shown, accessible summary, escaped labels). No DOM needed.
// Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { chartSvg, chartSummary, extractChartData } from "../assets/js/chart.js";

const headers = ["Features", "Logistic regression", "GRU"];
const rows = [
  { label: "Old features, validation", cells: ["0.48", "0.43"], strong: false },
  { label: "Rotations + root, test accuracy", cells: ["0.888", "0.922"], strong: true },
  { label: "Not numbers", cells: ["n/a", "0.5"], strong: false },
];

test("chart data comes from the table cells, highlights the bold row and skips non-numeric rows", () => {
  const data = extractChartData(headers, rows);
  assert.deepEqual(data.series, ["Logistic regression", "GRU"]);
  assert.deepEqual(data.rows.map((r) => r.values), [[0.48, 0.43], [0.888, 0.922]]);
  assert.deepEqual(data.rows.map((r) => r.highlight), [false, true]);
});

test("the chart shows every table number and has an accessible summary", () => {
  const data = extractChartData(headers, rows);
  const svg = chartSvg(data);
  assert.match(svg, /role="img"/);
  for (const v of ["0.48", "0.43", "0.888", "0.922"]) assert.ok(svg.includes(`>${v}<`), v);
  assert.match(chartSummary(data), /Rotations \+ root, test accuracy: Logistic regression 0\.888, GRU 0\.922/);
  assert.equal(chartSvg({ series: [], rows: [] }), "");
});

test("labels are escaped in the SVG", () => {
  const data = extractChartData(["F", "A"], [{ label: 'x <b> & "y"', cells: ["0.5"] }]);
  const svg = chartSvg(data);
  assert.ok(!svg.includes("<b>"));
  assert.ok(svg.includes("&lt;b&gt; &amp; &quot;y&quot;"));
});
