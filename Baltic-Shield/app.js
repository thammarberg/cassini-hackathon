import { createChart } from "./chart.js";
import { coneError, createInterference } from "./interference.js";
import { createScenario } from "./scenario.js";

const byId = (id) => document.getElementById(id);
const all = (selector) => [...document.querySelectorAll(selector)];
const theme = (name) => getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim();
const labelAuth = { authenticated: "Authenticated", failed: "Failed", unreported: "Not reported" };
const shipGlyph = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-ship"></use></svg>';

async function loadJSON(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Could not load " + path);
  return response.json();
}

async function start() {
  const [data, geography] = await Promise.all([loadJSON("data.json"), loadJSON("assets/geography.json")]);
  const scenario = createScenario(data);
  const { duration, time, dateAt } = scenario;
  const wide = matchMedia("(min-width: 52rem)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { map, setBasemap } = createChart(geography, theme, reduced);
  const inputs = all("[data-layer]");
  const enabled = Object.fromEntries(inputs.map((input) => [input.dataset.layer, input.checked]));
  const layers = Object.fromEntries(["ships", "ais", "simulated", "sar", "bearings", "heat", "origin"].map((key) => [key, L.layerGroup()]));
  L.circleMarker(scenario.interference.position, {
    pane: "observations", className: "source-origin", radius: 7,
    color: theme("amber"), weight: 2, dashArray: "2 3", fillOpacity: 0,
  }).bindTooltip("Configured demo origin", { className: "sensor-label" }).addTo(layers.origin);
  const line = (key, options) => L.polyline([], { pane: "tracks", interactive: false, ...options }).addTo(layers[key]);
  const simulated = line("simulated", { color: theme("route"), dashArray: "7 7", weight: 4.5 });
  const ais = line("ais", { color: theme("ais"), weight: 3.2 });
  const sarLine = line("sar", { pane: "observations", color: theme("sar"), dashArray: "4 4", weight: 2 });
  const sar = L.marker([0, 0], {
    pane: "observations",
    icon: L.divIcon({ className: "sar-marker", html: "<span></span>", iconSize: [21, 21], iconAnchor: [10, 10] }),
  }).bindTooltip("", { className: "sensor-label" }).addTo(layers.sar);
  const shipIcon = L.divIcon({
    className: "ship-marker", html: shipGlyph + '<span class="ship-flag" aria-hidden="true"></span>',
    iconSize: [32, 32], iconAnchor: [16, 16],
  });

  const list = byId("vessel-list");
  const sort = byId("vessel-sort");
  const panel = byId("vessel-panel");
  const vesselButton = byId("vessels-button");
  const timeline = byId("timeline");
  const sarButton = byId("observation-time");
  let minute = scenario.initialMinute;
  let selected = null;
  let timer = null;
  let order = "";

  const boats = scenario.vessels.map((vessel) => {
    const marker = L.marker(vessel.ais[0], { icon: shipIcon, title: vessel.name }).addTo(layers.ships);
    marker.bindTooltip(vessel.name, { direction: "top", offset: [0, -13], className: "ship-label" });
    const item = document.createElement("li");
    const row = document.createElement("button");
    row.type = "button";
    row.className = "vessel-row";
    row.innerHTML = '<span class="vessel-icon" aria-hidden="true">' + shipGlyph + '</span><span><span class="vessel-name"></span><span class="vessel-type"></span></span><span class="vessel-status"></span>';
    row.querySelector(".vessel-name").textContent = vessel.name;
    row.querySelector(".vessel-type").textContent = vessel.type;
    item.append(row);
    const boat = { vessel, marker, item, row, status: row.querySelector(".vessel-status"), aoa: null };
    marker.on("click", () => select(boat));
    row.addEventListener("click", () => {
      if (!wide.matches) setPanel(false);
      select(boat);
    });
    return boat;
  });
  const updateInterference = createInterference(scenario.interference, boats, layers.bearings, layers.heat);

  function sortBoats() {
    const sorted = [...boats].sort((a, b) => {
      if (sort.value === "type") return a.vessel.type.localeCompare(b.vessel.type) || a.vessel.name.localeCompare(b.vessel.name);
      if (sort.value === "speed") return b.state.speed - a.state.speed || a.vessel.name.localeCompare(b.vessel.name);
      if (sort.value === "flag") return Number(b.state.flagged) - Number(a.state.flagged) || a.vessel.name.localeCompare(b.vessel.name);
      return a.vessel.name.localeCompare(b.vessel.name);
    });
    const nextOrder = sorted.map(({ vessel }) => vessel.id).join(",");
    if (order !== nextOrder) {
      const focused = document.activeElement;
      list.append(...sorted.map(({ item }) => item));
      if (list.contains(focused)) focused.focus({ preventScroll: true });
      order = nextOrder;
    }
  }

  function setPanel(open) {
    panel.hidden = !open;
    vesselButton.setAttribute("aria-expanded", open);
  }

  function fit(bounds, maxZoom) {
    const right = wide.matches && !panel.hidden ? panel.offsetWidth + 36 : 20;
    map.fitBounds(bounds, { maxZoom, paddingTopLeft: [20, 72], paddingBottomRight: [right, 80], animate: false });
  }

  function select(boat) {
    selected?.marker.closeTooltip();
    selected = boat;
    render();
    boat.marker.openTooltip();
    const { vessel } = boat;
    const points = [...vessel.ais, ...(enabled.simulated ? vessel.simulatedRoute || vessel.ais : []),
      ...(enabled.sar && vessel.sar ? [vessel.sar.position] : [])];
    fit(L.latLngBounds(points).pad(.27), 9);
    renderFlagEvents();
  }

  function renderFlagEvents() {
    const events = byId("flag-events");
    const marks = byId("flag-marks");
    events.replaceChildren();
    marks.replaceChildren();
    if (!enabled.source || !enabled.flags || !selected) return;
    for (const { at, active } of scenario.flagEvents(selected.vessel)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = time(at) + " UTC · " + (active ? "Flag raised" : "Flag cleared");
      button.addEventListener("click", () => jump(at));
      events.append(button);
      const mark = document.createElement("span");
      mark.className = active ? "flag-raised" : "flag-cleared";
      mark.style.left = 100 * at / duration + "%";
      marks.append(mark);
    }
  }

  function renderSelection(sourceOn) {
    const { vessel, state, aoa } = selected || {};
    const observation = enabled.sar ? vessel?.sar : null;
    ais.setLatLngs(vessel?.ais || []);
    simulated.setLatLngs(vessel ? vessel.simulatedRoute || vessel.ais : []);
    if (observation) {
      sar.setLatLng(observation.position).setTooltipContent(vessel.name + " · SAR · " + time(observation.minute) + " UTC");
      sarLine.setLatLngs(minute === observation.minute && enabled.ais ? [state.position, observation.position] : []);
    }
    sarButton.disabled = !observation;
    byId("observation-mark").hidden = !observation;
    if (observation) timeline.parentElement.style.setProperty("--observation", 100 * observation.minute / duration + "%");
    byId("vessel-detail").hidden = !vessel;
    byId("selection-hint").hidden = !!vessel;
    if (!vessel) return;
    const offset = observation && L.latLng(scenario.trackAt(vessel, observation.minute).position).distanceTo(observation.position);
    const details = {
      name: vessel.name,
      voyage: vessel.origin + " to " + vessel.destination,
      position: state.speed.toFixed(1) + " kn · " + Math.round(state.course) % 360 + "° COG",
      osnma: (state.flagged ? "Strict · " : "Normal · ") + labelAuth[state.auth].toLowerCase(),
      spoofing: state.flagged ? "Attempt detected" : "Clear",
      crpa: !enabled.source ? "Source disabled" : !sourceOn ? "Source off" : aoa == null ? "No report" : aoa.toFixed(1) + "° ±" + coneError + "°",
      sar: offset === null || offset === undefined ? "No observation" : (offset / 1000).toFixed(1) + " km at " + time(observation.minute),
    };
    for (const [key, value] of Object.entries(details)) byId("detail-" + key).textContent = value;
    byId("detail-osnma").dataset.tone = state.flagged ? "failed" : "";
    byId("detail-spoofing").dataset.tone = state.flagged ? "failed" : "";
  }

  function render() {
    const clock = byId("replay-time");
    clock.textContent = time(minute);
    clock.dateTime = dateAt(minute).toISOString();
    timeline.value = minute;
    timeline.style.setProperty("--played", 100 * minute / duration + "%");
    timeline.setAttribute("aria-valuetext", time(minute) + " UTC");

    for (const [key, layer] of Object.entries(layers)) {
      const available = key === "sar" ? selected?.vessel.sar : key !== "origin" || enabled.source;
      if (enabled[key] && available) layer.addTo(map);
      else layer.remove();
    }

    for (const boat of boats) {
      const { vessel, marker, row, status } = boat;
      const state = boat.state = scenario.stateAt(vessel, minute, enabled.source);
      const auth = enabled.osnma ? (state.flagged ? "failed" : state.auth) : "unreported";
      const flagged = enabled.flags && state.flagged;
      marker.setLatLng(state.position).setZIndexOffset(boat === selected ? 700 : 0);
      const element = marker.getElement();
      if (element) {
        element.dataset.auth = auth;
        element.classList.toggle("is-flagged", flagged);
        element.classList.toggle("is-selected", boat === selected);
        element.classList.toggle("is-westbound", state.course >= 180);
        element.setAttribute("aria-label", vessel.name);
        element.setAttribute("aria-pressed", boat === selected);
      }
      row.dataset.auth = auth;
      row.setAttribute("aria-pressed", boat === selected);
      status.textContent = flagged ? "Spoofing" : state.speed.toFixed(1) + " kn";
      status.dataset.status = flagged ? "review" : "";
    }
    const sourceOn = enabled.source && scenario.sourceOnAt(minute);
    updateInterference(sourceOn);
    renderSelection(sourceOn);
    const sourceState = byId("source-state");
    sourceState.textContent = !enabled.source ? "Source disabled" : sourceOn ? "Source on" : "Source off";
    sourceState.dataset.active = sourceOn;
    sourceState.hidden = !(enabled.bearings || enabled.heat || enabled.flags);
    sortBoats();
    for (const label of all("[data-legend]")) {
      const key = label.dataset.legend;
      label.hidden = !enabled[key] || ((key === "osnma" || key === "flags") && !enabled.ships) || (key === "sar" && !selected?.vessel.sar)
        || (!sourceOn && (key === "bearings" || key === "heat")) || (key === "origin" && !enabled.source);
    }
    document.querySelector(".map-legend").hidden = sourceState.hidden && !all("[data-legend]").some((label) => !label.hidden);
    for (const field of all("[data-field]")) field.hidden = !enabled[field.dataset.field];
  }

  function pause() {
    clearInterval(timer);
    timer = null;
    setPlaying(false);
  }

  function setPlaying(playing) {
    const button = byId("play");
    const text = playing ? "Pause vessel replay" : "Play vessel replay";
    button.setAttribute("aria-label", text);
    button.title = text;
    byId("play-icon").setAttribute("href", playing ? "#i-pause" : "#i-play");
  }

  function jump(next) {
    pause();
    minute = Number(next);
    render();
  }

  const reset = () => fit(wide.matches ? [[59.29, 22.7], [60.62, 28.01]] : [[59.43, 23.45], [60.38, 27.45]], 9);
  for (const input of inputs) input.addEventListener("change", () => {
    enabled[input.dataset.layer] = input.checked;
    render();
    renderFlagEvents();
  });
  const menu = byId("layers-menu");
  const menuButton = byId("layers-button");
  function setMenu(open) {
    menu.hidden = !open;
    menuButton.setAttribute("aria-expanded", open);
  }

  menuButton.onclick = () => setMenu(menu.hidden);
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    setMenu(false);
    menuButton.focus();
  });
  document.addEventListener("click", (event) => {
    if (menu.hidden || event.target.closest(".layer-control")) return;
    setMenu(false);
  });
  vesselButton.onclick = () => setPanel(panel.hidden);
  sort.onchange = sortBoats;
  wide.addEventListener("change", () => setPanel(wide.matches));
  new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(byId("map"));
  byId("zoom-in").onclick = () => map.zoomIn();
  byId("zoom-out").onclick = () => map.zoomOut();
  byId("reset-map").onclick = reset;
  byId("play").onclick = () => {
    if (timer) return pause();
    if (minute === duration) jump(0);
    setPlaying(true);
    timer = setInterval(() => {
      minute += 1;
      render();
      if (minute === duration) pause();
    }, 145);
  };
  timeline.oninput = () => jump(timeline.value);
  sarButton.onclick = () => jump(selected.vessel.sar.minute);
  sar.on("click", () => jump(selected.vessel.sar.minute));

  byId("vessel-count").textContent = boats.length;
  byId("scenario-date").textContent = dateAt(0).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
  byId("source-state").title = "Source on " + time(scenario.interference.from) + "–" + time(scenario.interference.to) + " UTC";
  timeline.max = duration;
  for (let i = 0; i <= 4; i++) {
    const tick = document.createElement("span");
    tick.textContent = time(i * duration / 4);
    byId("time-ticks").append(tick);
  }
  setPanel(wide.matches);
  reset();
  setBasemap("street");
  render();
}

start().catch((error) => {
  const notice = byId("map-notice");
  notice.textContent = "Could not load the demo data.";
  notice.hidden = false;
  console.error(error);
});
