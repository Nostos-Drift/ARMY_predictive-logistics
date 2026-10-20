import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { useLogistics } from '../../context/LogisticsContext';
import { activeSupplyLines } from '../../state/mapState';
import { BASEMAP_BY_ID, BasemapId } from '../../map/basemaps';
import {
  COLORS, fmtKm, fmtQty, INVENTORY_STATUS, LOCATION_TYPE_LABEL, shortFacilityName, shortLocationName,
} from '../../map/presentation';
import type { InventoryStatus, SupplyCandidate, SupplyFacility } from '../../types/supply';
import type { LocationItem } from '../../types';

export type TileHealth = 'ok' | 'loading' | 'degraded' | 'unavailable';

const INITIAL_CENTER: [number, number] = [29.5, 84.5];
const INITIAL_ZOOM = 5;
const LABEL_ZOOM = 7;
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

// ------------------------------------------------------------------ icons

function baseIcon(opts: { type: string; status: InventoryStatus | null; selected: boolean; dimmed: boolean; label: string | null }) {
  const status = opts.status ?? 'unknown';
  const badge = status === 'critical' || status === 'out_of_stock' || status === 'low'
    ? `<span class="ops-marker__badge ops-marker__badge--${status === 'low' ? 'low' : 'critical'}" aria-hidden="true">${INVENTORY_STATUS[status].glyph}</span>`
    : '';
  const cls = [
    'ops-marker',
    opts.type === 'depot' ? 'ops-marker--depot' : 'ops-marker--post',
    opts.selected ? 'ops-marker--selected' : '',
    opts.dimmed ? 'ops-marker--dimmed' : '',
  ].join(' ');
  const label = opts.label ? `<span class="ops-marker__label">${escapeHtml(opts.label)}</span>` : '';
  return L.divIcon({
    className: 'ops-div-icon',
    html: `<div class="${cls}"><span class="ops-marker__dot"></span>${badge}${label}</div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    tooltipAnchor: [0, -10],
    popupAnchor: [0, -10],
  });
}

function facilityIcon(opts: { role: 'recommended' | 'alternative' | 'ineligible' | 'overlay'; label: string | null; dimmed: boolean }) {
  const glyph = opts.role === 'ineligible' ? '<span class="ops-canteen__x" aria-hidden="true">×</span>' : '';
  const label = opts.label ? `<span class="ops-canteen__label">${escapeHtml(opts.label)}</span>` : '';
  return L.divIcon({
    className: 'ops-div-icon',
    html: `<div class="ops-canteen ops-canteen--${opts.role}${opts.dimmed ? ' ops-canteen--dimmed' : ''}"><span class="ops-canteen__box">${glyph}</span>${label}</div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    tooltipAnchor: [0, -9],
    popupAnchor: [0, -9],
  });
}

// ------------------------------------------------------------------ map behaviour

/** Padding that keeps content clear of the base panel when it overlays the map (bottom sheet on narrow screens). */
function viewPadding(map: L.Map, base = 64): { paddingTopLeft: L.PointTuple; paddingBottomRight: L.PointTuple } {
  const panel = document.querySelector('.base-panel') as HTMLElement | null;
  let bottom = base;
  if (panel && getComputedStyle(panel).position === 'absolute') {
    const mapRect = map.getContainer().getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    bottom = Math.max(base, mapRect.bottom - panelRect.top + 24);
  }
  return { paddingTopLeft: [base, base], paddingBottomRight: [base, bottom] };
}

const MapBehaviour: React.FC<{
  locations: LocationItem[];
  facilities: SupplyFacility[];
  onZoom: (z: number) => void;
}> = ({ locations, facilities, onZoom }) => {
  const map = useMap();
  const { mapState } = useLogistics();
  const fittedInitial = useRef(false);
  const lastFocusSeq = useRef(0);
  const lastFitRequest = useRef<number | null>(null);
  const flyingTo = useRef<string | null>(null); // base id currently being flown to (no competing pans)

  useMapEvents({ zoomend: () => onZoom(map.getZoom()) });

  // Keep Leaflet's size in sync with layout changes (sidebar, panel, window).
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);

  // Initial extent from the dataset itself.
  useEffect(() => {
    if (fittedInitial.current || locations.length === 0) return;
    const pts = locations.filter((l) => Number.isFinite(l.latitude) && Number.isFinite(l.longitude)).map((l) => [l.latitude, l.longitude] as [number, number]);
    if (pts.length) {
      fittedInitial.current = true;
      // measure after layout settles so the first fit uses the real container size
      requestAnimationFrame(() => {
        map.invalidateSize({ pan: false });
        map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 8, animate: false });
      });
    }
  }, [locations, map]);

  // Focus requests (search results, alerts, other pages).
  useEffect(() => {
    const f = mapState.focus;
    if (!f || f.seq === lastFocusSeq.current) return;
    lastFocusSeq.current = f.seq;
    let target: [number, number] | null = null;
    if (f.kind === 'base') {
      const loc = locations.find((l) => l.id === f.id);
      if (loc) target = [loc.latitude, loc.longitude];
    } else {
      const fac = facilities.find((x) => x.id === f.id);
      if (fac && fac.latitude != null && fac.longitude != null) target = [fac.latitude, fac.longitude];
    }
    if (!target) return;
    if (f.kind === 'base') flyingTo.current = f.id;
    const zoom = Math.max(map.getZoom(), 8);
    // wait one frame so a panel opening in the same tick has resized the map first
    requestAnimationFrame(() => {
      map.invalidateSize({ pan: false });
      // aim at the centre of the visible area (above the bottom sheet on narrow screens)
      const offsetY = (viewPadding(map, 0).paddingBottomRight[1]) / 2;
      const centre = map.unproject(map.project(target as [number, number], zoom).add([0, offsetY]), zoom);
      if (prefersReducedMotion()) map.setView(centre, zoom, { animate: false });
      else map.flyTo(centre, zoom, { duration: 0.8 });
      map.once('moveend', () => { flyingTo.current = null; });
    });
  }, [mapState.focus, locations, facilities, map]);

  // When a selected base would sit under the edge, nudge it into view (no zoom change).
  const selectedId = mapState.view.kind === 'base' ? mapState.view.baseId : null;
  useEffect(() => {
    if (!selectedId) return;
    const loc = locations.find((l) => l.id === selectedId);
    if (!loc) return;
    const t = window.setTimeout(() => {
      if (flyingTo.current === selectedId) return; // a fly-to is already centring this base
      map.invalidateSize({ pan: false });
      map.panInside([loc.latitude, loc.longitude], { ...viewPadding(map, 72), animate: !prefersReducedMotion() });
    }, 220);
    return () => window.clearTimeout(t);
  }, [selectedId, locations, map]);

  // Frame a new supply result (base + recommended canteens) once per request.
  const supply = mapState.view.kind === 'base' ? mapState.view.supply : null;
  useEffect(() => {
    if (!supply || (supply.status !== 'result' && supply.status !== 'proposal')) return;
    if (lastFitRequest.current === supply.requestId) return;
    lastFitRequest.current = supply.requestId;
    const lines = activeSupplyLines(mapState.view);
    const base = locations.find((l) => mapState.view.kind === 'base' && l.id === mapState.view.baseId);
    if (!base || lines.length === 0) return;
    const bounds = L.latLngBounds([[base.latitude, base.longitude], ...lines.map((l) => [l.lat, l.lng] as [number, number])]);
    map.fitBounds(bounds, { ...viewPadding(map, 80), maxZoom: 10, animate: !prefersReducedMotion() });
  }, [supply, mapState.view, locations, map]);

  return null;
};

// ------------------------------------------------------------------ basemap

const BasemapLayers: React.FC<{ basemap: BasemapId; onHealth: (h: TileHealth) => void }> = ({ basemap, onHealth }) => {
  const def = BASEMAP_BY_ID[basemap];
  const counts = useRef({ loads: 0, errors: 0 });
  useEffect(() => {
    counts.current = { loads: 0, errors: 0 };
    onHealth('loading');
    const offline = () => onHealth('unavailable');
    window.addEventListener('offline', offline);
    return () => window.removeEventListener('offline', offline);
  }, [basemap, onHealth]);

  const handlers = useMemo(() => ({
    tileload: () => {
      counts.current.loads += 1;
      if (counts.current.loads === 1 || counts.current.loads % 20 === 0) {
        onHealth(counts.current.errors > counts.current.loads ? 'degraded' : 'ok');
      }
    },
    tileerror: () => {
      counts.current.errors += 1;
      const { loads, errors } = counts.current;
      if (errors >= 6 && loads === 0) onHealth('unavailable');
      else if (errors >= 6 && errors > loads) onHealth('degraded');
    },
  }), [onHealth]);

  return (
    <>
      {def.sources.map((s, i) => (
        <TileLayer
          key={`${basemap}-${i}`}
          url={s.url}
          attribution={s.attribution || undefined}
          subdomains={s.subdomains ?? 'abc'}
          maxNativeZoom={s.maxNativeZoom}
          maxZoom={19}
          detectRetina={false}
          eventHandlers={i === 0 ? handlers : undefined}
        />
      ))}
    </>
  );
};

// ------------------------------------------------------------------ markers

const BaseMarker: React.FC<{
  loc: LocationItem;
  status: InventoryStatus | null;
  selected: boolean;
  dimmed: boolean;
  showLabel: boolean;
  onSelect: (id: string) => void;
}> = ({ loc, status, selected, dimmed, showLabel, onSelect }) => {
  const name = shortLocationName(loc.name);
  const icon = useMemo(
    () => baseIcon({ type: loc.type, status, selected, dimmed, label: showLabel || selected ? name : null }),
    [loc.type, status, selected, dimmed, showLabel, name],
  );
  const statusText = status ? INVENTORY_STATUS[status].label : 'Status loading';
  return (
    <Marker
      position={[loc.latitude, loc.longitude]}
      icon={icon}
      keyboard
      title={`${loc.name} — ${LOCATION_TYPE_LABEL[loc.type] ?? loc.type}, ${statusText}`}
      alt={loc.name}
      zIndexOffset={selected ? 1000 : status === 'critical' || status === 'out_of_stock' ? 200 : 0}
      eventHandlers={{ click: () => onSelect(loc.id) }}
    >
      {!selected && !showLabel && (
        <Tooltip direction="top" opacity={1} className="ops-tooltip">
          <strong>{loc.name}</strong>
          <br />
          {LOCATION_TYPE_LABEL[loc.type] ?? loc.type} · {statusText}
        </Tooltip>
      )}
    </Marker>
  );
};

const FacilityPopupBody: React.FC<{
  facility: SupplyFacility | undefined;
  candidate: SupplyCandidate | null;
  onUseFirst: (() => void) | null;
}> = ({ facility, candidate, onUseFirst }) => {
  if (!facility && !candidate) return null;
  const name = facility?.name ?? candidate?.name ?? '';
  return (
    <div className="ops-popup">
      <div className="ops-popup__eyebrow">{facility?.code ?? candidate?.code} · Canteen · synthetic</div>
      <div className="ops-popup__title">{name}</div>
      {facility?.status && facility.status !== 'active' && <div className="ops-popup__warn">Facility {facility.status}</div>}
      {candidate ? (
        <div className="ops-popup__body">
          <div>{fmtKm(candidate.distance_km)} straight-line</div>
          <div>
            Transferable: <strong>{fmtQty(candidate.transferable, candidate.unit)}</strong>
          </div>
          {candidate.reasons.length > 0 && <div className="ops-popup__warn">{candidate.reasons[0]}</div>}
          {onUseFirst && (
            <button type="button" className="ops-popup__btn" onClick={onUseFirst}>
              Use this canteen first
            </button>
          )}
        </div>
      ) : (
        <table className="ops-popup__table">
          <tbody>
            {facility?.inventory.map((r) => (
              <tr key={r.class_id}>
                <td>{r.class_name.split(' ')[0]}</td>
                <td className="num">{r.transferable === null ? 'n/a' : fmtQty(r.transferable, r.unit)}</td>
                <td>{r.freshness === 'stale' ? 'stale' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!candidate && <div className="ops-popup__note">Transferable = on hand − reserved − protected</div>}
    </div>
  );
};

// ------------------------------------------------------------------ main map

export const OperationsMap: React.FC<{ onTileHealth: (h: TileHealth) => void; onMapReady?: (map: L.Map) => void }> = ({ onTileHealth, onMapReady }) => {
  const {
    locations, facilities, baseStatuses, mapState, selectBase, findSupply, basemap, overlays, roadEdges,
  } = useLogistics();
  const [zoom, setZoom] = useState(INITIAL_ZOOM);

  const view = mapState.view;
  const selectedId = view.kind === 'base' ? view.baseId : null;
  const supply = view.kind === 'base' ? view.supply : null;
  const result = supply?.status === 'result' ? supply.result : null;
  const supplyActive = Boolean(
    supply && ((supply.status === 'result' && result && result.outcome !== 'no_shortage') || supply.status === 'proposal'),
  );
  const lines = useMemo(() => activeSupplyLines(view), [view]);
  const selectedLoc = locations.find((l) => l.id === selectedId) ?? null;

  const candidateById = useMemo(() => {
    const m = new Map<string, SupplyCandidate>();
    result?.candidates.forEach((c) => m.set(c.facility_id, c));
    return m;
  }, [result]);
  const lineFacilityIds = useMemo(() => new Set(lines.map((l) => l.facilityId)), [lines]);

  // Which canteens to draw: candidates of the active result (radius only), proposal lines, or the overlay.
  const facilityMarkers = useMemo(() => {
    const out: Array<{ f: SupplyFacility; role: 'recommended' | 'alternative' | 'ineligible' | 'overlay'; candidate: SupplyCandidate | null }> = [];
    for (const f of facilities) {
      if (f.latitude == null || f.longitude == null) continue;
      const cand = candidateById.get(f.id) ?? null;
      if (supplyActive) {
        if (lineFacilityIds.has(f.id)) out.push({ f, role: 'recommended', candidate: cand });
        else if (cand && result && (cand.distance_km ?? Infinity) <= result.search_radius_km) {
          out.push({ f, role: cand.eligible ? 'alternative' : 'ineligible', candidate: cand });
        } else if (overlays.canteens) out.push({ f, role: 'overlay', candidate: null });
      } else if (overlays.canteens) {
        out.push({ f, role: 'overlay', candidate: null });
      }
    }
    return out;
  }, [facilities, candidateById, supplyActive, lineFacilityIds, result, overlays.canteens]);

  const corridorLines = useMemo(() => {
    if (!overlays.corridors) return [];
    const byId = new Map(locations.map((l) => [l.id, l]));
    return roadEdges.flatMap((e) => {
      const a = byId.get(e.from_node);
      const b = byId.get(e.to_node);
      if (!a || !b) return [];
      return [{ id: e.id, status: e.status, name: e.name, positions: [[a.latitude, a.longitude], [b.latitude, b.longitude]] as [number, number][] }];
    });
  }, [overlays.corridors, roadEdges, locations]);

  return (
    <MapContainer
      center={INITIAL_CENTER}
      zoom={INITIAL_ZOOM}
      minZoom={4}
      maxZoom={18}
      zoomControl={false}
      attributionControl={false}
      worldCopyJump={false}
      maxBounds={[[0, 55], [45, 115]]}
      maxBoundsViscosity={0.8}
      className="ops-map"
      keyboard
      ref={(m) => { if (m && onMapReady) onMapReady(m); }}
    >
      <AttributionControl />
      <BasemapLayers basemap={basemap} onHealth={onTileHealth} />
      <MapBehaviour locations={locations} facilities={facilities} onZoom={setZoom} />

      {corridorLines.map((c) => (
        <Polyline
          key={c.id}
          positions={c.positions}
          interactive
          pathOptions={{
            color: c.status === 'closed' ? COLORS.red : c.status === 'restricted' ? COLORS.amber : COLORS.inkMuted,
            weight: 2,
            opacity: supplyActive ? 0.25 : 0.6,
            dashArray: c.status === 'closed' ? '2 6' : undefined,
          }}
        >
          <Tooltip sticky className="ops-tooltip">
            {c.name} · {c.status} (schematic link, not road geometry)
          </Tooltip>
        </Polyline>
      ))}

      {selectedLoc && lines.map((l) => (
        <Polyline
          key={`casing-${l.facilityId}`}
          positions={[[l.lat, l.lng], [selectedLoc.latitude, selectedLoc.longitude]]}
          interactive={false}
          pathOptions={{ color: '#ffffff', weight: l.stale ? 4 : 6, opacity: 0.8, lineCap: 'round' }}
        />
      ))}
      {selectedLoc && lines.map((l) => (
        <Polyline
          key={`supply-${l.facilityId}`}
          positions={[[l.lat, l.lng], [selectedLoc.latitude, selectedLoc.longitude]]}
          pathOptions={{
            color: l.stale ? COLORS.grey : COLORS.olive, weight: l.stale ? 2 : 3, opacity: l.stale ? 0.6 : 0.95,
            dashArray: l.stale ? '3 7' : '8 6', lineCap: 'round',
          }}
        >
          <Tooltip permanent direction="center" className={`ops-line-label ${l.stale ? 'ops-line-label--stale' : ''}`} interactive={false}>
            {l.stale ? 'Stale · ' : ''}{fmtQty(l.quantity, l.unit)} · {fmtKm(l.distanceKm)}
          </Tooltip>
        </Polyline>
      ))}

      {locations.map((loc) => (
        <BaseMarker
          key={loc.id}
          loc={loc}
          status={baseStatuses[loc.id]?.overall_status ?? null}
          selected={loc.id === selectedId}
          dimmed={supplyActive && loc.id !== selectedId}
          showLabel={zoom >= LABEL_ZOOM && !supplyActive}
          onSelect={(id) => selectBase(id)}
        />
      ))}

      {facilityMarkers.map(({ f, role, candidate }) => {
        const line = lines.find((l) => l.facilityId === f.id);
        const label = role === 'recommended'
          ? `${f.code}${line ? ` · ${fmtQty(line.quantity, line.unit)}` : ''}`
          : zoom >= LABEL_ZOOM + 1 && role !== 'overlay' ? f.code : null;
        const canUseFirst = role === 'alternative' && supply?.status === 'result' && result;
        return (
          <FacilityMarker
            key={f.id}
            facility={f}
            role={role}
            label={label}
            dimmed={role === 'overlay' && supplyActive}
            candidate={candidate}
            onUseFirst={canUseFirst ? () => findSupply(result!.item.class_id, f.id) : null}
          />
        );
      })}
    </MapContainer>
  );
};

const FacilityMarker: React.FC<{
  facility: SupplyFacility;
  role: 'recommended' | 'alternative' | 'ineligible' | 'overlay';
  label: string | null;
  dimmed: boolean;
  candidate: SupplyCandidate | null;
  onUseFirst: (() => void) | null;
}> = ({ facility, role, label, dimmed, candidate, onUseFirst }) => {
  const icon = useMemo(() => facilityIcon({ role, label, dimmed }), [role, label, dimmed]);
  const roleText = { recommended: 'recommended supplier', alternative: 'eligible alternative', ineligible: 'not eligible', overlay: 'canteen' }[role];
  return (
    <Marker
      position={[facility.latitude as number, facility.longitude as number]}
      icon={icon}
      keyboard
      title={`${facility.name} (${facility.code}) — ${roleText}`}
      alt={facility.name}
      zIndexOffset={role === 'recommended' ? 900 : role === 'alternative' ? 500 : 100}
    >
      <Tooltip direction="top" opacity={1} className="ops-tooltip">
        <strong>{shortFacilityName(facility.name)}</strong> · {facility.code}
        <br />
        {roleText}
      </Tooltip>
      <Popup closeButton autoPan className="ops-popup-wrap" maxWidth={260}>
        <FacilityPopupBody facility={facility} candidate={candidate} onUseFirst={onUseFirst} />
      </Popup>
    </Marker>
  );
};

/** Leaflet attribution control on the bottom-left, so the base panel never hides it. */
const AttributionControl: React.FC = () => {
  const map = useMap();
  useEffect(() => {
    const ctrl = L.control.attribution({ position: 'bottomleft', prefix: '<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>' });
    ctrl.addTo(map);
    return () => {
      ctrl.remove();
    };
  }, [map]);
  return null;
};
