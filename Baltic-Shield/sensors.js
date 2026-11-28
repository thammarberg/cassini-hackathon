import { formatCn0 } from "./scenario.js?v=concurrent-incidents";

export const sensorSites = [
  ["western", "Western Gulf buoy", "buoy", [59.62, 23.16], -.5],
  ["helsinki", "Helsinki approach buoy", "buoy", [59.99, 24.60], .8],
  ["mid", "Mid-Gulf buoy", "buoy", [59.80, 24.99], -.6],
  ["central", "Central Gulf buoy", "buoy", [59.91, 25.73], .4],
  ["eastern", "Eastern Gulf buoy", "buoy", [59.89, 26.62], -.8],
  ["outer", "Outer Gulf buoy", "buoy", [60.05, 27.69], .6],
  ["north", "North Gulf buoy", "buoy", [60.232, 26.985], -.3],
  ["south", "South Gulf buoy", "buoy", [59.746, 27.102], .5],
  ["hanko-coast", "Hanko coast station", "station", [59.824, 22.973], .5],
  ["helsinki-coast", "Helsinki coast station", "station", [60.150, 25.044], -.7],
  ["tallinn-coast", "Tallinn coast station", "station", [59.445, 24.773], .6],
  ["prangli-coast", "Prangli coast station", "station", [59.629, 25.02], .4],
  ["kotka-coast", "Kotka coast station", "station", [60.468, 26.925], -.4],
  ["narva-coast", "Narva Bay coast station", "station", [59.468, 28.038], .7],
].map(([id, name, type, position, crpaError]) => ({ id, name, type, position, crpaError }));

export function createSensors(layer, sites = sensorSites) {
  return sites.map((site) => {
    const { name, type, position, osnma } = site;
    const symbol = type === "buoy" ? "i-buoy" : "i-cell-tower";
    const marker = L.marker(position, {
      title: name,
      icon: L.divIcon({
        className: "sensor-marker sensor-marker--" + type,
        html: '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#' + symbol + '"></use></svg>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      }),
    }).addTo(layer);

    const report = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = name;
    const equipment = document.createElement("p");
    equipment.textContent = type === "buoy" ? "GPS · CRPA" : "GNSS · CRPA";
    if (osnma) equipment.textContent += " · OSNMA";
    if (site.horizonKm) equipment.textContent += " · " + site.horizonKm + " km simulated horizon";
    const fields = document.createElement("dl");
    const values = {};
    const flagLabel = type === "buoy" ? "GPS interference flag" : "GNSS interference flag";
    const reportFields = [["cn0", "C/N₀"], ["loss", "Loss vs nominal"], ["bearing", "CRPA bearing"], ["flag", flagLabel]];
    if (osnma) reportFields.push(["spoofed", "Spoofing flag"]);
    reportFields.push(["updated", "Last updated"]);
    for (const [key, label] of reportFields) {
      const term = document.createElement("dt");
      term.textContent = label;
      values[key] = document.createElement("dd");
      fields.append(term, values[key]);
    }
    report.append(title, equipment, fields);
    marker.bindPopup(report, { className: "sensor-report", minWidth: 190 });

    const item = document.createElement("li");
    const row = document.createElement("button");
    row.type = "button";
    row.className = "sensor-row";
    const label = document.createElement("strong");
    label.textContent = name;
    const strength = document.createElement("span");
    strength.className = "sensor-cn0";
    const detail = document.createElement("span");
    detail.className = "sensor-reading";
    const updated = document.createElement("small");
    updated.className = "report-updated";
    row.append(label, strength, detail, updated);
    row.addEventListener("click", () => marker.openPopup());
    item.append(row);
    return { ...site, fixed: true, marker, values, item, row, strength, detail, updated };
  });
}

export function renderSensors(sensors, list, showFlags, reportTime) {
  for (const { name, marker, values, row, strength, detail, updated, reading, state } of sensors) {
    const flagged = showFlags && state.flagged;
    const spoofed = showFlags && state.spoofed;
    const alert = spoofed ? "Spoofing detected" : flagged ? "GNSS alert" : "";
    const icon = marker.getElement();
    icon?.classList.toggle("is-flagged", flagged);
    icon?.classList.toggle("is-spoofed", spoofed);
    icon?.setAttribute("aria-label", alert ? name + " · " + alert : name);
    const bearing = reading ? reading.aoa.toFixed(1) + "° ±" + reading.spread + "°" : "No CRPA bearing";
    const loss = state.drop >= .1 ? "−" + state.drop.toFixed(1) + " dB" : "Nominal";
    values.cn0.textContent = formatCn0(state.cn0);
    values.loss.textContent = loss;
    values.bearing.textContent = bearing;
    values.flag.textContent = state.flagged ? "Raised" : "Clear";
    values.flag.dataset.flagged = flagged;
    if (values.spoofed) {
      values.spoofed.textContent = state.spoofed ? "Detected" : "Clear";
      values.spoofed.dataset.spoofed = spoofed;
    }
    const stamp = reportTime(state.updatedAt);
    values.updated.textContent = stamp;
    updated.textContent = "Last updated · " + stamp;
    strength.textContent = formatCn0(state.cn0);
    detail.textContent = loss + " · " + bearing + (alert ? " · " + alert : "");
    row.dataset.flagged = flagged;
    row.dataset.spoofed = spoofed;
  }

  const ordered = [...sensors].sort((a, b) => (
    (showFlags ? Number(b.state.spoofed) - Number(a.state.spoofed) : 0) || b.state.drop - a.state.drop
  ));
  if (ordered.some(({ item }, index) => list.children[index] !== item)) {
    const focused = document.activeElement;
    list.append(...ordered.map(({ item }) => item));
    if (list.contains(focused)) focused.focus({ preventScroll: true });
  }
}
