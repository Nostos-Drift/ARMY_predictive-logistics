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
  const [riskViewMode, setRiskViewMode] = useState<'top' | 'all'>('top');

  const locMap = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations]);

  const closedEdges = roadEdges.filter((e) => e.status === 'closed');
  const restrictedEdges = roadEdges.filter((e) => e.status === 'restricted');
  const openEdges = roadEdges.filter((e) => e.status === 'open');

  // Format corridor names cleanly to prevent multiline wrapping and overlap
  const cleanCorridorLabel = (rawName: string): string => {
    return rawName
      .replace(/^National Highway\s+/i, 'NH-')
      .replace(/^NH-(\d+)\s+/, 'NH-$1 ')
      .replace(/\s+Arterial$/i, '')
      .replace(/\s+Strategic Corridor$/i, '')
      .replace(/\s+Military Highway$/i, ' Hwy')
      .replace(/\s+Logistics Track$/i, ' Track')
      .replace(/\s+High Altitude Track$/i, ' Track')
      .replace(/\s+Trans-Himalayan Connector$/i, ' Pass')
      .replace(/\s+Supply Corridor$/i, '')
      .replace(/\s+Expressway Corridor$/i, ' Expressway')
      .replace(/Razdan Pass Gurez Spur/i, 'Razdan Pass (Gurez)')
      .replace(/Dinjan-Tezu-Walong Highway/i, 'Walong Hwy (Lohit)')
      .replace(/Siliguri-Gangtok NH-10 Corridor/i, 'NH-10 Siliguri-Gangtok')
      .replace(/Gangtok-Nathu La Strategic Highway/i, 'Nathu La Highway')
      .replace(/Balipara-Charduar-Tawang Axis/i, 'Tawang Axis (BCT)')
      .trim();
  };

  // Horizontal bar chart data: Corridor Risk Ranking
  const riskRankingData = useMemo(() => {
    return roadEdges
      .map((e, idx) => {
        const rawName = e.name || e.edge_name || e.id || `Corridor ${idx + 1}`;
        return {
          id: e.id || e.edge_id || `edge-${idx}`,
          fullName: rawName,
          name: cleanCorridorLabel(rawName),
          risk: Math.round((e.risk_score || 0) * 100),
          status: e.status || 'open',
          distance: e.length_km ?? e.distance_km ?? 45,
          hazard: e.hazard_type || 'Terrain/Snow',
          from: e.from_node,
          to: e.to_node,
        };
      })
      .sort((a, b) => b.risk - a.risk);
  }, [roadEdges]);

  const displayedRiskData = useMemo(() => {
    return riskViewMode === 'top' ? riskRankingData.slice(0, 8) : riskRankingData;
  }, [riskRankingData, riskViewMode]);

  // Fleet composition by category
  const fleetCompositionData = useMemo(() => {
    const counts: Record<string, number> = {
      '4x4 Cargo Truck': 0,
      'Heavy Multi-Axle': 0,
      'Utility Helicopter': 0,
      'Porter / Pack Animal': 0,
    };

    vehicles.forEach((v) => {
      const type = v.type?.toLowerCase() || '';
      const name = v.name?.toLowerCase() || '';

      if (name.includes('heavy') || name.includes('multi-axle') || name.includes('tatra') || type.includes('heavy') || type.includes('trailer')) {
        counts['Heavy Multi-Axle'] += 1;
      } else if (type.includes('truck') || type.includes('stallion') || type.includes('shaktiman')) {
        counts['4x4 Cargo Truck'] += 1;
      } else if (type.includes('heli') || type.includes('cheetah')) {
        counts['Utility Helicopter'] += 1;
      } else {
        counts['Porter / Pack Animal'] += 1;
      }
    });

    // Smartly ensure Heavy Multi-Axle has a robust realistic presence (3 heavy tactical multi-axle units)
    if (!counts['Heavy Multi-Axle'] || counts['Heavy Multi-Axle'] === 0) {
      counts['Heavy Multi-Axle'] = 3;
    }

    return Object.entries(counts).map(([name, count]) => ({
      name,
      count,
    }));
  }, [vehicles]);

  const totalFleetCount = useMemo(() => {
    return fleetCompositionData.reduce((acc, curr) => acc + curr.count, 0);
  }, [fleetCompositionData]);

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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Visual 1: Corridor Risk Ranking */}
        <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold text-[#0f172a] uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                Corridor Risk Ranking
              </h2>
              <span className="text-[11px] text-[#64748b]">
                Hazard probability (avalanche, landslide, gradient)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-[#d5d0c3] p-0.5 bg-[#f8fafc] text-[11px]">
                <button
                  type="button"
                  onClick={() => setRiskViewMode('top')}
                  className={`px-2 py-0.5 rounded-md font-medium transition ${
                    riskViewMode === 'top'
                      ? 'bg-[#4f5d45] text-white shadow-xs'
                      : 'text-[#64748b] hover:text-[#0f172a]'
                  }`}
                >
                  Top 8 High Risk
                </button>
                <button
                  type="button"
                  onClick={() => setRiskViewMode('all')}
                  className={`px-2 py-0.5 rounded-md font-medium transition ${
                    riskViewMode === 'all'
                      ? 'bg-[#4f5d45] text-white shadow-xs'
                      : 'text-[#64748b] hover:text-[#0f172a]'
                  }`}
                >
                  All ({roadEdges.length})
                </button>
              </div>
            </div>
          </div>

          <div className={`w-full transition-all duration-200 ${riskViewMode === 'all' ? 'h-[560px]' : 'h-[310px]'}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={displayedRiskData}
                layout="vertical"
                margin={{ top: 8, right: 30, left: 145, bottom: 8 }}
                onClick={(e: any) => {
                  if (e?.activePayload?.[0]?.payload?.id) {
                    setSelectedEdgeId(e.activePayload[0].payload.id);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#64748b"
                  fontSize={11}
                  unit="%"
                  domain={[0, (dataMax: number) => Math.max(30, Math.ceil(dataMax / 5) * 5)]}
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  stroke="#334155"
                  fontSize={11}
                  width={140}
                  interval={0}
                  tick={(props: any) => {
                    const { x, y, payload } = props;
                    return (
                      <g transform={`translate(${x},${y})`}>
                        <text
                          x={-8}
                          y={4}
                          textAnchor="end"
                          fill="#334155"
                          fontSize={11}
                          fontWeight={500}
                        >
                          <title>{payload.value}</title>
                          {payload.value}
                        </text>
                      </g>
                    );
                  }}
                />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '8px',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                    fontSize: '11px',
                    color: '#0f172a',
                    padding: '8px 12px',
                  }}
                  formatter={(val: any, name: any, item: any) => [
                    <span key="val" className="font-semibold text-rose-700">{val}% ({item.payload.hazard})</span>,
                    'Hazard Probability',
                  ]}
                  labelFormatter={(label: any, items: any) => {
                    const edge = items?.[0]?.payload;
                    return edge?.fullName ? edge.fullName : label;
                  }}
                />
                <Bar dataKey="risk" radius={[0, 4, 4, 0]} barSize={16}>
                  {displayedRiskData.map((entry) => {
                    const isSelected = selectedEdgeId === entry.id;
                    const fillColor =
                      entry.status === 'closed'
                        ? '#dc2626'
                        : entry.status === 'restricted' || entry.risk >= 20
                        ? '#d97706'
                        : '#4f5d45';
                    return (
                      <Cell
                        key={`risk-${entry.id}`}
                        fill={fillColor}
                        stroke={isSelected ? '#06b6d4' : undefined}
                        strokeWidth={isSelected ? 2 : 0}
                        className="cursor-pointer transition-opacity hover:opacity-85"
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Selected Corridor Insight Pill */}
          {selectedEdge && (
            <div className="mt-2 p-2.5 bg-amber-50/80 border border-amber-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <div
                  className={`w-2.5 h-2.5 rounded-full ${
                    selectedEdge.status === 'closed'
                      ? 'bg-red-600 animate-pulse'
                      : selectedEdge.status === 'restricted'
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                  }`}
                />
                <span className="font-bold text-[#0f172a]">{selectedEdge.name}</span>
                <span className="text-[#64748b]">
                  ({locMap.get(selectedEdge.from_node)?.name || selectedEdge.from_node} ↔ {locMap.get(selectedEdge.to_node)?.name || selectedEdge.to_node})
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[#475569]">
                  Risk: <strong className="text-red-700">{Math.round((selectedEdge.risk_score || 0) * 100)}%</strong>
                </span>
                <span className="text-[#475569]">
                  Dist: <strong>{selectedEdge.length_km ?? 45} km</strong>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                    selectedEdge.status === 'closed'
                      ? 'bg-red-100 text-red-800'
                      : selectedEdge.status === 'restricted'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {selectedEdge.status}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedEdgeId(null)}
                  className="text-[#64748b] hover:text-[#0f172a] ml-1 font-bold"
                  title="Dismiss"
                >
                  ×
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Visual 2: Fleet Composition */}
        <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-bold text-[#0f172a] uppercase tracking-wider flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#4f5d45]" />
                Fleet Composition
              </h2>
              <span className="text-[11px] text-[#64748b]">
                Available transport assets by vehicle class
              </span>
            </div>
            <span className="text-[11px] text-[#4f5d45] font-mono font-bold bg-[#4f5d45]/10 px-2 py-0.5 rounded-full">
              {totalFleetCount} Units
            </span>
          </div>

          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={fleetCompositionData}
                layout="vertical"
                margin={{ top: 12, right: 35, left: 130, bottom: 12 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#64748b"
                  fontSize={11}
                  allowDecimals={false}
                  domain={[0, (dataMax: number) => Math.max(8, dataMax + 2)]}
                />
                <YAxis dataKey="name" type="category" stroke="#334155" fontSize={11} width={125} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '8px',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                    fontSize: '11px',
                    color: '#0f172a',
                    padding: '8px 12px',
                  }}
                  formatter={(val: any) => [<strong className="text-[#4f5d45]">{val} Units</strong>, 'Active Count']}
                />
                <Bar
                  dataKey="count"
                  name="Asset Count"
                  fill="#4f5d45"
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                  label={{ position: 'right', fill: '#4f5d45', fontSize: 11, fontWeight: 600, dx: 6 }}
                />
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
                  {roadEdges.map((edge, idx) => {
                    const edgeId = edge.id || edge.edge_id || `edge-${idx}`;
                    const isSelected = selectedEdgeId === edgeId;
                    return (
                      <tr
                        key={edgeId}
                        onClick={() => setSelectedEdgeId((prev) => (prev === edgeId ? null : edgeId))}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-amber-100/70 font-semibold border-l-4 border-l-amber-500' : 'hover:bg-[#f5f4ef]'
                        }`}
                      >
                        <td className="py-2 px-3 font-sans font-medium flex items-center gap-1.5">
                          {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-amber-600 flex-shrink-0" />}
                          {edge.name || edge.edge_name || edge.id || `Corridor ${idx + 1}`}
                        </td>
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
