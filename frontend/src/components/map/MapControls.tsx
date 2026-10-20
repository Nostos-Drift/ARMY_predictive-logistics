import React, { useEffect, useRef, useState } from 'react';
import { Layers, Maximize2, Minus, Plus } from 'lucide-react';
import type L from 'leaflet';
import { BASEMAPS, BOUNDARY_NOTICE, BasemapId } from '../../map/basemaps';
import { useLogistics } from '../../context/LogisticsContext';

export const LayerControl: React.FC = () => {
  const { basemap, setBasemap, overlays, setOverlay } = useLogistics();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation(); // close only this menu, not the base panel underneath
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const active = BASEMAPS.find((b) => b.id === basemap);
  return (
    <div className="map-ctl-group" ref={ref}>
      <button
        type="button"
        className="map-ctl map-ctl--wide"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
        title="Map layers"
      >
        <Layers className="w-4 h-4" aria-hidden="true" />
        <span>{active?.label ?? 'Layers'}</span>
      </button>
      {open && (
        <div className="layer-pop" role="dialog" aria-label="Map layers">
          <fieldset>
            <legend>Base map</legend>
            {BASEMAPS.map((b) => (
              <label key={b.id} className={`layer-opt ${!b.enabled ? 'layer-opt--disabled' : ''}`} title={b.disabledReason}>
                <input
                  type="radio"
                  name="basemap"
                  value={b.id}
                  checked={basemap === b.id}
                  disabled={!b.enabled}
                  onChange={() => setBasemap(b.id as BasemapId)}
                />
                <span>
                  <span className="layer-opt__label">{b.label}</span>
                  <span className="layer-opt__desc">{b.enabled ? b.description : b.disabledReason}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Overlays</legend>
            <label className="layer-opt">
              <input type="checkbox" checked={overlays.canteens} onChange={(e) => setOverlay('canteens', e.target.checked)} />
              <span>
                <span className="layer-opt__label">Canteens</span>
                <span className="layer-opt__desc">Synthetic supply facilities</span>
              </span>
            </label>
            <label className="layer-opt">
              <input type="checkbox" checked={overlays.corridors} onChange={(e) => setOverlay('corridors', e.target.checked)} />
              <span>
                <span className="layer-opt__label">Road corridors</span>
                <span className="layer-opt__desc">Schematic links by status (not road geometry)</span>
              </span>
            </label>
          </fieldset>
          <p className="layer-pop__note">{BOUNDARY_NOTICE}</p>
        </div>
      )}
    </div>
  );
};

/** Zoom and "fit all bases" buttons, driving the Leaflet map instance. */
export const ZoomControls: React.FC<{ map: L.Map | null; fitTo: [number, number][] }> = ({ map, fitTo }) => {
  if (!map) return null;
  return (
    <div className="map-ctl-stack" role="group" aria-label="Zoom">
      <button type="button" className="map-ctl" onClick={() => map.zoomIn()} aria-label="Zoom in" title="Zoom in">
        <Plus className="w-4 h-4" />
      </button>
      <button type="button" className="map-ctl" onClick={() => map.zoomOut()} aria-label="Zoom out" title="Zoom out">
        <Minus className="w-4 h-4" />
      </button>
      <button
        type="button"
        className="map-ctl"
        onClick={() => fitTo.length && map.fitBounds(fitTo, { padding: [48, 48], maxZoom: 8 })}
        aria-label="Show all bases"
        title="Show all bases"
      >
        <Maximize2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export const Legend: React.FC<{ supplyActive: boolean }> = ({ supplyActive }) => {
  const { overlays } = useLogistics();
  const [open, setOpen] = useState(false);
  return (
    <div className="legend">
      <button type="button" className="legend__toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Legend
      </button>
      {open && (
        <ul className="legend__list">
          <li><span className="lg-dot lg-dot--post" /> Forward post</li>
          <li><span className="lg-dot lg-dot--depot" /> Logistics depot</li>
          <li><span className="lg-badge lg-badge--critical">!</span> Critical / out of stock item</li>
          <li><span className="lg-badge lg-badge--low">▼</span> Below target</li>
          <li><span className="lg-dot lg-dot--selected" /> Selected base</li>
          {(overlays.canteens || supplyActive) && (
            <>
              <li><span className="lg-sq lg-sq--recommended" /> Recommended canteen</li>
              <li><span className="lg-sq lg-sq--alternative" /> Eligible alternative</li>
              <li><span className="lg-sq lg-sq--ineligible">×</span> Not eligible</li>
              <li><span className="lg-sq lg-sq--overlay" /> Canteen (layer)</li>
            </>
          )}
          {supplyActive && <li><span className="lg-line" /> Proposed supply · straight-line proximity, not a road route</li>}
          {overlays.corridors && <li><span className="lg-line lg-line--corridor" /> Road corridor (schematic)</li>}
        </ul>
      )}
    </div>
  );
};
