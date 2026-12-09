const svgNamespace = "http://www.w3.org/2000/svg";
const mapUrl = new URL("./assets/visitor-world.json", import.meta.url);
const visitsUrl = new URL("./api/visits", import.meta.url);
const number = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const region = new Intl.DisplayNames("en", { type: "region" });
const dayLabel = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const timeLabel = new Intl.DateTimeFormat("en", {
  month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC",
});

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error("Visitor map service is unavailable");
  return response.json();
}

const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

async function fetchVisits() {
  try {
    await fetch(visitsUrl, {
      method: "POST",
      keepalive: true,
      signal: AbortSignal.timeout(3500),
    });
  } catch {
    // Existing statistics can still be displayed when this visit cannot be recorded.
  }
  const data = await fetchJson(visitsUrl, { cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (!isCount(data?.total) || !isCount(data.last30Days) || !Array.isArray(data.countries)) {
    throw new Error("Visitor statistics are invalid");
  }
  const countries = data.countries.filter((entry) =>
    typeof entry?.code === "string" && /^[A-Z]{2}$/.test(entry.code) &&
    entry.code !== "ZZ" && isCount(entry.count) && entry.count > 0
  );
  const recentDays = Array.isArray(data.recentDays) ? data.recentDays.filter((entry) =>
    typeof entry?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
    !Number.isNaN(Date.parse(entry.date)) && isCount(entry.count)
  ) : [];
  return { ...data, countries, recentDays };
}

function buildAtlas(container) {
  container.innerHTML = `
    <div class="visitor-atlas__toolbar">
      <h3>Visitor locations</h3>
      <div class="visitor-atlas__period" role="group" aria-label="Visitor statistics period">
        <button type="button" data-period="all" aria-pressed="true" disabled>All time</button>
        <button type="button" data-period="recent" aria-pressed="false" disabled>Last 30 days</button>
      </div>
    </div>
    <div class="visitor-atlas__body">
      <div class="visitor-atlas__map-area">
        <div class="visitor-atlas__viewport"></div>
        <div class="visitor-atlas__caption">
          <span class="visitor-atlas__legend" hidden><i></i><i></i><i></i> Visits per country or region</span>
          <a href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noopener noreferrer">Natural Earth</a>
        </div>
      </div>
      <div class="visitor-atlas__aside">
        <div class="visitor-atlas__ranking">
          <h4>Top countries and regions</h4>
          <div class="visitor-atlas__entries"><p class="visitor-atlas__empty">Loading visitor data…</p></div>
        </div>
        <div class="visitor-atlas__trend" hidden></div>
      </div>
    </div>`;
  return {
    viewport: container.querySelector(".visitor-atlas__viewport"),
    legend: container.querySelector(".visitor-atlas__legend"),
    entries: container.querySelector(".visitor-atlas__entries"),
    trend: container.querySelector(".visitor-atlas__trend"),
    controls: [...container.querySelectorAll("[data-period]")],
  };
}

function createMap(viewport, geometry) {
  const { width, height, land } = geometry;
  const svg = svgElement("svg", {
    class: "visitor-atlas__svg",
    viewBox: `0 0 ${width} ${height}`,
    role: "group",
    "aria-label": "World map showing leaderboard visits",
  });
  const defs = svgElement("defs");
  const clip = svgElement("clipPath", { id: "visitor-land-mask" });
  for (const path of land) {
    clip.append(svgElement("path", { d: path, "clip-rule": "evenodd" }));
  }
  const pattern = svgElement("pattern", { id: "visitor-land-dots", width: 6, height: 6, patternUnits: "userSpaceOnUse" });
  pattern.append(svgElement("circle", { cx: 3, cy: 3, r: 1.25, class: "visitor-atlas__land-dot" }));
  defs.append(clip, pattern);
  const grid = svgElement("path", {
    class: "visitor-atlas__grid",
    "aria-hidden": "true",
    d: "M12 77H948 M12 138.5H948 M12 200H948 M12 261.5H948 M12 323H948 " +
       "M129 15.5V384.5 M246 15.5V384.5 M363 15.5V384.5 M480 15.5V384.5 " +
       "M597 15.5V384.5 M714 15.5V384.5 M831 15.5V384.5",
  });
  const landDots = svgElement("rect", {
    width, height, fill: "url(#visitor-land-dots)", "clip-path": "url(#visitor-land-mask)", "aria-hidden": "true",
  });
  const layer = svgElement("g");
  svg.append(defs, grid, landDots, layer);
  const tooltip = element("span", "visitor-atlas__tooltip");
  tooltip.hidden = true;
  tooltip.setAttribute("aria-hidden", "true");
  viewport.replaceChildren(svg, tooltip);

  const markerIndex = new Map();
  let active;
  function hideTooltip(code) {
    if (code && active !== code) return;
    markerIndex.get(active)?.marker.classList.remove("visitor-atlas__marker--active");
    active = undefined;
    tooltip.hidden = true;
  }
  function showTooltip(code) {
    const markerData = markerIndex.get(code);
    if (!markerData) return;
    const { x, y, marker, label } = markerData;
    hideTooltip();
    active = code;
    marker.classList.add("visitor-atlas__marker--active");
    tooltip.textContent = label;
    const svgBox = svg.getBoundingClientRect();
    const box = viewport.getBoundingClientRect();
    tooltip.style.left = `${svgBox.left - box.left + svgBox.width * x / width}px`;
    tooltip.style.top = `${svgBox.top - box.top + svgBox.height * y / height}px`;
    tooltip.dataset.align = x < width * 0.22 ? "start" : x > width * 0.78 ? "end" : "center";
    tooltip.dataset.below = String(y < height * 0.21);
    tooltip.hidden = false;
  }
  viewport.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".visitor-atlas__marker")) hideTooltip();
  });
  return { geometry, layer, markerIndex, showTooltip, hideTooltip, viewport };
}

function renderMarkers(map, countries) {
  const { anchors } = map.geometry;
  const mapped = countries.filter(({ code }) => Object.hasOwn(anchors, code));
  map.hideTooltip();
  map.layer.replaceChildren();
  map.markerIndex.clear();
  if (!mapped.length) return;
  const maxCount = Math.max(...mapped.map(({ count }) => count));
  for (const { code, count } of mapped) {
    const [x, y] = anchors[code];
    const radius = 3.5 + 13.5 * Math.sqrt(count / maxCount);
    const label = `${region.of(code)} · ${number.format(count)} ${count === 1 ? "visit" : "visits"}`;
    const marker = svgElement("g", {
      class: "visitor-atlas__marker",
      transform: `translate(${x} ${y})`,
      tabindex: "0",
      role: "img",
      "aria-label": label,
    });
    const dot = svgElement("g", { class: "visitor-atlas__bubble" });
    dot.append(
      svgElement("circle", { class: "visitor-atlas__ring", r: radius + 4 }),
      svgElement("circle", { class: "visitor-atlas__halo", r: radius }),
      svgElement("circle", { class: "visitor-atlas__core", r: Math.max(2.2, radius * 0.45) }),
    );
    marker.append(svgElement("circle", { r: Math.max(9, radius + 4), fill: "transparent" }), dot);
    map.markerIndex.set(code, { x, y, marker, label });
    marker.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "touch") map.showTooltip(code);
    });
    marker.addEventListener("pointerleave", (event) => {
      if (event.pointerType !== "touch" && document.activeElement !== marker) map.hideTooltip(code);
    });
    marker.addEventListener("pointerup", (event) => {
      if (event.pointerType === "touch") map.showTooltip(code);
    });
    marker.addEventListener("focus", () => map.showTooltip(code));
    marker.addEventListener("blur", () => map.hideTooltip(code));
    marker.addEventListener("keydown", (event) => {
      if (event.key === "Escape") map.hideTooltip(code);
    });
    map.layer.append(marker);
  }
}

function renderRankings(container, map, countries, total, scope) {
  if (!countries.length) {
    const message = total
      ? "These visits do not have country or region data."
      : scope === "recent" ? "No visits recorded in the last 30 days." : "No visits recorded yet.";
    container.replaceChildren(element("p", "visitor-atlas__empty", message));
    return;
  }
  const list = element("ol", "visitor-atlas__countries");
  for (const { code, count } of countries.slice(0, 6)) {
    const item = element("li");
    const mapped = map?.markerIndex.has(code);
    const row = element(mapped ? "button" : "div", "visitor-atlas__country");
    const country = region.of(code);
    row.append(element("span", "visitor-atlas__country-name", country));
    row.append(element("strong", "visitor-atlas__country-count", number.format(count)));
    const track = element("span", "visitor-atlas__share");
    track.setAttribute("aria-hidden", "true");
    const fill = element("i");
    fill.style.width = `${Math.min(100, total ? count / total * 100 : 0)}%`;
    track.append(fill);
    row.append(track);
    if (mapped) {
      row.type = "button";
      row.setAttribute("aria-label", `${country}, ${number.format(count)} visits, ${percent.format(total ? count / total : 0)} of the displayed period. Show on map.`);
      row.addEventListener("click", () => {
        map.viewport.scrollIntoView({ block: "nearest" });
        map.showTooltip(code);
      });
      row.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "touch") map.showTooltip(code);
      });
      row.addEventListener("pointerleave", () => {
        if (document.activeElement !== row) map.hideTooltip(code);
      });
      row.addEventListener("focus", () => map.showTooltip(code));
      row.addEventListener("blur", () => map.hideTooltip(code));
      row.addEventListener("keydown", (event) => {
        if (event.key === "Escape") map.hideTooltip(code);
      });
    }
    item.append(row);
    list.append(item);
  }
  container.replaceChildren(list);
}

function renderTrend(container, daily, total) {
  if (!daily.length) return;
  container.hidden = false;
  const header = element("div", "visitor-atlas__trend-heading");
  header.append(
    element("h4", null, "Daily visits"),
    element("strong", null, number.format(total)),
  );
  const chart = svgElement("svg", {
    class: "visitor-atlas__trend-chart",
    viewBox: `0 0 ${daily.length * 8} 38`,
    role: "img",
    "aria-label": `${number.format(total)} visits in the last 30 days. Daily counts from ${daily[0].date} to ${daily.at(-1).date} UTC.`,
  });
  const max = Math.max(1, ...daily.map(({ count }) => count));
  daily.forEach(({ date, count }, index) => {
    const height = Math.max(1, count / max * 37);
    const bar = svgElement("rect", {
      x: index * 8, y: 38 - height, width: 5.5, height, rx: 1,
      class: count ? "visitor-atlas__trend-bar" : "visitor-atlas__trend-zero",
    });
    const title = svgElement("title");
    title.textContent = `${date} UTC · ${number.format(count)} ${count === 1 ? "visit" : "visits"}`;
    bar.append(title);
    chart.append(bar);
  });
  const labels = element("div", "visitor-atlas__trend-labels");
  labels.append(
    element("span", null, dayLabel.format(new Date(daily[0].date))),
    element("span", null, dayLabel.format(new Date(daily.at(-1).date))),
  );
  container.replaceChildren(header, chart, labels);
}

function renderScope(view, map, visits, scope) {
  const isRecent = scope === "recent";
  const count = isRecent ? "last30Days" : "count";
  const total = isRecent ? visits.last30Days : visits.total;
  const countries = visits.countries
    .filter((country) => country[count] > 0)
    .map((country) => ({ code: country.code, count: country[count] }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  if (map) renderMarkers(map, countries);
  view.legend.hidden = !map?.markerIndex.size;
  renderRankings(view.entries, map, countries, total, scope);
  for (const button of view.controls) {
    button.setAttribute("aria-pressed", String(button.dataset.period === scope));
  }
}

export async function initVisitorMap() {
  const container = document.querySelector("#visitor-map");
  const note = document.querySelector("#visit-note");
  if (!container || !note) return;
  const view = buildAtlas(container);
  const mapReady = fetchJson(mapUrl, { signal: AbortSignal.timeout(5000) })
    .then((geometry) => createMap(view.viewport, geometry))
    .catch(() => {
      view.viewport.replaceChildren(element("p", "visitor-atlas__empty", "The world map is unavailable."));
      return null;
    });

  if (container.dataset.visitorTracking === "disabled") {
    view.entries.replaceChildren(element("p", "visitor-atlas__empty", "Visit tracking is not connected on this site."));
    note.textContent = "The world map is available. Visitor counts require a statistics service.";
    await mapReady;
    return;
  }

  try {
    const visits = await fetchVisits();
    document.querySelector("#visits-total").textContent = number.format(visits.total);
    document.querySelector("#visits-countries").textContent = number.format(visits.countries.length);
    document.querySelector("#visits-recent").textContent = number.format(visits.last30Days);
    const refreshed = new Date(visits.updatedAt ?? NaN);
    const located = visits.countries.reduce((sum, country) => sum + country.count, 0);
    const labels = ["Counts page loads."];
    if (located < visits.total) labels.push("Totals include visits without country or region data.");
    if (visits.total && !Number.isNaN(refreshed.getTime())) labels.push(`Updated ${timeLabel.format(refreshed)} UTC.`);
    note.textContent = labels.join(" ");
    const map = await mapReady;
    renderTrend(view.trend, visits.recentDays, visits.last30Days);
    renderScope(view, map, visits, "all");
    const hasRecent = visits.recentDays.length > 0 || visits.countries.some(({ last30Days }) => isCount(last30Days));
    for (const button of view.controls) {
      button.disabled = button.dataset.period === "recent" && !hasRecent;
      button.addEventListener("click", () => renderScope(view, map, visits, button.dataset.period));
    }
  } catch {
    view.entries.replaceChildren(element("p", "visitor-atlas__empty", "Visitor statistics are unavailable."));
    note.textContent = "";
  }
}
