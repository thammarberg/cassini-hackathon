const fixedReceiverHorizonKm = 45;
const vesselSignalLimits = { referenceCn0: 45.25, minCn0: 27, maxCn0: 47 };

export function createScenario(data, sensorSites = []) {
  const { sampleMinutes, initialMinute, vessels, interference } = data;
  const start = Date.parse(data.start);
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });
  const dateAt = (minute) => new Date(start + minute * 60_000);
  const time = (minute) => clock.format(dateAt(minute));
  const duration = sampleMinutes.at(-1);
  const sources = [interference, ...(data.additionalInterference ?? [])];
  const regional = sources.length > 1;
  const isActive = (source, minute) => minute >= source.from && minute < (source.to ?? Infinity);
  const sourceOnAt = (minute) => isActive(interference, minute);
  const firstInterference = Math.min(...sources.map(({ from }) => from));
  const sensorsById = new Map(sensorSites.map((site) => [site.id, site]));
  const spoofingAreas = data.spoofingAreas ?? [];
  const spoofedAt = (position, minute) => sourceOnAt(minute) && spoofingAreas.some(
    ({ position: center, radiusKm }) => distance(position, center) <= radiusKm * 1000,
  );
  const buoyReports = interference.buoyReports ?? {};
  const buoySamples = sensorSites.filter(({ id }) => buoyReports[id]).map(({ id, position }) => {
    const [nominal, incident] = buoyReports[id];
    return { position: L.latLng(position), drop: nominal - incident };
  });

  function trackAt(vessel, minute) {
    const times = vessel.trackMinutes ?? sampleMinutes;
    const next = times.findIndex((sample) => sample > minute);
    const end = next === -1 ? times.length - 1 : Math.max(1, next);
    const span = times[end] - times[end - 1];
    const fraction = (minute - times[end - 1]) / span;
    const [from, to] = vessel.ais.slice(end - 1, end + 1);
    const position = from.map((value, axis) => value + (to[axis] - value) * fraction);
    return { position, speed: distance(from, to) / 1852 * 60 / span, course: bearing(from, to) };
  }

  function trackHistory(vessel, minute) {
    const times = vessel.trackMinutes ?? sampleMinutes;
    return [...vessel.ais.filter((_, index) => times[index] < minute), trackAt(vessel, minute).position];
  }

  function receiverSeed(id) {
    return [...id].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 997, 0);
  }

  function lastReportMinute(seed, minute) {
    const interval = 1 + seed % 5;
    const phase = Math.floor(seed / 5) % interval;
    const age = (minute - initialMinute + phase) % interval;
    return Math.max(initialMinute, minute - age);
  }

  function sampleReceiver(id, seed, position, minute, {
    horizonKm = Infinity, referenceCn0 = 44, minCn0 = -Infinity, maxCn0 = Infinity,
  } = {}) {
    const buoyReport = buoyReports[id];
    const nominal = buoyReport?.[0] ?? referenceCn0 + ((seed % 9) - 4) * .35;
    const drift = buoyReport ? 0 : .35 * Math.sin(seed + minute / 9);
    const baseline = Math.min(maxCn0, nominal + drift);
    let drop = 0;
    let sourceIndex = -1;
    for (const [index, source] of sources.entries()) {
      if (!isActive(source, minute)) continue;
      const rangeKm = distance(position, source.position) / 1000;
      if (rangeKm > horizonKm || (regional && rangeKm > source.detectionRangeKm)) continue;
      const baseDrop = index === 0 && buoyReport ? nominal - buoyReport[1]
        : index === 0 && buoySamples.length ? interpolateBuoyDrop(buoySamples, position)
        : source.affectedWater ? footprintDrop(source.affectedWater, position)
        : radialDrop(source, rangeKm);
      const variation = Math.min(.6, baseDrop * .08) * Math.sin(seed + minute / 6);
      const onset = Math.min(1, (minute - source.from + 1) / 5);
      const receivedDrop = (baseDrop + variation) * onset;
      if (receivedDrop > drop) {
        drop = receivedDrop;
        sourceIndex = index;
      }
    }
    drop = Math.min(drop, baseline - minCn0);
    return { position, updatedAt: minute, cn0: baseline - drop, drop, sourceIndex, flagged: drop >= 6 };
  }

  function receiverAt(id, position, minute) {
    const seed = receiverSeed(id);
    const { osnma, horizonKm = fixedReceiverHorizonKm } = sensorsById.get(id) ?? {};
    const updatedAt = lastReportMinute(seed, minute);
    const signal = sampleReceiver(id, seed, position, updatedAt, { horizonKm });
    return { ...signal, spoofed: Boolean(osnma && spoofedAt(position, updatedAt)) };
  }

  function stateAt(vessel, minute) {
    const track = trackAt(vessel, minute);
    const seed = receiverSeed(vessel.id);
    const updatedAt = lastReportMinute(seed, minute);
    const reportPosition = updatedAt === minute ? track.position : trackAt(vessel, updatedAt).position;
    const signal = sampleReceiver(vessel.id, seed, reportPosition, updatedAt, vesselSignalLimits);
    const [from, to] = vessel.spoofedPosition ?? [];
    const scriptedSpoofing = sourceOnAt(updatedAt) && updatedAt >= from && updatedAt < to;
    const spoofed = Boolean(vessel.osnma && (scriptedSpoofing || spoofedAt(reportPosition, updatedAt)));
    const crpaActive = vessel.crpaError !== undefined && minute >= (vessel.dispatchMinute ?? -Infinity);
    const crpaShadowed = reportPosition[0] <= (vessel.crpaShadowSouthOf ?? -Infinity);
    return {
      ...signal, ...track, reportPosition, spoofed, crpaActive, crpaShadowed, interferenceAlert: signal.flagged,
      flagged: signal.flagged || spoofed, auth: vessel.osnma ? (spoofed ? "failed" : "authenticated") : "unreported",
    };
  }

  function flagEvents(vessel) {
    const events = [];
    let previousInterference = false;
    let previousSpoofed = false;
    for (let at = firstInterference; at <= duration; at++) {
      const { interferenceAlert, spoofed } = stateAt(vessel, at);
      if (interferenceAlert !== previousInterference) events.push({ at, active: interferenceAlert, label: "Interference alert" });
      if (spoofed !== previousSpoofed) events.push({ at, active: spoofed, label: "Spoofed position" });
      previousInterference = interferenceAlert;
      previousSpoofed = spoofed;
    }
    return events;
  }

  return {
    vessels, interference, sources, initialMinute, duration, dateAt, time, trackAt, trackHistory,
    stateAt, receiverAt, flagEvents, sourceOnAt,
  };
}

export function formatCn0(value) {
  return value.toFixed(1) + " dB-Hz";
}

// Scenario 2 uses an authored footprint for the simulated receiver readings.
function footprintDrop({ southWest, northEast, peak, areaScale = 1 }, position) {
  const { lat, lng } = L.latLng(position);
  const north = lat - peak[0];
  const east = lng - peak[1];
  const height = north < 0 ? peak[0] - southWest[0] : northEast[0] - peak[0];
  const width = east < 0 ? peak[1] - southWest[1] : northEast[1] - peak[1];
  const squaredOffset = ((north / height) ** 2 + (east / width) ** 2) / areaScale;
  return 22 / (1 + 1.65 * squaredOffset ** 1.35);
}

function radialDrop(source, rangeKm) {
  const fraction = rangeKm / source.detectionRangeKm;
  if (fraction >= 1) return 0;
  const falloffKm = Math.min(45, source.detectionRangeKm / 2);
  return 22 * (1 - fraction ** 4) / (1 + (rangeKm / falloffKm) ** 2);
}

function interpolateBuoyDrop(samples, position) {
  const point = L.latLng(position);
  let total = 0;
  let weights = 1 / 60 ** 2;
  for (const sample of samples) {
    const range = point.distanceTo(sample.position) / 1000;
    if (range < .05) return sample.drop;
    const weight = 1 / range ** 2;
    total += sample.drop * weight;
    weights += weight;
  }
  return total / weights;
}

const radians = (degrees) => degrees * Math.PI / 180;

export function bearing(from, to) {
  const [latA, latB] = [from[0], to[0]].map(radians);
  const dLon = radians(to[1] - from[1]);
  const x = Math.sin(dLon) * Math.cos(latB);
  const y = Math.cos(latA) * Math.sin(latB) - Math.sin(latA) * Math.cos(latB) * Math.cos(dLon);
  return (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
}

function distance(from, to) {
  return L.latLng(from).distanceTo(to);
}
