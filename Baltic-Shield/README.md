# Baltic Shield

A static maritime map demo for the Gulf of Finland. Vessel tracks, SAR observations, CRPA bearings, and spoofing flags are simulated. The site runs in the browser and is open to visitors without a sign-in.

## Preview locally

From the project folder, start a static file server.

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000/`. Edit `data.json` to change the demo tracks, interference schedule, or sensor readings. Map tiles load from OpenStreetMap and OpenSeaMap. The simplified basemap uses bundled Natural Earth data.
