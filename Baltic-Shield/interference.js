const project = (position) => L.CRS.EPSG3857.project(L.latLng(position));
const unproject = (point) => L.CRS.EPSG3857.unproject(point);
const ray = (angle) => L.point(Math.sin(angle * Math.PI / 180), Math.cos(angle * Math.PI / 180));
const cross = (a, b) => a.x * b.y - a.y * b.x;

export function createInterference(source, sourceIndex, observers, { bearings, estimate }) {
  const target = project(source.position);
  // Give the projected cones a small margin beyond the simulated detection range.
  const reach = source.detectionRangeKm * 2200;
  const receivers = observers.filter(({ crpaError }) => crpaError !== undefined)
    .map((observer) => ({ observer, cone: null }));
  const estimateArea = L.polygon([], {
    pane: "observations", color: "#ffcf8e", weight: 1.6, dashArray: "4 4",
    fillColor: "#ead0a0", fillOpacity: .18, interactive: false,
  });

  return function update(hasEstimate, showFixed) {
    const wedges = [];
    for (const receiver of receivers) {
      const { observer } = receiver;
      const { crpaError, fixed, state } = observer;
      const { drop, updatedAt, crpaActive = true, crpaShadowed } = state;
      const position = state.reportPosition ?? state.position;
      const standbyReport = updatedAt < (observer.vessel?.dispatchMinute ?? -Infinity);
      // Weak or clear-side receptions have no usable bearing in the replay.
      if (state.sourceIndex !== sourceIndex || !crpaActive || crpaShadowed || standbyReport
          || drop < 3 || (fixed && !showFixed) || L.latLng(position).distanceTo(source.position) > source.detectionRangeKm * 1000) {
        if (receiver.cone) bearings.removeLayer(receiver.cone);
        continue;
      }
      const cone = receiver.cone ??= L.polygon([], {
        pane: "bearings", color: fixed ? "#8ed2df" : "#e5ac63",
        weight: fixed ? .8 : 1, interactive: false,
      });
      const origin = project(position);
      const delta = target.subtract(origin);
      const angle = Math.atan2(delta.x, delta.y) * 180 / Math.PI;
      const aoa = (angle + crpaError + 360) % 360;
      const strength = Math.min(1, drop / 22);
      const spread = Math.round(3 + 6 * (1 - strength));
      const wedge = [origin, ...[spread, -spread].map((offset) =>
        origin.add(ray(aoa + offset).multiplyBy(reach)))];
      observer.reading = { aoa, spread };
      const contrast = fixed ? .5 : 1;
      cone.setLatLngs(wedge.map(unproject)).setStyle({
        opacity: (.25 + .65 * strength) * contrast,
        fillOpacity: (.025 + .1 * strength) * contrast,
      }).addTo(bearings);
      wedges.push(wedge);
    }

    const area = hasEstimate && wedges.length >= 2 ? wedges.reduce(intersect) : [];
    if (area.length < 3) {
      estimate.removeLayer(estimateArea);
      return [];
    }
    const outline = area.map(unproject);
    estimateArea.setLatLngs(outline).addTo(estimate);
    return outline;
  };
}

export function compactSourceContact(outline, maxSpanKm = 12) {
  if (outline.length < 3) return null;
  let spanKm = 0;
  for (const [index, point] of outline.entries()) {
    for (let other = 0; other < index; other++) {
      spanKm = Math.max(spanKm, point.distanceTo(outline[other]) / 1000);
      if (spanKm > maxSpanKm) return null;
    }
  }

  // The overlap of the cones is convex, so averaging its vertices stays inside the estimate.
  let center = L.point(0, 0);
  for (const point of outline) center = center.add(project(point));
  return { position: unproject(center.divideBy(outline.length)), spanKm };
}

// Clip the current overlap to the three edges of the next bearing cone.
function intersect(subject, wedge) {
  for (let index = 0; index < wedge.length && subject.length; index++) {
    const start = wedge[index];
    const edge = wedge[(index + 1) % wedge.length].subtract(start);
    const points = [];
    let previous = subject.at(-1);
    let before = cross(edge, previous.subtract(start));
    for (const point of subject) {
      const side = cross(edge, point.subtract(start));
      if ((side >= 0) !== (before >= 0)) {
        points.push(previous.add(point.subtract(previous).multiplyBy(before / (before - side))));
      }
      if (side >= 0) points.push(point);
      previous = point;
      before = side;
    }
    subject = points;
  }
  return subject;
}
