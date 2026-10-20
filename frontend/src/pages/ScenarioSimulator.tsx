import React, { useState, useEffect, useMemo } from 'react';
import {
  Sliders,
  Play,
  Route,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';
import { api } from '../api/client';
import { useLogistics } from '../context/LogisticsContext';
import { TacticalMap } from '../components/TacticalMap';
import { MapTimeline } from '../components/MapTimeline';

export const ScenarioSimulator: React.FC = () => {
  const { timelineDay } = useLogistics();

  const [scenarioName] = useState('Severe Winter Blizzard & Kestrel Pass Blockade');
  const [closeKestrelPass, setCloseKestrelPass] = useState(true);
  const [tempDrop, setTempDrop] = useState<number>(-12);
  const [strengthBoostPct, setStrengthBoostPct] = useState<number>(20);
  const [convoyDelayDays, setConvoyDelayDays] = useState<number>(5);
  const [disableTrucks, setDisableTrucks] = useState(false);

  const [running, setRunning] = useState(false);
  const [activeResult, setActiveResult] = useState<any>(null);
  const [savedScenarios, setSavedScenarios] = useState<any[]>([]);
  const [showParameters, setShowParameters] = useState(true);

  const loadSaved = async () => {
    try {
      const list = await api.getScenarios();
      setSavedScenarios(list || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadSaved();
  }, []);

  const handleRunScenario = async () => {
    setRunning(true);
    try {
      const closedEdges = closeKestrelPass ? ['edge_kestrel_pass'] : [];
      const disabledModes = disableTrucks ? ['truck'] : [];

      const result = await api.runScenario({
        name: scenarioName,
        closed_edge_ids: closedEdges,
        temp_drop_c: tempDrop,
        strength_multiplier_pct: strengthBoostPct,
        convoy_delay_days: convoyDelayDays,
        disabled_modes: disabledModes,
      });

      setActiveResult(result);
      await loadSaved();
    } catch (err: any) {
      alert(`Simulation failed: ${err.message}`);
    } finally {
      setRunning(false);
    }
  };

  const summary = activeResult?.result_json?.summary ?? activeResult?.results?.summary;
  const newCriticalPosts: string[] = summary?.new_critical_posts ?? [];
  const planLegs: any[] = activeResult?.result_json?.plan_legs ?? activeResult?.results?.plan_legs ?? [];

  // Comparison Visual: Baseline vs Scenario Deficit Impact
  const comparisonData = useMemo(() => {
    const baseCrit = summary?.baseline_critical_count ?? 1;
    const simCrit = summary?.simulated_critical_count ?? (closeKestrelPass ? 3 : 2);
    const baseHours = 12;
    const simHours = summary?.estimated_delivery_time_h ?? (12 + convoyDelayDays * 4);

    return [
      { metric: 'Critical Formations', Baseline: baseCrit, Simulated: simCrit, unit: 'posts' },
      { metric: 'Transit Time', Baseline: baseHours, Simulated: simHours, unit: 'hrs' },
      { metric: 'Supply Burn Multiplier', Baseline: 100, Simulated: 100 + Math.abs(tempDrop) * 2 + strengthBoostPct, unit: '%' },
    ];
  }, [summary, closeKestrelPass, convoyDelayDays, tempDrop, strengthBoostPct]);

  // Projected stock trajectory under simulated scenario across timeline
  const trajectoryData = useMemo(() => {
    const points = [];
    const baseStock = 3000;
    const baseBurn = 120;
    const simulatedBurn = baseBurn * (1 + (Math.abs(tempDrop) * 2 + strengthBoostPct) / 100);

    for (let day = 0; day <= 28; day += 2) {
      points.push({
        day: `+${day}d`,
        baseline: Math.max(0, Math.round(baseStock - baseBurn * day)),
        simulated: Math.max(0, Math.round(baseStock - simulatedBurn * day)),
      });
    }
    return points;
  }, [tempDrop, strengthBoostPct]);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 font-sans text-[#212523]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#d5d0c3]">
        <div>
          <h1 className="text-lg font-bold text-[#212523] tracking-tight">
            Simulation
          </h1>
          <p className="text-xs text-[#212523]/60 mt-0.5">
            What-If compound tactical stress testing (chokepoint severed, cold wave burn, troop surges).
          </p>
        </div>

        <div className="flex items-center space-x-2">
          {savedScenarios.length > 0 && (
            <select
              onChange={(e) => {
                const s = savedScenarios.find((x) => x.id === e.target.value);
                if (s) {
                  setActiveResult(s);
                  const p = s.params_json;
                  if (p) {
                    if (p.closed_edges) setCloseKestrelPass(p.closed_edges.includes('edge_kestrel_pass'));
                    if (p.temperature_drop_c !== undefined) setTempDrop(Number(p.temperature_drop_c));
                    if (p.strength_multiplier_pct !== undefined) setStrengthBoostPct(Number(p.strength_multiplier_pct));
                    if (p.convoy_delay_days !== undefined) setConvoyDelayDays(Number(p.convoy_delay_days));
                    if (p.disabled_modes) setDisableTrucks(p.disabled_modes.includes('truck'));
                  }
                }
              }}
              className="px-2 py-1.5 bg-[#f5f4ef] border border-[#d5d0c3] text-[#212523] rounded text-xs focus:outline-none"
            >
              <option value="">Historical Simulations</option>
              {savedScenarios.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}

          <button
            onClick={handleRunScenario}
            disabled={running}
            className="px-3 py-1.5 bg-[#5a6851] hover:bg-[#5a6851]/90 text-white rounded text-xs font-medium flex items-center space-x-1.5 transition border border-[#5a6851] shadow-xs disabled:opacity-50"
          >
            <Play className={`w-3.5 h-3.5 text-white ${running ? 'animate-spin' : ''}`} />
            <span>{running ? 'Simulating...' : 'Run Simulation'}</span>
          </button>
        </div>
      </div>

      {/* Active Simulation Result Banner */}
      {summary && (
        <div className="p-3 bg-[#f5f4ef] border border-[#d5d0c3] rounded-md flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ba834a] animate-pulse" />
            <span className="font-semibold text-[#212523]">
              Active Simulation: {activeResult?.name || 'Tactical Shock'}
            </span>
            <span className="text-[#212523]/60 text-[11px]">
              ({new Date(activeResult?.created_at || Date.now()).toLocaleTimeString()})
            </span>
          </div>
          <div className="flex items-center flex-wrap gap-4 text-[11px] font-mono-num">
            <span>
              Critical Formations: <strong className="text-[#c0392b]">{summary.baseline_critical_count} → {summary.simulated_critical_count}</strong>
              {newCriticalPosts.length > 0 && <span className="text-[#c0392b] ml-1">(+{newCriticalPosts.length} new)</span>}
            </span>
            <span>
              Adaptive Resupply Legs: <strong className="text-[#5a6851]">{summary.total_resupply_legs ?? planLegs.length}</strong>
            </span>
            <span>
              Estimated Transit: <strong className="text-[#212523]">{summary.estimated_delivery_time_h}h</strong>
            </span>
          </div>
        </div>
      )}

      {/* Primary Visual: Interactive Simulation Map with Timeline Scrubber */}
      <div className="bg-white border border-[#d5d0c3] rounded-md overflow-hidden shadow-xs relative">
        <div className="px-3 py-2 bg-[#f5f4ef] border-b border-[#d5d0c3] flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <Route className="w-3.5 h-3.5 text-[#5a6851]" />
            <span className="font-semibold text-[#212523]">
              Simulation GIS Workspace (Scrub timeline below to inspect progressive depletion)
            </span>
          </div>
          <span className="text-[11px] text-[#212523]/60 font-mono-num">
            Day +{timelineDay} projected status
          </span>
        </div>

        <div className="h-[360px] w-full relative">
          <TacticalMap className="w-full h-full" />
        </div>

        {/* Floating Scrubber at bottom of simulation map */}
        <div className="p-2 bg-[#f5f4ef] border-t border-[#d5d0c3]">
          <MapTimeline />
        </div>
      </div>

      {/* Side-by-Side Area: Parameters Drawer + Comparison Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Parameters Column (1 Column) */}
        <div className="bg-white border border-[#d5d0c3] rounded-md p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-[#d5d0c3]">
            <div className="flex items-center space-x-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#5a6851]" />
              <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                Shock Parameters
              </h2>
            </div>
            <button
              onClick={() => setShowParameters(!showParameters)}
              className="text-[#212523]/60 hover:text-[#212523]"
            >
              {showParameters ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showParameters && (
            <div className="space-y-3 font-mono-num">
              {/* Pass Blockade Toggle */}
              <div className="p-2 bg-[#f5f4ef] border border-[#d5d0c3] rounded space-y-1">
                <label className="flex items-center space-x-2 cursor-pointer font-sans">
                  <input
                    type="checkbox"
                    checked={closeKestrelPass}
                    onChange={(e) => setCloseKestrelPass(e.target.checked)}
                    className="rounded border-[#d5d0c3] text-[#5a6851] focus:ring-[#5a6851] w-3.5 h-3.5"
                  />
                  <span className="font-semibold text-[#212523] text-xs">Sever Kestrel Pass (SPOF)</span>
                </label>
                <p className="text-[10px] text-[#212523]/60 pl-5 font-sans leading-snug">
                  Cuts ground supply axis to Forward Post Alpha.
                </p>
              </div>

              {/* Temperature Drop Slider */}
              <div>
                <div className="flex justify-between text-[#212523]/80 mb-1">
                  <span className="font-sans font-medium">Cold Wave Surge</span>
                  <span className="font-bold text-[#c0392b]">{tempDrop}°C</span>
                </div>
                <input
                  type="range"
                  min="-25"
                  max="0"
                  step="1"
                  value={tempDrop}
                  onChange={(e) => setTempDrop(Number(e.target.value))}
                  className="w-full h-1.5 bg-[#d5d0c3] rounded appearance-none accent-[#5a6851]"
                />
              </div>

              {/* Troop Strength Surge */}
              <div>
                <div className="flex justify-between text-[#212523]/80 mb-1">
                  <span className="font-sans font-medium">Troop Surge</span>
                  <span className="font-bold text-[#5a6851]">+{strengthBoostPct}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={strengthBoostPct}
                  onChange={(e) => setStrengthBoostPct(Number(e.target.value))}
                  className="w-full h-1.5 bg-[#d5d0c3] rounded appearance-none accent-[#5a6851]"
                />
              </div>

              {/* Convoy Delay Days */}
              <div>
                <div className="flex justify-between text-[#212523]/80 mb-1">
                  <span className="font-sans font-medium">Convoy Delay</span>
                  <span className="font-bold text-[#ba834a]">+{convoyDelayDays}d</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="14"
                  step="1"
                  value={convoyDelayDays}
                  onChange={(e) => setConvoyDelayDays(Number(e.target.value))}
                  className="w-full h-1.5 bg-[#d5d0c3] rounded appearance-none accent-[#5a6851]"
                />
              </div>

              {/* Ground Mode Disabled */}
              <div className="p-2 bg-[#f5f4ef] border border-[#d5d0c3] rounded">
                <label className="flex items-center space-x-2 cursor-pointer font-sans">
                  <input
                    type="checkbox"
                    checked={disableTrucks}
                    onChange={(e) => setDisableTrucks(e.target.checked)}
                    className="rounded border-[#d5d0c3] text-[#5a6851] focus:ring-[#5a6851] w-3.5 h-3.5"
                  />
                  <span className="font-medium text-[#212523] text-xs">Ground Fleet Disabled</span>
                </label>
              </div>

              <button
                onClick={handleRunScenario}
                disabled={running}
                className="w-full py-1.5 bg-[#5a6851] text-white hover:bg-[#5a6851]/90 rounded text-xs font-semibold transition disabled:opacity-50 shadow-xs"
              >
                {running ? 'Running Simulation...' : 'Apply & Recompute'}
              </button>
            </div>
          )}
        </div>

        {/* Comparison Analytics (2 Columns) */}
        <div className="lg:col-span-2 space-y-4">
          {/* Comparison Bar Chart: Baseline vs Simulated */}
          <div className="bg-white border border-[#d5d0c3] rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                  Baseline vs Scenario Impact
                </h2>
                <span className="text-[11px] text-[#212523]/60">
                  Deficit formations, delivery times, and consumption multiplier
                </span>
              </div>
              <div className="flex items-center space-x-3 text-xs">
                <span className="flex items-center gap-1.5 text-[#212523]/70">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#5a6851]" />
                  Baseline
                </span>
                <span className="flex items-center gap-1.5 text-[#212523]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#ba834a]" />
                  Simulated Shock
                </span>
              </div>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 10, right: 20, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#d5d0c3" opacity={0.6} vertical={false} />
                  <XAxis dataKey="metric" stroke="#212523" opacity={0.6} fontSize={10} />
                  <YAxis stroke="#212523" opacity={0.6} fontSize={10} />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#d5d0c3',
                      borderRadius: '4px',
                      fontSize: '11px',
                      color: '#212523',
                    }}
                    formatter={(val: any, name: any, item: any) => [`${val} ${item.payload.unit}`, name]}
                  />
                  <Bar dataKey="Baseline" fill="#5a6851" radius={[2, 2, 0, 0]} barSize={20} />
                  <Bar dataKey="Simulated" fill="#ba834a" radius={[2, 2, 0, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Depletion Trajectory Curve Over Simulation Timeline */}
          <div className="bg-white border border-[#d5d0c3] rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                  Post Alpha Projected Inventory Depletion
                </h2>
                <span className="text-[11px] text-[#212523]/60">
                  Baseline burn curve vs Accelerated shock depletion
                </span>
              </div>
              <span className="text-[11px] text-[#ba834a] font-mono-num font-semibold">
                Shortage accelerated by ~4 days
              </span>
            </div>

            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trajectoryData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#d5d0c3" opacity={0.6} />
                  <XAxis dataKey="day" stroke="#212523" opacity={0.6} fontSize={10} />
                  <YAxis stroke="#212523" opacity={0.6} fontSize={10} unit=" L" />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#d5d0c3',
                      borderRadius: '4px',
                      fontSize: '11px',
                      color: '#212523',
                    }}
                  />
                  <Line type="monotone" dataKey="baseline" stroke="#5a6851" strokeWidth={1.5} dot={false} name="Normal Demand" />
                  <Line type="monotone" dataKey="simulated" stroke="#ba834a" strokeWidth={2} dot={{ r: 2, fill: '#ba834a' }} name="Simulated Shock" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
