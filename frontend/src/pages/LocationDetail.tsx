import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Mountain,
  Users,
  Fuel,
  Utensils,
  Droplets,
  HeartPulse,
  Crosshair,
  BatteryCharging,
  TrendingUp,
  BrainCircuit,
  PlusCircle,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Compass
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid
} from 'recharts';
import { api } from '../api/client';
import { useLogistics } from '../context/LogisticsContext';

interface LocationDetailProps {
  locationId: string;
  onBack: () => void;
}

export const LocationDetail: React.FC<LocationDetailProps> = ({ locationId, onBack }) => {
  const { theme, setCurrentTab } = useLogistics();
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
      setUpdateMsg(`Recorded physical stock count for ${selectedClass}: ${qty.toLocaleString()} units.`);
      setShowManualModal(false);
      setManualQty('');
      await loadLocationInfo();
      setTimeout(() => setUpdateMsg(null), 4000);
    } catch (err: any) {
      alert(`Error updating stock: ${err.message}`);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-2 border-[#5a6851] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const { location, worst_severity, dos_summary, alerts } = data;
  const currentDosItem = dos_summary?.find((d: any) => d.class_id === selectedClass);

  const chartData = forecast?.forecast_points?.map((p: any) => ({
    date: new Date(p.date).toLocaleDateString([], { month: 'short', day: 'numeric' }),
    P10: Math.round(p.p10),
    P50: Math.round(p.p50),
    P90: Math.round(p.p90),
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
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6 text-[#212523]">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#d5d0c3]/60">
        <div className="flex items-center space-x-3">
          <button
            onClick={onBack}
            className="p-2 bg-white hover:bg-[#edebe2]/50 text-[#212523] rounded-lg border border-[#d5d0c3] transition flex items-center justify-center shadow-2xs"
            title="Return to Command Map"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-lg font-bold text-[#212523] font-mono tracking-wide">{location.name}</h1>
              <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border ${
                worst_severity === 'CRITICAL' ? 'bg-rose-100 text-rose-800 border-rose-300' :
                worst_severity === 'WARNING' ? 'bg-[#ba834a]/15 text-[#734316] border-[#ba834a]/30' :
                'bg-[#5a6851]/12 text-[#2d3827] border-[#5a6851]/30'
              }`}>
                {worst_severity} DEFICIT
              </span>
            </div>
            <div className="flex items-center space-x-4 text-xs text-[#6b7268] mt-1 font-mono">
              <span className="flex items-center gap-1">
                <Mountain className="w-3.5 h-3.5 text-[#5a6851]" />
                {location.altitude_m?.toLocaleString()} m Altitude
              </span>
              <span className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-[#5a6851]" />
                {location.strength} Personnel
              </span>
              <span className="uppercase text-[11px]">Sector Type: {location.type?.replace('_', ' ')}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setCurrentTab('map')}
            className="px-3 py-1.5 bg-white hover:bg-[#edebe2]/50 text-[#212523] rounded-lg border border-[#d5d0c3] text-xs font-mono flex items-center space-x-1.5 transition shadow-2xs"
          >
            <Compass className="w-3.5 h-3.5 text-[#5a6851]" />
            <span>Locate on Map</span>
          </button>
          <button
            onClick={() => setShowManualModal(true)}
            className="px-3.5 py-1.5 bg-[#5a6851] hover:bg-[#4a5542] text-white rounded-lg text-xs font-mono font-semibold flex items-center space-x-1.5 transition shadow-md"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Record Physical Dip</span>
          </button>
        </div>
      </div>

      {updateMsg && (
        <div className="p-3 bg-[#5a6851]/12 border border-[#5a6851]/30 text-[#212523] text-xs rounded-lg flex items-center gap-2 font-mono">
          <CheckCircle2 className="w-4 h-4 text-[#5a6851] flex-shrink-0" />
          <span>{updateMsg}</span>
        </div>
      )}

      {/* Supply Classes Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {(dos_summary || []).map((d: any) => {
          const Icon = classIcons[d.class_id] || Fuel;
          const isSelected = selectedClass === d.class_id;
          const isCrit = d.severity === 'CRITICAL';
          const isWarn = d.severity === 'WARNING';
          const statusColor = isCrit ? 'text-rose-700' : isWarn ? 'text-[#ba834a]' : 'text-[#5a6851]';

          return (
            <button
              key={d.class_id}
              onClick={() => setSelectedClass(d.class_id)}
              className={`p-3 rounded-xl border text-left transition relative flex flex-col justify-between shadow-2xs ${
                isSelected
                  ? 'bg-white border-[#5a6851] ring-2 ring-[#5a6851]'
                  : 'bg-white border-[#d5d0c3] hover:border-[#bbb4a2]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-[#5a6851]' : 'text-[#6b7268]'}`} />
                  <span className={`text-[10px] font-mono font-bold ${statusColor}`}>
                    {d.severity}
                  </span>
                </div>
                <div className="text-xs font-semibold text-[#212523] truncate">{d.class_name}</div>
                <div className="text-[11px] text-[#6b7268] font-mono mt-0.5">
                  {d.current_stock?.toLocaleString()} {d.unit}
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-[#d5d0c3]/60 flex items-baseline justify-between">
                <span className="text-[10px] text-[#6b7268] uppercase font-mono">DoS</span>
                <span className={`font-mono font-bold text-sm ${statusColor}`}>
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
        <div className="lg:col-span-2 bg-white border border-[#d5d0c3] rounded-xl p-5 space-y-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d5d0c3]/60 pb-3">
            <div>
              <h3 className="font-semibold text-xs font-mono uppercase tracking-wider text-[#212523] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#5a6851]" />
                <span>14-Day Demand Forecast (P10 / P50 / P90 Quantiles)</span>
              </h3>
              <p className="text-xs text-[#6b7268] font-mono mt-0.5">
                Model: <span className="text-[#5a6851] font-semibold">{forecast?.model_version || 'XGBoost v1.2'}</span> | Target: {forecast?.class_name}
              </p>
            </div>
            <div className="flex items-center space-x-3 text-[11px] font-mono">
              <span className="flex items-center gap-1.5 text-[#5a6851]">
                <span className="w-3 h-0.5 bg-[#5a6851] inline-block" /> P50 (Expected)
              </span>
              <span className="flex items-center gap-1.5 text-[#6b7268]">
                <span className="w-3 h-2 bg-[#5a6851]/25 border border-[#5a6851]/40 rounded inline-block" /> P10-P90 Confidence Band
              </span>
            </div>
          </div>

          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#edebe2" />
                <XAxis dataKey="date" stroke="#6b7268" tick={{ fontSize: 11 }} />
                <YAxis stroke="#6b7268" tick={{ fontSize: 11 }} unit={` ${forecast?.unit || ''}`} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#d5d0c3',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#212523'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="P90"
                  stroke="transparent"
                  fill="#5a6851"
                  fillOpacity={0.25}
                  name="P90 Upper Bound"
                />
                <Area
                  type="monotone"
                  dataKey="P10"
                  stroke="transparent"
                  fill="#ffffff"
                  fillOpacity={1}
                  name="P10 Lower Bound"
                />
                <Line
                  type="monotone"
                  dataKey="P50"
                  stroke="#5a6851"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#5a6851' }}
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
            <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between pb-2 border-b border-[#d5d0c3]/60">
                <span className="text-[11px] font-mono uppercase text-[#6b7268]">Days of Supply (DoS) Gauge</span>
                <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                  currentDosItem.severity === 'CRITICAL' ? 'bg-rose-100 text-rose-800' :
                  currentDosItem.severity === 'WARNING' ? 'bg-[#ba834a]/15 text-[#734316]' :
                  'bg-[#5a6851]/12 text-[#2d3827]'
                }`}>
                  {currentDosItem.severity}
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-2xl font-bold font-mono text-[#212523]">{currentDosItem.dos_p50} Days</div>
                  <div className="text-[11px] text-[#6b7268] font-mono">P90 Conservative: {currentDosItem.dos_p90} Days</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-mono text-[#6b7268]">Required Reserve</div>
                  <div className="text-xs font-bold font-mono text-[#ba834a]">{currentDosItem.required_reserve_days} Days</div>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-[#edebe2] rounded-full h-2 overflow-hidden border border-[#d5d0c3]/50">
                <div
                  className={`h-full transition-all duration-500 ${
                    currentDosItem.severity === 'CRITICAL' ? 'bg-rose-600' :
                    currentDosItem.severity === 'WARNING' ? 'bg-[#ba834a]' :
                    'bg-[#5a6851]'
                  }`}
                  style={{ width: `${Math.min(100, (currentDosItem.dos_p50 / Math.max(30, currentDosItem.required_reserve_days * 1.5)) * 100)}%` }}
                />
              </div>

              <div className="text-xs text-[#212523] leading-relaxed bg-[#f5f4ef] p-2.5 rounded-lg border border-[#d5d0c3]/60 font-sans">
                {currentDosItem.explanation}
              </div>

              {currentDosItem.recommended_resupply_qty > 0 && (
                <div className="p-2.5 bg-[#5a6851]/10 border border-[#5a6851]/30 rounded-lg flex items-center justify-between text-xs font-mono">
                  <span className="text-[#6b7268]">Recommended Resupply:</span>
                  <span className="font-bold text-[#5a6851]">
                    +{currentDosItem.recommended_resupply_qty?.toLocaleString()} {currentDosItem.unit}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* SHAP Feature Explainability Card */}
          <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
            <div className="flex items-center space-x-2 pb-2 border-b border-[#d5d0c3]/60">
              <BrainCircuit className="w-4 h-4 text-[#5a6851]" />
              <h4 className="font-semibold text-xs font-mono uppercase text-[#212523]">AI Model Explainability (SHAP)</h4>
            </div>

            {forecast?.forecast_points?.[0]?.explanation ? (
              <div className="space-y-2 text-xs">
                <div className="p-2.5 bg-[#f5f4ef] border border-[#d5d0c3]/60 rounded-lg text-[#212523] leading-relaxed">
                  {forecast.forecast_points[0].explanation.summary}
                </div>

                <div className="space-y-1 pt-1">
                  <span className="text-[10px] font-mono uppercase text-[#6b7268] block">Environmental Drivers:</span>
                  {forecast.forecast_points[0].explanation.factors?.map((f: string, i: number) => (
                    <div key={i} className="text-xs text-[#4a5348] flex items-start gap-1.5 font-mono">
                      <span className="text-[#5a6851] font-bold">•</span>
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-[#6b7268] text-xs py-2 font-mono">Linear baseline extrapolation.</div>
            )}
          </div>
        </div>
      </div>

      {/* Manual Stock Count Modal */}
      {showManualModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#d5d0c3] rounded-xl p-5 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-[#212523] font-mono uppercase tracking-wider">Record Physical Stock Count</h3>
            <p className="text-xs text-[#6b7268] font-mono">
              Enter verified physical count at {location.name} for {forecast?.class_name || selectedClass}.
            </p>

            <form onSubmit={handleManualStockSubmit} className="space-y-3">
              <div>
                <label className="text-xs text-[#4a5348] font-mono block">Quantity ({forecast?.unit || 'units'})</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={manualQty}
                  onChange={(e) => setManualQty(e.target.value)}
                  placeholder="e.g. 2850"
                  className="mt-1 w-full px-3 py-2 bg-[#f5f4ef] border border-[#d5d0c3] rounded-lg text-[#212523] font-mono focus:outline-none focus:border-[#5a6851] text-sm"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-3 py-1.5 bg-[#f5f4ef] hover:bg-[#edebe2] text-[#212523] rounded-lg text-xs font-mono font-medium border border-[#d5d0c3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#5a6851] hover:bg-[#4a5542] text-white rounded-lg text-xs font-mono font-semibold"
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
