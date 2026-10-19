import React, { useState, useMemo } from 'react';
import {
  Route,
  ShieldAlert,
  Truck,
  RotateCcw,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  MapPin,
  Snowflake
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
  Cell
} from 'recharts';
import { useLogistics } from '../context/LogisticsContext';
import { TacticalMap } from '../components/TacticalMap';

export const SupplyNetworkWorkspace: React.FC = () => {
  const {
    roadEdges,
    vehicles,
    locations,
    flyToLocation,
    injectRoadClosure,
    resetSimulation,
  } = useLogistics();

  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const locMap = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations]);

  const closedEdges = roadEdges.filter((e) => e.status === 'closed');
  const restrictedEdges = roadEdges.filter((e) => e.status === 'restricted');
  const openEdges = roadEdges.filter((e) => e.status === 'open');

  // Horizontal bar chart data: Corridor Risk Ranking
  const riskRankingData = useMemo(() => {
    return roadEdges.map((e, idx) => ({
      id: e.id || e.edge_id || `edge-${idx}`,
      name: (e.name || e.edge_name || e.id || `Corridor ${idx + 1}`)
        .replace('National Highway ', '')
        .replace('Sector', '')
        .trim(),
      risk: Math.round((e.risk_score || 0) * 100),
      status: e.status || 'open',
      distance: e.length_km ?? e.distance_km ?? 45,
      hazard: e.hazard_type || 'Terrain/Snow',
    })).sort((a, b) => b.risk - a.risk);
  }, [roadEdges]);

  // Fleet composition by category
  const fleetCompositionData = useMemo(() => {
    const counts: Record<string, number> = {
      '4x4 Cargo Truck': 0,
      'Heavy Multi-Axle': 0,
      'Utility Helicopter': 0,
      'Porter / Animal Pack': 0,
    };

    vehicles.forEach((v) => {
      const type = v.type?.toLowerCase() || '';
      if (type.includes('truck') || type.includes('stallion') || type.includes('shaktiman')) {
        counts['4x4 Cargo Truck'] += 1;
      } else if (type.includes('heavy') || type.includes('trailer')) {
        counts['Heavy Multi-Axle'] += 1;
      } else if (type.includes('heli') || type.includes('cheetah')) {
        counts['Utility Helicopter'] += 1;
      } else {
        counts['Porter / Animal Pack'] += 1;
      }
    });

    return Object.entries(counts).map(([name, count]) => ({
      name,
      count,
    }));
  }, [vehicles]);

  const selectedEdge = roadEdges.find((e) => e.id === selectedEdgeId);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 font-sans text-[#212523]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#d5d0c3]/60">
        <div>
          <h1 className="text-lg font-bold text-[#212523] tracking-tight">
            Supply Network
          </h1>
          <p className="text-xs text-[#5a6851] mt-0.5">
            Mountain road corridors, avalanche chokepoints, and transport asset allocation.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => injectRoadClosure('edge_kestrel_pass')}
            className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 rounded-lg text-xs font-medium transition border border-[#d5d0c3] flex items-center space-x-1 shadow-2xs"
          >
            <Snowflake className="w-3.5 h-3.5" />
            <span>Block Kestrel Pass</span>
          </button>
          <button
            onClick={() => resetSimulation()}
            className="px-2.5 py-1.5 bg-white hover:bg-[#edebe2]/50 text-[#212523] rounded-lg text-xs transition border border-[#d5d0c3] flex items-center space-x-1 shadow-2xs"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#5a6851]" />
            <span>Clear Obstructions</span>
          </button>
        </div>
      </div>

      {/* Network Condition Indicators Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
        <div className="p-3 bg-white border border-[#d5d0c3] rounded-xl shadow-2xs">
          <div className="text-[10px] text-[#6b7268] uppercase tracking-wider font-sans">Open Corridors</div>
          <div className="text-base font-bold text-[#5a6851] mt-0.5">{openEdges.length} / {roadEdges.length}</div>
          <div className="text-[10px] text-[#6b7268] font-sans">Active supply lines</div>
        </div>

        <div className="p-3 bg-white border border-[#d5d0c3] rounded-xl shadow-2xs">
          <div className="text-[10px] text-[#6b7268] uppercase tracking-wider font-sans">Blocked Chokepoints</div>
          <div className={`text-base font-bold mt-0.5 ${closedEdges.length > 0 ? 'text-rose-700' : 'text-[#5a6851]'}`}>
            {closedEdges.length}
          </div>
          <div className="text-[10px] text-[#6b7268] font-sans">
            {closedEdges.length > 0 ? 'Kestrel Pass Closed' : 'All Passes Open'}
          </div>
        </div>

        <div className="p-3 bg-white border border-[#d5d0c3] rounded-xl shadow-2xs">
          <div className="text-[10px] text-[#6b7268] uppercase tracking-wider font-sans">Restricted Corridors</div>
          <div className="text-base font-bold text-[#ba834a] mt-0.5">{restrictedEdges.length}</div>
          <div className="text-[10px] text-[#6b7268] font-sans">Avalanche watch</div>
        </div>

        <div className="p-3 bg-white border border-[#d5d0c3] rounded-xl shadow-2xs">
          <div className="text-[10px] text-[#6b7268] uppercase tracking-wider font-sans">Active Assets</div>
          <div className="text-base font-bold text-[#212523] mt-0.5">{vehicles.length}</div>
          <div className="text-[10px] text-[#6b7268] font-sans">Multimodal units</div>
        </div>
      </div>

      {/* Primary Visual: Interactive Geographic Network Map */}
      <div className="bg-white border border-[#d5d0c3] rounded-xl overflow-hidden shadow-2xs">
        <div className="px-3 py-2 bg-[#f5f4ef] border-b border-[#d5d0c3]/60 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <Route className="w-3.5 h-3.5 text-[#5a6851]" />
            <span className="font-semibold text-[#212523]">Network Topology GIS View</span>
          </div>
          <span className="text-[11px] text-[#6b7268] font-mono">
            {roadEdges.length} corridors · {locations.length} nodes
          </span>
        </div>
        <div className="h-[380px] w-full relative">
          <TacticalMap className="w-full h-full" onMarkerClick={(id) => flyToLocation(id)} />
        </div>
      </div>

      {/* Supporting Visuals: Risk Ranking & Fleet Allocation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Visual 1: Corridor Risk Ranking */}
        <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                Corridor Risk Ranking
              </h2>
              <span className="text-[11px] text-[#6b7268]">
                Hazard probability (avalanche, landslide, gradient)
              </span>
            </div>
            <span className="text-[11px] text-[#6b7268] font-mono">Risk score %</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={riskRankingData}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 70, bottom: 5 }}
                onClick={(e: any) => {
                  if (e?.activePayload?.[0]?.payload?.id) {
                    setSelectedEdgeId(e.activePayload[0].payload.id);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#edebe2" horizontal={false} />
                <XAxis type="number" stroke="#6b7268" fontSize={10} unit="%" />
                <YAxis dataKey="name" type="category" stroke="#212523" fontSize={10} width={80} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#d5d0c3',
                    borderRadius: '8px',
                    fontSize: '11px',
                    color: '#212523',
                  }}
                  formatter={(val: any, name: any, item: any) => [`${val}% (${item.payload.hazard})`, 'Risk Score']}
                />
                <Bar dataKey="risk" radius={[0, 2, 2, 0]}>
                  {riskRankingData.map((entry, idx) => (
                    <Cell
                      key={`risk-${idx}`}
                      fill={entry.status === 'closed' ? '#c0392b' : entry.risk > 40 ? '#ba834a' : '#5a6851'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Visual 2: Fleet Composition */}
        <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                Fleet Composition
              </h2>
              <span className="text-[11px] text-[#6b7268]">
                Available transport assets by vehicle class
              </span>
            </div>
            <span className="text-[11px] text-[#5a6851] font-mono font-medium">{vehicles.length} Units</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={fleetCompositionData}
                layout="vertical"
                margin={{ top: 5, right: 20, left: 80, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#edebe2" horizontal={false} />
                <XAxis type="number" stroke="#6b7268" fontSize={10} allowDecimals={false} />
                <YAxis dataKey="name" type="category" stroke="#212523" fontSize={10} width={90} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#d5d0c3',
                    borderRadius: '8px',
                    fontSize: '11px',
                    color: '#212523',
                  }}
                />
                <Bar dataKey="count" name="Asset Count" fill="#5a6851" radius={[0, 2, 2, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Expandable Corridor & Fleet Inventory Records */}
      <div className="bg-white border border-[#d5d0c3] rounded-xl overflow-hidden shadow-2xs">
        <button
          onClick={() => setShowDetails(!showDetails)}
          className="w-full p-3 bg-[#f5f4ef] flex items-center justify-between text-xs font-semibold text-[#212523] hover:bg-[#edebe2]/60 transition"
        >
          <div className="flex items-center space-x-2">
            <Route className="w-4 h-4 text-[#5a6851]" />
            <span>Corridor Specifications & Transit Records ({roadEdges.length})</span>
          </div>
          <div className="flex items-center space-x-1.5 text-[#6b7268]">
            <span className="text-[11px]">{showDetails ? 'Hide' : 'Show Details'}</span>
            {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </div>
        </button>

        {showDetails && (
          <div className="p-3 border-t border-[#d5d0c3]/60">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse font-mono">
                <thead>
                  <tr className="border-b border-[#d5d0c3]/60 text-[#6b7268] bg-[#f5f4ef] font-sans">
                    <th className="py-2 px-3">Corridor Name</th>
                    <th className="py-2 px-3">Endpoints</th>
                    <th className="py-2 px-3 text-right">Distance</th>
                    <th className="py-2 px-3 text-right">Avg Transit</th>
                    <th className="py-2 px-3 text-right">Risk Score</th>
                    <th className="py-2 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edebe2] text-[#212523]">
                  {roadEdges.map((edge, idx) => (
                    <tr key={edge.id || edge.edge_id || idx} className="hover:bg-[#f5f4ef]">
                      <td className="py-2 px-3 font-sans font-medium">{edge.name || edge.edge_name || edge.id || `Corridor ${idx + 1}`}</td>
                      <td className="py-2 px-3 font-sans text-[#4a5348]">
                        {locMap.get(edge.from_node)?.name.replace('Forward Post ', 'FP ') || edge.from_node} →{' '}
                        {locMap.get(edge.to_node)?.name.replace('Forward Post ', 'FP ') || edge.to_node}
                      </td>
                      <td className="py-2 px-3 text-right">{edge.length_km ?? edge.distance_km ?? 45} km</td>
                      <td className="py-2 px-3 text-right text-[#6b7268]">{edge.transit_time_hrs ?? edge.base_transit_time_hrs ?? 3} hrs</td>
                      <td className="py-2 px-3 text-right font-semibold">
                        {Math.round((edge.risk_score || 0) * 100)}%
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          edge.status === 'closed'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : edge.status === 'restricted'
                            ? 'bg-[#ba834a]/15 text-[#734316] border border-[#ba834a]/30'
                            : 'bg-[#5a6851]/12 text-[#2d3827] border border-[#5a6851]/30'
                        }`}>
                          {(edge.status || 'open').toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
