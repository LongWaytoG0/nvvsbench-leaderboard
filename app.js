import { metricGroups, metrics, models, results, uncertaintyLabels } from "./data/benchmark.js";
import { renderRankingChart } from "./ranking-chart.js";
import { initHeroWave } from "./hero-wave.js?v=2";
import { initVisitorMap } from "./visitors.js?v=2";

const modelIndex = new Map(models.map(model => [model.id, model]));
const languageNames = { en: "English", zh: "Chinese" };
const controlNames = { prompt: "Prompt-based", tag: "Tag-based" };
const evaluationNames = { human: "Human listening", objective: "Objective", llm: "LLM evaluation" };
const accessNames = { open: "Open-source", commercial: "Commercial" };
const state = { evaluation: "human", lang: "en", control: "prompt", metric: "pe", reversed: false, query: "" };

const metricSelect = document.querySelector("#metric-select");
const search = document.querySelector("#model-search");
const chart = document.querySelector("#metric-chart");
const chartTitle = document.querySelector("#chart-title");
const chartDirection = document.querySelector("#chart-direction");
const chartSummary = document.querySelector("#chart-summary");
const intervalToggle = document.querySelector("#show-intervals");
const table = document.querySelector("#ranking-table");
const resultCount = document.querySelector("#result-count");
const rankingNote = document.querySelector("#ranking-note");
const exportButton = document.querySelector("#download-csv");
const dialog = document.querySelector("#model-dialog");
const compareButton = document.querySelector("#compare-models");
const compareCount = document.querySelector("#compare-count");
const compareDialog = document.querySelector("#compare-dialog");
const selectedModels = new Set();
const compareLimit = 3;
const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function cohortMetrics() {
  return metricGroups[state.evaluation][state.control].filter(id =>
    (id !== "wer" || state.lang === "en") && (id !== "cer" || state.lang === "zh")
  );
}

function defaultMetric() {
  if (state.evaluation !== "objective") return "pe";
  return state.control === "prompt" ? "clap" : "f1";
}

function selectMetric(id, reversed = false) {
  state.metric = id;
  state.reversed = reversed;
  metricSelect.value = id;
  renderResults();
}

function renderControls() {
  for (const key of ["evaluation", "lang", "control"]) {
    for (const button of document.querySelectorAll(`[data-${key}]`)) {
      button.setAttribute("aria-pressed", String(button.dataset[key] === state[key]));
    }
  }

  const available = cohortMetrics();
  if (!available.includes(state.metric)) state.metric = defaultMetric();
  metricSelect.replaceChildren(...available.map(id => {
    const option = element("option", metrics[id].label);
    option.value = id;
    return option;
  }));
  metricSelect.value = state.metric;
  moveEvaluationIndicator();
}

function moveEvaluationIndicator() {
  const active = document.querySelector('.evaluation-nav [aria-pressed="true"]');
  const indicator = document.querySelector(".evaluation-indicator");
  indicator.style.width = `${active.offsetWidth}px`;
  indicator.style.transform = `translateX(${active.offsetLeft}px)`;
}

function compareModels(a, b, reversed = false) {
  const first = a.values[state.metric];
  const second = b.values[state.metric];
  if (!Number.isFinite(first)) return Number.isFinite(second) ? 1 : a.model.localeCompare(b.model);
  if (!Number.isFinite(second)) return -1;
  const difference = metrics[state.metric].direction === "asc" ? first - second : second - first;
  return (reversed ? -difference : difference) || modelIndex.get(a.model).name.localeCompare(modelIndex.get(b.model).name);
}

function modelMatches(row) {
  const model = modelIndex.get(row.model);
  return [model.name, ...(model.aliases || [])].some(name => name.toLowerCase().includes(state.query));
}

function currentResults() {
  const cohort = results.filter(row =>
    row.lang === state.lang &&
    row.evaluation === state.evaluation &&
    modelIndex.get(row.model).control === state.control
  ).sort((a, b) => compareModels(a, b));

  const ranks = new Map();
  let previous;
  let rank;
  cohort.forEach((row, index) => {
    const value = row.values[state.metric];
    if (!Number.isFinite(value)) return;
    if (value !== previous) rank = index + 1;
    ranks.set(row.model, rank);
    previous = value;
  });

  const visible = cohort.filter(modelMatches);
  return { cohort, visible, ranks };
}

function formatNumber(id, value) {
  return Number.isFinite(value) ? value.toFixed(metrics[id].decimals) : "—";
}

function displayScore(id, value) {
  const formatted = formatNumber(id, value);
  return Number.isFinite(value) ? formatted + (metrics[id].unit || "") : formatted;
}

function modelButton(row, className) {
  const button = element("button", modelIndex.get(row.model).name, className);
  button.type = "button";
  button.title = `View ${button.textContent} metrics`;
  button.addEventListener("click", () => showModel(row));
  return button;
}

function highlightModel(id) {
  for (const row of document.querySelectorAll("#metric-chart [data-model-id], #ranking-table tr[data-model-id]")) {
    row.classList.toggle("is-highlighted", row.dataset.modelId === id);
  }
}

function chartMaximum(cohort, showIntervals) {
  const id = state.metric;
  if (state.evaluation !== "objective" || id.startsWith("dnsmos")) return 5;
  if (["clap", "coverage", "precision", "recall", "f1"].includes(id)) return 1;
  const max = Math.max(.0001, ...cohort.map(row =>
    (row.values[id] || 0) + (showIntervals ? row.uncertainty?.[id] || 0 : 0)
  ));
  const targetStep = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const step = [1, 2, 2.5, 5, 10].find(candidate => candidate * magnitude >= targetStep) ?? 10;
  return 4 * step * magnitude;
}

function renderChart(cohort, visible, ranks) {
  const id = state.metric;
  const metric = metrics[id];
  const rows = visible.filter(row => Number.isFinite(row.values[id]));
  const hasIntervals = rows.some(row => Number.isFinite(row.uncertainty?.[id]));
  intervalToggle.disabled = !hasIntervals;
  const showIntervals = intervalToggle.checked && hasIntervals;
  chartTitle.textContent = id === "pe" ? "NVV perceptual effect" : metric.label;
  chartDirection.textContent = metric.direction === "asc" ? "↓ Lower is better" : "↑ Higher is better";
  chartSummary.textContent = showIntervals
    ? `${metric.description} Whiskers show the ${uncertaintyLabels[state.evaluation].toLowerCase()}.`
    : metric.description;
  renderRankingChart(chart, {
    rows: rows.map(row => ({
      id: row.model,
      name: modelIndex.get(row.model).name,
      access: modelIndex.get(row.model).access,
      value: row.values[id],
      interval: row.uncertainty?.[id],
      rank: ranks.get(row.model)
    })),
    metric,
    metricId: id,
    scaleMax: chartMaximum(cohort, showIntervals),
    mode: showIntervals ? "interval" : "rank",
    onOpen: id => showModel(rows.find(row => row.model === id)),
    onHighlight: highlightModel
  });

  const best = rows[0];
  const leaderScore = document.querySelector("#leader-score");
  const leaderAccess = document.querySelector("#leader-access");
  leaderScore.textContent = displayScore(id, best?.values[id]);
  document.querySelector("#leader-model").textContent = best ? modelIndex.get(best.model).name : "No matching models";
  leaderAccess.hidden = !best;
  leaderAccess.textContent = best ? accessNames[modelIndex.get(best.model).access] : "";
  document.querySelector("#metric-cohort").textContent = `${visible.length} / ${cohort.length}`;
  document.querySelector("#metric-language").textContent = languageNames[state.lang];
  document.querySelector("#metric-control").textContent = controlNames[state.control];
  if (!prefersReducedMotion.matches) {
    leaderScore.getAnimations().forEach(animation => animation.cancel());
    leaderScore.animate([{ opacity: .5, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], {
      duration: 240, easing: "ease-out"
    });
  }
}

function updateCompareControls() {
  const count = selectedModels.size;
  compareButton.disabled = count < 2;
  compareButton.title = count < 2 ? "Select 2–3 models in the table" : "Show selected models side by side";
  compareCount.hidden = count === 0;
  compareCount.textContent = String(count);
  for (const input of table.querySelectorAll(".compare-check")) {
    input.checked = selectedModels.has(input.value);
    input.disabled = count >= compareLimit && !input.checked;
    input.closest("tr").classList.toggle("is-selected", input.checked);
  }
}

function renderTable(rows, ranks) {
  const columns = cohortMetrics();
  const heading = element("tr");
  for (const label of ["", "Rank", "Model"]) {
    const cell = element("th", label);
    cell.scope = "col";
    if (!label) cell.setAttribute("aria-label", "Select for comparison");
    heading.append(cell);
  }

  const focusMetric = document.activeElement?.dataset.sort;
  let restoreFocus;
  for (const id of columns) {
    const metric = metrics[id];
    const naturalDirection = metric.direction === "asc" ? "ascending" : "descending";
    const ascending = (naturalDirection === "ascending") !== (id === state.metric && state.reversed);
    const cell = element("th");
    cell.scope = "col";
    if (id === state.metric) cell.setAttribute("aria-sort", ascending ? "ascending" : "descending");

    const button = element("button", metric.label, "metric-sort");
    button.type = "button";
    button.dataset.sort = id;
    button.title = `${metric.description} ${metric.direction === "asc" ? "Lower is better." : "Higher is better."}`;
    button.setAttribute("aria-label", `Sort by ${metric.label}`);
    const arrow = element("span", metric.direction === "asc" ? "↓" : "↑");
    arrow.setAttribute("aria-hidden", "true");
    button.append(arrow);
    button.addEventListener("click", () => selectMetric(id, id === state.metric && !state.reversed));
    cell.append(button);
    heading.append(cell);
    if (focusMetric === id) restoreFocus = button;
  }
  table.tHead.replaceChildren(heading);

  const body = table.tBodies[0];
  body.replaceChildren();
  if (!rows.length) {
    const empty = body.insertRow().insertCell();
    empty.colSpan = columns.length + 3;
    empty.className = "table-empty";
    empty.textContent = "No models match your search.";
  }
  for (const row of rows) {
    const tr = body.insertRow();
    tr.dataset.modelId = row.model;
    const compareCell = tr.insertCell();
    const input = element("input", undefined, "compare-check");
    input.type = "checkbox";
    input.value = row.model;
    input.setAttribute("aria-label", `Compare ${modelIndex.get(row.model).name}`);
    input.addEventListener("change", () => {
      if (input.checked) selectedModels.add(row.model);
      else selectedModels.delete(row.model);
      updateCompareControls();
    });
    compareCell.append(input);
    const rank = ranks.get(row.model);
    const rankValue = element("span", rank ?? "—", rank === 1 ? "rank-one rank-number" : "rank-number");
    tr.insertCell().append(rankValue);
    tr.addEventListener("pointerenter", () => highlightModel(row.model));
    tr.addEventListener("pointerleave", () => highlightModel(null));
    tr.addEventListener("focusin", () => highlightModel(row.model));
    tr.addEventListener("focusout", event => {
      if (!tr.contains(event.relatedTarget)) highlightModel(null);
    });

    const name = element("th");
    name.scope = "row";
    const access = element("span", accessNames[modelIndex.get(row.model).access], "access-chip");
    access.dataset.access = modelIndex.get(row.model).access;
    name.append(modelButton(row, "model-link"), access);
    tr.append(name);

    for (const id of columns) {
      const cell = tr.insertCell();
      cell.textContent = displayScore(id, row.values[id]);
      if (id === state.metric) cell.classList.add("selected-metric");
    }
  }
  updateCompareControls();
  restoreFocus?.focus({ preventScroll: true });
}

function renderResults() {
  const { cohort, visible, ranks } = currentResults();
  const inCohort = new Set(cohort.map(row => row.model));
  for (const id of selectedModels) {
    if (!inCohort.has(id)) selectedModels.delete(id);
  }
  const ordered = state.reversed ? [...visible].sort((a, b) => compareModels(a, b, true)) : visible;
  resultCount.textContent = `${visible.length} of ${cohort.length} systems · ${languageNames[state.lang]}`;
  rankingNote.textContent = "Select up to three models to compare. Tied scores share a rank.";
  exportButton.disabled = visible.length === 0;
  renderChart(cohort, visible, ranks);
  renderTable(ordered, ranks);
}

function showComparison() {
  const { cohort } = currentResults();
  const rows = [...selectedModels].map(id => cohort.find(row => row.model === id)).filter(Boolean);
  if (rows.length < 2) return;
  const comparisonTable = document.querySelector("#comparison-table");
  document.querySelector("#compare-context").textContent =
    `${languageNames[state.lang]} · ${controlNames[state.control]} · ${evaluationNames[state.evaluation]}`;

  const header = element("tr");
  for (const label of ["Metric", ...rows.map(row => modelIndex.get(row.model).name)]) {
    const cell = element("th", label);
    cell.scope = "col";
    header.append(cell);
  }
  comparisonTable.tHead.replaceChildren(header);
  const body = comparisonTable.tBodies[0];
  body.replaceChildren();
  for (const id of cohortMetrics()) {
    const tr = body.insertRow();
    const label = element("th", metrics[id].label);
    label.scope = "row";
    tr.append(label);
    const values = rows.map(row => row.values[id]);
    const reduce = metrics[id].direction === "asc" ? Math.min : Math.max;
    const best = reduce(...values.filter(Number.isFinite));
    for (const value of values) {
      const cell = tr.insertCell();
      cell.textContent = displayScore(id, value);
      cell.classList.toggle("comparison-best", Number.isFinite(value) && value === best);
    }
  }
  compareDialog.showModal();
}

function showModel(row) {
  const model = modelIndex.get(row.model);
  document.querySelector("#model-title").textContent = model.name;
  document.querySelector("#model-context").textContent =
    `${languageNames[row.lang]} · ${controlNames[model.control]} · ${evaluationNames[row.evaluation]}`;
  const measurements = document.querySelector("#model-metrics");
  measurements.replaceChildren();
  for (const id of cohortMetrics()) {
    const item = element("div");
    const label = element("dt", metrics[id].label);
    label.title = metrics[id].description;
    const margin = row.uncertainty?.[id];
    const interval = Number.isFinite(margin) ? ` ± ${displayScore(id, margin)}` : "";
    item.append(label, element("dd", displayScore(id, row.values[id]) + interval));
    measurements.append(item);
  }
  document.querySelector("#model-uncertainty").textContent = `${uncertaintyLabels[row.evaluation]} where provided in the paper.`;
  if (!dialog.open) dialog.showModal();
}

function downloadCSV() {
  const { visible, ranks } = currentResults();
  const ordered = state.reversed ? [...visible].sort((a, b) => compareModels(a, b, true)) : visible;
  const columns = cohortMetrics();
  const header = ["Rank", "Model", "Access", ...columns.map(id => metrics[id].label + (metrics[id].unit ? ` (${metrics[id].unit})` : ""))];
  const rows = ordered.map(row => [
    ranks.get(row.model),
    modelIndex.get(row.model).name,
    accessNames[modelIndex.get(row.model).access],
    ...columns.map(id => Number.isFinite(row.values[id]) ? formatNumber(id, row.values[id]) : "")
  ]);
  const csv = [header, ...rows].map(row =>
    row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")
  ).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = element("a");
  anchor.href = url;
  anchor.download = `nvv-superbench-${state.evaluation}-${state.lang}-${state.control}-${state.metric}.csv`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function installExplorer() {
  for (const key of ["evaluation", "lang", "control"]) {
    for (const button of document.querySelectorAll(`[data-${key}]`)) {
      button.addEventListener("click", () => {
        if (state[key] === button.dataset[key]) return;
        state[key] = button.dataset[key];
        if (key === "evaluation") state.metric = defaultMetric();
        if (key === "lang" && ["wer", "cer"].includes(state.metric)) {
          state.metric = state.lang === "en" ? "wer" : "cer";
        }
        state.reversed = false;
        renderControls();
        renderResults();
      });
    }
  }
  metricSelect.addEventListener("change", () => selectMetric(metricSelect.value));
  search.addEventListener("input", () => {
    state.query = search.value.toLowerCase().trim();
    renderResults();
  });
  exportButton.addEventListener("click", downloadCSV);
  intervalToggle.addEventListener("change", () => {
    const { cohort, visible, ranks } = currentResults();
    renderChart(cohort, visible, ranks);
    highlightModel(null);
  });
  compareButton.addEventListener("click", showComparison);
  compareDialog.querySelector(".close-dialog").addEventListener("click", () => compareDialog.close());
  compareDialog.addEventListener("click", event => {
    if (event.target === compareDialog) compareDialog.close();
  });
  document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  renderControls();
  renderResults();
  new ResizeObserver(moveEvaluationIndicator).observe(document.querySelector(".evaluation-nav"));
}

installExplorer();
initHeroWave(document.querySelector("#hero-wave"));
initVisitorMap();
