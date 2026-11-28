export function createScenario(data) {
  const { sampleMinutes, initialMinute, vessels, interference } = data;
  const start = Date.parse(data.start);
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });
  const dateAt = (minute) => new Date(start + minute * 60_000);
  const time = (minute) => clock.format(dateAt(minute));
  const duration = sampleMinutes.at(-1);

  const sourceOnAt = (minute) => minute >= interference.from && minute < interference.to;

  function interpolate(route, minute) {
    const end = Math.max(1, sampleMinutes.findIndex((sample) => sample >= minute));
    const span = sampleMinutes[end] - sampleMinutes[end - 1];
    const fraction = (minute - sampleMinutes[end - 1]) / span;
    const [from, to] = route.slice(end - 1, end + 1);
    return { from, to, span, position: from.map((value, axis) => value + (to[axis] - value) * fraction) };
  }

  function trackAt(vessel, minute) {
    const { position, from, to, span } = interpolate(vessel.ais, minute);
    return { position, speed: distance(from, to) / 1852 * 60 / span, course: bearing(from, to) };
  }

  function spoofedAt(vessel, minute) {
    if (!sourceOnAt(minute)) return false;
    const { position } = interpolate(vessel.simulatedRoute || vessel.ais, minute);
    return distance(position, interference.position) <= interference.radiusKm * 1000;
  }

  function stateAt(vessel, minute, sourceEnabled = true) {
    const flagged = sourceEnabled && spoofedAt(vessel, minute);
    const auth = vessel.osnma ? (flagged ? "failed" : "authenticated") : "unreported";
    return { ...trackAt(vessel, minute), flagged, auth };
  }

  function flagEvents(vessel) {
    const events = [];
    let wasFlagged = false;
    for (let at = 0; at <= duration; at++) {
      const active = spoofedAt(vessel, at);
      if (active !== wasFlagged) events.push({ at, active });
      wasFlagged = active;
    }
    return events;
  }

  return { vessels, interference, initialMinute, duration, dateAt, time, trackAt, stateAt, flagEvents, sourceOnAt };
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
