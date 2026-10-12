import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Mountain,
  Users,
  ShieldAlert,
  Fuel,
  Utensils,
  Droplets,
  HeartPulse,
  Crosshair,
  BatteryCharging,
  TrendingUp,
  BrainCircuit,
  Info,
  Calendar,
  PlusCircle,
  CheckCircle2
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Legend,
  CartesianGrid
} from 'recharts';
import { api } from '../api/client';

interface LocationDetailProps {
  locationId: string;
  onBack: () => void;
}

export const LocationDetail: React.FC<LocationDetailProps> = ({ locationId, onBack }) => {
  const [data, setData] = useState<any>(null);
  const [selectedClass, setSelectedClass] = useState<string>('fuel_pol');
  const [forecast, setForecast] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [manualQty, setManualQty] = useState<string>('');
  const [showManualModal, setShowManualModal] = useState<boolean>(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  const loadLocationInfo = async () => {
    try {
      const statusRes = await api.getLocationStatus(locationId);
      setData(statusRes);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadForecast = async (classId: string) => {
    try {
      const f = await api.getForecast(locationId, classId, 14);
      setForecast(f);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadLocationInfo();
  }, [locationId]);

  useEffect(() => {
    loadForecast(selectedClass);
  }, [locationId, selectedClass]);

  const handleManualStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(manualQty);
    if (isNaN(qty) || qty < 0) return;

    try {
      await api.postManualStock(locationId, selectedClass, qty);
      setUpdateMsg(`Updated stock for ${selectedClass} to ${qty}.`);
      setShowManualModal(false);
      setManualQty('');
      await loadLocationInfo();
      setTimeout(() => setUpdateMsg(null), 3500);
    } catch (err: any) {
      alert(`Error updating stock: ${err.message}`);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const { location, worst_severity, dos_summary, alerts } = data;
  const currentDosItem = dos_summary.find((d: any) => d.class_id === selectedClass);

  // Format forecast points for Recharts ComposedChart
  const chartData = forecast?.forecast_points?.map((p: any) => ({
    date: new Date(p.date).toLocaleDateString([], { month: 'short', day: 'numeric' }),
    P10: p.p10,
    P50: p.p50,
    P90: p.p90,
    band: [p.p10, p.p90],
    explanation: p.explanation,
  })) || [];

  const classIcons: Record<string, any> = {
    fuel_pol: Fuel,
    rations: Utensils,
    water: Droplets,
    medical: HeartPulse,
    ammunition: Crosshair,
    batteries: BatteryCharging,
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <button
            onClick={onBack}
            className="p-2 bg-command-card hover:bg-command-hover text-slate-300 rounded-lg border border-command-border transition flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl font-bold text-slate-100 font-mono">{location.name}</h1>
              <span className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                worst_severity === 'CRITICAL' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
                worst_severity === 'WARNING' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
              }`}>
                {worst_severity}
              </span>
            </div>
            <div className="flex items-center space-x-4 text-xs text-slate-400 mt-1">
              <span className="flex items-center gap-1 font-mono">
                <Mountain className="w-3.5 h-3.5 text-slate-500" />
                {location.altitude_m} m Altitude
              </span>
              <span className="flex items-center gap-1 font-mono">
                <Users className="w-3.5 h-3.5 text-slate-500" />
                {location.strength} Personnel
              </span>
              <span>Type: {location.type.replace('_', ' ').toUpperCase()}</span>
            </div>
          </div>
        </div>

        <button
          onClick={() => setShowManualModal(true)}
          className="px-3.5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition shadow"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Record Physical Stock Count</span>
        </button>
      </div>

      {updateMsg && (
        <div className="p-3 bg-emerald-950/60 border border-emerald-600/60 text-emerald-300 text-xs rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{updateMsg}</span>
        </div>
      )}

      {/* Supply Classes Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {dos_summary.map((d: any) => {
          const Icon = classIcons[d.class_id] || Fuel;
          const isSelected = selectedClass === d.class_id;
          const isCrit = d.severity === 'CRITICAL';
          const isWarn = d.severity === 'WARNING';
          const badgeColor = isCrit ? 'text-red-400 bg-red-500/10' : isWarn ? 'text-amber-400 bg-amber-500/10' : 'text-emerald-400 bg-emerald-500/10';

          return (
            <button
              key={d.class_id}
              onClick={() => setSelectedClass(d.class_id)}
              className={`p-3 rounded-xl border text-left transition relative overflow-hidden flex flex-col justify-between ${
                isSelected
                  ? 'bg-command-hover border-sky-500 ring-1 ring-sky-500/50'
                  : 'bg-command-card border-command-border hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-sky-400' : 'text-slate-400'}`} />
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${badgeColor}`}>
                    {d.severity}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-200 truncate">{d.class_name}</div>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                  {d.current_stock.toLocaleString()} {d.unit}
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-command-border/50 flex items-baseline justify-between">
                <span className="text-[10px] text-slate-500 uppercase font-mono">DoS</span>
                <span className={`font-mono font-bold text-sm ${isCrit ? 'text-red-400' : isWarn ? 'text-amber-400' : 'text-slate-100'}`}>
                  {d.dos_p50} d
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Grid: Forecast Band Chart + SHAP Explainability & Stock Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Forecast Chart (2 cols) */}
        <div className="lg:col-span-2 bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-command-border pb-3">
            <div>
              <h3 className="font-semibold text-sm text-slate-100 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-sky-400" />
                <span>14-Day Demand Forecast with P10/P50/P90 Quantile Interval</span>
              </h3>
              <p className="text-xs text-slate-400">
                Model: <span className="font-mono text-sky-400">{forecast?.model_version || 'XGBoost v1.2'}</span> | Class: {forecast?.class_name}
              </p>
            </div>
            <div className="flex items-center space-x-3 text-xs font-mono">
              <span className="flex items-center gap-1.5 text-sky-400">
                <span className="w-3 h-0.5 bg-sky-400 inline-block" /> P50 (Expected)
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                <span className="w-3 h-2 bg-sky-500/20 rounded inline-block" /> P10-P90 Confidence Band
              </span>
            </div>
          </div>

          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f293d" />
                <XAxis dataKey="date" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} unit={` ${forecast?.unit || ''}`} />
                <RechartsTooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
                  labelStyle={{ color: '#94a3b8', fontWeight: 'bold' }}
                />
                <Area
                  type="monotone"
                  dataKey="P90"
                  stroke="transparent"
                  fill="#0284c7"
                  fillOpacity={0.18}
                  name="P90 Upper Bound"
                />
                <Area
                  type="monotone"
                  dataKey="P10"
                  stroke="transparent"
                  fill="#0f172a"
                  fillOpacity={1}
                  name="P10 Lower Bound"
                />
                <Line
                  type="monotone"
                  dataKey="P50"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#38bdf8' }}
                  name="P50 Median Forecast"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* SHAP Explainability & Tactical DoS Status (1 col) */}
        <div className="space-y-4">
          {/* DoS Status Card */}
          {currentDosItem && (
            <div className="bg-command-card border border-command-border rounded-xl p-4 shadow-lg space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-command-border">
                <span className="text-xs font-mono uppercase text-slate-400">Days of Supply (DoS) Gauge</span>
                <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                  currentDosItem.severity === 'CRITICAL' ? 'bg-red-500/20 text-red-400' :
                  currentDosItem.severity === 'WARNING' ? 'bg-amber-500/20 text-amber-400' :
                  'bg-emerald-500/20 text-emerald-400'
                }`}>
                  {currentDosItem.severity}
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-3xl font-bold font-mono text-slate-100">{currentDosItem.dos_p50} Days</div>
                  <div className="text-xs text-slate-400">P90 Conservative: {currentDosItem.dos_p90} Days</div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-mono text-slate-400">Required Reserve</div>
                  <div className="text-sm font-bold font-mono text-amber-400">{currentDosItem.required_reserve_days} Days</div>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    currentDosItem.severity === 'CRITICAL' ? 'bg-red-500' :
                    currentDosItem.severity === 'WARNING' ? 'bg-amber-500' :
                    'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, (currentDosItem.dos_p50 / Math.max(30, currentDosItem.required_reserve_days * 1.5)) * 100)}%` }}
                />
              </div>

              <div className="text-[11px] text-slate-400 leading-relaxed font-sans bg-slate-900/60 p-2.5 rounded-lg border border-command-border">
                {currentDosItem.explanation}
              </div>

              {currentDosItem.recommended_resupply_qty > 0 && (
                <div className="p-2.5 bg-sky-950/40 border border-sky-800/40 rounded-lg flex items-center justify-between text-xs">
                  <span className="text-slate-300">Recommended Dispatch:</span>
                  <span className="font-mono font-bold text-sky-400">
                    +{currentDosItem.recommended_resupply_qty.toLocaleString()} {currentDosItem.unit}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* SHAP Feature Explainability Card */}
          <div className="bg-command-card border border-command-border rounded-xl p-4 shadow-lg space-y-3">
            <div className="flex items-center space-x-2 pb-2 border-b border-command-border">
              <BrainCircuit className="w-4 h-4 text-purple-400" />
              <h4 className="font-semibold text-xs text-slate-200">AI Model Explainability (SHAP)</h4>
            </div>

            {forecast?.forecast_points?.[0]?.explanation ? (
              <div className="space-y-2 text-xs">
                <div className="p-2.5 bg-purple-950/20 border border-purple-800/30 rounded-lg text-purple-200 leading-relaxed">
                  {forecast.forecast_points[0].explanation.summary}
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-mono uppercase text-slate-400">Feature Attribution (Top Drivers):</span>
                  {forecast.forecast_points[0].explanation.factors?.map((f: string, i: number) => (
                    <div key={i} className="text-[11px] text-slate-300 flex items-start gap-1.5">
                      <span className="text-purple-400 font-bold">•</span>
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-slate-500 text-xs py-2">Linear scale explanation.</div>
            )}
          </div>
        </div>
      </div>

      {/* Manual Stock Count Modal */}
      {showManualModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-command-card border border-command-border rounded-xl p-5 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-100 font-mono">Record Physical Stock Count</h3>
            <p className="text-xs text-slate-400">
              Enter verified physical count at {location.name} for {forecast?.class_name || selectedClass}.
            </p>

            <form onSubmit={handleManualStockSubmit} className="space-y-3">
              <div>
                <label className="text-xs text-slate-300 font-medium">Quantity ({forecast?.unit || 'units'})</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={manualQty}
                  onChange={(e) => setManualQty(e.target.value)}
                  placeholder="e.g. 2850"
                  className="mt-1 w-full px-3 py-2 bg-slate-900 border border-command-border rounded-lg text-slate-100 font-mono focus:outline-none focus:border-sky-500 text-sm"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded text-xs font-semibold"
                >
                  Save & Sync
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
