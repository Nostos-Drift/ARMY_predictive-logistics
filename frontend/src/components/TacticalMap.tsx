import React from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup, Tooltip } from 'react-leaflet';
import { Shield, Truck, AlertTriangle, Mountain, Navigation, Compass } from 'lucide-react';

interface TacticalMapProps {
  locations: any[];
  dosSummary: any[];
  roadEdges: any[];
  vehicles: any[];
  onSelectLocation: (locId: string) => void;
  selectedLocationId?: string | null;
}

export const TacticalMap: React.FC<TacticalMapProps> = ({
  locations,
  dosSummary,
  roadEdges,
  vehicles,
  onSelectLocation,
  selectedLocationId,
}) => {
  // Center map around Ladakh / mountainous defense sector
  const centerLat = 34.52;
  const centerLng = 78.18;

  const getLocationSeverity = (locId: string) => {
    const items = dosSummary.filter((d) => d.location_id === locId);
    if (items.some((d) => d.severity === 'CRITICAL')) return 'CRITICAL';
    if (items.some((d) => d.severity === 'WARNING')) return 'WARNING';
    if (items.some((d) => d.severity === 'WATCH')) return 'WATCH';
    return 'OK';
  };

  const getSeverityColor = (sev: string) => {
    switch (sev) {
      case 'CRITICAL':
        return '#ef4444';
      case 'WARNING':
        return '#f97316';
      case 'WATCH':
        return '#eab308';
      default:
        return '#10b981';
    }
  };

  // Build edge coordinate pairs
  const locMap = new Map(locations.map((l) => [l.id, l]));

  return (
    <div className="relative w-full h-[520px] rounded-xl overflow-hidden border border-command-border bg-command-bg shadow-2xl">
      {/* Tactical HUD Header */}
      <div className="absolute top-3 left-3 z-[1000] flex items-center space-x-3 bg-command-card/90 backdrop-blur-md px-3 py-2 rounded-lg border border-command-border text-xs">
        <Compass className="w-4 h-4 text-tactical-cyan animate-spin-slow" />
        <span className="font-mono text-tactical-cyan font-semibold tracking-wider">TACTICAL SECTOR COP (GIS)</span>
        <span className="text-slate-400">|</span>
        <div className="flex items-center space-x-2">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-tactical-crimson animate-pulse" />
          <span className="text-slate-300">Critical</span>
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-tactical-amber" />
          <span className="text-slate-300">Watch</span>
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-tactical-emerald" />
          <span className="text-slate-300">OK</span>
        </div>
      </div>

      <MapContainer
        center={[centerLat, centerLng]}
        zoom={9}
        scrollWheelZoom={true}
        className="w-full h-full"
      >
        {/* Dark Tactical CartoDB Tiles */}
        <TileLayer
          attribution='&copy; <a href="https://carto.com/">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />

        {/* Road Edges */}
        {roadEdges.map((edge) => {
          const fromLoc = locMap.get(edge.from_node);
          const toLoc = locMap.get(edge.to_node);
          if (!fromLoc || !toLoc) return null;

          const isClosed = edge.status === 'closed';
          const isRestricted = edge.status === 'restricted';
          const strokeColor = isClosed ? '#ef4444' : isRestricted ? '#f59e0b' : '#38bdf8';

          return (
            <Polyline
              key={edge.id}
              positions={[
                [fromLoc.latitude, fromLoc.longitude],
                [toLoc.latitude, toLoc.longitude],
              ]}
              pathOptions={{
                color: strokeColor,
                weight: isClosed ? 4 : 3,
                dashArray: isClosed ? '6, 8' : undefined,
                opacity: isClosed ? 0.9 : 0.7,
              }}
            >
              <Tooltip sticky>
                <div className="text-xs font-mono p-1">
                  <div className="font-bold text-slate-100">{edge.name}</div>
                  <div className="text-slate-300">Status: <span className={isClosed ? 'text-red-400 font-bold' : 'text-emerald-400'}>{edge.status.toUpperCase()}</span></div>
                  <div>Length: {edge.length_km} km | Risk: {(edge.risk_score * 100).toFixed(0)}%</div>
                </div>
              </Tooltip>
            </Polyline>
          );
        })}

        {/* Vehicle markers */}
        {vehicles.map((v) => {
          if (!v.current_lat || !v.current_lng) return null;
          return (
            <CircleMarker
              key={v.id}
              center={[v.current_lat, v.current_lng]}
              radius={7}
              pathOptions={{
                color: '#38bdf8',
                fillColor: '#0284c7',
                fillOpacity: 1,
                weight: 2,
              }}
            >
              <Tooltip permanent={false}>
                <div className="text-xs font-mono p-1">
                  <div className="font-bold text-sky-400">{v.name}</div>
                  <div>Mode: {v.type.toUpperCase()} | Status: {v.status}</div>
                </div>
              </Tooltip>
            </CircleMarker>
          );
        })}

        {/* Location Markers */}
        {locations.map((loc) => {
          const severity = getLocationSeverity(loc.id);
          const markerColor = getSeverityColor(severity);
          const isDepot = loc.type === 'depot';
          const isTransit = loc.type === 'transit_node';
          const isSelected = selectedLocationId === loc.id;
          const radius = isDepot ? 14 : isTransit ? 10 : 11;

          return (
            <CircleMarker
              key={loc.id}
              center={[loc.latitude, loc.longitude]}
              radius={radius}
              eventHandlers={{
                click: () => onSelectLocation(loc.id),
              }}
              pathOptions={{
                color: isSelected ? '#ffffff' : markerColor,
                fillColor: markerColor,
                fillOpacity: severity === 'CRITICAL' ? 0.9 : 0.75,
                weight: isSelected ? 4 : severity === 'CRITICAL' ? 3 : 2,
              }}
            >
              {severity === 'CRITICAL' && (
                <div className="radar-critical" />
              )}
              <Tooltip direction="top" offset={[0, -10]} opacity={0.95}>
                <span className="font-mono text-xs font-semibold">{loc.name} ({loc.altitude_m}m)</span>
              </Tooltip>

              <Popup>
                <div className="p-2 min-w-[220px] text-slate-100 bg-command-card text-xs">
                  <div className="flex items-center justify-between border-b border-command-border pb-1.5 mb-2">
                    <span className="font-bold font-mono text-sm">{loc.name}</span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                      style={{ backgroundColor: `${markerColor}33`, color: markerColor }}
                    >
                      {severity}
                    </span>
                  </div>
                  <div className="space-y-1 mb-3 text-slate-300">
                    <div>Type: <span className="font-mono text-slate-100">{loc.type.replace('_', ' ').toUpperCase()}</span></div>
                    <div>Altitude: <span className="font-mono text-slate-100">{loc.altitude_m} m</span></div>
                    <div>Troop Strength: <span className="font-mono text-slate-100">{loc.strength} pax</span></div>
                    <div>Storage Cap: <span className="font-mono text-slate-100">{loc.storage_capacity.toLocaleString()} kg/L</span></div>
                  </div>
                  <button
                    onClick={() => onSelectLocation(loc.id)}
                    className="w-full py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded font-semibold text-center transition flex items-center justify-center space-x-1"
                  >
                    <span>Inspect Stock & Forecast</span>
                  </button>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
};
