// Basemap configuration. Each option loads a genuine provider layer suited to
// its name; nothing is a recoloured copy of another layer.
//
// Defaults are public tile services that need no key and are suitable for
// development and demonstration only (see docs/MAP_PROVIDERS.md for terms,
// attribution and production guidance). Every URL can be replaced with a
// self-hosted or keyed provider through VITE_MAP_* environment variables, and a
// layer can be switched off with VITE_MAP_DISABLED_LAYERS (e.g. for air-gapped
// deployments without imagery).

export type BasemapId = 'standard' | 'terrain' | 'satellite' | 'hybrid';

export interface TileSource {
  url: string;
  attribution: string;
  subdomains?: string;
  maxNativeZoom: number;
  className?: string;
}

export interface BasemapDef {
  id: BasemapId;
  label: string;
  description: string;
  sources: TileSource[]; // drawn bottom to top
  enabled: boolean;
  disabledReason?: string;
}

const env = import.meta.env;
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
const ESRI_IMAGERY_ATTR = 'Imagery &copy; <a href="https://www.esri.com" target="_blank" rel="noreferrer">Esri</a> — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community';

const disabled = new Set(
  String(env.VITE_MAP_DISABLED_LAYERS || '')
    .split(',')
    .map((s: string) => s.trim().toLowerCase())
    .filter(Boolean),
);

const def = (
  id: BasemapId,
  label: string,
  description: string,
  sources: TileSource[],
): BasemapDef => ({
  id,
  label,
  description,
  sources,
  enabled: !disabled.has(id) && sources.every((s) => Boolean(s.url)),
  disabledReason: disabled.has(id) ? 'Disabled by configuration (VITE_MAP_DISABLED_LAYERS)' : undefined,
});

export const BASEMAPS: BasemapDef[] = [
  // CARTO's keyless basemaps (used by the original app) now serve an "API KEY REQUIRED" placeholder,
  // so the default standard layer is Esri World Street Map. Point VITE_MAP_STANDARD_URL at any XYZ source to replace it.
  def('standard', 'Standard', 'Street map with place names', [{
    url: env.VITE_MAP_STANDARD_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: env.VITE_MAP_STANDARD_ATTRIBUTION || `Tiles &copy; <a href="https://www.esri.com" target="_blank" rel="noreferrer">Esri</a> — Sources: Esri, HERE, Garmin, USGS, NGA, ${OSM}, and the GIS User Community`,
    maxNativeZoom: 18,
  }]),
  def('terrain', 'Terrain', 'Topographic map with relief shading', [{
    url: env.VITE_MAP_TERRAIN_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: env.VITE_MAP_TERRAIN_ATTRIBUTION || 'Tiles &copy; Esri — Esri, HERE, Garmin, FAO, NOAA, USGS, and the GIS User Community',
    maxNativeZoom: 17,
  }]),
  def('satellite', 'Satellite', 'Aerial and satellite imagery', [{
    url: env.VITE_MAP_SATELLITE_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: env.VITE_MAP_SATELLITE_ATTRIBUTION || ESRI_IMAGERY_ATTR,
    maxNativeZoom: 18,
  }]),
  def('hybrid', 'Hybrid', 'Imagery with boundaries, places and roads', [
    {
      url: env.VITE_MAP_SATELLITE_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: env.VITE_MAP_SATELLITE_ATTRIBUTION || ESRI_IMAGERY_ATTR,
      maxNativeZoom: 18,
    },
    {
      url: env.VITE_MAP_HYBRID_TRANSPORT_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      attribution: '',
      maxNativeZoom: 18,
    },
    {
      url: env.VITE_MAP_HYBRID_LABELS_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      attribution: env.VITE_MAP_HYBRID_LABELS_ATTRIBUTION || 'Labels &copy; Esri',
      maxNativeZoom: 18,
    },
  ]),
];

export const BASEMAP_BY_ID: Record<BasemapId, BasemapDef> = Object.fromEntries(BASEMAPS.map((b) => [b.id, b])) as Record<BasemapId, BasemapDef>;

export const DEFAULT_BASEMAP: BasemapId =
  (BASEMAPS.find((b) => b.id === 'standard' && b.enabled) ?? BASEMAPS.find((b) => b.enabled) ?? BASEMAPS[0]).id;

const STORAGE_KEY = 'ops_basemap';

export function loadStoredBasemap(): BasemapId {
  try {
    const v = localStorage.getItem(STORAGE_KEY) as BasemapId | null;
    if (v && BASEMAP_BY_ID[v]?.enabled) return v;
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_BASEMAP;
}

export function storeBasemap(id: BasemapId) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* storage unavailable */
  }
}

export const BOUNDARY_NOTICE =
  'Boundaries and names on third-party basemaps follow the provider’s own depiction and may not match official Survey of India boundaries.';
