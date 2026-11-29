const nominalCn0 = 44;
const redCn0 = 27;
const peakFloorCn0 = 22;
const spoofRadiusKm = 24;
const palette = [
  [44, [52, 177, 114]],
  [41, [130, 186, 85]],
  [39, [233, 216, 78]],
  [35, [242, 217, 85]],
  [31, [246, 141, 64]],
  [29, [232, 66, 65]],
  [27, [207, 39, 58]],
];

const gradientStops = palette.map(([cn0, color]) => {
  const position = 100 * (nominalCn0 - cn0) / (nominalCn0 - redCn0);
  return `rgb(${color.join(", ")}) ${position.toFixed(2)}%`;
});
export const jammingGradient = `linear-gradient(to bottom, ${gradientStops.join(", ")})`;

export function createHeatmap(coastline, coverageKm, layer, peakHistory, region, spoofHistory) {
  const bounds = L.latLngBounds(region?.bounds ?? [[58.8, 20.2], [61.1, 30.5]]);
  const projection = L.CRS.EPSG3857;
  const northwest = projection.project(bounds.getNorthWest());
  const southeast = projection.project(bounds.getSouthEast());
  const span = southeast.subtract(northwest);
  const canvas = document.createElement("canvas");
  canvas.width = region ? 640 : 480;
  canvas.height = Math.round(canvas.width * -span.y / span.x);
  canvas.className = "leaflet-image-layer leaflet-zoom-animated water-heatmap";
  canvas.setAttribute("aria-hidden", "true");
  const { width, height } = canvas;
  const context = canvas.getContext("2d");
  const clean = palette[0][1];
  context.fillStyle = `rgb(${clean.join(", ")})`;
  context.fillRect(0, 0, width, height);

  function pixelAt(position) {
    const point = projection.project(L.latLng(position));
    return {
      x: width * (point.x - northwest.x) / span.x,
      y: height * (point.y - northwest.y) / span.y,
    };
  }

  function eraseLand({ geometries }) {
    context.globalCompositeOperation = "destination-out";
    for (const geometry of geometries) {
      const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
      for (const polygon of polygons) {
        context.beginPath();
        for (const ring of polygon) {
          for (const [index, [lng, lat]] of ring.entries()) {
            const { x, y } = pixelAt([lat, lng]);
            if (index === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
          }
          context.closePath();
        }
        context.fill("evenodd");
      }
    }
    context.globalCompositeOperation = "source-over";
  }

  if (region) {
    eraseLand(region.world);
    // Replace the global mask with the bundled higher-resolution Baltic coastline inside its clip.
    const topLeft = pixelAt([63, 18]);
    const bottomRight = pixelAt([56, 32.25]);
    context.fillRect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);
  }
  eraseLand(coastline);

  addHeatCanvas(layer, "heat", canvas, bounds);

  const frame = context.getImageData(0, 0, width, height);
  const colors = Array.from({ length: (nominalCn0 - redCn0) * 10 + 1 }, (_, index) => {
    const level = nominalCn0 - index / 10;
    const stop = palette.findIndex(([cn0]) => cn0 <= level);
    if (stop === 0) return clean;
    const [high, from] = palette[stop - 1];
    const [low, to] = palette[stop];
    return from.map((value, channel) => value + (to[channel] - value) * (high - level) / (high - low));
  });
  function colorAt(cn0) {
    const level = Math.max(redCn0, Math.min(nominalCn0, cn0));
    return colors[Math.round((nominalCn0 - level) * 10)];
  }
  const pixelsPerKm = 2000 * width / span.x;
  const jammingRadius = coverageKm * pixelsPerKm;
  const lowestCn0 = peakHistory ? new Uint16Array(width * height).fill(nominalCn0 * 10) : null;
  const firstReport = peakHistory?.from ?? 0;
  let recordedThrough = firstReport - 1;
  let previousMinute;

  const weights = peakHistory ? null : new Float32Array(width * height);
  const weightedCn0 = peakHistory ? null : new Float32Array(width * height);
  const nearest = peakHistory ? null : new Float32Array(width * height);

  function forNearbyWater(position, radius, visit) {
    const { x, y } = pixelAt(position);
    const inverseRadiusSquared = 1 / radius ** 2;
    const left = Math.max(0, Math.floor(x - radius));
    const right = Math.min(width - 1, Math.ceil(x + radius));
    const top = Math.max(0, Math.floor(y - radius));
    const bottom = Math.min(height - 1, Math.ceil(y + radius));
    for (let row = top; row <= bottom; row++) {
      const rowDistance = (row + .5 - y) ** 2;
      for (let column = left; column <= right; column++) {
        const pixel = row * width + column;
        if (!frame.data[pixel * 4 + 3]) continue;
        const distance = (rowDistance + (column + .5 - x) ** 2) * inverseRadiusSquared;
        if (distance < 1) visit(pixel, distance);
      }
    }
  }

  function recordPeaks(observations, minute) {
    const through = Math.max(firstReport - 1, minute);
    if (through < recordedThrough) {
      lowestCn0.fill(nominalCn0 * 10);
      recordedThrough = firstReport - 1;
    }
    for (let at = recordedThrough + 1; at <= minute; at++) {
      const readings = at === minute ? observations : peakHistory.observationsAt(at);
      for (const { position, reportPosition, updatedAt, cn0, drop } of readings) {
        if (updatedAt !== at || drop <= 0) continue;
        const loss = nominalCn0 - Math.max(peakFloorCn0, cn0);
        forNearbyWater(reportPosition ?? position, jammingRadius, (pixel, distance) => {
          const reading = nominalCn0 - loss * (1 - distance) ** 2;
          lowestCn0[pixel] = Math.min(lowestCn0[pixel], Math.round(reading * 10));
        });
      }
    }
    recordedThrough = through;
  }

  function estimateLive(observations) {
    weights.fill(1);
    weightedCn0.fill(nominalCn0);
    nearest.fill(1);
    if (!observations.some(({ drop }) => drop > 0)) return;
    for (const { position, reportPosition, cn0, drop } of observations) {
      if (region && drop <= 0) continue;
      forNearbyWater(reportPosition ?? position, jammingRadius, (pixel, distance) => {
        const weight = (1 - distance) / Math.max(.0025, distance);
        weightedCn0[pixel] += cn0 * weight;
        weights[pixel] += weight;
        nearest[pixel] = Math.min(nearest[pixel], distance);
      });
    }
  }

  function updateJamming(observations, minute) {
    const blend = minute === previousMinute + 1 ? .58 : 1;
    previousMinute = minute;
    if (peakHistory) recordPeaks(observations, minute);
    else estimateLive(observations);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pixel = y * width + x;
        const offset = pixel * 4;
        if (!frame.data[offset + 3]) continue;
        const cn0 = lowestCn0 ? lowestCn0[pixel] / 10
          : nominalCn0 + (weightedCn0[pixel] / weights[pixel] - nominalCn0) * (1 - nearest[pixel]);
        const color = colorAt(cn0);
        for (let channel = 0; channel < 3; channel++) {
          const target = color[channel];
          const previous = frame.data[offset + channel];
          frame.data[offset + channel] = Math.round(previous + (target - previous) * blend);
        }
      }
    }
    context.putImageData(frame, 0, 0);
  }

  return {
    updateJamming,
    updateSpoofing: spoofHistory ? createSpoofHeatmap(bounds, width, height, spoofRadiusKm * pixelsPerKm, forNearbyWater, spoofHistory) : null,
  };
}

function createSpoofHeatmap(bounds, width, height, radius, forNearbyWater, { layer, from, reportsAt }) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.className = "leaflet-image-layer leaflet-zoom-animated";
  canvas.setAttribute("aria-hidden", "true");
  addHeatCanvas(layer, "spoofHeat", canvas, bounds);
  const context = canvas.getContext("2d");
  const frame = context.createImageData(width, height);
  const purple = [164, 76, 236];
  let recordedThrough = from - 1;
  let hasTrail = false;

  return function update(minute) {
    const through = Math.max(from - 1, minute);
    let changed = through < recordedThrough;
    if (changed) {
      frame.data.fill(0);
      recordedThrough = from - 1;
      hasTrail = false;
    }

    for (let at = recordedThrough + 1; at <= through; at++) {
      for (const { spoofed, updatedAt, reportPosition } of reportsAt(at)) {
        if (!spoofed || updatedAt !== at) continue;
        forNearbyWater(reportPosition, radius, (pixel, distance) => {
          const alpha = Math.round(220 * (1 - distance) ** 2);
          const offset = pixel * 4;
          if (alpha <= frame.data[offset + 3]) return;
          frame.data.set(purple, offset);
          frame.data[offset + 3] = alpha;
          changed = true;
          hasTrail = true;
        });
      }
    }

    recordedThrough = through;
    if (changed) context.putImageData(frame, 0, 0);
    return hasTrail;
  };
}

function addHeatCanvas(layer, pane, canvas, bounds) {
  const Overlay = L.Layer.extend({
    options: { pane },
    onAdd(map) {
      this.map = map;
      this.getPane().appendChild(canvas);
      this.reset();
    },
    onRemove() {
      canvas.remove();
    },
    getEvents() {
      return { zoom: this.reset, viewreset: this.reset, zoomanim: this.animateZoom };
    },
    reset() {
      const topLeft = this.map.latLngToLayerPoint(bounds.getNorthWest());
      const size = this.map.latLngToLayerPoint(bounds.getSouthEast()).subtract(topLeft);
      L.DomUtil.setPosition(canvas, topLeft);
      canvas.style.width = size.x + "px";
      canvas.style.height = size.y + "px";
    },
    animateZoom({ center, zoom }) {
      const origin = this.map.project(center, zoom).subtract(this.map.getSize().divideBy(2));
      const corner = this.map.project(bounds.getNorthWest(), zoom)
        .subtract(origin).add(this.map.containerPointToLayerPoint([0, 0]));
      L.DomUtil.setTransform(canvas, corner, this.map.getZoomScale(zoom));
    },
  });
  layer.addLayer(new Overlay());
}
