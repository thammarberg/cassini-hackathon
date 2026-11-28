export const coneError = 3;
const reachKm = 100;
const estimateFloorKm = 5;
const kmPerProjectedMeter = 0.0005;
const project = (position) => L.CRS.EPSG3857.project(L.latLng(position));
const unproject = (point) => L.CRS.EPSG3857.unproject(point);
const ray = (angle) => L.point(Math.sin(angle * Math.PI / 180), Math.cos(angle * Math.PI / 180));

export function createInterference(source, boats, cones, heat) {
  const target = project(source.position);
  const heatmap = L.imageOverlay("assets/heat.svg", [[0, 0], [1, 1]], {
    pane: "heat", className: "interference-heatmap", alt: "",
  });
  const heatRadius = source.radiusKm / kmPerProjectedMeter;
  const estimateArea = L.polygon([], {
    pane: "observations", className: "source-estimate", color: "#ffcf8e", weight: 1.6,
    dashArray: "4 4", fillColor: "#ead0a0", fillOpacity: .1,
  }).bindTooltip("CRPA source estimate area", { className: "sensor-label" });
  const reports = boats.filter(({ vessel }) => vessel.crpaError !== undefined).map((boat) => ({
    boat,
    cone: L.polygon([], { pane: "bearings", color: "#e5ac63", weight: 1.25, fillColor: "#e9ae56", fillOpacity: .13, interactive: false }),
  }));

  function update(sourceOn) {
    if (!sourceOn) {
      cones.clearLayers();
      heat.clearLayers();
      for (const { boat } of reports) boat.aoa = null;
      return;
    }
    const readings = reports.map((report) => {
      const { boat, cone } = report;
      const { position } = boat.state;
      const origin = project(position);
      const delta = target.subtract(origin);
      const angle = Math.atan2(delta.x, delta.y) * 180 / Math.PI;
      boat.aoa = (angle + boat.vessel.crpaError + 360) % 360;
      const direction = ray(boat.aoa);
      const edges = [-coneError, 0, coneError].map((delta) =>
        unproject(origin.add(ray(boat.aoa + delta).multiplyBy(reachKm / kmPerProjectedMeter))));
      cone.setLatLngs([position, ...edges]).addTo(cones);
      return { origin, direction };
    });
    const fix = fitBearings(readings);
    const heatCenter = fix?.point || target;
    const size = [heatRadius, heatRadius];
    heatmap.setBounds(L.latLngBounds(unproject(heatCenter.subtract(size)), unproject(heatCenter.add(size)))).addTo(heat);
    if (fix) estimateArea.setLatLngs(fix.area).addTo(heat);
    else heat.removeLayer(estimateArea);
  }
  return update;
}

// Least-squares intersection of the observed bearing lines in local map space.
function fitBearings(readings) {
  if (readings.length < 2) return null;
  const anchor = readings[0].origin;
  let xx = 0, xy = 0, yy = 0, bx = 0, by = 0;
  for (const { origin, direction } of readings) {
    const [nx, ny] = [direction.y, -direction.x];
    const offset = origin.subtract(anchor);
    const dot = nx * offset.x + ny * offset.y;
    xx += nx * nx;
    xy += nx * ny;
    yy += ny * ny;
    bx += nx * dot;
    by += ny * dot;
  }
  const det = xx * yy - xy * xy;
  if (det < .03) return null;
  const point = anchor.add([(yy * bx - xy * by) / det, (xx * by - xy * bx) / det]);
  if (readings.some(({ origin, direction }) => {
    const delta = point.subtract(origin);
    return delta.x * direction.x + delta.y * direction.y < 0;
  })) return null;
  // Angular spread grows with range. Weak crossing angles stretch the estimate along one axis.
  const meanRange = readings.reduce((sum, { origin }) => sum + origin.distanceTo(point), 0) / readings.length;
  const spread = meanRange * Math.tan(coneError * Math.PI / 180);
  const trace = xx + yy;
  const difference = Math.hypot(xx - yy, 2 * xy);
  const floor = estimateFloorKm / kmPerProjectedMeter;
  const axisX = Math.hypot(floor, spread * Math.sqrt(2 * trace / (trace + difference)));
  const axisY = Math.hypot(floor, spread * Math.sqrt(2 * trace / (trace - difference)));
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const area = Array.from({ length: 32 }, (_, index) => {
    const step = index * Math.PI / 16;
    const x = axisX * Math.cos(step);
    const y = axisY * Math.sin(step);
    return unproject(point.add([x * cos - y * sin, x * sin + y * cos]));
  });
  return { point, area };
}
