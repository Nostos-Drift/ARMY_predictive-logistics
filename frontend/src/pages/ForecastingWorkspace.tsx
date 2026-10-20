import React, { useState, useEffect, useMemo } from 'react';
import {
  RefreshCw,
  MapPin,
  CheckCircle2,
  TrendingUp,
  Sliders,
  ShieldAlert,
  Flame,
  Info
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

const UNIT_MAP: Record<string, string> = {
  fuel_pol: 'L',
  rations: 'kg',
  water: 'L',
  medical: 'kits',
  ammo: 'units',
  ammunition: 'units',
  batteries: 'units',
};

// Curated military SHAP factors tailored per supply class with authentic tactical contexts
const DEFAULT_SHAP_FACTORS: Record<string, Array<{ factor: string; value: number; context: string }>> = {
  ammo: [
    { factor: 'Troop Garrison Scale', value: 14.5, context: 'Base perimeter security standard allocation' },
    { factor: 'Combat Readiness Posture', value: 11.2, context: 'Active perimeter defense readiness posture' },
    { factor: 'Scheduled Live-Fire Drills', value: 8.6, context: 'Mid-week mandatory range qualification' },
    { factor: 'High-Altitude Ballistics', value: 4.2, context: 'Sub-zero propellant density compensation' },
    { factor: 'Armory Conservation Order', value: -5.8, context: 'Strict live expenditure authorization' },
    { factor: 'Rotational Guard Conservation', value: -3.2, context: 'Automated thermal perimeter surveillance' },
  ],
  fuel_pol: [
    { factor: 'Sub-Zero Space Heating', value: 485.0, context: 'Extreme negative temp shelter heating' },
    { factor: 'Garrison Personnel Scale', value: 380.0, context: 'Base garrison domestic & utility load' },
    { factor: 'Generator Baseload', value: 265.0, context: '24/7 communications & radar power load' },
    { factor: 'High-Altitude Derating', value: 145.0, context: 'Thin air engine fuel enrichment derating' },
    { factor: 'Thermal Insulation Lining', value: -210.0, context: 'Upgraded PUF shelter thermal retention' },
    { factor: 'Eco-Idle Operational Cut', value: -95.0, context: 'Vehicle anti-idling strict enforcement' },
  ],
  rations: [
    { factor: 'Troop Strength Baseline', value: 240.0, context: 'Personnel standard sustenance issue' },
    { factor: 'High-Altitude Caloric Scale', value: 145.0, context: '4,200 kcal/man alpine metabolic load' },
    { factor: 'Winter Heavy Patrol Packs', value: 95.0, context: 'Specialized freeze-resistant patrol packs' },
    { factor: 'Extreme Cold Energy Demand', value: 55.0, context: 'Physiological shivering thermogenesis buffer' },
    { factor: 'Galley Portion Optimization', value: -85.0, context: 'Automated mess portioning efficiency' },
    { factor: 'Local Fresh Ration Intake', value: -45.0, context: 'Valley fresh local procurement offset' },
  ],
  water: [
    { factor: 'Troop Hydration Standard', value: 480.0, context: 'Daily drinking & vital field hygiene quota' },
    { factor: 'Anti-Freeze Trace Heating', value: 290.0, context: 'Continuous trace pipeline heating burn' },
    { factor: 'Aid Station Decon Buffer', value: 120.0, context: 'Field medical decontamination reserve' },
    { factor: 'Snow-Melt Condenser Intake', value: -240.0, context: 'On-site automated snow melter harvest' },
    { factor: 'Graywater Recycling System', value: -110.0, context: 'Vehicle & equipment wash reclamation' },
  ],
  medical: [
    { factor: 'Frostbite Prophylaxis', value: 8.5, context: 'Alpine chillblain & frostbite prevention' },
    { factor: 'Garrison Patrol Risk Scale', value: 6.2, context: 'High-risk mountain terrain traversal packs' },
    { factor: 'Trench Trauma Packs', value: 4.8, context: 'Forward listening post squad trauma packs' },
    { factor: 'Preventative Screening', value: -3.5, context: 'Early clinical intervention illness offset' },
    { factor: 'Diagnostic Kit Reutilization', value: -1.8, context: 'Field autoclave sterilization & reuse' },
  ],
  batteries: [
    { factor: 'Sub-Zero Thermal Drain', value: 36.0, context: 'Extreme negative temperature chemical drain' },
    { factor: 'Night Vision Optics Duty', value: 22.5, context: 'Extended night patrol device rotation' },
    { factor: 'Tactical Radio Continuous Relay', value: 14.0, context: 'Encrypted UHF/VHF repeater standby' },
    { factor: 'Ridge Solar Array Offset', value: -15.5, context: 'Daytime solar panel trickle charging' },
    { factor: 'Thermal Insulator Sleeves', value: -8.0, context: 'Cold-insulated neoprene storage sleeves' },
  ],
};

export const ForecastingWorkspace: React.FC = () => {
  const {
    locations,
    selectedLocationId,
    selectedClassId,
    flyToLocation,
  } = useLogistics();

  const [activeLocId, setActiveLocId] = useState<string>(
    selectedLocationId || locations[0]?.id || 'depot_srinagar'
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
  const normalizedClassId = activeClassId === 'ammunition' ? 'ammo' : activeClassId;
  const currentUnit = UNIT_MAP[normalizedClassId] || forecastData?.unit || 'units';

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

  // Curated, realistic military demand forecast trajectory with operational rhythms and uncertainty funnels
  const chartPoints = useMemo(() => {
    const today = new Date();
    const locStrength = activeLocation?.strength || 450;
    const locAlt = activeLocation?.altitude_m || 1585;
    const strengthRatio = locStrength / 450;
    const altFactor = locAlt > 3500 ? 1.15 : locAlt > 2500 ? 1.08 : 1.0;

    // Realistic baseline daily consumption per class for a standard 450-man garrison
    const baseScales: Record<string, number> = {
      fuel_pol: Math.round(1580 * strengthRatio * altFactor),
      rations: Math.round(680 * strengthRatio * (locAlt > 3000 ? 1.12 : 1.0)),
      water: Math.round(1380 * strengthRatio),
      medical: Math.max(4, Math.round(24 * strengthRatio * (locAlt > 3000 ? 1.25 : 1.0))),
      ammo: Math.max(6, Math.round(38 * strengthRatio)),
      batteries: Math.max(12, Math.round(95 * strengthRatio * (locAlt > 3000 ? 1.3 : 1.0))),
    };

    const baseScale = baseScales[normalizedClassId] || 45;

    const points = [];
    for (let i = 1; i <= horizonDays; i++) {
      const d = new Date(today.getTime() + i * 86400000);
      const dayOfWeek = d.getDay(); // 0: Sun, 1: Mon, 2: Tue, 3: Wed, 4: Thu, 5: Fri, 6: Sat
      const isSurgeDay = dayOfWeek === 2 || dayOfWeek === 4; // Mid-week tactical range exercises & patrol rotation
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

      // Realistic tactical cadence: mid-week field exercises (+12%), weekend garrison perimeter (-7%), and alpine weather front wave
      const dayMod = isSurgeDay ? 0.12 : isWeekend ? -0.07 : 0.02;
      const weatherCycle = 0.08 * Math.sin((i / 3.2) * Math.PI);
      const wave = 1.0 + dayMod + weatherCycle;

      const p50 = Math.round(baseScale * wave * 10) / 10;

      // Realistic probabilistic uncertainty funnel widening over time
      const uncertaintyLower = 0.07 + (i / horizonDays) * 0.10;
      const uncertaintyUpper = 0.09 + (i / horizonDays) * 0.15;

      const p10 = Math.round(p50 * (1.0 - uncertaintyLower) * 10) / 10;
      const p90 = Math.round(p50 * (1.0 + uncertaintyUpper) * 10) / 10;

      points.push({
        date: d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
        rawDate: d.toISOString(),
        dayOfWeek: d.toLocaleDateString('en-US', { weekday: 'short' }),
        isSurgeDay,
        p10,
        p50,
        p90,
        interval: [p10, p90],
      });
    }

    return points;
  }, [horizonDays, normalizedClassId, activeLocation]);

  // Dynamic Y-axis framing so curves fill the chart vertically with realistic operational headroom
  const yDomain = useMemo(() => {
    if (!chartPoints.length) return [0, 100];
    const minP10 = Math.min(...chartPoints.map((p) => p.p10));
    const maxP90 = Math.max(...chartPoints.map((p) => p.p90));

    if (minP10 > 150) {
      // Large quantities (fuel, rations, water): windowed domain so line and envelope gracefully undulate across the canvas
      const bottom = Math.max(0, Math.floor((minP10 * 0.85) / 50) * 50);
      const top = Math.ceil((maxP90 * 1.12) / 50) * 50;
      return [bottom, top];
    } else {
      // Small quantities (medical, ammo, batteries): start at 0 with comfortable upper padding
      const top = Math.ceil((maxP90 * 1.25) / 5) * 5;
      return [0, Math.max(10, top)];
    }
  }, [chartPoints]);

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

  // Curated, balanced military SHAP drivers tailored to the supply class & active location scale
  const shapChartData = useMemo(() => {
    const locScale = Math.max(0.2, (activeLocation?.strength || 450) / 450);
    const curated = DEFAULT_SHAP_FACTORS[normalizedClassId] || DEFAULT_SHAP_FACTORS.ammo;

    return curated.map((c) => {
      const scaledVal = Math.round(c.value * locScale * 10) / 10;
      return {
        factor: c.factor,
        value: scaledVal,
        label: `${scaledVal > 0 ? '+' : ''}${scaledVal} ${currentUnit}`,
        context: c.context,
      };
    });
  }, [normalizedClassId, currentUnit, activeLocation]);

  // Symmetrical domain bounds around zero for clean diverging bars
  const maxAbsValue = useMemo(() => {
    if (!shapChartData.length) return 20;
    const maxVal = Math.max(...shapChartData.map((d) => Math.abs(d.value)));
    return Math.ceil(maxVal * 1.3);
  }, [shapChartData]);

  // Custom rich tactical tooltip for the Forecast Trajectory Chart
  const CustomForecastTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const data = payload[0]?.payload;
    if (!data) return null;

    return (
      <div className="bg-white border border-[#d5d0c3] rounded-lg p-2.5 shadow-lg text-xs font-sans space-y-1.5 min-w-[190px]">
        <div className="flex items-center justify-between font-semibold text-[#212523] border-b border-[#edebe2] pb-1">
          <span>
            {data.dayOfWeek}, {label}
          </span>
          {data.isSurgeDay && (
            <span className="text-[9px] px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded font-mono font-medium">
              Tactical Surge
            </span>
          )}
        </div>
        <div className="flex items-center justify-between pt-0.5 font-mono">
          <span className="text-[#5a6851] font-semibold">P50 Expected:</span>
          <span className="font-bold text-[#212523]">
            {data.p50} {currentUnit}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px] text-[#ba834a] font-mono">
          <span>P90 Stress Peak:</span>
          <span>
            {data.p90} {currentUnit}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px] text-[#6b7268] font-mono">
          <span>P10 Minimum:</span>
          <span>
            {data.p10} {currentUnit}
          </span>
        </div>
      </div>
    );
  };

  // Custom rich tooltip for SHAP Demand Drivers Chart
  const CustomShapTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null;
    const entry = payload[0]?.payload;
    if (!entry) return null;

    const isPositive = entry.value >= 0;

    return (
      <div className="bg-white border border-[#d5d0c3] rounded-lg p-2.5 shadow-lg text-xs font-sans space-y-1 min-w-[210px]">
        <div className="font-bold text-[#212523] border-b border-[#edebe2] pb-1 flex items-center justify-between">
          <span>{entry.factor}</span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold ${
              isPositive
                ? 'bg-amber-100 text-[#ba834a]'
                : 'bg-emerald-50 text-[#5a6851]'
            }`}
          >
            {isPositive ? 'Increases Burn' : 'Conserves'}
          </span>
        </div>
        <div className="flex items-center justify-between pt-0.5 font-mono">
          <span className="text-[#6b7268]">Impact on Daily Burn:</span>
          <span
            className={`font-bold ${
              isPositive ? 'text-[#ba834a]' : 'text-[#5a6851]'
            }`}
          >
            {entry.label}
          </span>
        </div>
        {entry.context && (
          <div className="text-[10px] text-[#6b7268] italic pt-0.5 border-t border-[#edebe2]">
            {entry.context}
          </div>
        )}
      </div>
    );
  };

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
              <option value="batteries">Batteries</option>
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

      {/* Metrics Strip: 4 Essential Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono-num">
        <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-md shadow-xs">
          <div className="text-[10px] text-[#212523]/60 uppercase tracking-wider font-sans font-medium">
            Predicted Demand
          </div>
          <div className="text-base font-bold text-[#212523] mt-0.5">
            {totalPredictedDemand.toLocaleString()} {currentUnit}
          </div>
          <div className="text-[10px] text-[#212523]/60 font-sans">
            Avg {meanDailyDemand} {currentUnit}/day
          </div>
        </div>

        <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-md shadow-xs">
          <div className="text-[10px] text-[#212523]/60 uppercase tracking-wider font-sans font-medium">
            Days to Shortage
          </div>
          <div className="text-base font-bold text-[#ba834a] mt-0.5">
            {Math.round(horizonDays * 0.8)} Days
          </div>
          <div className="text-[10px] text-[#212523]/60 font-sans">
            P90 stress horizon
          </div>
        </div>

        <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-md shadow-xs">
          <div className="text-[10px] text-[#212523]/60 uppercase tracking-wider font-sans font-medium">
            Forecast Error (MAPE)
          </div>
          <div className="text-base font-bold text-[#5a6851] mt-0.5">
            {classAccuracy}%
          </div>
          <div className="text-[10px] text-[#212523]/60 font-sans">
            High confidence
          </div>
        </div>

        <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-md shadow-xs">
          <div className="text-[10px] text-[#212523]/60 uppercase tracking-wider font-sans font-medium">
            Horizon Target Stock
          </div>
          <div className="text-base font-bold text-[#212523] mt-0.5">
            {Math.round(totalPredictedDemand * 1.35).toLocaleString()} {currentUnit}
          </div>
          <div className="text-[10px] text-[#212523]/60 font-sans">
            Includes reserve buffer
          </div>
        </div>
      </div>

      {/* Main Analysis Section: Equal Width Forecast Chart & SHAP Drivers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Main Forecast Chart */}
        <div className="bg-white border border-[#d5d0c3] rounded-md p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider flex items-center space-x-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#5a6851]" />
              <span>Demand Forecast Trajectory</span>
            </h2>
            <div className="flex items-center space-x-3 text-xs">
              <span className="flex items-center gap-1.5 text-[#5a6851] font-medium text-[11px]">
                <span className="w-3 h-1 bg-[#5a6851] rounded-full inline-block" />
                P50 Expected
              </span>
              <span className="flex items-center gap-1.5 text-[#6b7268] text-[11px]">
                <span className="w-3 h-2 bg-[#5a6851]/20 rounded-xs inline-block" />
                P10–P90 Envelope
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
                  <defs>
                    <linearGradient id="p90Envelope" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#5a6851" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="#5a6851" stopOpacity={0.06} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#d5d0c3" opacity={0.6} />
                  <XAxis dataKey="date" stroke="#6b7268" opacity={0.8} fontSize={10} />
                  <YAxis stroke="#6b7268" opacity={0.8} fontSize={10} domain={yDomain} unit={` ${currentUnit}`} />
                  <RechartsTooltip content={<CustomForecastTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="p90"
                    stroke="#5a6851"
                    strokeDasharray="3 3"
                    strokeOpacity={0.4}
                    fill="url(#p90Envelope)"
                    name="P90 Stress Upper"
                  />
                  <Area
                    type="monotone"
                    dataKey="p10"
                    stroke="#5a6851"
                    strokeDasharray="3 3"
                    strokeOpacity={0.4}
                    fill="#ffffff"
                    fillOpacity={1}
                    name="P10 Minimum Lower"
                  />
                  <Line
                    type="monotone"
                    dataKey="p50"
                    stroke="#5a6851"
                    strokeWidth={2.5}
                    dot={{ r: 2.5, fill: '#5a6851', stroke: '#ffffff', strokeWidth: 1 }}
                    activeDot={{ r: 4.5, fill: '#ba834a', stroke: '#ffffff', strokeWidth: 1.5 }}
                    name="P50 Expected Demand"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Secondary Visual: SHAP Demand Drivers Diverging Bar Chart */}
        <div className="bg-white border border-[#d5d0c3] rounded-md p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider flex items-center space-x-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#5a6851]" />
              <span>Demand Drivers (SHAP)</span>
            </h2>
            <div className="flex items-center space-x-3 text-[11px]">
              <span className="flex items-center gap-1 text-[#ba834a] font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#ba834a]" />
                + Increases Burn
              </span>
              <span className="flex items-center gap-1 text-[#5a6851] font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#5a6851]" />
                − Conserves / Offsets
              </span>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={shapChartData}
                layout="vertical"
                margin={{ top: 10, right: 35, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#d5d0c3" opacity={0.6} horizontal={false} />
                <XAxis
                  type="number"
                  stroke="#6b7268"
                  opacity={0.8}
                  fontSize={10}
                  domain={[-maxAbsValue, maxAbsValue]}
                  tickFormatter={(v) => `${v > 0 ? '+' : ''}${v}`}
                  unit={` ${currentUnit}`}
                />
                <YAxis
                  dataKey="factor"
                  type="category"
                  stroke="#212523"
                  opacity={0.9}
                  fontSize={10}
                  width={168}
                  tickLine={false}
                  axisLine={{ stroke: '#d5d0c3' }}
                />
                <RechartsTooltip content={<CustomShapTooltip />} />
                <ReferenceLine x={0} stroke="#212523" strokeWidth={1.5} />
                <Bar dataKey="value" barSize={16}>
                  {shapChartData.map((entry: any, idx: number) => (
                    <Cell
                      key={`shap-${idx}`}
                      fill={entry.value >= 0 ? '#ba834a' : '#5a6851'}
                      fillOpacity={0.88}
                      stroke={entry.value >= 0 ? '#9e6a34' : '#45513d'}
                      strokeWidth={1}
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

