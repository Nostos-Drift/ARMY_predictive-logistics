import React, { useCallback, useMemo, useState } from 'react';
import type L from 'leaflet';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';
import { OperationsMap, TileHealth } from '../components/map/OperationsMap';
import { BasePanel } from '../components/map/BasePanel';
import { LayerControl, Legend, ZoomControls } from '../components/map/MapControls';
import { BASEMAP_BY_ID, BASEMAPS } from '../map/basemaps';

export const MapWorkspace: React.FC = () => {
  const { locations, loading, mapState, basemap, setBasemap, connection } = useLogistics();
  const [tileHealth, setTileHealth] = useState<TileHealth>('loading');
  const [map, setMap] = useState<L.Map | null>(null);
  const onTileHealth = useCallback((h: TileHealth) => setTileHealth(h), []);
  const onMapReady = useCallback((m: L.Map) => setMap((prev) => prev ?? m), []);
  const panelOpen = mapState.view.kind === 'base';
  const supply = mapState.view.kind === 'base' ? mapState.view.supply : null;
  const supplyActive = Boolean(supply && (supply.status === 'proposal' || (supply.status === 'result' && supply.result.outcome !== 'no_shortage')));
  const allPoints = useMemo(() => locations.map((l) => [l.latitude, l.longitude] as [number, number]), [locations]);
  const fallback = BASEMAPS.find((b) => b.enabled && b.id !== basemap);

  return (
    <div className={`map-workspace ${panelOpen ? 'map-workspace--panel' : ''}`}>
      <div className="map-stage">
        <OperationsMap onTileHealth={onTileHealth} onMapReady={onMapReady} />

        <div className="map-overlay map-overlay--top-left">
          <LayerControl />
        </div>
        <div className="map-overlay map-overlay--top-right">
          <ZoomControls map={map} fitTo={allPoints} />
        </div>
        <div className="map-overlay map-overlay--bottom-right">
          <Legend supplyActive={supplyActive} />
        </div>

        {(tileHealth === 'unavailable' || tileHealth === 'degraded') && (
          <div className="map-banner" role="status">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <span>
              {BASEMAP_BY_ID[basemap].label} tiles {tileHealth === 'unavailable' ? 'are not loading' : 'are loading only partially'}
              {typeof navigator !== 'undefined' && !navigator.onLine ? ' (this device is offline)' : ' (provider unreachable or rate-limited)'}.
              Markers and data still work.
            </span>
            {fallback && (
              <button type="button" className="btn btn--secondary" onClick={() => setBasemap(fallback.id)}>
                Switch to {fallback.label}
              </button>
            )}
          </div>
        )}

        {loading && locations.length === 0 && (
          <div className="map-center-note" role="status"><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading locations…</div>
        )}
        {!loading && locations.length === 0 && (
          <div className="map-center-note map-center-note--warn" role="alert">
            No locations are available{connection.status === 'offline' ? ' — the backend is unreachable' : ''}. Load the demo seed
            with <code>python -m app.db.seed</code> in <code>backend/</code>.
          </div>
        )}
      </div>

      {panelOpen && <BasePanel />}
    </div>
  );
};
