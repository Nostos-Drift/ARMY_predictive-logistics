import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  Clock,
  TrendingUp,
  Truck,
  RotateCcw,
  Zap,
  Snowflake,
  Fuel,
  CheckCircle2,
  ChevronRight,
  Radio
} from 'lucide-react';
import { api } from '../api/client';
import { TacticalMap } from '../components/TacticalMap';

interface DashboardProps {
  onSelectLocation: (locId: string) => void;
  onNavigateToPlans: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onSelectLocation, onNavigateToPlans }) => {
  const [locations, setLocations] = useState<any[]>([]);
  const [dosData, setDosData] = useState<any>(null);
  const [roadEdges, setRoadEdges] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [locs, dos, roads, vehs, alrts] = await Promise.all([
        api.getLocations(),
        api.getDoS(),
        api.getRoutes(),
        api.getVehicles(),
        api.getAlerts(),
      ]);
      setLocations(locs);
      setDosData(dos);
      setRoadEdges(roads);
      setVehicles(vehs);
      setAlerts(alrts);
    } catch (err) {
      console.error('Failed to load dashboard data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // Poll updates every 6 seconds as backup to WS
    const interval = setInterval(loadData, 6000);
    return () => clearInterval(interval);
  }, []);

  const handleAckAlert = async (alertId: string) => {
    try {
      await api.ackAlert(alertId);
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, is_acknowledged: true, acknowledged_by: 'You' } : a))
      );
      setActionNotice('Alert acknowledged successfully.');
      setTimeout(() => setActionNotice(null), 3000);
    } catch (err: any) {
      alert(`Ack error: ${err.message}`);
    }
  };

  const handleInjectClosure = async () => {
    try {
      const res = await api.injectRoadClosure('edge_kestrel_pass');
      setActionNotice(res.message);
      await loadData();
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleInjectFuelLeak = async () => {
    try {
      const res = await api.injectFuelLeak('post_delta');
      setActionNotice(res.message);
      await loadData();
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleReset = async () => {
    try {
      const res = await api.resetSimulation();
      setActionNotice(res.message);
      await loadData();
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[500px]">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
          <span className="font-mono text-sm text-slate-400">Loading Tactical COP & Telemetry...</span>
        </div>
      </div>
    );
  }

  const criticalItems = dosData?.items?.filter((i: any) => i.severity === 'CRITICAL') || [];
  const warningItems = dosData?.items?.filter((i: any) => i.severity === 'WARNING') || [];
  const avgDos = dosData?.items?.length
    ? (dosData.items.reduce((acc: number, cur: any) => acc + cur.dos_p50, 0) / dosData.items.length).toFixed(1)
    : '0';

  return (
    <div className="space-y-6">
      {/* Simulation Trigger Banner */}
      <div className="bg-gradient-to-r from-command-card to-slate-900 border border-command-border p-4 rounded-xl flex flex-wrap items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-sky-500/10 rounded-lg border border-sky-500/20 text-sky-400">
            <Radio className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <span>TACTICAL DISRUPTION & IoT INJECTION CONTROLS</span>
              <span className="px-2 py-0.5 rounded text-[10px] bg-sky-500/20 text-sky-300 font-mono">LIVE DEMO</span>
            </h3>
            <p className="text-xs text-slate-400">
              Trigger high-altitude weather anomalies or sudden storage leaks to test adaptive routing and DoS defense.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleInjectClosure}
            className="px-3 py-1.5 bg-red-950/60 hover:bg-red-900/80 border border-red-700/60 text-red-200 text-xs rounded-lg font-medium transition flex items-center space-x-1.5 shadow"
          >
            <Snowflake className="w-3.5 h-3.5 text-red-400" />
            <span>Simulate Blizzard (Block Kestrel Pass)</span>
          </button>

          <button
            onClick={handleInjectFuelLeak}
            className="px-3 py-1.5 bg-amber-950/60 hover:bg-amber-900/80 border border-amber-700/60 text-amber-200 text-xs rounded-lg font-medium transition flex items-center space-x-1.5 shadow"
          >
            <Fuel className="w-3.5 h-3.5 text-amber-400" />
            <span>Inject Fuel Leak (Post Delta)</span>
          </button>

          <button
            onClick={handleReset}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs rounded-lg font-medium transition flex items-center space-x-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Reset Baseline</span>
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="bg-sky-950/60 border border-sky-600/60 text-sky-200 text-xs px-4 py-2.5 rounded-lg flex items-center space-x-2 animate-fade-in font-mono">
          <CheckCircle2 className="w-4 h-4 text-sky-400 flex-shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Critical Posts */}
        <div className="bg-command-card border border-command-border p-4 rounded-xl relative overflow-hidden shadow-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono uppercase text-slate-400">Critical Posts (DoS Deficit)</span>
            <div className={`p-1.5 rounded-lg ${dosData?.critical_count > 0 ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline space-x-2">
            <span className={`text-3xl font-bold font-mono ${dosData?.critical_count > 0 ? 'text-red-400' : 'text-slate-100'}`}>
              {dosData?.critical_count || 0}
            </span>
            <span className="text-xs text-slate-400">posts under threat</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Warning status: <strong className="text-amber-400">{dosData?.warning_count || 0}</strong></span>
            <span>Watch: <strong className="text-yellow-300">{dosData?.watch_count || 0}</strong></span>
          </div>
          {dosData?.critical_count > 0 && (
            <div className="absolute top-0 right-0 w-2 h-full bg-red-500 animate-pulse" />
          )}
        </div>

        {/* Card 2: Average Fleet DoS */}
        <div className="bg-command-card border border-command-border p-4 rounded-xl shadow-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono uppercase text-slate-400">Mean Sustainment</span>
            <div className="p-1.5 bg-sky-500/20 text-sky-400 rounded-lg">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-3xl font-bold font-mono text-slate-100">{avgDos}</span>
            <span className="text-xs text-slate-400">Days of Supply (P50)</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Locations Tracked: {dosData?.total_locations || 13}</span>
            <span className="text-emerald-400">Sufficient: {dosData?.ok_count || 0}</span>
          </div>
        </div>

        {/* Card 3: Active Fleet Vehicles */}
        <div className="bg-command-card border border-command-border p-4 rounded-xl shadow-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono uppercase text-slate-400">Multimodal Fleet</span>
            <div className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-3xl font-bold font-mono text-slate-100">{vehicles.length}</span>
            <span className="text-xs text-slate-400">Active Assets</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Trucks: 5 | Helos: 2 | Porters: 1</span>
            <button
              onClick={onNavigateToPlans}
              className="text-sky-400 hover:text-sky-300 font-semibold underline"
            >
              Dispatch & Plan &rarr;
            </button>
          </div>
        </div>

        {/* Card 4: Forecast Model Accuracy */}
        <div className="bg-command-card border border-command-border p-4 rounded-xl shadow-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono uppercase text-slate-400">ML Forecast MAPE</span>
            <div className="p-1.5 bg-purple-500/20 text-purple-400 rounded-lg">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-3xl font-bold font-mono text-emerald-400">6.4%</span>
            <span className="text-xs text-slate-400">Error Margin (XGBoost)</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Status: <strong className="text-emerald-400">OPTIMAL FIT</strong></span>
            <span className="text-slate-400">Quantiles: P10/P50/P90</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Tactical COP Map + Live Alerts Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Tactical Map (2 cols) */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <span>Forward Sector Common Operating Picture (COP)</span>
              <span className="text-xs text-slate-400 font-normal">Click any node to view stock forecast</span>
            </h2>
            <div className="text-xs font-mono text-slate-400">
              GPS Lat: 34.15°N - 34.92°N | Long: 77.58°E - 78.70°E
            </div>
          </div>

          <TacticalMap
            locations={locations}
            dosSummary={dosData?.items || []}
            roadEdges={roadEdges}
            vehicles={vehicles}
            onSelectLocation={onSelectLocation}
          />
        </div>

        {/* Live Tactical Alert Drawer (1 col) */}
        <div className="bg-command-card border border-command-border rounded-xl p-4 flex flex-col h-[560px] shadow-lg">
          <div className="flex items-center justify-between pb-3 border-b border-command-border">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-tactical-amber" />
              <h3 className="font-semibold text-sm text-slate-100">Tactical Alert Stream</h3>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-red-500/20 text-red-400 font-bold">
              {alerts.filter((a) => !a.is_acknowledged).length} Active
            </span>
          </div>

          <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
            {alerts.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-xs">No active alerts recorded.</div>
            ) : (
              alerts.map((alert) => {
                const isCrit = alert.severity === 'CRITICAL';
                const isWarn = alert.severity === 'WARNING';
                const borderCls = isCrit ? 'border-red-500/60 bg-red-950/20' : isWarn ? 'border-amber-500/60 bg-amber-950/20' : 'border-command-border bg-command-bg/50';
                const badgeCls = isCrit ? 'bg-red-500/20 text-red-400' : isWarn ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-300';

                return (
                  <div
                    key={alert.id}
                    className={`p-3 rounded-lg border text-xs transition space-y-1.5 ${borderCls}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] ${badgeCls}`}>
                        {alert.severity} • {alert.type}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(alert.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <p className="text-slate-200 leading-relaxed font-sans">{alert.message}</p>

                    <div className="pt-1 flex items-center justify-between text-[11px]">
                      {alert.is_acknowledged ? (
                        <span className="text-emerald-400 flex items-center gap-1 font-mono">
                          <CheckCircle2 className="w-3 h-3" />
                          Ack by {alert.acknowledged_by || 'Commander'}
                        </span>
                      ) : (
                        <button
                          onClick={() => handleAckAlert(alert.id)}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-600 transition font-medium"
                        >
                          Acknowledge
                        </button>
                      )}

                      {alert.location_id && (
                        <button
                          onClick={() => onSelectLocation(alert.location_id)}
                          className="text-sky-400 hover:text-sky-300 flex items-center gap-0.5"
                        >
                          <span>Inspect Post</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Critical & Threatened Posts Focus Table */}
      <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h3 className="font-semibold text-sm text-slate-100 flex items-center gap-2">
              <span>Forward Formations Days-of-Supply (DoS) Vulnerability Matrix</span>
              {criticalItems.length > 0 && (
                <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-400 font-mono text-xs font-bold animate-pulse">
                  {criticalItems.length} ACTION REQUIRED
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-400">
              Evaluated against dynamic lead times and risk-weighted pass closure isolation windows.
            </p>
          </div>
          <button
            onClick={onNavigateToPlans}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg transition shadow flex items-center space-x-1.5"
          >
            <Truck className="w-4 h-4" />
            <span>Generate Movement Plan (OR-Tools)</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-command-border text-slate-400 font-mono uppercase bg-slate-900/60">
                <th className="py-2.5 px-3">Location</th>
                <th className="py-2.5 px-3">Supply Class</th>
                <th className="py-2.5 px-3">Current Stock</th>
                <th className="py-2.5 px-3">Daily Demand (P50)</th>
                <th className="py-2.5 px-3">DoS (P50)</th>
                <th className="py-2.5 px-3">Lead Time + Closure Risk</th>
                <th className="py-2.5 px-3">Severity</th>
                <th className="py-2.5 px-3 text-right">Recommended Resupply</th>
                <th className="py-2.5 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-command-border font-sans">
              {(dosData?.items || [])
                .filter((i: any) => i.location_type === 'forward_post')
                .slice(0, 10)
                .map((item: any, idx: number) => {
                  const isCrit = item.severity === 'CRITICAL';
                  const isWarn = item.severity === 'WARNING';
                  const isWatch = item.severity === 'WATCH';
                  const sevColor = isCrit ? 'text-red-400 bg-red-500/10' : isWarn ? 'text-amber-400 bg-amber-500/10' : isWatch ? 'text-yellow-300 bg-yellow-500/10' : 'text-emerald-400 bg-emerald-500/10';

                  return (
                    <tr key={`${item.location_id}-${item.class_id}`} className="hover:bg-command-hover transition">
                      <td className="py-3 px-3 font-medium text-slate-200">
                        {item.location_name}
                        <div className="text-[10px] text-slate-500 font-mono">Alt: {item.altitude_m}m | {item.strength} pax</div>
                      </td>
                      <td className="py-3 px-3 text-slate-300">{item.class_name}</td>
                      <td className="py-3 px-3 font-mono text-slate-100">
                        {item.current_stock.toLocaleString()} {item.unit}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-300">
                        {item.daily_demand_p50} {item.unit}/day
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-sm">
                        <span className={isCrit ? 'text-red-400' : isWarn ? 'text-amber-400' : 'text-slate-100'}>
                          {item.dos_p50} d
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-300">
                        {item.lead_time_days}d + {item.expected_closure_days}d ({item.required_reserve_days}d req)
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] ${sevColor}`}>
                          {item.severity}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-200">
                        {item.recommended_resupply_qty > 0 ? (
                          <span className="text-sky-400">+{item.recommended_resupply_qty.toLocaleString()} {item.unit}</span>
                        ) : (
                          <span className="text-slate-500">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => onSelectLocation(item.location_id)}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] font-medium border border-slate-700 transition"
                        >
                          Inspect
                        </button>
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
