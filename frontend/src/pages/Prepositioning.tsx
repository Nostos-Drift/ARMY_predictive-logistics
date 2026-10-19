import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Warehouse,
  Snowflake,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Utensils,
  Droplets,
  HeartPulse,
  Crosshair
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
import { api } from '../api/client';

export const Prepositioning: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [horizonWeeks, setHorizonWeeks] = useState<number>(12);
  const [loading, setLoading] = useState(true);
  const [showTable, setShowTable] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.getPrepositioning(horizonWeeks);
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [horizonWeeks]);

  const recommendations = data?.recommendations || [];

  // Visual A: Heatmap Matrix (Depots as Rows x Supply Categories as Columns)
  const heatmapData = useMemo(() => {
    if (!recommendations.length) return [];
    const depots: Record<string, { id: string; name: string; categories: Record<string, any> }> = {};

    recommendations.forEach((rec: any) => {
      const locId = rec.location_id;
      const locName = rec.location_name?.replace('Forward Post ', 'FP ').replace('Base Logistics Depot ', 'Depot ') || locId;

      if (!depots[locId]) {
        depots[locId] = { id: locId, name: locName, categories: {} };
      }

      const curStock = rec.current_stock ?? rec.current_depot_stock ?? 0;
      const targetStock = rec.recommended_preposition_qty ?? rec.recommended_forward_stockpile ?? rec.projected_demand_p90 ?? 1;
      const ratio = targetStock > 0 ? curStock / targetStock : 1;

      depots[locId].categories[rec.class_id] = {
        ratio,
        current: Math.round(curStock),
        target: Math.round(targetStock),
        unit: rec.unit,
        priority: rec.priority || 'MEDIUM',
        className: rec.class_name,
      };
    });

    return Object.values(depots);
  }, [recommendations]);

  const supplyCols = [
    { id: 'fuel_pol', label: 'Fuel' },
    { id: 'rations', label: 'Rations' },
    { id: 'water', label: 'Water' },
    { id: 'medical', label: 'Medical' },
    { id: 'ammo', label: 'Ammo' },
  ];

  // Visual B: Current vs Recommended Stock (Grouped horizontal bars)
  const stockComparisonData = useMemo(() => {
    return recommendations.slice(0, 8).map((rec: any) => {
      const cur = Math.round(rec.current_stock ?? rec.current_depot_stock ?? 0);
      const target = Math.round(rec.recommended_preposition_qty ?? rec.recommended_forward_stockpile ?? rec.projected_demand_p90 ?? cur);
      return {
        name: `${rec.location_name?.replace('Forward Post ', 'FP ').replace('Base Logistics Depot ', 'Depot ')} (${rec.class_name.split(' ')[0]})`,
        current: cur,
        recommended: target,
        unit: rec.unit,
      };
    });
  }, [recommendations]);

  // Visual C: Stockpile Transfer Gaps (Ranked deficits)
  const gapData = useMemo(() => {
    return recommendations
      .map((rec: any) => {
        const transfer = rec.net_transfer_required ?? rec.recommended_preposition_qty ?? 0;
        return {
          name: `${rec.location_name?.replace('Forward Post ', 'FP ')} (${rec.class_id})`,
          gap: Math.round(transfer),
          unit: rec.unit,
        };
      })
      .filter((d: any) => d.gap > 0)
      .sort((a: any, b: any) => b.gap - a.gap)
      .slice(0, 8);
  }, [recommendations]);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 font-sans text-[#212523]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#d5d0c3]/60">
        <div>
          <h1 className="text-lg font-bold text-[#212523] tracking-tight">
            Winter Planning
          </h1>
          <p className="text-xs text-[#5a6851] mt-0.5">
            Strategic stockpiling targets for snowed-in mountain pass closure windows (P90 demand).
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1.5 text-xs">
            <span className="text-[#6b7268]">Isolation Window:</span>
            <select
              value={horizonWeeks}
              onChange={(e) => setHorizonWeeks(Number(e.target.value))}
              className="px-2 py-1 bg-white border border-[#d5d0c3] text-[#212523] rounded-lg text-xs focus:outline-none"
            >
              <option value={8}>8 Weeks (Early Freeze)</option>
              <option value={12}>12 Weeks (Full Season)</option>
              <option value={16}>16 Weeks (Extended Winter)</option>
            </select>
          </div>

          <button
            onClick={loadData}
            className="p-1.5 bg-white text-[#5a6851] hover:text-[#212523] hover:bg-[#edebe2]/50 rounded-lg border border-[#d5d0c3] transition"
            title="Recalculate"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <div className="text-xs text-[#6b7268]">Computing P90 seasonal stockpiles...</div>
        </div>
      ) : (
        <>
          {/* Visual A: Depot Readiness Heatmap Matrix */}
          <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                  Depot Readiness Heatmap
                </h2>
                <span className="text-[11px] text-[#6b7268]">
                  Stock availability relative to winter target ({horizonWeeks} weeks snowed-in reserve)
                </span>
              </div>

              {/* Heatmap Legend */}
              <div className="flex items-center space-x-3 text-xs">
                <span className="flex items-center gap-1.5 text-[#4a5348]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#5a6851]" />
                  Target Met (≥100%)
                </span>
                <span className="flex items-center gap-1.5 text-[#4a5348]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#ba834a]" />
                  Near Target (70–99%)
                </span>
                <span className="flex items-center gap-1.5 text-[#4a5348]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                  Stockpile Deficit (&lt;70%)
                </span>
              </div>
            </div>

            {/* Heatmap Grid Table */}
            <div className="overflow-x-auto pt-1">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#d5d0c3]/60 text-[#6b7268]">
                    <th className="py-2 px-3 font-medium">Depot / Post</th>
                    {supplyCols.map((c) => (
                      <th key={c.id} className="py-2 px-3 font-medium text-center">{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edebe2]">
                  {heatmapData.map((row) => (
                    <tr key={row.id} className="hover:bg-[#f5f4ef]">
                      <td className="py-2 px-3 font-medium text-[#212523]">{row.name}</td>
                      {supplyCols.map((col) => {
                        const cell = row.categories[col.id];
                        if (!cell) {
                          return (
                            <td key={col.id} className="py-2 px-3 text-center">
                              <span className="px-2 py-1 rounded text-[10px] bg-[#f5f4ef] text-[#6b7268] font-mono">
                                —
                              </span>
                            </td>
                          );
                        }

                        const pct = Math.round(cell.ratio * 100);
                        const isSustained = pct >= 100;
                        const isNear = pct >= 70 && pct < 100;

                        const badgeColor = isSustained
                          ? 'bg-[#5a6851]/12 text-[#2d3827] border-[#5a6851]/30'
                          : isNear
                          ? 'bg-[#ba834a]/15 text-[#734316] border-[#ba834a]/30'
                          : 'bg-rose-50 text-rose-700 border-rose-200';

                        return (
                          <td key={col.id} className="py-2 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${badgeColor} font-mono`}
                              title={`${cell.current.toLocaleString()} / ${cell.target.toLocaleString()} ${cell.unit || ''}`}
                            >
                              {pct}%
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Supporting Visuals: Current vs Recommended + Stockpile Deficit Gaps */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Visual B: Current vs Recommended Stock */}
            <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                    Current vs P90 Winter Stockpile
                  </h2>
                  <span className="text-[11px] text-[#6b7268]">
                    Existing storage holdings vs seasonal requirement
                  </span>
                </div>
                <div className="flex items-center space-x-2 text-[10px] text-[#6b7268]">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#5a6851]" /> Current</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#ba834a]" /> P90 Target</span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stockComparisonData}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 70, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#edebe2" opacity={0.8} horizontal={false} />
                    <XAxis type="number" stroke="#6b7268" fontSize={10} />
                    <YAxis dataKey="name" type="category" stroke="#212523" fontSize={10} width={80} />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#d5d0c3',
                        borderRadius: '8px',
                        fontSize: '11px',
                        color: '#212523',
                      }}
                      formatter={(val: any, name: any, item: any) => [`${val.toLocaleString()} ${item.payload.unit || ''}`, name]}
                    />
                    <Bar dataKey="current" name="Current Stock" fill="#5a6851" barSize={9} radius={[0, 2, 2, 0]} />
                    <Bar dataKey="recommended" name="P90 Target" fill="#ba834a" barSize={9} radius={[0, 2, 2, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Visual C: Stockpile Transfer Gaps */}
            <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                    Pre-Closure Transfer Deficits
                  </h2>
                  <span className="text-[11px] text-[#6b7268]">
                    Forward dispatches needed prior to pass freezing
                  </span>
                </div>
                <span className="text-[11px] text-[#5a6851] font-mono font-medium">
                  {gapData.length} pending transfers
                </span>
              </div>

              <div className="h-64 w-full">
                {gapData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#6b7268]">
                    All seasonal stockpiles fully sustained. No deficits identified.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={gapData}
                      layout="vertical"
                      margin={{ top: 5, right: 30, left: 70, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#edebe2" opacity={0.8} horizontal={false} />
                      <XAxis type="number" stroke="#6b7268" fontSize={10} />
                      <YAxis dataKey="name" type="category" stroke="#212523" fontSize={10} width={80} />
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          borderColor: '#d5d0c3',
                          borderRadius: '8px',
                          fontSize: '11px',
                          color: '#212523',
                        }}
                        formatter={(val: any, name: any, item: any) => [`+${val.toLocaleString()} ${item.payload.unit || ''}`, 'Transfer Needed']}
                      />
                      <Bar dataKey="gap" fill="#ba834a" radius={[0, 2, 2, 0]} barSize={16}>
                        {gapData.map((_: any, idx: number) => (
                          <Cell key={`gap-${idx}`} fill="#ba834a" />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Expandable Detailed Recommendations Registry */}
          <div className="bg-white border border-[#d5d0c3] rounded-xl overflow-hidden shadow-2xs">
            <button
              onClick={() => setShowTable(!showTable)}
              className="w-full p-3 bg-[#f5f4ef] flex items-center justify-between text-xs font-semibold text-[#212523] hover:bg-[#edebe2]/60 transition"
            >
              <div className="flex items-center space-x-2">
                <Warehouse className="w-4 h-4 text-[#5a6851]" />
                <span>Stockpile Analysis Records ({recommendations.length})</span>
              </div>
              <div className="flex items-center space-x-1.5 text-[#6b7268]">
                <span className="text-[11px]">{showTable ? 'Hide' : 'Show Records'}</span>
                {showTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </div>
            </button>

            {showTable && (
              <div className="p-3 border-t border-[#d5d0c3]/60 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse font-mono">
                  <thead>
                    <tr className="border-b border-[#d5d0c3]/60 text-[#6b7268] bg-[#f5f4ef] font-sans">
                      <th className="py-2 px-3">Node</th>
                      <th className="py-2 px-3">Supply Class</th>
                      <th className="py-2 px-3 text-right">Current Stock</th>
                      <th className="py-2 px-3 text-right">P90 Target</th>
                      <th className="py-2 px-3 text-right">Net Gap</th>
                      <th className="py-2 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edebe2] text-[#212523]">
                    {recommendations.map((rec: any, idx: number) => {
                      const cur = Math.round(rec.current_stock ?? rec.current_depot_stock ?? 0);
                      const target = Math.round(rec.recommended_preposition_qty ?? rec.recommended_forward_stockpile ?? rec.projected_demand_p90 ?? cur);
                      const transfer = Math.max(0, target - cur);

                      return (
                        <tr key={idx} className="hover:bg-[#f5f4ef]">
                          <td className="py-2 px-3 font-sans font-medium">{rec.location_name}</td>
                          <td className="py-2 px-3 font-sans text-[#4a5348]">{rec.class_name}</td>
                          <td className="py-2 px-3 text-right">{cur.toLocaleString()} {rec.unit}</td>
                          <td className="py-2 px-3 text-right font-semibold">{target.toLocaleString()} {rec.unit}</td>
                          <td className={`py-2 px-3 text-right font-bold ${transfer > 0 ? 'text-rose-700' : 'text-[#5a6851]'}`}>
                            {transfer > 0 ? `+${transfer.toLocaleString()}` : '0'}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              transfer > 0
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-[#5a6851]/12 text-[#2d3827] border border-[#5a6851]/30'
                            }`}>
                              {transfer > 0 ? 'NEEDS TRANSFER' : 'SUSTAINED'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
