# Baltic Shield

Baltic Shield is a static replay of simulated GNSS interference. Use the scenario menu to switch between the Baltic and North Sea overview and the Helsinki–Tallinn crossing.

- Scenario 1 follows 400 vessels across the Baltic and North Sea. Twenty carry CRPA, OSNMA, or both. Ferry routes link Helsinki with Tallinn and Stockholm, and Turku with Stockholm. The sensor network has 256 buoys and 56 coastal stations. The modeled horizon is 30 km for buoys and 80 km for coastal stations. The starting view colors the water green from the Baltic to the Norwegian coast. Enable Receiver coverage to display the modeled ranges. Twelve simulated offshore interference sources and four spoofing areas along Latvia’s coast share one active window.
- Scenario 2 follows the Helsinki–Tallinn crossing. The SAR contact becomes available at 10:40 UTC. The Coast Guard reaches the unidentified vessel at 12:23 UTC, and the replay continues until 12:35 UTC. It retains the lowest observed C/N₀ through the selected replay time and keeps its 45 km fixed receiver horizon.

Both replays include ship and sensor reports, a C/N₀ heatmap, and replay speed controls. Overlapping CRPA bearings suggest a search area. **Find vessel** locates the SAR contact. Select the unidentified vessel marker to open the reference imagery. Reports are sent every one to five simulated minutes.

## Preview locally

From the project folder, start a static file server.

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000/`. Edit `data.json`, `scenario-1.js`, and `assets/regional-buoys.json` for Scenario 1 or `scenario-2.json` for Scenario 2. Map tiles load from OpenStreetMap and OpenSeaMap. The simplified basemap uses bundled Natural Earth data.
