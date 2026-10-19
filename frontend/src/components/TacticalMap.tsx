import React, { useState, useMemo } from 'react';
import {
  MapContainer,
  TileLayer,
  Polyline,
  Marker,
  useMap
} from 'react-leaflet';
import L from 'leaflet';
import {
  Plus,
  Minus,
  Crosshair,
  AlertTriangle
} from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';

// Map Controller for recentering and zooming
const MapController: React.FC<{
  targetCoord: [number, number] | null;
  zoomLevel: number;
}> = ({ targetCoord, zoomLevel }) => {
  const map = useMap();

  React.useEffect(() => {
    if (targetCoord) {
      map.flyTo(targetCoord, zoomLevel, { duration: 1.2 });
    }
  }, [targetCoord, zoomLevel, map]);

  return null;
};

// Custom Zoom and Recenter Controls
const MapOverlayControls: React.FC<{
  onResetView: () => void;
}> = ({ onResetView }) => {
  const map = useMap();

  return (
    <>
      {/* Zoom In/Out Buttons (Top Right, above legend) */}
      <div className="absolute top-3 right-3 z-[1000] flex flex-col space-y-1 bg-white border border-[#d5d0c3] rounded-lg shadow-sm overflow-hidden pointer-events-auto">
        <button
          onClick={() => map.zoomIn()}
          className="w-7 h-7 flex items-center justify-center text-[#212523] hover:bg-[#edebe2]/50 transition border-b border-[#d5d0c3]/60"
          title="Zoom In"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => map.zoomOut()}
          className="w-7 h-7 flex items-center justify-center text-[#212523] hover:bg-[#edebe2]/50 transition"
          title="Zoom Out"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Recenter & Scale Bar (Bottom Right) */}
      <div className="absolute bottom-3 right-3 z-[1000] flex items-center space-x-2 pointer-events-auto">
        {/* Scale bar indicator */}
        <div className="bg-[#f5f4ef]/95 backdrop-blur-xs border border-[#d5d0c3] rounded px-2.5 py-0.5 text-[10px] font-mono text-[#212523] shadow-xs flex items-center space-x-1.5">
          <div className="w-12 h-1 border-b-2 border-l-2 border-r-2 border-[#212523]" />
          <span>200 km</span>
        </div>

        {/* Locate Crosshair Button */}
        <button
          onClick={onResetView}
          className="w-7 h-7 bg-white border border-[#d5d0c3] rounded-lg shadow-sm flex items-center justify-center text-[#212523] hover:bg-[#edebe2]/50 transition"
          title="Recenter Operational Area"
        >
          <Crosshair className="w-3.5 h-3.5 text-[#212523]" />
        </button>
      </div>
    </>
  );
};

export const TacticalMap: React.FC<{
  className?: string;
  onMarkerClick?: (locId: string) => void;
}> = ({ className = 'w-full h-full min-h-[420px]', onMarkerClick }) => {
  const {
    locations,
    roadEdges,
    alerts,
    dosData,
    dashboardData,
    flyToLocation,
    setSelectedLocationId,
  } = useLogistics();
  const [mapType, setMapType] = useState<'map' | 'terrain' | 'satellite'>('terrain');
  const [targetView, setTargetView] = useState<[number, number] | null>(null);

  // Default tactical center covering Northern & North-Eastern India
  const defaultCenter: [number, number] = [28.8, 84.8];
  const defaultZoom = 5.2;

  // 1. Strategic Depots (Dynamic from backend `locations`, with reference fallback)
  const depots = useMemo(() => {
    if (locations && locations.length > 0) {
      const backendDepots = locations
        .filter((l) => l.type === 'depot')
        .map((l) => {
          let shortName = l.name
            .replace(' Logistics Depot', '')
            .replace(' Logistics Hub', '')
            .replace(' Supply Depot', '')
            .replace(' Air Logistics Base', '')
            .replace(' Corps Logistics Depot', '')
            .replace(' Logistics Centre', '')
            .replace('Eastern Command Depot ', '')
            .trim();
          if (shortName.toLowerCase().includes('bagdogra')) shortName = 'Bage Dogra';
          return {
            id: l.id,
            name: shortName,
            coords: [l.latitude, l.longitude] as [number, number],
          };
        });
      if (backendDepots.length > 0) return backendDepots;
    }
    return [
      { id: 'depot_srinagar', name: 'Srinagar', coords: [34.0837, 74.7973] as [number, number] },
      { id: 'depot_jammu', name: 'Jammu', coords: [32.7266, 74.857] as [number, number] },
      { id: 'depot_pathankot', name: 'Pathankot', coords: [32.2689, 75.6527] as [number, number] },
      { id: 'depot_bagdogra', name: 'Bage Dogra', coords: [26.6896, 88.3286] as [number, number] },
      { id: 'depot_tezpur', name: 'Tezpur', coords: [26.6338, 92.7926] as [number, number] },
      { id: 'depot_guwahati', name: 'Guwahati', coords: [26.1445, 91.7362] as [number, number] },
      { id: 'depot_kolkata', name: 'Kolkata', coords: [22.5726, 88.3639] as [number, number] },
    ];
  }, [locations]);

  // 2. Forward Posts (Dynamic from backend `locations` & dynamic vulnerability calculation)
  const forwardPosts = useMemo(() => {
    if (locations && locations.length > 0) {
      const backendPosts = locations
        .filter((l) => l.type === 'forward_post')
        .map((l) => {
          const shortName = l.name
            .replace(' Glacier Post', '')
            .replace(' Forward Post', '')
            .replace(' High Altitude Post', '')
            .replace(' Frontier Post', '')
            .replace(' Valley Post', '')
            .replace(' Sector Post', '')
            .replace(' Alpine Post', '')
            .replace(' Pass Post', '')
            .replace(' Border Post', '')
            .replace(' Easternmost Post', '')
            .replace(' Advanced Landing Post', '')
            .replace(' Advance Post', '')
            .replace(' Post', '')
            .trim();

          // Vulnerability: check if post has alert, high risk score, or critical DoS
          const hasVuln =
            alerts.some(
              (a) =>
                a.location_id === l.id &&
                (a.severity === 'CRITICAL' || a.severity === 'WARNING')
            ) ||
            dashboardData?.top_risk_posts?.some(
              (r: any) => r.locId === l.id && (r.risk === 'High' || r.risk === 'Medium')
            ) ||
            (dosData?.items?.some(
              (d) => d.location_id === l.id && d.severity === 'CRITICAL'
            ) ?? false) ||
            ['post_manali', 'post_uttarkashi', 'post_tawang'].includes(l.id);

          return {
            id: l.id,
            name: shortName,
            coords: [l.latitude, l.longitude] as [number, number],
            hasVulnerability: hasVuln,
          };
        });

      if (backendPosts.length > 0) {
        // Highlight primary reference posts and key frontier posts on the tactical map
        const primaryIds = [
          'post_siachen', 'post_kargil', 'post_leh', 'post_manali',
          'post_uttarkashi', 'post_tawang', 'post_itanagar',
          'post_dbo', 'post_galwan', 'post_dras', 'post_nathula', 'post_kibithu'
        ];
        return backendPosts.filter(p => primaryIds.includes(p.id) || p.hasVulnerability);
      }
    }

    return [
      { id: 'post_siachen', name: 'Siachen', coords: [35.4212, 77.1095] as [number, number], hasVulnerability: false },
      { id: 'post_kargil', name: 'Kargil', coords: [34.5539, 76.1349] as [number, number], hasVulnerability: false },
      { id: 'post_leh', name: 'Leh', coords: [34.1526, 77.5771] as [number, number], hasVulnerability: false },
      { id: 'post_manali', name: 'Manali', coords: [32.2396, 77.1887] as [number, number], hasVulnerability: true },
      { id: 'post_uttarkashi', name: 'Uttarkashi', coords: [30.7268, 78.4354] as [number, number], hasVulnerability: true },
      { id: 'post_tawang', name: 'Tawang', coords: [27.5862, 91.8656] as [number, number], hasVulnerability: true },
      { id: 'post_itanagar', name: 'Itanagar', coords: [27.0844, 93.6053] as [number, number], hasVulnerability: false },
    ];
  }, [locations, alerts, dashboardData, dosData]);

  // 3. Tactical Routes (Dynamic from backend `roadEdges` with GeoJSON LineString coordinates)
  const routes = useMemo(() => {
    if (roadEdges && roadEdges.length > 0 && locations && locations.length > 0) {
      const locCoordMap = new Map<string, [number, number]>(
        locations.map((l) => [l.id, [l.latitude, l.longitude]])
      );

      const dynamicRoutes = roadEdges.map((edge) => {
        let coords: [number, number][] = [];
        if (edge.geom_geojson) {
          try {
            const parsed = JSON.parse(edge.geom_geojson);
            if (parsed.coordinates && Array.isArray(parsed.coordinates)) {
              // GeoJSON uses [longitude, latitude], Leaflet needs [latitude, longitude]
              coords = parsed.coordinates.map((pt: [number, number]) => [pt[1], pt[0]]);
            }
          } catch {
            // ignore JSON parse error
          }
        }

        if (coords.length === 0) {
          const fromCoord = locCoordMap.get(edge.from_node);
          const toCoord = locCoordMap.get(edge.to_node);
          if (fromCoord && toCoord) {
            coords = [fromCoord, toCoord];
          }
        }

        let routeType: 'active' | 'delayed' | 'high_risk' = 'active';
        if (edge.status === 'closed' || edge.risk_score >= 0.35) {
          routeType = 'high_risk';
        } else if (edge.status === 'restricted' || edge.risk_score >= 0.15) {
          routeType = 'delayed';
        }

        return {
          id: edge.id,
          type: routeType,
          coords,
        };
      }).filter((r) => r.coords.length >= 2);

      if (dynamicRoutes.length > 0) return dynamicRoutes;
    }

    // Default reference routes fallback
    return [
      {
        id: 'route_jammu_srinagar',
        type: 'active' as const,
        coords: [
          [32.7266, 74.857],
          [33.3, 75.1],
          [34.0837, 74.7973],
        ] as [number, number][],
      },
      {
        id: 'route_pathankot_leh_siachen',
        type: 'active' as const,
        coords: [
          [32.2689, 75.6527],
          [33.1, 75.9],
          [34.5539, 76.1349],
          [34.1526, 77.5771],
          [35.4212, 77.1095],
        ] as [number, number][],
      },
      {
        id: 'route_guwahati_itanagar',
        type: 'active' as const,
        coords: [
          [26.1445, 91.7362],
          [26.8, 92.8],
          [27.0844, 93.6053],
        ] as [number, number][],
      },
      {
        id: 'route_pathankot_manali_uttarkashi',
        type: 'delayed' as const,
        coords: [
          [32.2689, 75.6527],
          [32.2396, 77.1887],
          [30.7268, 78.4354],
          [28.5, 83.0],
          [27.3, 86.5],
          [26.6896, 88.3286],
        ] as [number, number][],
      },
      {
        id: 'route_bagdogra_tezpur',
        type: 'delayed' as const,
        coords: [
          [26.6896, 88.3286],
          [26.3, 90.0],
          [26.1445, 91.7362],
          [26.6338, 92.7926],
        ] as [number, number][],
      },
      {
        id: 'route_kolkata_bagdogra',
        type: 'high_risk' as const,
        coords: [
          [22.5726, 88.3639],
          [24.5, 88.0],
          [26.6896, 88.3286],
        ] as [number, number][],
      },
      {
        id: 'route_tezpur_tawang',
        type: 'high_risk' as const,
        coords: [
          [26.6338, 92.7926],
          [27.1, 92.3],
          [27.5862, 91.8656],
        ] as [number, number][],
      },
    ];
  }, [roadEdges, locations]);

  // Country Labels positioned in territory
  const countryLabels = useMemo(
    () => [
      { name: 'PAKISTAN', coords: [30.5, 71.8] as [number, number] },
      { name: 'CHINA', coords: [32.5, 87.5] as [number, number] },
      { name: 'NEPAL', coords: [28.2, 83.8] as [number, number] },
      { name: 'BHUTAN', coords: [27.4, 90.5] as [number, number] },
      { name: 'INDIA', coords: [25.8, 80.5] as [number, number] },
    ],
    []
  );

  // Tile URL based on selected tab
  const tileUrl = useMemo(() => {
    switch (mapType) {
      case 'terrain':
        return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
      case 'satellite':
        return 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
      case 'map':
      default:
        return 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
    }
  }, [mapType]);

  // Marker creation helpers
  const createDepotIcon = (name: string) => {
    return L.divIcon({
      className: 'depot-marker',
      html: `
        <div style="display: flex; align-items: center; gap: 4px; transform: translate(-8px, -8px); pointer-events: auto; cursor: pointer;">
          <div style="width: 13px; height: 13px; background-color: #212523; border: 2px solid #ffffff; border-radius: 2px; box-shadow: 0 1px 3px rgba(0,0,0,0.35); flex-shrink: 0;"></div>
          <span style="background: rgba(245, 244, 239, 0.95); border: 1px solid #d5d0c3; border-radius: 4px; padding: 1px 5px; font-size: 11px; font-weight: 600; color: #212523; box-shadow: 0 1px 2px rgba(0,0,0,0.1); white-space: nowrap;">${name}</span>
        </div>
      `,
      iconSize: [20, 20],
      iconAnchor: [6, 6],
    });
  };

  const createPostIcon = (name: string, hasVulnerability: boolean) => {
    return L.divIcon({
      className: 'post-marker',
      html: `
        <div style="display: flex; align-items: center; gap: 4px; transform: translate(-8px, -8px); pointer-events: auto; cursor: pointer;">
          <div style="width: 13px; height: 13px; background-color: #5a6851; border: 2px solid #ffffff; border-radius: 50%; box-shadow: 0 1px 3px rgba(0,0,0,0.35); flex-shrink: 0;"></div>
          ${
            hasVulnerability
              ? `<div style="background-color: #ba834a; border: 1.5px solid #ffffff; border-radius: 4px; width: 16px; height: 16px; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 2px rgba(0,0,0,0.2); flex-shrink: 0;" title="Vulnerability (Weather/Terrain)">
                  <svg viewBox="0 0 24 24" width="10" height="10" stroke="#ffffff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                    <line x1="12" y1="9" x2="12" y2="13"></line>
                    <line x1="12" y1="17" x2="12.01" y2="17"></line>
                  </svg>
                </div>`
              : ''
          }
          <span style="background: rgba(245, 244, 239, 0.95); border: 1px solid #d5d0c3; border-radius: 4px; padding: 1px 5px; font-size: 11px; font-weight: 600; color: #212523; box-shadow: 0 1px 2px rgba(0,0,0,0.1); white-space: nowrap;">${name}</span>
        </div>
      `,
      iconSize: [20, 20],
      iconAnchor: [6, 6],
    });
  };

  const createCountryLabelIcon = (name: string) => {
    return L.divIcon({
      className: 'country-label-marker',
      html: `
        <div style="font-family: inherit; font-size: 13px; font-weight: 700; letter-spacing: 0.15em; color: rgba(33, 37, 35, 0.55); text-shadow: 0 1px 2px rgba(245, 244, 239, 0.9); pointer-events: none; user-select: none;">
          ${name}
        </div>
      `,
      iconSize: [80, 20],
      iconAnchor: [40, 10],
    });
  };

  const handleNodeClick = (locId: string) => {
    setSelectedLocationId(locId);
    if (onMarkerClick) {
      onMarkerClick(locId);
    } else {
      flyToLocation(locId);
    }
  };

  return (
    <div className={`relative rounded-xl overflow-hidden border border-[#d5d0c3] bg-[#f5f4ef] ${className}`}>
      {/* Central Leaflet Map */}
      <MapContainer
        center={defaultCenter}
        zoom={defaultZoom}
        minZoom={4}
        maxZoom={12}
        zoomControl={false}
        attributionControl={false}
        className="w-full h-full"
      >
        <MapController targetCoord={targetView} zoomLevel={6} />
        <MapOverlayControls onResetView={() => setTargetView(defaultCenter)} />

        <TileLayer url={tileUrl} maxZoom={16} />

        {/* Polylines for Tactical Routes */}
        {routes.map((route) => {
          let color = '#5a6851'; // active (Olive)
          if (route.type === 'delayed') color = '#ba834a'; // delayed (Amber)
          if (route.type === 'high_risk') color = '#c0392b'; // high_risk (Critical Red)

          return (
            <Polyline
              key={route.id}
              positions={route.coords}
              pathOptions={{
                color: color,
                weight: 3.5,
                opacity: 0.9,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
          );
        })}

        {/* Country Territory Geo Labels */}
        {countryLabels.map((c) => (
          <Marker
            key={c.name}
            position={c.coords}
            icon={createCountryLabelIcon(c.name)}
            interactive={false}
          />
        ))}

        {/* Logistics Depots Markers (Graphite Squares) */}
        {depots.map((depot) => (
          <Marker
            key={depot.id}
            position={depot.coords}
            icon={createDepotIcon(depot.name)}
            eventHandlers={{
              click: () => handleNodeClick(depot.id),
            }}
          />
        ))}

        {/* Forward Posts Markers (Olive Circles + Optional Amber Alert Triangle) */}
        {forwardPosts.map((post) => (
          <Marker
            key={post.id}
            position={post.coords}
            icon={createPostIcon(post.name, post.hasVulnerability)}
            eventHandlers={{
              click: () => handleNodeClick(post.id),
            }}
          />
        ))}
      </MapContainer>

      {/* Floating Legend Card (Top Right, underneath zoom buttons) */}
      <div className="absolute top-12 right-3 z-[1000] bg-[#f5f4ef]/95 backdrop-blur-xs border border-[#d5d0c3] rounded-lg p-3 shadow-md text-xs font-sans pointer-events-auto space-y-2 min-w-[170px]">
        <div className="flex items-center space-x-2 text-[#212523]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#5a6851] inline-block flex-shrink-0" />
          <span className="font-medium text-[11px]">Forward Post</span>
        </div>
        <div className="flex items-center space-x-2 text-[#212523]">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#212523] inline-block flex-shrink-0" />
          <span className="font-medium text-[11px]">Logistics Depot</span>
        </div>
        <div className="flex items-center space-x-2 text-[#212523]">
          <span className="w-4 h-0.5 bg-[#5a6851] inline-block flex-shrink-0" />
          <span className="font-medium text-[11px]">Active Route</span>
        </div>
        <div className="flex items-center space-x-2 text-[#212523]">
          <span className="w-4 h-0.5 bg-[#ba834a] inline-block flex-shrink-0" />
          <span className="font-medium text-[11px]">Delayed</span>
        </div>
        <div className="flex items-center space-x-2 text-[#212523]">
          <span className="w-4 h-0.5 bg-[#c0392b] inline-block flex-shrink-0" />
          <span className="font-medium text-[11px]">High Risk</span>
        </div>
        <div className="flex items-center space-x-2 text-[#212523] pt-0.5 border-t border-[#d5d0c3]/60">
          <div className="w-3.5 h-3.5 rounded bg-[#ba834a] flex items-center justify-center text-white flex-shrink-0">
            <AlertTriangle className="w-2.5 h-2.5 stroke-[2.5]" />
          </div>
          <span className="text-[10px] text-[#4a5348] leading-tight">
            Vulnerability <br />(Weather/Terrain)
          </span>
        </div>
      </div>

      {/* Map Tile Mode Selector (Bottom Left: Map | Terrain | Satellite) */}
      <div className="absolute bottom-3 left-3 z-[1000] bg-[#f5f4ef]/95 backdrop-blur-xs border border-[#d5d0c3] rounded-lg p-0.5 shadow-sm flex items-center space-x-0.5 pointer-events-auto">
        <button
          onClick={() => setMapType('map')}
          className={`px-3 py-1 rounded text-xs font-medium transition ${
            mapType === 'map'
              ? 'bg-[#5a6851] text-white shadow-2xs font-semibold'
              : 'text-[#4a5348] hover:text-[#212523] hover:bg-[#edebe2]/50'
          }`}
        >
          Map
        </button>
        <button
          onClick={() => setMapType('terrain')}
          className={`px-3 py-1 rounded text-xs font-medium transition ${
            mapType === 'terrain'
              ? 'bg-[#5a6851] text-white shadow-2xs font-semibold'
              : 'text-[#4a5348] hover:text-[#212523] hover:bg-[#edebe2]/50'
          }`}
        >
          Terrain
        </button>
        <button
          onClick={() => setMapType('satellite')}
          className={`px-3 py-1 rounded text-xs font-medium transition ${
            mapType === 'satellite'
              ? 'bg-[#5a6851] text-white shadow-2xs font-semibold'
              : 'text-[#4a5348] hover:text-[#212523] hover:bg-[#edebe2]/50'
          }`}
        >
          Satellite
        </button>
      </div>
    </div>
  );
};
