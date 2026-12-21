// Turns a results table into a horizontal bar chart (inline SVG string).
// The numbers are read from the table itself, so chart and table cannot differ.
// Pure functions only; results-chart.js reads the DOM and passes plain rows in.

const W = 420;
const PAD = 8;
const BAR_MAX = 330; // length of a bar at value 1
const ROW_H = 62;
const TOP = 34; // room for the legend

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * rows: [{ label, cells: ["0.48", "0.43"], strong }] from the table body.
 * Rows whose cells are not all numbers are skipped.
 */
export function extractChartData(headers, rows) {
  const series = headers.slice(1);
  const data = [];
  for (const row of rows) {
    const values = row.cells.map((c) => Number.parseFloat(c));
    if (values.length !== series.length || values.some((v) => !Number.isFinite(v))) continue;
    data.push({ label: row.label, values, highlight: Boolean(row.strong) });
  }
  return { series, rows: data };
}

export function chartSummary({ series, rows }) {
  const parts = rows.map((r) => `${r.label}: ${r.values.map((v, i) => `${series[i]} ${v}`).join(", ")}`);
  return `Bar chart comparing ${series.join(" and ")} for each feature set. ${parts.join(". ")}.`;
}

export function chartSvg(data) {
  const { series, rows } = data;
  if (!rows.length) return "";
  const n = series.length;
  const barH = Math.min(14, Math.floor(30 / n));
  const height = TOP + rows.length * ROW_H;
  const out = [`<svg viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(chartSummary(data))}" xmlns="http://www.w3.org/2000/svg">`];
  series.forEach((name, i) => {
    const x = PAD + i * 170;
    out.push(`<rect class="c-s${i}" x="${x}" y="8" width="12" height="12" rx="3"/><text class="c-leg" x="${x + 18}" y="18">${esc(name)}</text>`);
  });
  rows.forEach((row, r) => {
    const y = TOP + r * ROW_H;
    if (row.highlight) out.push(`<rect class="c-hi" x="0.5" y="${y - 2}" width="${W - 1}" height="${ROW_H - 4}" rx="8"/>`);
    out.push(`<text class="c-label${row.highlight ? " c-strong" : ""}" x="${PAD}" y="${y + 14}">${esc(row.label)}</text>`);
    row.values.forEach((v, i) => {
      const by = y + 22 + i * (barH + 3);
      const len = Math.max(2, Math.round(Math.min(Math.max(v, 0), 1) * BAR_MAX));
      out.push(`<rect class="c-s${i}" x="${PAD}" y="${by}" width="${len}" height="${barH}" rx="3"/><text class="c-val" x="${PAD + len + 6}" y="${by + barH - 2}">${esc(v)}</text>`);
    });
  });
  out.push("</svg>");
  return out.join("");
}
