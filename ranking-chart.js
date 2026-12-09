const svgNamespace = "http://www.w3.org/2000/svg";
const plotWidth = 1000;
const plotHeight = 32;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgElement(tag, attributes) {
  const node = document.createElementNS(svgNamespace, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function plotLine(className, x1, y1, x2, y2) {
  return svgElement("line", {
    class: className,
    x1,
    y1,
    x2,
    y2,
    "vector-effect": "non-scaling-stroke",
  });
}

function makeAxis(scaleMax, metric, ticks) {
  const axis = element("div", "ranking-chart-axis");
  const track = element("div", "ranking-chart-axis-track");
  const tickFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: metric.decimals });

  for (const position of ticks) {
    const tick = element("span", "ranking-chart-tick", tickFormat.format(scaleMax * position) + (metric.unit ?? ""));
    tick.style.setProperty("--tick-position", `${position * 100}%`);
    if (position === 0) tick.dataset.edge = "start";
    if (position === 1) tick.dataset.edge = "end";
    track.append(tick);
  }

  axis.setAttribute("aria-hidden", "true");
  axis.append(
    element("span", "ranking-chart-axis-label", "System"),
    track,
    element("span", "ranking-chart-axis-value", "Score"),
  );
  return axis;
}

function makePlot(value, interval, scaleMax, ticks) {
  const center = plotHeight / 2;
  const position = score => plotWidth * Math.min(1, Math.max(0, score / scaleMax));
  const plot = element("span", "ranking-chart-plot");
  const svg = svgElement("svg", {
    viewBox: `0 0 ${plotWidth} ${plotHeight}`,
    preserveAspectRatio: "none",
    "aria-hidden": "true",
    focusable: "false",
  });

  for (const tick of ticks) {
    const x = tick * plotWidth;
    svg.append(plotLine("ranking-chart-guide", x, 0, x, plotHeight));
  }

  svg.append(plotLine("ranking-chart-bar", 0, center, position(value), center));
  if (interval > 0) {
    const left = position(value - interval);
    const right = position(value + interval);
    const error = svgElement("g", { class: "ranking-chart-error" });
    error.append(
      plotLine("ranking-chart-whisker", left, center, right, center),
      plotLine("ranking-chart-cap", left, center - 6, left, center + 6),
      plotLine("ranking-chart-cap", right, center - 6, right, center + 6),
    );
    svg.append(error);
  }

  plot.append(svg);
  return plot;
}

export function renderRankingChart(container, { rows, metric, metricId, scaleMax, mode, onOpen, onHighlight }) {
  container.classList.add("ranking-chart");
  container.dataset.metric = metricId;
  container.dataset.mode = mode;
  container.dataset.direction = metric.direction;

  if (!rows.length) {
    container.replaceChildren(element("p", "ranking-chart-empty", "No matching scores."));
    return;
  }

  const content = document.createDocumentFragment();
  const divisions = scaleMax === 5 ? 5 : 4;
  const ticks = Array.from({ length: divisions + 1 }, (_, index) => index / divisions);
  content.append(makeAxis(scaleMax, metric, ticks));
  const format = value => value.toFixed(metric.decimals) + (metric.unit ?? "");
  let hoveredModel = null;
  let focusedModel = null;
  let highlightedModel = null;

  function updateHighlight() {
    const active = hoveredModel ?? focusedModel;
    if (active === highlightedModel) return;
    highlightedModel = active;
    onHighlight?.(active);
  }

  rows.forEach((row, index) => {
    const interval = mode === "interval" && Number.isFinite(row.interval) ? row.interval : undefined;
    const score = format(row.value);
    const variation = interval === undefined ? "" : ` ± ${format(interval)}`;
    const button = element("button", "ranking-chart-row");
    button.type = "button";
    button.dataset.modelId = row.id;
    button.dataset.access = row.access;
    button.style.setProperty("--row-index", index);
    button.classList.toggle("is-leading", row.rank === 1);
    button.setAttribute("aria-label", `View ${row.name}, rank ${row.rank}, ${metric.label} ${score}${variation}`);

    const name = element("span", "ranking-chart-name", row.name);
    name.title = row.name;
    button.append(
      name,
      makePlot(row.value, interval, scaleMax, ticks),
      element("span", "ranking-chart-value", score),
    );

    button.addEventListener("pointerenter", () => {
      hoveredModel = row.id;
      updateHighlight();
    });
    button.addEventListener("pointerleave", () => {
      hoveredModel = null;
      updateHighlight();
    });
    button.addEventListener("focus", () => {
      focusedModel = row.id;
      updateHighlight();
    });
    button.addEventListener("blur", () => {
      focusedModel = null;
      updateHighlight();
    });
    button.addEventListener("click", () => onOpen?.(row.id));
    content.append(button);
  });

  container.replaceChildren(content);
}
