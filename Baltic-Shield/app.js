import { createChart, createCountryFlags } from "./chart.js?v=country-flag-size";
import { createHeatmap, jammingGradient } from "./heatmap.js?v=jamming-swatch-shape";
import { compactSourceContact, createInterference } from "./interference.js?v=estimated-contacts";
import { expandRegionalScenario, expandRegionalSensors, regionalBounds } from "./scenario-1.js?v=concurrent-incidents";
import { createScenario, formatCn0 } from "./scenario.js?v=concurrent-incidents";
import { createSensors, renderSensors, sensorSites } from "./sensors.js?v=sensor-icons";

const byId = (id) => document.getElementById(id);
const all = (selector) => [...document.querySelectorAll(selector)];
const theme = (name) => getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim();
const labelAuth = { authenticated: "Authenticated", failed: "Authentication alert", unreported: "Not fitted" };
const shipGlyph = '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-ship"></use></svg>';

async function loadJSON(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Could not load " + path);
  return response.json();
}

async function start() {
  const query = new URLSearchParams(window.location.search);
  const ferryScenario = query.get("scenario") === "2";
  const scenarioSelect = byId("scenario-select");
  scenarioSelect.value = ferryScenario ? "2" : "1";
  scenarioSelect.onchange = () => {
    query.set("scenario", scenarioSelect.value);
    window.location.search = query.toString();
  };
  const dataFile = ferryScenario ? "scenario-2.json?v=sar-arrival" : "data.json";
  const [baseData, geography, buoyFields] = await Promise.all([
    loadJSON(dataFile),
    loadJSON("assets/geography.json"),
    ferryScenario ? null : loadJSON("assets/regional-buoys.json"),
  ]);
  const data = ferryScenario ? baseData : expandRegionalScenario(baseData);
  const sites = ferryScenario ? sensorSites : expandRegionalSensors(sensorSites, buoyFields);
  const scenario = createScenario(data, sites);
  const { duration, time, dateAt, interference, sources } = scenario;
  const reportTime = (at) => time(at) + " UTC";
  const wide = matchMedia("(min-width: 52rem)");
  const narrow = matchMedia("(max-width: 36rem)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { map, setBasemap, setJammingVisible } = createChart(geography, theme, reduced, ferryScenario ? null : regionalBounds);
  const spoofingVessels = scenario.vessels.filter((vessel) => vessel.osnma
    && (vessel.spoofedPosition || data.spoofingAreas?.length));
  const hasSpoofing = spoofingVessels.length > 0;
  byId("receiver-coverage-control").hidden = ferryScenario;
  byId("country-flags-control").hidden = !ferryScenario;
  const inputs = all("[data-layer]").filter((input) => !input.closest("label")?.hidden);
  const enabled = Object.fromEntries(inputs.map((input) => [input.dataset.layer, input.checked]));
  setJammingVisible(enabled.heat);
  const layers = Object.fromEntries(["ships", "ais", "sar", "bearings", "estimate", "heat", "spoofHeat", "sensors"]
    .map((key) => [key, L.layerGroup()]));
  const countryFlags = ferryScenario ? createCountryFlags() : null;
  if (countryFlags) {
    layers.countries = countryFlags.layer;
    byId("country-flag-size-control").hidden = false;
    const sizeInput = byId("country-flag-size");
    const sizeOutput = byId("country-flag-size-value");
    sizeInput.value = countryFlags.flagWidth;
    sizeOutput.value = countryFlags.flagWidth + " px";
    sizeInput.oninput = () => {
      countryFlags.setSize(sizeInput.valueAsNumber);
      sizeOutput.value = sizeInput.value + " px";
    };
  }
  const peakHistory = ferryScenario ? {
    from: interference.from,
    observationsAt: (at) => [
      ...scenario.vessels.map((vessel) => scenario.stateAt(vessel, at)),
      ...sites.map(({ id, position }) => scenario.receiverAt(id, position, at)),
    ],
  } : null;
  const heatCoverage = ferryScenario ? 58 * Math.sqrt(interference.affectedWater?.areaScale ?? 1) : 65;
  const region = ferryScenario ? null : { bounds: regionalBounds, world: geography.world };
  const spoofHistory = hasSpoofing ? {
    layer: layers.spoofHeat,
    from: interference.from,
    reportsAt: (at) => spoofingVessels.map((vessel) => scenario.stateAt(vessel, at)),
  } : null;
  const { updateJamming, updateSpoofing } = createHeatmap(
    geography.baltic, heatCoverage, layers.heat, peakHistory, region, spoofHistory,
  );
  if (!ferryScenario) {
    layers.coverage = L.layerGroup(sites.map(({ type, position, horizonKm }) => L.circle(position, {
      pane: "coverage", radius: horizonKm * 1000, interactive: false,
      color: theme(type === "buoy" ? "buoy" : "station"),
      weight: 1.3, opacity: type === "buoy" ? .55 : .42, fill: false,
      dashArray: type === "buoy" ? "3 4" : null,
    })));
    byId("map-heading").textContent = "Baltic Sea and North Sea";
    byId("corridor-label").textContent = "Ferry routes";
    const overviewLabel = "Return to the Baltic and North Sea overview";
    byId("reset-map").setAttribute("aria-label", overviewLabel);
    byId("reset-map").title = overviewLabel;
  }
  const sensors = createSensors(layers.sensors, sites);
  const corridor = L.polyline(data.corridors ?? data.corridor, {
    pane: "tracks", color: theme("authenticated"), weight: ferryScenario ? 31 : 3,
    opacity: ferryScenario ? .35 : .75, dashArray: ferryScenario ? null : "6 5", interactive: false,
  }).addTo(map);
  const ais = L.polyline([], { pane: "tracks", color: theme("ais"), weight: 3.2, interactive: false }).addTo(layers.ais);
  const sarBounds = L.latLngBounds(interference.sar.bounds);
  const capture = byId("sar-capture").content.firstElementChild.cloneNode(true);
  const captureImage = capture.querySelector("img");
  const sarOverlay = L.imageOverlay(captureImage.getAttribute("src"), sarBounds, {
    pane: "satellite", className: "sar-raster", alt: captureImage.alt,
  });
  L.rectangle(sarBounds, {
    pane: "satellite", color: theme("sar"), weight: 1.5, fillOpacity: 0,
  }).bindTooltip("Simulated SAR footprint", { className: "sensor-label" })
    .on("click", findVessel).addTo(layers.sar);
  const unidentifiedIcon = L.divIcon({
    className: "ship-marker ghost-ship-marker", html: shipGlyph,
    iconSize: [32, 32], iconAnchor: [16, 29],
  });
  const unidentifiedVessel = L.marker(sarBounds.getCenter(), {
    title: "Unidentified vessel · last known SAR position",
    zIndexOffset: 500, icon: unidentifiedIcon,
  }).bindTooltip("Unidentified vessel · Last updated " + reportTime(interference.sar.minute) + " (SAR)", {
    direction: "top", offset: [0, -24], className: "ship-label",
  }).addTo(layers.sar);
  const shipIcon = L.divIcon({
    className: "ship-marker", html: shipGlyph + '<span class="ship-flag" aria-hidden="true"></span>',
    iconSize: [32, 32], iconAnchor: [16, 16],
  });

  const list = byId("vessel-list");
  const sort = byId("vessel-sort");
  const panel = byId("vessel-panel");
  const reportsDock = byId("reports-dock");
  const legend = byId("map-legend");
  const jammingScale = byId("jamming-scale");
  jammingScale.style.setProperty("--jamming-gradient", jammingGradient);
  const unidentifiedKey = byId("unidentified-key");
  const vesselButton = byId("vessels-button");
  const shipReports = byId("ship-reports");
  const sensorReports = byId("sensor-reports");
  const sensorList = byId("sensor-list");
  const shipReportButton = byId("report-ships");
  const sensorReportButton = byId("report-sensors");
  const timeline = byId("timeline");
  const speedControl = byId("replay-speed");
  const speedValue = byId("replay-speed-value");
  const sarButton = byId("observation-time");
  const statusPanel = byId("scenario-status");
  statusPanel.hidden = !ferryScenario;
  const statusSummary = byId("scenario-summary");
  const captureTime = capture.querySelector("time");
  const captureDate = dateAt(interference.sar.minute);
  captureTime.dateTime = captureDate.toISOString();
  captureTime.textContent = "Replay time · " + captureDate.toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" })
    + " · " + time(interference.sar.minute) + " UTC";
  const SidePopup = L.Popup.extend({
    _updateLayout() {
      L.Popup.prototype._updateLayout.call(this);
      // Leaflet centers popups above their anchor unless an offset is supplied.
      this.options.offset = L.point(
        Math.round(this._containerWidth / 2) + 20,
        Math.round(this._container.offsetHeight / 2) - 13,
      );
    },
  });
  const sarPopup = new SidePopup({
    className: "sar-popup", maxWidth: 400, closeOnClick: false, autoClose: false,
    autoPanPaddingTopLeft: [16, narrow.matches ? 190 : 120],
    autoPanPaddingBottomRight: [16, 40],
  }).setContent(capture);
  unidentifiedVessel.bindPopup(sarPopup).on("popupopen", () => {
    unidentifiedVessel.closeTooltip();
    sarOverlay.addTo(layers.sar);
  }).on("popupclose", () => layers.sar.removeLayer(sarOverlay));
  const dispatchMinute = scenario.vessels.find((vessel) => vessel.dispatchMinute !== undefined).dispatchMinute;
  const arrivalMinute = interference.to ?? Infinity;
  const stages = ferryScenario ? [
    [0, "Safe passage", "Four ferries cross the Helsinki–Tallinn corridor."],
    [interference.from, "GNSS interference detected", "Ferries and nearby buoys report interference around the crossing."],
    [interference.estimateMinute, "Source area estimated", "Overlapping bearings suggest where to search."],
    [interference.sar.minute, "Satellite imagery available", "Unidentified vessel last known location found with Sentinel-1 SAR."],
    [dispatchMinute, "Coast Guard notified", "A patrol vessel leaves Helsinki and heads toward the unidentified vessel."],
    [arrivalMinute, "Interference stopped", "The Coast Guard is on scene. New C/N₀ reports are returning to nominal."],
  ] : [];
  const sceneBounds = ferryScenario
    ? L.latLngBounds(scenario.vessels.flatMap((vessel) => vessel.ais)).extend(sarBounds)
    : L.latLngBounds(regionalBounds);
  const overviewBounds = L.latLngBounds(sceneBounds.getSouthWest(), sceneBounds.getNorthEast());
  if (countryFlags) {
    for (const position of countryFlags.overviewPositions) sceneBounds.extend(position);
    overviewBounds.extend(sceneBounds);
    for (const { id, position } of sites) {
      if (id === "western" || id === "hanko-coast") overviewBounds.extend(position);
    }
  }
  let currentStage;
  let minute = scenario.initialMinute;
  let selected = null;
  let flagEventItems = [];
  let timer = null;
  let order = "";

  const boats = scenario.vessels.map((vessel) => {
    const marker = L.marker(vessel.ais[0], { icon: shipIcon, title: vessel.name }).addTo(layers.ships);
    marker.bindTooltip(vessel.name, { direction: "top", offset: [0, -13], className: "ship-label" });
    const item = document.createElement("li");
    const row = document.createElement("button");
    row.type = "button";
    row.className = "vessel-row";
    row.innerHTML = '<span class="vessel-icon" aria-hidden="true">' + shipGlyph + '</span><span><span class="vessel-name"></span><span class="vessel-type"></span><span class="vessel-equipment"></span><small class="report-updated"></small></span><span class="vessel-status"><span class="vessel-cn0"></span><small class="vessel-alert"></small></span>';
    row.querySelector(".vessel-name").textContent = vessel.name;
    row.querySelector(".vessel-type").textContent = vessel.type;
    const equipment = [];
    if (vessel.osnma) equipment.push("OSNMA");
    if (vessel.crpaError !== undefined) equipment.push("CRPA");
    row.querySelector(".vessel-equipment").textContent = equipment.join(" · ") || "No OSNMA or CRPA";
    item.append(row);
    const boat = {
      vessel, marker, item, row, crpaError: vessel.crpaError,
      status: row.querySelector(".vessel-status"),
      updated: row.querySelector(".report-updated"), cn0: row.querySelector(".vessel-cn0"), alert: row.querySelector(".vessel-alert"), reading: null,
    };
    marker.on("click", () => select(boat));
    row.addEventListener("click", () => {
      if (!wide.matches) setPanel(false);
      select(boat);
    });
    return boat;
  });
  const observers = [...boats, ...sensors];
  const updateSources = sources.map((source, index) => createInterference(source, index, observers, layers));
  const estimatedVessels = sources.map((source) => {
    if (ferryScenario || source.sar) return null;
    const popup = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = "Unidentified vessel";
    const detail = document.createElement("p");
    detail.textContent = "Simulated contact from overlapping CRPA bearings.";
    const measurement = document.createElement("p");
    popup.append(title, detail, measurement);
    const marker = L.marker(source.position, {
      title: "Unidentified vessel · estimated location", zIndexOffset: 500, icon: unidentifiedIcon,
    }).bindTooltip("Unidentified vessel · CRPA estimate", {
      direction: "top", offset: [0, -24], className: "ship-label",
    }).bindPopup(popup, { className: "sensor-report", minWidth: 200 });
    return { marker, measurement };
  });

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

  function setReportView(view) {
    const isSensors = view === "sensors";
    shipReportButton.setAttribute("aria-pressed", !isSensors);
    sensorReportButton.setAttribute("aria-pressed", isSensors);
    shipReports.hidden = isSensors;
    sensorReports.hidden = !isSensors;
    byId("vessel-heading").textContent = isSensors ? "Sensor reports" : "Ship reports";
    byId("vessel-count").textContent = isSensors ? sensors.length : boats.length;
    panel.scrollTop = 0;
  }

  function fit(bounds, maxZoom) {
    const left = wide.matches ? reportsDock.offsetWidth + 32 : 20;
    const top = narrow.matches ? 185 : 104;
    map.fitBounds(bounds, { maxZoom, paddingTopLeft: [left, top], paddingBottomRight: [24, 80], animate: false });
  }

  function select(boat) {
    setReportView("ships");
    selected?.marker.closeTooltip();
    const selectionChanged = selected !== boat;
    selected = boat;
    if (selectionChanged) prepareFlagEvents(boat.vessel);
    render();
    if (!sarPopup.isOpen() && !map.getBounds().contains(boat.state.position)) {
      map.panTo(boat.state.position, { animate: false });
    }
    boat.marker.openTooltip();
  }

  function prepareFlagEvents(vessel) {
    const events = byId("flag-events");
    const marks = byId("flag-marks");
    events.replaceChildren();
    marks.replaceChildren();
    flagEventItems = scenario.flagEvents(vessel).map(({ at, active, label }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = time(at) + " UTC · " + label + (active ? " raised" : " cleared");
      button.addEventListener("click", () => jump(at));
      events.append(button);
      const mark = document.createElement("span");
      mark.className = active ? "flag-raised" : "flag-cleared";
      mark.style.left = 100 * at / duration + "%";
      marks.append(mark);
      return { at, button, mark };
    });
  }

  function renderSelection() {
    const { vessel, state, reading } = selected || {};
    ais.setLatLngs(vessel ? scenario.trackHistory(vessel, minute) : []);
    byId("vessel-detail").hidden = !vessel;
    byId("selection-hint").hidden = !!vessel;
    for (const { at, button, mark } of flagEventItems) {
      const hidden = !enabled.flags || at > minute;
      button.hidden = hidden;
      mark.hidden = hidden;
    }
    if (!vessel) return;
    const hasCrpa = vessel.crpaError !== undefined;
    const details = {
      name: vessel.name,
      voyage: vessel.origin + " to " + vessel.destination,
      position: state.speed.toFixed(1) + " kn · " + Math.round(state.course) % 360 + "° COG",
      osnma: labelAuth[state.auth],
      interference: state.interferenceAlert ? "Alert" : state.drop >= 1 ? "Signal detected" : "Clear",
      spoofed: !vessel.osnma ? "Unavailable" : state.spoofed ? "Flagged" : "Clear",
      cn0: formatCn0(state.cn0),
      updated: reportTime(state.updatedAt),
      crpa: !hasCrpa ? "Not fitted" : !state.crpaActive ? "Standby"
        : state.updatedAt < (vessel.dispatchMinute ?? -Infinity) ? "Awaiting report"
        : state.crpaShadowed ? "Coastal shadow"
        : reading ? reading.aoa.toFixed(1) + "° ±" + reading.spread + "°" : "No signal",
    };
    for (const [key, value] of Object.entries(details)) byId("detail-" + key).textContent = value;
    byId("detail-interference").dataset.tone = state.interferenceAlert ? "review" : "";
    byId("detail-spoofed").dataset.tone = state.spoofed ? "review" : "";
  }

  function render() {
    const clock = byId("replay-time");
    clock.textContent = time(minute);
    clock.dateTime = dateAt(minute).toISOString();
    timeline.value = minute;
    timeline.style.setProperty("--played", 100 * minute / duration + "%");
    timeline.setAttribute("aria-valuetext", time(minute) + " UTC");

    const sourceOn = scenario.sourceOnAt(minute);
    const patrolStatus = minute < dispatchMinute ? "Standby" : minute >= arrivalMinute ? "On scene" : "";
    const hasObservation = minute >= interference.sar.minute;
    if (ferryScenario) {
      const stage = stages.findLast(([at]) => minute >= at);
      if (stage !== currentStage) {
        currentStage = stage;
        byId("scenario-stage").textContent = stage[1];
        statusSummary.textContent = stage[2];
        statusSummary.hidden = !stage[2];
        statusPanel.dataset.active = sourceOn;
        corridor.setStyle({ color: theme(sourceOn ? "amber" : "authenticated") });
        byId("corridor-key").dataset.affected = sourceOn;
        byId("corridor-label").textContent = sourceOn ? "Corridor affected" : "Safe corridor";
      }
    }
    sarButton.disabled = !enabled.sar;
    byId("observation-mark").hidden = !enabled.sar;

    for (const [key, layer] of Object.entries(layers)) {
      if (enabled[key] && (key !== "sar" || hasObservation)) layer.addTo(map);
      else layer.remove();
    }

    for (const boat of boats) {
      const { vessel, marker, row, status } = boat;
      const state = boat.state = scenario.stateAt(vessel, minute);
      const auth = enabled.osnma ? state.auth : "unreported";
      const flagged = enabled.flags && state.flagged;
      const spoofed = enabled.flags && state.spoofed;
      const isPatrol = vessel.dispatchMinute !== undefined;
      marker.setLatLng(state.position).setZIndexOffset(boat === selected ? 700 : 0);
      const element = marker.getElement();
      if (element) {
        element.dataset.auth = auth;
        element.classList.toggle("is-patrol", isPatrol);
        element.classList.toggle("is-flagged", flagged);
        element.classList.toggle("is-spoofed", spoofed);
        element.classList.toggle("is-selected", boat === selected);
        element.classList.toggle("is-westbound", state.course >= 180);
        element.setAttribute("aria-label", vessel.name);
        element.setAttribute("aria-pressed", boat === selected);
      }
      row.dataset.auth = auth;
      row.classList.toggle("is-patrol", isPatrol);
      row.setAttribute("aria-pressed", boat === selected);
      boat.cn0.textContent = "C/N₀ " + formatCn0(state.cn0);
      const updated = "Last updated · " + reportTime(state.updatedAt);
      if (boat.updated.textContent !== updated) {
        boat.updated.textContent = updated;
        marker.setTooltipContent(vessel.name + " · " + updated);
      }
      boat.alert.textContent = spoofed ? "Spoofed position"
        : flagged ? "Interference alert" : isPatrol ? patrolStatus : "";
      status.dataset.status = spoofed ? "spoofed" : flagged ? "review" : "";
    }
    for (const sensor of sensors) sensor.state = scenario.receiverAt(sensor.id, sensor.position, minute);
    for (const observer of observers) observer.reading = null;
    let estimateVisible = false;
    let contactVisible = false;
    for (const [index, source] of sources.entries()) {
      const hasEstimate = minute >= source.estimateMinute && minute < (source.to ?? Infinity);
      const outline = updateSources[index](hasEstimate, enabled.sensors);
      estimateVisible ||= outline.length >= 3;
      const vessel = estimatedVessels[index];
      if (!vessel) continue;
      const contact = compactSourceContact(outline);
      if (contact) {
        vessel.marker.setLatLng(contact.position).addTo(layers.estimate);
        vessel.measurement.textContent = reportTime(minute) + " · Estimated span " + contact.spanKm.toFixed(1) + " km";
        contactVisible = true;
      } else {
        layers.estimate.removeLayer(vessel.marker);
      }
    }
    legend.hidden = !enabled.legend;
    jammingScale.hidden = !enabled.legend || !enabled.heat;
    unidentifiedKey.hidden = !(enabled.sar && hasObservation) && !(enabled.estimate && contactVisible);
    renderSensors(sensors, sensorList, enabled.flags, reportTime);
    if (enabled.heat) updateJamming(observers.map(({ state }) => state), minute);
    const hasSpoofTrail = enabled.spoofHeat && updateSpoofing?.(minute);
    renderSelection();
    sortBoats();
    const hasReadings = observers.some((observer) => observer.reading);
    const hasAlerts = (enabled.ships && boats.some((boat) => boat.state.interferenceAlert))
      || (enabled.sensors && sensors.some((sensor) => sensor.state.flagged));
    const hasSpoofed = (enabled.ships && boats.some((boat) => boat.state.spoofed))
      || (enabled.sensors && sensors.some((sensor) => sensor.state.spoofed));
    for (const label of all("[data-legend]")) {
      const key = label.dataset.legend;
      if (label.classList.contains("spoofing-key")) {
        label.hidden = !enabled.flags || !hasSpoofed;
        continue;
      }
      label.hidden = !enabled[key] || (key === "osnma" && !enabled.ships)
        || (key === "spoofHeat" && !hasSpoofTrail)
        || (key === "sar" && !hasObservation) || (key === "estimate" && !estimateVisible)
        || (key === "ais" && !selected) || (key === "flags" && !hasAlerts) || (key === "bearings" && !hasReadings);
    }
    for (const field of all("[data-field]")) {
      field.hidden = !enabled[field.dataset.field] || (field.id === "spoofed-report" && !hasSpoofing);
    }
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

  function findVessel() {
    jump(Math.max(minute, interference.sar.minute));
    if (!wide.matches) setPanel(false);
    fit(sarBounds.pad(.2), 15);
  }

  const reset = () => fit((wide.matches ? overviewBounds : sceneBounds).pad(.06), 10);
  for (const input of inputs) input.addEventListener("change", () => {
    const key = input.dataset.layer;
    enabled[key] = input.checked;
    if (key === "heat") setJammingVisible(input.checked);
    render();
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
  shipReportButton.onclick = () => setReportView("ships");
  sensorReportButton.onclick = () => setReportView("sensors");
  sort.onchange = sortBoats;
  wide.addEventListener("change", () => setPanel(wide.matches));
  new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(byId("map"));
  new ResizeObserver(() => {
    legend.parentElement.style.setProperty("--legend-height", legend.offsetHeight + "px");
  }).observe(legend);
  byId("zoom-in").onclick = () => map.zoomIn();
  byId("zoom-out").onclick = () => map.zoomOut();
  byId("reset-map").onclick = reset;
  function schedulePlayback() {
    clearInterval(timer);
    timer = setInterval(() => {
      minute += 1;
      render();
      if (minute === duration) pause();
    }, 145 / Number(speedControl.value));
  }

  speedControl.oninput = () => {
    const speed = Number(speedControl.value);
    speedValue.value = speed + "×";
    speedControl.setAttribute("aria-valuetext", speed + " times");
    if (timer) schedulePlayback();
  };
  speedControl.oninput();
  byId("play").onclick = () => {
    if (timer) return pause();
    if (minute === duration) {
      reset();
      jump(0);
    }
    setPlaying(true);
    schedulePlayback();
  };
  timeline.oninput = () => jump(timeline.value);
  sarButton.onclick = findVessel;
  timeline.parentElement.style.setProperty("--observation", 100 * interference.sar.minute / duration + "%");

  byId("scenario-date").textContent = dateAt(0).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
  timeline.max = duration;
  for (let i = 0; i <= 4; i++) {
    const tick = document.createElement("span");
    tick.textContent = time(i * duration / 4);
    byId("time-ticks").append(tick);
  }
  setReportView("ships");
  setPanel(wide.matches);
  reset();
  setBasemap(ferryScenario ? "street" : "simple");
  render();
}

start().catch((error) => {
  const notice = byId("map-notice");
  notice.textContent = "Could not load the demo data.";
  notice.hidden = false;
  console.error(error);
});
