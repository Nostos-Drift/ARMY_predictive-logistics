import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Play,
  RotateCcw,
  ShieldAlert,
  Clock,
  TrendingUp,
  Snowflake,
  Users,
  Truck,
  ArrowRight,
  AlertTriangle,
  History,
  CheckCircle2
} from 'lucide-react';
import { api } from '../api/client';

export const ScenarioSimulator: React.FC = () => {
  const [scenarioName, setScenarioName] = useState('Severe Winter Blizzard & Kestrel Pass Blockade');
  const [closeKestrelPass, setCloseKestrelPass] = useState(true);
  const [tempDrop, setTempDrop] = useState<number>(-12);
  const [strengthBoostPct, setStrengthBoostPct] = useState<number>(20);
  const [convoyDelayDays, setConvoyDelayDays] = useState<number>(5);
  const [disableTrucks, setDisableTrucks] = useState(false);

  const [running, setRunning] = useState(false);
  const [activeResult, setActiveResult] = useState<any>(null);
  const [savedScenarios, setSavedScenarios] = useState<any[]>([]);

  const loadSaved = async () => {
    try {
      const list = await api.getScenarios();
      setSavedScenarios(list);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-slate-100 font-mono flex items-center gap-2">
          <span>WHAT-IF SCENARIO SIMULATION ENGINE</span>
          <span className="px-2 py-0.5 rounded text-xs bg-purple-500/20 text-purple-400 font-mono">Dynamic Stress Testing</span>
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Simulate compound tactical shocks: mountain pass blockages, sub-zero cold waves, operational surges, and mode failures.
        </p>
      </div>

      {/* Grid: Controls (Left) + Before/After Comparison (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Controls Column */}
        <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center space-x-2 pb-2 border-b border-command-border">
            <Sliders className="w-4 h-4 text-purple-400" />
            <h3 className="font-semibold text-sm text-slate-100">Disruption Parameters</h3>
          </div>

          <div className="space-y-4 text-xs">
            {/* Scenario Name */}
            <div>
              <label className="text-slate-300 font-medium">Scenario Title</label>
              <input
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                className="mt-1 w-full px-3 py-2 bg-slate-900 border border-command-border rounded-lg text-slate-100 font-mono text-xs focus:outline-none focus:border-purple-500"
              />
            </div>

            {/* Road Pass Closure Toggle */}
            <div className="p-3 bg-slate-900/60 border border-command-border rounded-lg space-y-2">
              <label className="flex items-center space-x-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={closeKestrelPass}
                  onChange={(e) => setCloseKestrelPass(e.target.checked)}
                  className="rounded border-slate-700 text-purple-600 focus:ring-purple-500 w-4 h-4 bg-slate-800"
                />
                <span className="font-semibold text-slate-200">Sever Kestrel Pass (SPOF Pass)</span>
              </label>
              <p className="text-[11px] text-slate-400 pl-6.5 leading-relaxed">
                Simulates 10-day blizzard isolation for Forward Post Alpha. Tests multimodal failover to utility helos.
              </p>
            </div>

            {/* Temperature Drop */}
            <div>
              <div className="flex justify-between text-slate-300 font-medium">
                <span>Ambient Cold Snap</span>
                <span className="font-mono text-purple-400 font-bold">{tempDrop}°C Drop</span>
              </div>
              <input
                type="range"
                min="-25"
                max="0"
                step="1"
                value={tempDrop}
                onChange={(e) => setTempDrop(Number(e.target.value))}
                className="mt-1.5 w-full accent-purple-500"
              />
              <span className="text-[10px] text-slate-500">Accelerates kerosene heating burn rate via XGBoost.</span>
            </div>

            {/* Strength Surge */}
            <div>
              <div className="flex justify-between text-slate-300 font-medium">
                <span>Troop Strength Surge</span>
                <span className="font-mono text-sky-400 font-bold">+{strengthBoostPct}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={strengthBoostPct}
                onChange={(e) => setStrengthBoostPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-sky-500"
              />
              <span className="text-[10px] text-slate-500">Reinforcements deployed to forward defensive positions.</span>
            </div>

            {/* Convoy Delay */}
            <div>
              <div className="flex justify-between text-slate-300 font-medium">
                <span>Convoy Delay (Avalanche / Landslide)</span>
                <span className="font-mono text-amber-400 font-bold">+{convoyDelayDays} Days</span>
              </div>
              <input
                type="range"
                min="0"
                max="14"
                step="1"
                value={convoyDelayDays}
                onChange={(e) => setConvoyDelayDays(Number(e.target.value))}
                className="mt-1.5 w-full accent-amber-500"
              />
            </div>

            {/* Mode Restriction */}
            <div className="p-3 bg-slate-900/60 border border-command-border rounded-lg">
              <label className="flex items-center space-x-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={disableTrucks}
                  onChange={(e) => setDisableTrucks(e.target.checked)}
                  className="rounded border-slate-700 text-purple-600 focus:ring-purple-500 w-4 h-4 bg-slate-800"
                />
                <span className="font-semibold text-slate-200">Ground Convoys Grounded</span>
              </label>
              <p className="text-[11px] text-slate-400 pl-6.5 mt-1">
                Forces logistics pipeline to rely exclusively on Air drops (Helo) and High Altitude Porters.
              </p>
            </div>
          </div>

          <button
            onClick={handleRunScenario}
            disabled={running}
            className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center justify-center space-x-2 transition shadow-lg"
          >
            {running ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>Run Tactical Simulation</span>
          </button>
        </div>

        {/* Results & Side-by-Side View Column */}
        <div className="lg:col-span-2 space-y-4">
          {activeResult ? (
            <div className="space-y-4">
              {/* Before vs After Summary Banner */}
              <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-command-border">
                  <div>
                    <h3 className="font-bold text-sm text-slate-100 font-mono">
                      SIMULATION OUTCOME: {activeResult.name}
                    </h3>
                    <span className="text-xs text-slate-400">
                      Simulated at {new Date(activeResult.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-purple-500/20 text-purple-300 font-mono text-xs font-bold">
                    COMPLETED
                  </span>
                </div>

                {/* Comparative Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Metric 1: Critical Posts */}
                  <div className="p-3.5 bg-slate-900/60 border border-command-border rounded-xl space-y-1">
                    <span className="text-[11px] font-mono uppercase text-slate-400">Critical Posts Delta</span>
                    <div className="flex items-center space-x-2">
                      <span className="text-lg font-bold font-mono text-slate-300">
                        {activeResult.results.summary.baseline_critical_count}
                      </span>
                      <ArrowRight className="w-4 h-4 text-purple-400" />
                      <span className="text-2xl font-bold font-mono text-red-400">
                        {activeResult.results.summary.simulated_critical_count}
                      </span>
                    </div>
                    <div className="text-[10px] text-red-400 font-mono">
                      +{activeResult.results.summary.simulated_critical_count - activeResult.results.summary.baseline_critical_count} posts breached reserve
                    </div>
                  </div>

                  {/* Metric 2: Transit Delivery Hours */}
                  <div className="p-3.5 bg-slate-900/60 border border-command-border rounded-xl space-y-1">
                    <span className="text-[11px] font-mono uppercase text-slate-400">Delivery Transit Hours</span>
                    <div className="text-2xl font-bold font-mono text-slate-100">
                      {activeResult.results.summary.estimated_delivery_time_h} hrs
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {activeResult.results.summary.total_resupply_legs} adaptive legs planned
                    </div>
                  </div>

                  {/* Metric 3: Route Network Risk */}
                  <div className="p-3.5 bg-slate-900/60 border border-command-border rounded-xl space-y-1">
                    <span className="text-[11px] font-mono uppercase text-slate-400">Disruption Risk Score</span>
                    <div className="text-2xl font-bold font-mono text-amber-400">
                      {(activeResult.results.summary.plan_risk_score * 100).toFixed(0)}%
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      Terrain / weather hazard level
                    </div>
                  </div>
                </div>

                {/* Posts that turned Critical */}
                {activeResult.results.summary.new_critical_posts?.length > 0 && (
                  <div className="p-3 bg-red-950/40 border border-red-700/50 rounded-lg space-y-1">
                    <div className="text-xs font-bold text-red-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-red-400" />
                      <span>Formations Newly Flipped to CRITICAL Severity:</span>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {activeResult.results.summary.new_critical_posts.map((pid: string) => (
                        <span key={pid} className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 text-xs font-mono font-bold">
                          {pid.toUpperCase()}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Adaptive Resupply Legs Table */}
              <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-3">
                <h4 className="text-xs font-mono uppercase text-slate-300">
                  Adaptive Movement Plan (Rerouted Around Road Blockades)
                </h4>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-command-border text-slate-400 font-mono uppercase bg-slate-900/60">
                        <th className="py-2 px-3">Mode</th>
                        <th className="py-2 px-3">From</th>
                        <th className="py-2 px-3">To</th>
                        <th className="py-2 px-3">Supply Class</th>
                        <th className="py-2 px-3">Quantity</th>
                        <th className="py-2 px-3 text-right">Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-command-border font-sans">
                      {activeResult.results.plan_legs?.map((leg: any, idx: number) => (
                        <tr key={idx} className="hover:bg-command-hover">
                          <td className="py-2.5 px-3 font-mono capitalize text-slate-200">
                            {leg.mode.replace('_', ' ')}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-400">{leg.from}</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-100">{leg.to}</td>
                          <td className="py-2.5 px-3 capitalize text-slate-300">{leg.class.replace('_', ' ')}</td>
                          <td className="py-2.5 px-3 font-mono text-sky-400 font-bold">{leg.quantity.toLocaleString()}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                            {(leg.risk * 100).toFixed(0)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-command-card border border-command-border rounded-xl p-12 text-center text-slate-500 text-xs flex flex-col items-center justify-center space-y-2">
              <Sliders className="w-8 h-8 text-slate-600" />
              <span>Configure simulation variables on the left and click "Run Tactical Simulation".</span>
            </div>
          )}

          {/* Past Scenarios Drawer */}
          {savedScenarios.length > 0 && (
            <div className="bg-command-card border border-command-border rounded-xl p-4 shadow-lg space-y-2">
              <div className="flex items-center space-x-2 text-xs font-mono text-slate-400">
                <History className="w-4 h-4" />
                <span>Saved Simulation Runs ({savedScenarios.length})</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {savedScenarios.slice(0, 5).map((sc) => (
                  <button
                    key={sc.id}
                    onClick={() => setActiveResult(sc)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 border border-command-border hover:border-purple-500 text-xs text-slate-300 transition"
                  >
                    {sc.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
