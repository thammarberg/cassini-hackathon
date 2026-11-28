export const regionalBounds = [[50, -5.5], [66.6, 32]];

const stockholmApproach = [[59.36, 19.27], [59.39, 19.12], [59.40, 18.92], [59.42, 18.49], [59.37, 18.31], [59.33, 18.12]];
const helsinkiStockholm = [[60.15, 24.97], [59.99, 24.85], [59.68, 23.65], [59.43, 21.55], ...stockholmApproach];
const turkuStockholm = [[60.43, 22.20], [60.34, 22.04], [60.29, 21.78], [60.24, 21.46], [60.12, 21.22],
  [59.98, 20.50], [59.96, 20.02], [60.07, 19.91], [59.87, 19.67], ...stockholmApproach];
const gdansk = [54.40, 18.71];
const gdynia = [54.54, 18.57];
const hel = [54.61, 18.85];
const skagen = [57.79, 10.74];
const gothenburg = [57.62, 11.62];

// Authored sea waypoints for the demo. Ships start at different points along each passage.
const originalTraffic = [
  { name: "Helsinki–Stockholm", ports: ["Helsinki", "Stockholm"], count: 4, path: helsinkiStockholm, type: "Passenger ferry", equipped: "Baltic Horizon" },
  { name: "Turku–Stockholm", ports: ["Turku", "Stockholm"], count: 4, path: turkuStockholm, type: "Ro-pax ferry", equipped: "Archipelago Star" },
  { name: "Bay Trader", ports: ["Gdańsk", "Gdynia"], count: 7, path: [gdansk, [54.51, 18.73], [54.58, 18.74], gdynia], type: "Coastal cargo", speed: 6 },
  { name: "Amber Line", ports: ["Gdańsk", "Klaipėda"], count: 8, path: [gdansk, [54.53, 18.86], [54.68, 19.08], [55.04, 19.49], [55.44, 20.32], [55.74, 20.99]], type: "General cargo" },
  { name: "Southern Baltic", ports: ["Gdynia", "Karlskrona"], count: 5, path: [gdynia, [54.55, 18.76], hel, [54.77, 18.69], [55.60, 17.29], [56.02, 15.71]], type: "Bulk carrier" },
  { name: "Gotland Trader", ports: ["Klaipėda", "Visby"], count: 5, path: [[55.74, 20.99], [56.60, 20.51], [57.19, 19.70], [58.16, 19.35], [58.00, 18.23], [57.65, 18.22]], type: "Container ship" },
  { name: "Gulf Runner", ports: ["Riga", "Ventspils"], count: 5, path: [[57.08, 23.97], [57.53, 23.24], [57.76, 22.08], [57.55, 21.44], [57.40, 21.48]], type: "Tanker" },
  { name: "Åland Trader", ports: ["Stockholm", "Mariehamn"], count: 4, path: [...stockholmApproach.slice().reverse(), [59.86, 19.37], [59.99, 19.53], [60.07, 19.91]], type: "Ro-pax ferry" },
  { name: "Kvarken Shuttle", ports: ["Vaasa", "Umeå"], count: 5, path: [[63.09, 21.54], [63.09, 21.20], [63.18, 20.62], [63.56, 20.50], [63.66, 20.34]], type: "Ro-pax ferry" },
  { name: "Bothnian Carrier", ports: ["Luleå", "Oulu"], count: 5, path: [[65.51, 22.31], [65.30, 22.71], [64.94, 23.86], [64.93, 24.84], [65.02, 25.32]], type: "Bulk carrier" },
  { name: "Kattegat Trader", ports: ["Kiel", "Gothenburg"], count: 6, path: [[54.41, 10.22], [54.66, 10.60], [55.00, 11.02], [55.36, 10.92], [55.96, 10.98], [56.60, 11.31], gothenburg], type: "Ro-ro cargo" },
  { name: "Skagerrak Trader", ports: ["Gothenburg", "Esbjerg"], count: 5, path: [gothenburg, skagen, [57.91, 9.48], [57.46, 7.79], [56.10, 7.45], [55.38, 7.88], [55.44, 8.34]], type: "General cargo" },
  { name: "Dogger Carrier", ports: ["Esbjerg", "Aberdeen"], count: 6, path: [[55.44, 8.34], [55.38, 7.92], [55.84, 6.13], [56.72, 2.80], [57.15, -1.93]], type: "Tanker" },
  { name: "North Sea Trader", ports: ["Rotterdam", "Hull"], count: 6, path: [[51.98, 3.86], [52.28, 3.32], [53.25, 2.06], [53.67, 0.53], [53.63, 0.07], [53.72, -0.31]], type: "Container ship" },
  { name: "Channel Trader", ports: ["Dover", "Rotterdam"], count: 6, path: [[51.11, 1.34], [51.16, 1.61], [51.41, 2.10], [51.72, 2.98], [51.98, 3.86]], type: "Container ship" },
  { name: "Viking Carrier", ports: ["Newcastle", "Stavanger"], count: 6, path: [[55.01, -1.34], [56.16, 0.80], [57.44, 3.05], [58.90, 5.44], [59.03, 5.68]], type: "Offshore supply" },
];

const offshoreTraffic = [
  { name: "North Viking", ports: ["Aberdeen", "Bergen"], count: 18, path: [[57.15, -1.93], [57.80, -.15], [58.55, 1.95], [59.96, 3.75], [60.30, 4.76]], type: "Offshore supply" },
  { name: "Shetland Carrier", ports: ["Lerwick", "Bergen"], count: 16, path: [[60.15, -1.05], [60.27, .10], [60.43, 2.12], [60.52, 4.43], [60.30, 4.76]], type: "Bulk carrier" },
  { name: "Forth Carrier", ports: ["Forth", "Stavanger"], count: 18, path: [[56.06, -3.04], [56.16, -2.26], [56.77, -.85], [57.92, 2.03], [58.74, 5.07], [59.03, 5.68]], type: "Tanker" },
  { name: "Norwegian Coastal", ports: ["Bergen", "Kristiansand"], count: 16, path: [[60.30, 4.76], [59.57, 4.59], [58.59, 5.28], [57.93, 6.62], [58.03, 7.69], [58.11, 8.03]], type: "Coastal cargo" },
  { name: "Jutland Shuttle", ports: ["Kristiansand", "Hirtshals"], count: 18, path: [[58.11, 8.03], [57.96, 8.15], [57.74, 8.88], [57.61, 9.47], [57.60, 9.96]], type: "Ro-pax ferry" },
  { name: "Humber Carrier", ports: ["Immingham", "Bremerhaven"], count: 20, path: [[53.63, -.16], [53.70, .13], [54.06, 1.45], [54.38, 4.09], [54.23, 7.29], [53.92, 8.16], [53.57, 8.51]], type: "Container ship" },
  { name: "Bight Carrier", ports: ["Rotterdam", "Esbjerg"], count: 20, path: [[51.98, 3.86], [52.63, 3.73], [53.62, 4.27], [54.31, 6.15], [55.38, 7.88], [55.44, 8.34]], type: "General cargo" },
  { name: "Southern Shuttle", ports: ["Harwich", "Hook van Holland"], count: 15, path: [[51.93, 1.35], [51.89, 1.56], [51.94, 2.45], [52.08, 3.28], [52.00, 3.99]], type: "Ro-pax ferry" },
  { name: "Outer Elbe", ports: ["Cuxhaven", "Aberdeen"], count: 17, path: [[53.89, 8.69], [53.99, 8.38], [54.10, 7.97], [54.88, 5.05], [56.31, 1.65], [57.15, -1.93]], type: "Container ship" },
  { name: "Vistula Carrier", ports: ["Gdańsk", "Nynäshamn"], count: 21, path: [gdansk, [54.52, 18.89], [55.48, 18.92], [57.02, 19.54], [58.26, 19.42], [58.57, 18.36], [58.82, 17.96]], type: "Bulk carrier" },
  { name: "Western Baltic Shuttle", ports: ["Rostock", "Trelleborg"], count: 18, path: [[54.19, 12.09], [54.32, 12.12], [54.73, 12.47], [55.11, 13.21], [55.34, 13.14]], type: "Ro-pax ferry" },
  { name: "Baltic Shuttle", ports: ["Tallinn", "Stockholm"], count: 16, path: [[59.46, 24.78], [59.64, 24.59], [59.44, 23.46], [59.36, 21.51], ...stockholmApproach], type: "Passenger ferry" },
];

const traffic = [
  ...originalTraffic.map((route) => ({ ...route, count: route.count * 2 })),
  ...offshoreTraffic,
];

const interferenceSites = [
  [[60.02, 28.67], 110],
  [[55.10, 19.74], 115],
  [[54.58, 18.91], 95],
  [[54.77, 18.60], 90],
  [[63.37, 20.59], 82],
  [[56.51, 18.53], 92],
  [[57.24, 20.70], 88],
  [[57.73, 9.30], 95],
  [[54.30, 2.06], 100],
  [[58.06, 4.14], 96],
  [[56.25, -.99], 86],
];

const spoofingAreas = [
  { position: [56.52, 20.91], radiusKm: 42 },
  { position: [57.41, 21.45], radiusKm: 38 },
  { position: [57.71, 22.61], radiusKm: 46 },
  { position: [57.24, 23.75], radiusKm: 42 },
];

export function expandRegionalScenario(data) {
  const fitted = new Set(["suomenlahti", "coast-guard", "nordhamn"]);
  const vessels = data.vessels.map(({ osnma, crpaError, ...vessel }) => (
    fitted.has(vessel.id) ? { ...vessel, osnma, crpaError } : vessel
  ));
  const duration = data.sampleMinutes.at(-1);
  for (const [routeIndex, route] of traffic.entries()) {
    for (let index = 0; index < route.count; index++) {
      const reverse = index % 2 === 1;
      const path = reverse ? route.path.slice().reverse() : route.path;
      const progress = (index + .5) / route.count;
      const speed = route.speed ?? (route.type.includes("ferry") ? 16 : 12);
      const namedFerry = index === 0 && Boolean(route.equipped);
      const latvianRoute = (route.name === "Gulf Runner" && [0, 2, 8].includes(index))
        || (route.name === "Gotland Trader" && index === 2);
      vessels.push({
        id: "regional-" + routeIndex + "-" + index,
        name: namedFerry ? route.equipped : route.name + " " + String(index + 1).padStart(2, "0"),
        type: route.type,
        origin: route.ports[reverse ? 1 : 0],
        destination: route.ports[reverse ? 0 : 1],
        osnma: namedFerry || latvianRoute,
        ...makeTrack(path, reverse ? 1 - progress : progress, speed + index % 3, duration),
      });
    }
  }
  const regionalVessels = vessels.slice(data.vessels.length);
  const candidates = regionalVessels.filter((vessel) => !vessel.osnma);
  const alreadyFitted = vessels.filter((vessel) => vessel.osnma || vessel.crpaError !== undefined).length;
  const remaining = Math.round(vessels.length * .05) - alreadyFitted;
  for (let index = 0; index < remaining; index++) {
    const vessel = candidates[Math.floor((index + .5) * candidates.length / remaining)];
    if (index % 3 !== 1) vessel.osnma = true;
    if (index % 3 !== 0) vessel.crpaError = (index % 7 - 3) * .3;
  }
  const { from, to, estimateMinute } = data.interference;
  const additionalInterference = interferenceSites.map(([position, detectionRangeKm]) => ({
    position, detectionRangeKm, from, to, estimateMinute,
  }));
  return {
    ...data, vessels, additionalInterference, spoofingAreas,
    corridors: [data.corridor, helsinkiStockholm, turkuStockholm],
  };
}

function makeTrack(path, progress, speed, duration) {
  const distances = [0];
  for (let i = 1; i < path.length; i++) {
    distances.push(distances[i - 1] + L.latLng(path[i - 1]).distanceTo(path[i]));
  }
  const start = distances.at(-1) * progress;
  const metersPerMinute = speed * 1852 / 60;
  const finish = Math.min(distances.at(-1), start + metersPerMinute * duration);
  function pointAt(distance) {
    const end = distances.findIndex((value) => value >= distance);
    const fraction = (distance - distances[end - 1]) / (distances[end] - distances[end - 1]);
    return path[end - 1].map((start, axis) => start + (path[end][axis] - start) * fraction);
  }

  const ais = [pointAt(start)];
  const trackMinutes = [0];
  for (const [index, distance] of distances.entries()) {
    const minute = (distance - start) / metersPerMinute;
    if (minute <= 0 || minute >= duration) continue;
    ais.push(path[index]);
    trackMinutes.push(minute);
  }
  ais.push(pointAt(finish));
  trackMinutes.push(duration);
  return { ais, trackMinutes };
}

const regionalBuoys = [
  ["Vyborg Bay", [60.33, 28.51]], ["Eastern fairway", [59.99, 28.29]], ["Narva Bay", [59.74, 28.52]],
  ["Osmussaar", [59.37, 23.25]], ["Hanko Outer", [59.68, 22.89]], ["Utö Outer", [59.70, 21.38]],
  ["Åland Sea", [59.97, 19.26]], ["Söderarm", [59.75, 19.53]], ["Bothnian Sea", [62.00, 18.67]],
  ["Kvarken", [63.39, 20.53]], ["Bay of Bothnia", [65.09, 23.69]], ["Gotska Sandön", [58.28, 19.30]],
  ["Gotland East", [57.48, 19.27]], ["Irbe Strait", [57.71, 22.08]], ["Ventspils Outer", [57.40, 21.27]],
  ["Klaipėda Outer", [55.73, 20.87]], ["Curonian Approach", [55.29, 20.51]], ["Sambia Outer", [55.11, 19.93]],
  ["Vistula Approach", [54.52, 19.07]], ["Gdańsk Roads", [54.51, 18.82]], ["Gdańsk Bay", [54.67, 18.96]],
  ["Hel Approach", [54.66, 18.65]], ["Puck Bay", [54.63, 18.53]], ["Bornholm East", [55.09, 15.47]],
  ["Arkona Basin", [54.87, 13.72]], ["Great Belt", [55.36, 11.00]], ["Kattegat", [56.66, 11.19]],
  ["Skagen Outer", [57.84, 10.66]], ["Jutland Bank", [56.90, 7.55]], ["Dogger Bank", [55.08, 2.42]],
  ["German Bight", [54.14, 7.72]], ["Frisian Approach", [53.58, 5.61]], ["Humber Approach", [53.64, 0.22]],
  ["Southern Bight", [52.28, 3.25]], ["Forth Approach", [56.16, -2.37]], ["Norwegian Trench", [58.18, 4.16]],
];

const regionalStations = [
  ["Hamina", [60.54, 27.15]], ["Virolahti", [60.50, 27.71]], ["Vaindloo", [59.82, 26.36]],
  ["Pakri", [59.38, 24.05]], ["Turku", [60.43, 22.23]], ["Utö", [59.78, 21.37]], ["Mariehamn", [60.10, 19.93]],
  ["Söderarm", [59.75, 19.41]], ["Nynäshamn", [58.90, 17.95]], ["Gävle", [60.70, 17.19]],
  ["Rauma", [61.13, 21.46]], ["Pori", [61.64, 21.48]], ["Vaasa", [63.10, 21.55]],
  ["Umeå", [63.69, 20.34]], ["Luleå", [65.58, 22.22]], ["Oulu", [65.02, 25.43]],
  ["Fårö", [57.97, 19.23]], ["Visby", [57.64, 18.29]], ["Liepāja", [56.53, 20.99]],
  ["Ventspils", [57.40, 21.55]], ["Klaipėda", [55.73, 21.09]], ["Nida", [55.31, 21.00]],
  ["Krynica Morska", [54.38, 19.44]], ["Gdańsk Harbour", [54.41, 18.68]], ["Gdynia", [54.54, 18.55]],
  ["Hel", [54.61, 18.81]], ["Rozewie", [54.83, 18.34]], ["Ustka", [54.59, 16.86]],
  ["Bornholm", [55.10, 14.70]], ["Kiel", [54.43, 10.18]], ["Læsø", [57.29, 11.10]],
  ["Gothenburg", [57.67, 11.74]], ["Skagen", [57.74, 10.64]], ["Esbjerg", [55.47, 8.43]],
  ["Heligoland", [54.18, 7.89]], ["Den Helder", [52.96, 4.76]], ["Rotterdam", [51.98, 4.05]],
  ["Spurn Head", [53.58, 0.11]], ["Aberdeen", [57.14, -2.08]], ["Stavanger", [58.97, 5.72]],
  ["Bergen", [60.38, 5.31]], ["Fedje", [60.78, 4.71]], ["Utsira", [59.31, 4.89]],
  ["Lindesnes", [57.98, 7.05]], ["Kristiansand", [58.14, 8.01]], ["Lerwick", [60.16, -1.15]],
  ["Kirkwall", [58.99, -2.96]], ["Flamborough", [54.12, -.08]],
  ["Kolka", [57.76, 22.59]], ["Riga Bay", [57.07, 23.97]],
];

const spoofingStations = new Set(["Liepāja", "Ventspils", "Kolka", "Riga Bay"]);

export function expandRegionalSensors(sites, buoyFields) {
  return [
    ...sites,
    ...regionalBuoys.map(([name, position], i) => ({
      id: "regional-buoy-" + i, name: name + " buoy", type: "buoy", position, crpaError: (i % 8 - 4) * .25,
    })),
    ...Object.entries(buoyFields).flatMap(([name, positions], field) => positions.map((position, index) => ({
      id: "offshore-buoy-" + field + "-" + index, name: name + " buoy " + String(index + 1).padStart(2, "0"),
      type: "buoy", position, crpaError: (index % 8 - 4) * .25,
    }))),
    ...regionalStations.map(([name, position], i) => ({
      id: "regional-station-" + i, name: name + " coast station", type: "station", position, osnma: spoofingStations.has(name), crpaError: (i % 9 - 4) * .17,
    })),
  ].map((site) => ({ ...site, horizonKm: site.type === "station" ? 80 : 30 }));
}
