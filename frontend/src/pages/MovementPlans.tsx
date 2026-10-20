import React, { useState, useEffect, useMemo } from 'react';
import {
  Truck,
  Plane,
  Footprints,
  ShieldCheck,
  CheckCircle2,
  Plus,
  Calendar,
  Route,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../api/client';
import { useLogistics } from '../context/LogisticsContext';
import { TacticalMap } from '../components/TacticalMap';

export const MovementPlans: React.FC = () => {
  const { locations } = useLogistics();
  const [plans, setPlans] = useState<any[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 'critical_only'>('all');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [showManifest, setShowManifest] = useState(false);

  const locMap = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations]);

  const formatLoc = (id: string) => {
    const l = locMap.get(id);
    if (!l?.name) {
      return id.replace('depot_', '').replace('post_', '').replace(/_/g, ' ') + ' Post';
    }
    return l.name
      .replace('Base Logistics Depot ', 'Depot ')
      .replace('Eastern Command Depot ', '')
      .replace('Forward Post ', 'FP ')
      .replace('High Altitude Post', 'Post')
      .replace('Logistics Depot', 'Depot')
      .replace('Logistics Hub', 'Hub')
      .replace('Logistics Centre', 'Hub')
      .replace('Air Logistics Base', 'Air Base')
      .replace('Supply Depot', 'Depot')
      .trim();
  };

  const loadPlans = async () => {
    try {
      const data = await api.getPlans();
      setPlans(data || []);
      if (data && data.length > 0 && !selectedPlan) {
        setSelectedPlan(data[0]);
      } else if (selectedPlan) {
        const refreshed = data.find((p: any) => p.id === selectedPlan.id);
        if (refreshed) setSelectedPlan(refreshed);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  const handleGeneratePlan = async () => {
    setGenerating(true);
    try {
      const newPlan = await api.generatePlan(undefined, urgencyFilter);
      setActionNotice(`Plan #${newPlan.id.slice(0, 8)} generated with ${newPlan.legs?.length || 0} legs.`);
      await loadPlans();
      setSelectedPlan(newPlan);
      setTimeout(() => setActionNotice(null), 3500);
    } catch (err: any) {
      alert(`Error generating plan: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleApprovePlan = async (planId: string) => {
    try {
      const approved = await api.approvePlan(planId);
      setActionNotice(`Plan #${planId.slice(0, 8)} authorized and released to dispatch.`);
      setSelectedPlan(approved);
      await loadPlans();
      setTimeout(() => setActionNotice(null), 3500);
    } catch (err: any) {
      alert(`Error approving plan: ${err.message}`);
    }
  };

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case 'helicopter':
        return <Plane className="w-3.5 h-3.5 text-[#5a6851]" />;
      case 'mule_porter':
      case 'porter_column':
        return <Footprints className="w-3.5 h-3.5 text-[#ba834a]" />;
      default:
        return <Truck className="w-3.5 h-3.5 text-[#5a6851]" />;
    }
  };

  // Cargo Composition by Supply Category
  const cargoCompositionData = useMemo(() => {
    if (!selectedPlan?.legs) return [];
    const classTotals: Record<string, number> = {};

    selectedPlan.legs.forEach((leg: any) => {
      const key = leg.class_id || 'general';
      classTotals[key] = (classTotals[key] || 0) + Math.round(leg.quantity);
    });

    return Object.entries(classTotals).map(([name, qty]) => ({
      category: name.replace('_', ' ').toUpperCase(),
      quantity: qty,
    }));
  }, [selectedPlan]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <div className="text-xs text-[#212523]/60">Loading dispatch plans...</div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 font-sans text-[#212523]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#d5d0c3]">
        <div>
          <h1 className="text-lg font-bold text-[#212523] tracking-tight">
            Route Plans
          </h1>
          <p className="text-xs text-[#212523]/60 mt-0.5">
            OR-Tools Vehicle Routing Problem (VRP) solver with multimodal road and aerial dispatch.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <select
            value={urgencyFilter}
            onChange={(e: any) => setUrgencyFilter(e.target.value)}
            className="px-2 py-1.5 bg-[#f5f4ef] border border-[#d5d0c3] text-[#212523] rounded text-xs focus:outline-none"
          >
            <option value="all">All Vulnerabilities</option>
            <option value="critical_only">Critical Deficits Only</option>
          </select>

          <button
            onClick={handleGeneratePlan}
            disabled={generating}
            className="px-3 py-1.5 bg-[#5a6851] hover:bg-[#5a6851]/90 text-white rounded text-xs font-medium flex items-center space-x-1.5 transition border border-[#5a6851] shadow-xs disabled:opacity-50"
          >
            <Plus className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            <span>{generating ? 'Optimizing...' : 'Generate Plan'}</span>
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="bg-white border border-[#5a6851] text-[#212523] text-xs px-3 py-2 rounded flex items-center space-x-2 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-[#5a6851] flex-shrink-0" />
          <span className="font-medium">{actionNotice}</span>
        </div>
      )}

      {/* Primary Visual: Route GIS Map */}
      <div className="bg-white border border-[#d5d0c3] rounded-md overflow-hidden shadow-xs">
        <div className="px-3 py-2 bg-[#f5f4ef] border-b border-[#d5d0c3] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center space-x-2">
            <Route className="w-3.5 h-3.5 text-[#5a6851]" />
            <span className="font-semibold text-[#212523]">
              Active Routing Geometry & Convoy Corridor
            </span>
          </div>

          {/* Compact Plan Selector Strip */}
          <div className="flex items-center space-x-1">
            {plans.map((p) => {
              const isSelected = selectedPlan?.id === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedPlan(p)}
                  className={`px-2 py-1 rounded text-[11px] font-mono-num transition ${
                    isSelected
                      ? 'bg-white text-[#212523] font-semibold border border-[#d5d0c3] shadow-xs'
                      : 'text-[#212523]/70 hover:bg-[#d5d0c3]/40 border border-transparent'
                  }`}
                >
                  #{p.id.slice(0, 6)} ({p.legs?.length || 0} legs)
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-[340px] w-full relative">
          <TacticalMap className="w-full h-full" />
        </div>
      </div>

      {/* Selected Plan Overview Strip */}
      {selectedPlan && (
        <div className="p-3 bg-white border border-[#d5d0c3] rounded-md flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <span className="text-[10px] text-[#212523]/60 uppercase font-medium">Plan ID</span>
              <div className="font-semibold text-[#212523] font-mono-num">#{selectedPlan.id.slice(0, 8)}</div>
            </div>

            <div>
              <span className="text-[10px] text-[#212523]/60 uppercase font-medium">Status</span>
              <div>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                    selectedPlan.status === 'approved'
                      ? 'bg-[#5a6851]/15 text-[#5a6851]'
                      : 'bg-[#ba834a]/15 text-[#ba834a]'
                  }`}
                >
                  {selectedPlan.status.toUpperCase()}
                </span>
              </div>
            </div>

            <div>
              <span className="text-[10px] text-[#212523]/60 uppercase font-medium">Dispatched Legs</span>
              <div className="font-semibold text-[#212523] font-mono-num">{selectedPlan.legs?.length || 0} columns</div>
            </div>

            <div>
              <span className="text-[10px] text-[#212523]/60 uppercase font-medium">Risk Index</span>
              <div className="font-semibold text-[#212523] font-mono-num">
                {Math.round((selectedPlan.total_risk_score || 0.2) * 100)}%
              </div>
            </div>
          </div>

          {selectedPlan.status !== 'approved' && (
            <button
              onClick={() => handleApprovePlan(selectedPlan.id)}
              className="px-3 py-1.5 bg-[#5a6851] text-white hover:bg-[#5a6851]/90 rounded text-xs font-medium flex items-center space-x-1.5 transition shadow-xs"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Authorize & Dispatch</span>
            </button>
          )}
        </div>
      )}

      {/* Supporting Visuals: Movement Timeline & Cargo Composition */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Visual 1: Movement Timeline */}
        <div className="bg-white border border-[#d5d0c3] rounded-md p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                Movement Timeline
              </h2>
              <span className="text-[11px] text-[#212523]/60">
                Leg manifests, modal assignments, and ETAs
              </span>
            </div>
            <span className="text-[11px] text-[#212523]/60 font-mono-num">
              {selectedPlan?.legs?.length || 0} legs
            </span>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {selectedPlan?.legs?.map((leg: any, idx: number) => {
              const fromName = formatLoc(leg.from_location_id);
              const toName = formatLoc(leg.to_location_id);
              const classLabel = leg.class_id.replace('_', ' ');

              return (
                <div
                  key={leg.id || idx}
                  className="p-2.5 bg-[#f5f4ef] rounded border border-[#d5d0c3] hover:border-[#5a6851] transition flex items-center justify-between text-xs"
                >
                  <div className="flex items-center space-x-2.5">
                    <div className="p-1.5 rounded bg-white border border-[#d5d0c3]">
                      {getModeIcon(leg.mode)}
                    </div>
                    <div>
                      <div className="font-semibold text-[#212523]">
                        {fromName} → {toName}
                      </div>
                      <div className="text-[11px] text-[#212523]/60 capitalize">
                        {leg.vehicle_id || 'Column 01'} · {classLabel} ({Math.round(leg.quantity).toLocaleString()})
                      </div>
                    </div>
                  </div>

                  <div className="text-right font-mono-num">
                    <div className="text-[#212523] font-medium flex items-center justify-end gap-1">
                      <span className="text-[10px] text-[#212523]/50 font-normal">ETA</span>
                      <span>{leg.eta ? new Date(leg.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '4.5h'}</span>
                    </div>
                    <div className="text-[10px] text-[#212523]/60 flex items-center justify-end gap-1.5">
                      {leg.depart_time && (
                        <span>Dep: {new Date(leg.depart_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      )}
                      <span>·</span>
                      <span className={leg.risk_score >= 0.35 ? 'text-rose-700 font-semibold' : leg.risk_score >= 0.2 ? 'text-[#ba834a]' : 'text-[#5a6851]'}>
                        Risk: {Math.round((leg.risk_score || 0.2) * 100)}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Visual 2: Cargo Composition */}
        <div className="bg-white border border-[#d5d0c3] rounded-md p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                Cargo Composition
              </h2>
              <span className="text-[11px] text-[#212523]/60">
                Quantity dispatched by supply class in this plan
              </span>
            </div>
            <span className="text-[11px] text-[#212523]/60 font-mono-num">Plan #{selectedPlan?.id.slice(0, 6)}</span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cargoCompositionData}
                layout="vertical"
                margin={{ top: 10, right: 20, left: 60, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#d5d0c3" opacity={0.6} horizontal={false} />
                <XAxis type="number" stroke="#212523" opacity={0.6} fontSize={10} />
                <YAxis dataKey="category" type="category" stroke="#212523" opacity={0.6} fontSize={10} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#d5d0c3',
                    borderRadius: '4px',
                    fontSize: '11px',
                    color: '#212523',
                  }}
                  formatter={(val: any) => [`${val.toLocaleString()} units`, 'Dispatched Qty']}
                />
                <Bar dataKey="quantity" fill="#5a6851" radius={[0, 2, 2, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Expandable Manifest Records */}
      <div className="bg-white border border-[#d5d0c3] rounded-md overflow-hidden shadow-xs">
        <button
          onClick={() => setShowManifest(!showManifest)}
          className="w-full p-3 bg-[#f5f4ef] flex items-center justify-between text-xs font-semibold text-[#212523] hover:bg-[#d5d0c3]/40 transition"
        >
          <div className="flex items-center space-x-2">
            <Calendar className="w-4 h-4 text-[#5a6851]" />
            <span>Complete Dispatch Manifest ({selectedPlan?.legs?.length || 0} Columns)</span>
          </div>
          <div className="flex items-center space-x-1.5 text-[#212523]/60">
            <span className="text-[11px]">{showManifest ? 'Hide' : 'Show Manifest'}</span>
            {showManifest ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </div>
        </button>

        {showManifest && (
          <div className="p-3 border-t border-[#d5d0c3] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse font-mono-num">
              <thead>
                <tr className="border-b border-[#d5d0c3] text-[#212523]/70 bg-[#f5f4ef] font-sans">
                  <th className="py-2 px-3">Leg</th>
                  <th className="py-2 px-3">Origin</th>
                  <th className="py-2 px-3">Destination</th>
                  <th className="py-2 px-3">Asset</th>
                  <th className="py-2 px-3">Cargo Class</th>
                  <th className="py-2 px-3 text-right">Payload</th>
                  <th className="py-2 px-3 text-right">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d5d0c3] text-[#212523]">
                {selectedPlan?.legs?.map((leg: any, idx: number) => (
                  <tr key={leg.id || idx} className="hover:bg-[#f5f4ef]/50">
                    <td className="py-2 px-3 font-semibold">#{idx + 1}</td>
                    <td className="py-2 px-3 font-sans text-[#212523]/80">
                      {formatLoc(leg.from_location_id)}
                    </td>
                    <td className="py-2 px-3 font-sans font-medium">
                      {formatLoc(leg.to_location_id)}
                    </td>
                    <td className="py-2 px-3 font-sans text-[#212523]/70">{leg.vehicle_id}</td>
                    <td className="py-2 px-3 font-sans">{leg.class_id}</td>
                    <td className="py-2 px-3 text-right font-semibold">
                      {Math.round(leg.quantity).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {Math.round((leg.risk_score || 0.2) * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
