// Case-study pages: builds a bar chart above the Results table from the table's own cells.
import { chartSvg, extractChartData } from "./chart.js";

function buildChart() {
  const table = document.querySelector(".study .table table");
  if (!table || document.querySelector(".chart-fig")) return;
  const headers = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
  const rows = [...table.querySelectorAll("tbody tr")].map((tr) => {
    const [first, ...rest] = [...tr.cells];
    return { label: first.textContent.trim(), strong: Boolean(first.querySelector("strong")), cells: rest.map((c) => c.textContent.trim()) };
  });
  const svg = chartSvg(extractChartData(headers, rows));
  if (!svg) return;
  const fig = document.createElement("figure");
  fig.className = "chart-fig";
  fig.innerHTML = `${svg}<figcaption>Same numbers as the table below. Validation rows are macro-F1; the highlighted row is test accuracy.</figcaption>`;
  table.closest(".table").before(fig);
}

if (typeof document !== "undefined") buildChart();
