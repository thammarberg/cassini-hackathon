export function createChart(geography, theme, reduceMotion, regionalBounds) {
  const map = L.map("map", {
    zoomControl: false,
    scrollWheelZoom: true,
    touchZoom: true,
    worldCopyJump: true,
    minZoom: 2,
    maxZoom: 19,
    zoomSnap: 0.25,
    zoomAnimation: !reduceMotion,
    fadeAnimation: !reduceMotion,
  });

  for (const [name, zIndex] of Object.entries({
    geography: 195, labels: 255, heat: 350, spoofHeat: 360, coverage: 375, tracks: 398, bearings: 402, observations: 420, satellite: 430,
  })) {
    map.createPane(name).style.zIndex = zIndex;
  }
  map.attributionControl.setPrefix(false);
  L.control.scale({ imperial: false, maxWidth: 135 }).addTo(map);

  const osmCredit = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
  const natureCredit = '<a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>';
  const maritimeCredit = '© <a href="https://www.openseamap.org/" target="_blank" rel="noreferrer">OpenSeaMap</a>';
  const street = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: osmCredit, className: "street-tiles", maxNativeZoom: 19,
  });
  const seamarks = L.tileLayer("https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png", {
    attribution: maritimeCredit, minZoom: 6, maxNativeZoom: 18, updateWhenIdle: true,
  });

  const simple = L.layerGroup([], { attribution: natureCredit });
  const regionalWater = regionalBounds ? L.rectangle(regionalBounds, {
    pane: "geography", stroke: false, fill: true, fillColor: theme("regional-water"),
    fillOpacity: 1, interactive: false,
  }).addTo(simple) : null;

  function setJammingVisible(visible) {
    regionalWater?.setStyle({ fillOpacity: visible ? 1 : 0 });
  }
  const landStyle = { color: "#48554d", weight: 0.8, fillColor: theme("land"), fillOpacity: 1 };
  for (const [shape, style] of [
    [geography.world, landStyle],
    [geography.baltic, landStyle],
    [geography.lakes, { color: "#41524c", fillColor: theme("water"), fillOpacity: 1, weight: 0.5 }],
    [geography.borders, { color: "#687467", opacity: 0.75, dashArray: "3 4", weight: 1 }],
  ]) {
    L.geoJSON(shape, { pane: "geography", interactive: false, style }).addTo(simple);
  }

  function mapLabel(name, lat, lng, type) {
    const text = document.createElement("span");
    text.textContent = name;
    return L.marker([lat, lng], {
      pane: "labels", interactive: false, keyboard: false,
      icon: L.divIcon({ html: text, className: "place-label place-label--" + type, iconSize: null, iconAnchor: [1, 0] }),
    });
  }

  const regionalLabels = L.layerGroup([
    mapLabel("Helsinki", 60.169, 24.942, "city"),
    mapLabel("Tallinn", 59.437, 24.745, "city"),
    mapLabel("Hanko", 59.824, 22.969, "city"),
    mapLabel("Kotka", 60.466, 26.946, "city"),
    mapLabel("Porvoo", 60.393, 25.664, "city"),
    mapLabel("Paldiski", 59.351, 24.056, "city"),
    mapLabel("Narva", 59.379, 28.190, "city"),
    mapLabel("Finland", 60.59, 24.45, "country"),
    mapLabel("Estonia", 59.22, 25.66, "country"),
    mapLabel("Gulf of Finland", 59.69, 24.63, "water"),
  ]);
  const seaLabels = L.layerGroup([
    mapLabel("Baltic Sea", 57.80, 17.25, "water"),
    mapLabel("North Sea", 56.52, 3.90, "water"),
    mapLabel("Gulf of Bothnia", 63.81, 21.15, "water"),
    mapLabel("Stockholm", 59.33, 18.12, "city"),
    mapLabel("Turku", 60.44, 22.25, "city"),
    mapLabel("Gdańsk", 54.37, 18.68, "city"),
    mapLabel("Latvia", 56.93, 24.71, "country"),
    mapLabel("Gothenburg", 57.70, 11.94, "city"),
    mapLabel("Bergen", 60.39, 5.32, "city"),
    mapLabel("Stavanger", 58.97, 5.73, "city"),
    mapLabel("Aberdeen", 57.15, -2.09, "city"),
    mapLabel("Rotterdam", 51.92, 4.48, "city"),
  ]);
  if (regionalBounds) simple.addLayer(seaLabels);
  const basemaps = { street, simple, maritime: L.layerGroup([street, seamarks]) };
  const basemapButtons = document.querySelectorAll("[data-base]");
  let activeBasemap;

  function setBasemap(key) {
    const next = basemaps[key];
    if (activeBasemap === next) return;
    activeBasemap?.remove();
    activeBasemap = next.addTo(map);
    for (const button of basemapButtons) button.setAttribute("aria-pressed", button.dataset.base === key);
  }

  for (const button of basemapButtons) button.addEventListener("click", () => setBasemap(button.dataset.base));
  map.on("zoomend", () => {
    const localZoom = map.getZoom() >= 6;
    if (localZoom) simple.addLayer(regionalLabels);
    else simple.removeLayer(regionalLabels);
    if (regionalBounds) map.getContainer().classList.toggle("regional-overview", !localZoom);
  });
  return { map, setBasemap, setJammingVisible };
}


export function createCountryFlags() {
  const gulfFlags = [
    ["fi", "Finland", [60.265, 24.91], "0 0 18 11"],
    ["ee", "Estonia", [59.34, 24.82], "0 0 11 7"],
  ];
  const nearbyFlags = [
    ["se", "Sweden", [59.42, 17.99], "0 0 16 10"],
    ["lv", "Latvia", [56.97, 24.22], "0 0 10 5"],
    ["ru", "Russia", [59.88, 30.35], "0 0 9 6"],
  ];
  const layer = L.layerGroup();
  const markers = [];
  const sizeKey = "baltic-shield.scenario-2.country-flag-size";
  let flagWidth = 34;
  try {
    const saved = Number(localStorage.getItem(sizeKey));
    if (Number.isInteger(saved) && saved >= 20 && saved <= 64) flagWidth = saved;
  } catch {
    // Use the default size when browser storage is unavailable.
  }

  function flagIcon(html, width) {
    const iconWidth = width + 2;
    const iconHeight = Math.ceil(width * 2 / 3) + 2;
    return L.divIcon({
      className: "country-flag-marker", html,
      iconSize: [iconWidth, iconHeight],
      iconAnchor: [iconWidth / 2, iconHeight / 2],
    });
  }

  for (const [code, name, defaultPosition, viewBox] of [...gulfFlags, ...nearbyFlags]) {
    const key = "baltic-shield.scenario-2.country-flag." + code;
    let position = defaultPosition;
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved) && saved.length === 2 && saved.every(Number.isFinite)) position = saved;
    } catch {
      // The default position works when browser storage is unavailable.
    }

    const html = '<svg viewBox="' + viewBox + '" aria-hidden="true"><use href="#flag-' + code + '"></use></svg>';
    const marker = L.marker(position, {
      icon: flagIcon(html, flagWidth), title: name + " flag", draggable: true, keyboard: false, zIndexOffset: 300,
    }).addTo(layer);
    markers.push({ marker, html });
    marker.on("dragend", () => {
      const { lat, lng } = marker.getLatLng().wrap();
      try {
        localStorage.setItem(key, JSON.stringify([lat, lng]));
      } catch {
        // Leaflet keeps the new position for the current page.
      }
    });
  }
  function setSize(width) {
    for (const { marker, html } of markers) marker.setIcon(flagIcon(html, width));
    try {
      localStorage.setItem(sizeKey, String(width));
    } catch {
      // The markers keep their new size for the current page.
    }
  }

  return { layer, flagWidth, setSize, overviewPositions: gulfFlags.map(([, , position]) => position) };
}
