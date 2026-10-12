import React, { useState, useEffect } from 'react';
import {
  Truck,
  Plane,
  Footprints,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCw,
  Plus,
  Send,
  Calendar
} from 'lucide-react';
import { api } from '../api/client';

export const MovementPlans: React.FC = () => {
  const [plans, setPlans] = useState<any[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 'critical_only'>('all');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const loadPlans = async () => {
    try {
      const data = await api.getPlans();
      setPlans(data);
      if (data.length > 0 && !selectedPlan) {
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
      setActionNotice(`Generated Movement Plan #${newPlan.id.slice(0, 8)} with ${newPlan.legs.length} legs.`);
      await loadPlans();
      setSelectedPlan(newPlan);
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      alert(`Error generating plan: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleApprovePlan = async (planId: string) => {
    try {
      const approved = await api.approvePlan(planId);
      setActionNotice(`Plan #${planId.slice(0, 8)} APPROVED and submitted to dispatch.`);
      setSelectedPlan(approved);
      await loadPlans();
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      alert(`Error approving plan: ${err.message}`);
    }
  };

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case 'helicopter':
        return <Plane className="w-4 h-4 text-sky-400" />;
      case 'mule_porter':
        return <Footprints className="w-4 h-4 text-amber-400" />;
      default:
        return <Truck className="w-4 h-4 text-emerald-400" />;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 font-mono flex items-center gap-2">
            <span>TACTICAL MOVEMENT & CONVOY DISPATCH PLANS</span>
            <span className="px-2 py-0.5 rounded text-xs bg-sky-500/20 text-sky-400 font-mono">OR-Tools VRP</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Automated multi-modal route optimization prioritizing DoS deficits and weather-affected mountain passes.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <select
            value={urgencyFilter}
            onChange={(e: any) => setUrgencyFilter(e.target.value)}
            className="px-3 py-1.5 bg-command-card border border-command-border text-slate-200 text-xs rounded-lg font-mono"
          >
            <option value="all">Replenish All Vulnerabilities</option>
            <option value="critical_only">Critical Deficits Only</option>
          </select>

          <button
            onClick={handleGeneratePlan}
            disabled={generating}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition shadow"
          >
            {generating ? (
              <RotateCw className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>Generate New Plan</span>
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="p-3 bg-emerald-950/60 border border-emerald-600/60 text-emerald-300 text-xs rounded-lg flex items-center gap-2 font-mono">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Main Grid: Plan List (Left) + Selected Plan Detail (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Plans List Column */}
        <div className="space-y-3">
          <h3 className="text-xs font-mono uppercase text-slate-400">Movement Plans Archive ({plans.length})</h3>

          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {plans.map((p) => {
              const isSelected = selectedPlan?.id === p.id;
              const isApproved = p.status === 'approved';

              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedPlan(p)}
                  className={`w-full text-left p-3.5 rounded-xl border transition flex flex-col justify-between ${
                    isSelected
                      ? 'bg-command-hover border-sky-500 ring-1 ring-sky-500/50'
                      : 'bg-command-card border-command-border hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs font-bold text-slate-100">
                      PLAN #{p.id.slice(0, 8).toUpperCase()}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      isApproved ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                    }`}>
                      {p.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="text-xs text-slate-300 font-sans line-clamp-1 mb-2">
                    {p.notes || `${p.legs.length} dispatch legs scheduled`}
                  </div>

                  <div className="text-[11px] text-slate-400 font-mono flex items-center justify-between border-t border-command-border/60 pt-2">
                    <span>Legs: {p.legs.length}</span>
                    <span>Risk: {(p.total_risk_score * 100).toFixed(0)}%</span>
                    <span>{new Date(p.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Plan Details & Legs Table */}
        <div className="lg:col-span-2 space-y-4">
          {selectedPlan ? (
            <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-command-border pb-3">
                <div>
                  <div className="flex items-center space-x-2">
                    <h2 className="text-base font-bold text-slate-100 font-mono">
                      PLAN #{selectedPlan.id.slice(0, 8).toUpperCase()}
                    </h2>
                    <span className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                      selectedPlan.status === 'approved' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                    }`}>
                      {selectedPlan.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Created by {selectedPlan.created_by} at {new Date(selectedPlan.created_at).toLocaleString()}
                  </div>
                </div>

                {selectedPlan.status === 'draft' && (
                  <button
                    onClick={() => handleApprovePlan(selectedPlan.id)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition shadow"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Authorize & Approve Plan</span>
                  </button>
                )}

                {selectedPlan.status === 'approved' && (
                  <div className="text-xs text-emerald-400 font-mono flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approved by {selectedPlan.approved_by || 'Planner Col. Sharma'}</span>
                  </div>
                )}
              </div>

              {/* Legs breakdown table */}
              <div>
                <h4 className="text-xs font-mono uppercase text-slate-400 mb-2">
                  Dispatch Manifest & Legs ({selectedPlan.legs.length})
                </h4>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-command-border text-slate-400 font-mono uppercase bg-slate-900/60">
                        <th className="py-2.5 px-3">Mode</th>
                        <th className="py-2.5 px-3">From</th>
                        <th className="py-2.5 px-3">Destination</th>
                        <th className="py-2.5 px-3">Cargo Class</th>
                        <th className="py-2.5 px-3">Quantity</th>
                        <th className="py-2.5 px-3">ETD & ETA</th>
                        <th className="py-2.5 px-3 text-right">Leg Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-command-border font-sans">
                      {selectedPlan.legs.map((leg: any) => {
                        const isHighRisk = leg.risk_score > 0.3;
                        return (
                          <tr key={leg.id} className="hover:bg-command-hover transition">
                            <td className="py-3 px-3">
                              <div className="flex items-center space-x-1.5 font-mono capitalize">
                                {getModeIcon(leg.mode)}
                                <span>{leg.mode.replace('_', ' ')}</span>
                              </div>
                            </td>
                            <td className="py-3 px-3 font-mono text-slate-300">
                              {leg.from_location_id.replace('_', ' ').toUpperCase()}
                            </td>
                            <td className="py-3 px-3 font-medium text-slate-100 font-mono">
                              {leg.to_location_id.replace('_', ' ').toUpperCase()}
                            </td>
                            <td className="py-3 px-3 text-slate-300 capitalize">
                              {leg.class_id.replace('_', ' ')}
                            </td>
                            <td className="py-3 px-3 font-mono font-bold text-sky-400">
                              {leg.quantity.toLocaleString()}
                            </td>
                            <td className="py-3 px-3 font-mono text-slate-400 text-[11px]">
                              <div>ETD: {new Date(leg.depart_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                              <div>ETA: {new Date(leg.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isHighRisk ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'
                              }`}>
                                {(leg.risk_score * 100).toFixed(0)}%
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-command-card border border-command-border rounded-xl p-10 text-center text-slate-500 text-xs">
              No movement plan selected. Click "Generate New Plan" to run optimizer.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
