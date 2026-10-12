import React, { useState, useEffect } from 'react';
import {
  PackageOpen,
  Calendar,
  Warehouse,
  TrendingUp,
  Snowflake,
  ShieldCheck,
  ArrowUpRight,
  RefreshCw
} from 'lucide-react';
import { api } from '../api/client';

export const Prepositioning: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [horizonWeeks, setHorizonWeeks] = useState<number>(12);
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 font-mono flex items-center gap-2">
            <span>FORWARD PRE-POSITIONING & WINTER STOCKPILING RECOMMENDER</span>
            <span className="px-2 py-0.5 rounded text-xs bg-emerald-500/20 text-emerald-400 font-mono">P90 Sizing</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Sized to P90 seasonal demand across lead time and high-altitude mountain pass winter closure windows.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <label className="text-xs text-slate-300 font-medium">Planning Window:</label>
          <select
            value={horizonWeeks}
            onChange={(e) => setHorizonWeeks(Number(e.target.value))}
            className="px-3 py-1.5 bg-command-card border border-command-border text-slate-200 text-xs rounded-lg font-mono"
          >
            <option value={8}>8 Weeks (Early Winter)</option>
            <option value={12}>12 Weeks (Full Winter Season)</option>
            <option value={16}>16 Weeks (Extended Severe Freeze)</option>
          </select>

          <button
            onClick={loadData}
            className="p-2 bg-command-card hover:bg-command-hover text-slate-300 rounded-lg border border-command-border transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-command-card border border-command-border p-4 rounded-xl space-y-1">
          <span className="text-xs font-mono uppercase text-slate-400">Target Season</span>
          <div className="text-2xl font-bold font-mono text-slate-100">{horizonWeeks} Weeks Isolation</div>
          <p className="text-[11px] text-slate-400">Includes 25-35 days expected Zoji/Kestrel Pass closure window.</p>
        </div>

        <div className="bg-command-card border border-command-border p-4 rounded-xl space-y-1">
          <span className="text-xs font-mono uppercase text-slate-400">Safety Sizing Metric</span>
          <div className="text-2xl font-bold font-mono text-emerald-400">P90 Peak Demand</div>
          <p className="text-[11px] text-slate-400">Protects against 90th-percentile harsh winter consumption spikes.</p>
        </div>

        <div className="bg-command-card border border-command-border p-4 rounded-xl space-y-1">
          <span className="text-xs font-mono uppercase text-slate-400">Primary Hubs</span>
          <div className="text-2xl font-bold font-mono text-sky-400">Depot Alpha & Bravo</div>
          <p className="text-[11px] text-slate-400">Forward staging platforms supporting 8 high-altitude frontier posts.</p>
        </div>
      </div>

      {/* Recommendations Table */}
      <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm text-slate-100 flex items-center gap-2">
            <Warehouse className="w-4 h-4 text-emerald-400" />
            <span>Forward Stockpiling Targets by Hub & Supply Class</span>
          </h3>
          <span className="text-xs font-mono text-slate-400">
            {data?.recommendations?.length || 0} Recommended Transfers
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-command-border text-slate-400 font-mono uppercase bg-slate-900/60">
                <th className="py-2.5 px-3">Depot Staging Hub</th>
                <th className="py-2.5 px-3">Supply Class</th>
                <th className="py-2.5 px-3">Current Stock</th>
                <th className="py-2.5 px-3">Recommended Stockpile Target</th>
                <th className="py-2.5 px-3">Net Forward Transfer Needed</th>
                <th className="py-2.5 px-3">Tactical Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-command-border font-sans">
              {(data?.recommendations || []).map((rec: any, idx: number) => {
                const needsTransfer = rec.net_transfer_required > 0;

                return (
                  <tr key={idx} className="hover:bg-command-hover transition">
                    <td className="py-3 px-3 font-medium text-slate-200 font-mono">
                      {rec.depot_name}
                    </td>
                    <td className="py-3 px-3 text-slate-300 font-semibold">{rec.class_name}</td>
                    <td className="py-3 px-3 font-mono text-slate-400">
                      {rec.current_depot_stock.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-slate-100">
                      {rec.recommended_forward_stockpile.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold">
                      {needsTransfer ? (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          +{rec.net_transfer_required.toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-slate-500 font-normal">Sufficient Reserve</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-400 leading-relaxed text-[11px] max-w-md">
                      {rec.rational}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
