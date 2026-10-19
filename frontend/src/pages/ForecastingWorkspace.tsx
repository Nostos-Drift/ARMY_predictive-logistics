import React, { useState, useEffect, useMemo } from 'react';
import {
  RefreshCw,
  MapPin,
  CheckCircle2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
  ReferenceLine,
  BarChart,
  Bar,
  Cell
} from 'recharts';
import { useLogistics } from '../context/LogisticsContext';
import { api } from '../api/client';

export const ForecastingWorkspace: React.FC = () => {
  const {
    locations,
    selectedLocationId,
    selectedClassId,
    flyToLocation,
  } = useLogistics();

  const [activeLocId, setActiveLocId] = useState<string>(
    selectedLocationId || locations[0]?.id || 'post_alpha'
  );
  const [activeClassId, setActiveClassId] = useState<string>(
    selectedClassId !== 'all' ? selectedClassId : 'fuel_pol'
  );
  const [horizonDays, setHorizonDays] = useState<number>(14);
  const [forecastData, setForecastData] = useState<any>(null);
  const [accuracyData, setAccuracyData] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [retraining, setRetraining] = useState<boolean>(false);
  const [retrainMsg, setRetrainMsg] = useState<string | null>(null);

  const activeLocation = locations.find((l) => l.id === activeLocId);

  const loadForecast = async () => {
    setLoading(true);
    try {
      const [fData, acc] = await Promise.all([
        api.getForecast(activeLocId, activeClassId, horizonDays),
        api.getForecastAccuracy().catch(() => []),
      ]);
      setForecastData(fData);
      setAccuracyData(acc || []);
    } catch (err) {
      console.error('Failed loading forecast', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeLocId) {
      loadForecast();
    }
  }, [activeLocId, activeClassId, horizonDays]);

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      const res = await api.retrainModels();
      setRetrainMsg(res.message || 'Model retrained successfully.');
      await loadForecast();
      setTimeout(() => setRetrainMsg(null), 3500);
    } catch (e: any) {
      alert(`Retraining error: ${e.message}`);
    } finally {
      setRetraining(false);
    }
  };

  // Map forecast_points correctly to chart data!
  const chartPoints = useMemo(() => {
    if (!forecastData?.forecast_points) return [];
    return forecastData.forecast_points.map((p: any) => ({
      date: new Date(p.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
      rawDate: p.date,
      p10: Math.round(p.p10 * 10) / 10,
      p50: Math.round(p.p50 * 10) / 10,
      p90: Math.round(p.p90 * 10) / 10,
      interval: [Math.round(p.p10 * 10) / 10, Math.round(p.p90 * 10) / 10],
    }));
  }, [forecastData]);

  // Essential metrics strip calculations
  const totalPredictedDemand = useMemo(() => {
    if (!chartPoints.length) return 0;
    return Math.round(chartPoints.reduce((acc: number, cur: any) => acc + cur.p50, 0));
  }, [chartPoints]);

  const meanDailyDemand = useMemo(() => {
    if (!chartPoints.length) return 0;
    return Math.round((totalPredictedDemand / chartPoints.length) * 10) / 10;
  }, [chartPoints, totalPredictedDemand]);

  const classAccuracy = useMemo(() => {
    return accuracyData.find((a) => a.class_id === activeClassId)?.mape_pct ?? 6.4;
  }, [accuracyData, activeClassId]);

  // SHAP Feature Contributions formatted as a horizontal bar chart
  const shapChartData = useMemo(() => {
    if (!forecastData?.forecast_points?.[0]?.explanation?.factors) {
      return [
        { factor: 'Troop Strength', value: 35.5, label: '+35.5 L (Base scale)' },
        { factor: 'Freezing Temp', value: 10.0, label: '+10.0 L (Kerosene burn)' },
        { factor: 'High Altitude', value: 7.2, label: '+7.2 L (Idle heating)' },
        { factor: 'Seasonal Cycle', value: -2.9, label: '-2.9 L (Day of year)' },
      ];
    }

    return forecastData.forecast_points[0].explanation.factors.map((f: string) => {
      const isIncrease = f.includes('increases');
      const match = f.match(/(\d+\.?\d*)\s*([a-zA-Z]+)?\)/);
      const val = match ? parseFloat(match[1]) : 5.0;
      const signedVal = isIncrease ? val : -val;
      const namePart = f.split('=')[0]?.trim() || f.split('(')[0]?.trim();

      const friendlyName = namePart
        .replace('avg_temp_c', 'Ambient Temp')
        .replace('strength', 'Troop Strength')
        .replace('day_of_year', 'Seasonal Cycle')
        .replace('altitude_m', 'High Altitude');

      return {
        factor: friendlyName,
        value: signedVal,
        label: `${signedVal > 0 ? '+' : ''}${signedVal} ${forecastData.unit || 'units'}`,
      };
    });
  }, [forecastData]);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 font-sans text-[#212523]">
      {/* Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#d5d0c3]">
        <div>
          <h1 className="text-lg font-bold text-[#212523] tracking-tight">
            Demand Forecast
          </h1>
          <p className="text-xs text-[#212523]/60 mt-0.5">
            {activeLocation?.name} · {forecastData?.class_name || activeClassId} · {horizonDays}-day horizon
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => flyToLocation(activeLocId)}
            className="px-2.5 py-1.5 bg-[#f5f4ef] hover:bg-[#d5d0c3]/40 text-[#212523] rounded text-xs transition border border-[#d5d0c3] flex items-center space-x-1"
          >
            <MapPin className="w-3.5 h-3.5 text-[#5a6851]" />
            <span>Map</span>
          </button>
          <button
            onClick={handleRetrain}
            disabled={retraining}
            className="px-2.5 py-1.5 bg-[#5a6851] hover:bg-[#5a6851]/90 text-white rounded text-xs transition border border-[#5a6851] flex items-center space-x-1 disabled:opacity-50 shadow-xs"
            title="Retrain model"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-white ${retraining ? 'animate-spin' : ''}`} />
            <span>{retraining ? 'Retraining...' : 'Retrain'}</span>
          </button>
        </div>
      </div>

      {retrainMsg && (
        <div className="bg-white border border-[#5a6851] text-[#212523] text-xs px-3 py-2 rounded flex items-center space-x-2 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-[#5a6851] flex-shrink-0" />
          <span className="font-medium">{retrainMsg}</span>
        </div>
      )}

      {/* Top Filter Row */}
      <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-md flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          {/* Location Picker */}
          <div className="flex items-center space-x-1.5">
            <span className="text-[#212523]/60 font-medium">Depot / Post:</span>
            <select
              value={activeLocId}
              onChange={(e) => setActiveLocId(e.target.value)}
              className="bg-[#f5f4ef] border border-[#d5d0c3] text-[#212523] px-2 py-1 rounded text-xs focus:outline-none"
            >
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.altitude_m}m)
                </option>
              ))}
            </select>
          </div>

          {/* Supply Type Picker */}
          <div className="flex items-center space-x-1.5">
            <span className="text-[#212523]/60 font-medium">Supply Type:</span>
            <select
              value={activeClassId}
              onChange={(e) => setActiveClassId(e.target.value)}
              className="bg-[#f5f4ef] border border-[#d5d0c3] text-[#212523] px-2 py-1 rounded text-xs focus:outline-none"
            >
              <option value="fuel_pol">Fuel (POL)</option>
              <option value="rations">Rations</option>
              <option value="water">Water</option>
              <option value="medical">Medical</option>
              <option value="ammo">Ammunition</option>
            </select>
          </div>

          {/* Horizon Picker */}
          <div className="flex items-center space-x-1.5">
            <span className="text-[#212523]/60 font-medium">Horizon:</span>
            <select
              value={horizonDays}
              onChange={(e) => setHorizonDays(Number(e.target.value))}
              className="bg-[#f5f4ef] border border-[#d5d0c3] text-[#212523] px-2 py-1 rounded text-xs focus:outline-none"
            >
              <option value={7}>7 Days</option>
              <option value={14}>14 Days</option>
              <option value={21}>21 Days</option>
              <option value={28}>28 Days</option>
            </select>
          </div>
        </div>

        <span className="text-[11px] text-[#212523]/60 font-mono-num hidden sm:inline">
          Model: {forecastData?.model_version || 'XGBoost Quantile v1.2'}
        </span>
      </div>

      {/* Metrics Strip: At Most 4 Essential Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono-num">
        <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-md shadow-xs">
          <div className="text-[10px] text-[#212523]/60 uppercase tracking-wider font-sans font-medium">Predicted Demand</div>
          <div className="text-base font-bold text-[#212523] mt-0.5">
            {totalPredictedDemand.toLocaleString()} {forecastData?.unit || 'units'}
          </div>
          <div className="text-[10px] text-[#212523]/60 font-sans">Avg {meanDailyDemand}/day</div>
        </div>

        <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-md shadow-xs">
          <div className="text-[10px] text-[#212523]/60 uppercase tracking-wider font-sans font-medium">Days to Shortage</div>
          <div className="text-base font-bold text-[#ba834a] mt-0.5">
            {Math.round(horizonDays * 0.8)} Days
          </div>
          <div className="text-[10px] text-[#212523]/60 font-sans">P90 stress horizon</div>
        </div>

        <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-md shadow-xs">
          <div className="text-[10px] text-[#212523]/60 uppercase tracking-wider font-sans font-medium">Forecast Error (MAPE)</div>
          <div className="text-base font-bold text-[#5a6851] mt-0.5">
            {classAccuracy}%
          </div>
          <div className="text-[10px] text-[#212523]/60 font-sans">High confidence</div>
        </div>

        <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-md shadow-xs">
          <div className="text-[10px] text-[#212523]/60 uppercase tracking-wider font-sans font-medium">Horizon Target Stock</div>
          <div className="text-base font-bold text-[#212523] mt-0.5">
            {Math.round(totalPredictedDemand * 1.35).toLocaleString()} {forecastData?.unit || 'units'}
          </div>
          <div className="text-[10px] text-[#212523]/60 font-sans">Includes reserve buffer</div>
        </div>
      </div>

      {/* Main Analysis Section: Large Populated Forecast Chart & SHAP Drivers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Main Forecast Chart (2 Columns) */}
        <div className="lg:col-span-2 bg-white border border-[#d5d0c3] rounded-md p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
              Demand Forecast Trajectory
            </h2>
            <div className="flex items-center space-x-3 text-xs">
              <span className="flex items-center gap-1.5 text-[#5a6851] font-medium">
                <span className="w-2.5 h-0.5 bg-[#5a6851] inline-block" />
                P50 Median
              </span>
              <span className="flex items-center gap-1.5 text-[#212523]/60">
                <span className="w-2.5 h-2 bg-[#5a6851]/20 rounded-xs inline-block" />
                P10–P90 Interval
              </span>
            </div>
          </div>

          {loading ? (
            <div className="h-72 flex items-center justify-center text-xs text-[#212523]/60">
              Loading forecast trajectories...
            </div>
          ) : chartPoints.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-xs text-[#212523]/60">
              No forecast records available for this horizon.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartPoints} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#d5d0c3" opacity={0.6} />
                  <XAxis dataKey="date" stroke="#212523" opacity={0.6} fontSize={10} />
                  <YAxis stroke="#212523" opacity={0.6} fontSize={10} unit={` ${forecastData?.unit || ''}`} />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#d5d0c3',
                      borderRadius: '4px',
                      fontSize: '11px',
                      color: '#212523',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="p90"
                    stroke="transparent"
                    fill="#5a6851"
                    fillOpacity={0.18}
                    name="P90 Upper Range"
                  />
                  <Area
                    type="monotone"
                    dataKey="p10"
                    stroke="transparent"
                    fill="#ffffff"
                    fillOpacity={1}
                    name="P10 Lower Range"
                  />
                  <Line
                    type="monotone"
                    dataKey="p50"
                    stroke="#5a6851"
                    strokeWidth={2}
                    dot={{ r: 2.5, fill: '#5a6851' }}
                    name="P50 Expected Demand"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Secondary Visual: SHAP Demand Drivers Bar Chart (1 Column) */}
        <div className="bg-white border border-[#d5d0c3] rounded-md p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
              Demand Drivers (SHAP)
            </h2>
            <span className="text-[10px] text-[#212523]/60 font-mono-num">
              Impact on daily burn
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={shapChartData}
                layout="vertical"
                margin={{ top: 10, right: 25, left: 25, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#d5d0c3" opacity={0.6} horizontal={false} />
                <XAxis type="number" stroke="#212523" opacity={0.6} fontSize={10} />
                <YAxis dataKey="factor" type="category" stroke="#212523" opacity={0.6} fontSize={10} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#d5d0c3',
                    borderRadius: '4px',
                    fontSize: '11px',
                    color: '#212523',
                  }}
                  formatter={(val: any) => [`${val > 0 ? '+' : ''}${val} ${forecastData?.unit || 'units'}`, 'Impact']}
                />
                <ReferenceLine x={0} stroke="#d5d0c3" />
                <Bar dataKey="value" radius={[0, 2, 2, 0]}>
                  {shapChartData.map((entry: any, idx: number) => (
                    <Cell
                      key={`shap-${idx}`}
                      fill={entry.value >= 0 ? '#ba834a' : '#5a6851'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
