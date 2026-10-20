# Map layers and providers

The Operations map offers four base maps and two overlays. Each base map loads a
real provider layer suited to its name; none is a recoloured copy of another.

| Option | Default source | Notes |
|---|---|---|
| Standard | Esri World Street Map | Street map with place names |
| Terrain | Esri World Topographic Map | Topographic map with relief shading |
| Satellite | Esri World Imagery | Aerial / satellite imagery |
| Hybrid | Esri World Imagery + Esri Reference/World Transportation + Esri Reference/World Boundaries and Places | Imagery with roads and labels |

Overlays: **Canteens** (synthetic supply facilities from `/api/v1/supply/facilities`) and
**Road corridors** (schematic straight links between connected locations, coloured by
status — not real road geometry).

Configuration lives in `frontend/src/map/basemaps.ts`; every URL and attribution can be
overridden with `VITE_MAP_*` variables (see `frontend/.env.example`).

## Why not CARTO / OpenStreetMap by default

- The original app used CARTO Voyager for its "Map" option. CARTO's keyless endpoint now
  returns an **"API KEY REQUIRED" placeholder image with HTTP 200** (verified 2026-10-20),
  so it cannot be detected as an error and was replaced.
- `tile.openstreetmap.org` works without a key but its
  [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) forbids heavy
  or production use and requires a valid HTTP referer. It is fine for occasional
  development; set `VITE_MAP_STANDARD_URL` to use it.

## Terms, attribution and production use

- The Esri endpoints above are publicly reachable without a key and are used here for
  development and demonstration. Production or high-volume use requires an ArcGIS
  account/licence under Esri's terms; check them before deploying.
- Attribution is always shown (bottom-left of the map). Do not remove it. If you replace
  a provider, set the matching `*_ATTRIBUTION` variable.
- `VITE_*` values are compiled into the browser bundle. Only use public or
  referrer-restricted browser tokens there; never a private server credential.
- **Boundaries:** names and borders on third-party basemaps follow the provider's own
  depiction and may not match official Survey of India boundaries. For official use,
  configure a compliant tile source.

## Offline / air-gapped deployments

All default layers need internet access. The README's earlier claim that map tiles run
"self-contained" was not accurate. For an air-gapped deployment:

1. Host an XYZ tile server inside the network and point `VITE_MAP_STANDARD_URL` at it.
2. Hide layers you cannot serve: `VITE_MAP_DISABLED_LAYERS=satellite,hybrid,terrain`.

Markers, panels and all data keep working without tiles.

## Failure handling

- The selector disables (and explains) layers turned off by configuration.
- The map counts tile loads and errors for the active layer. When tiles fail (provider
  unreachable, rate-limited or the device offline) a banner says so and offers to switch
  to another configured layer. Markers and data are unaffected.
- A provider that answers with a placeholder image and HTTP 200 (as CARTO does) cannot be
  detected automatically; that is why such providers are not used as defaults.

## Distances

Supply connections are drawn as straight dashed lines and labelled with Haversine
(great-circle) distance. They show proximity only; no routing service is configured, so
they are not driving routes and do not confirm that a road exists.
