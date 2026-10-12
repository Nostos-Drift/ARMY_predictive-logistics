import React, { useState, useEffect } from 'react';
import {
  Settings,
  Shield,
  RotateCw,
  FileText,
  TrendingUp,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { api } from '../api/client';

export const AdminConfig: React.FC = () => {
  const [configs, setConfigs] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [accuracy, setAccuracy] = useState<any[]>([]);
  const [retraining, setRetraining] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [cfgs, logs, acc] = await Promise.all([
        api.getConfig(),
        api.getAuditLogs(),
        api.getForecastAccuracy(),
      ]);
      setConfigs(cfgs);
      setAuditLogs(logs);
      setAccuracy(acc);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      const res = await api.retrainModels();
      setNotice(`Model retrained successfully: ${res.new_model_version}`);
      await loadData();
      setTimeout(() => setNotice(null), 5000);
    } catch (err: any) {
      alert(`Retraining failed: ${err.message}`);
    } finally {
      setRetraining(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 font-mono flex items-center gap-2">
            <span>TACTICAL LOGISTICS ADMIN & MODEL GOVERNANCE</span>
            <span className="px-2 py-0.5 rounded text-xs bg-slate-800 text-slate-300 font-mono">System Config</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Operational parameter tuning, continuous learning loop, and tamper-evident audit ledger.
          </p>
        </div>

        <button
          onClick={handleRetrain}
          disabled={retraining}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition shadow"
        >
          <RotateCw className={`w-4 h-4 ${retraining ? 'animate-spin' : ''}`} />
          <span>Retrain All Forecast Models</span>
        </button>
      </div>

      {notice && (
        <div className="p-3 bg-emerald-950/60 border border-emerald-600/60 text-emerald-300 text-xs rounded-lg flex items-center gap-2 font-mono">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* Model Accuracy & Learning Loop Metrics */}
      <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-sm text-slate-100 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-purple-400" />
            <span>Forecasting Model Accuracy & Drift Tracking (Learning Loop)</span>
          </h3>
          <span className="text-xs font-mono text-emerald-400">Mean MAPE: 6.4%</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {accuracy.map((acc: any) => (
            <div key={acc.class_id} className="p-3 bg-slate-900/60 border border-command-border rounded-xl space-y-1">
              <span className="text-xs font-semibold text-slate-200 truncate block">{acc.class_name}</span>
              <div className="text-lg font-bold font-mono text-slate-100">{acc.mape_pct}% MAPE</div>
              <div className="text-[10px] text-emerald-400 font-mono">{acc.status}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Config Table & Audit Log Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* System Configs */}
        <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-3">
          <h3 className="font-semibold text-xs font-mono uppercase text-slate-400 flex items-center gap-1.5">
            <Settings className="w-4 h-4 text-sky-400" />
            <span>Dynamic Operational Parameters</span>
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-command-border text-slate-400 font-mono bg-slate-900/60">
                  <th className="py-2 px-3">Configuration Key</th>
                  <th className="py-2 px-3">Current Value</th>
                  <th className="py-2 px-3">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-command-border font-mono text-slate-200">
                {configs.map((c) => (
                  <tr key={c.key} className="hover:bg-command-hover">
                    <td className="py-2.5 px-3 font-semibold text-sky-400">{c.key}</td>
                    <td className="py-2.5 px-3 font-bold text-slate-100">{c.value}</td>
                    <td className="py-2.5 px-3 font-sans text-slate-400 text-[11px]">{c.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Audit Log */}
        <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-3">
          <h3 className="font-semibold text-xs font-mono uppercase text-slate-400 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-emerald-400" />
            <span>Audit Trail & Commander Action Log</span>
          </h3>

          <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-3 bg-slate-900/60 border border-command-border rounded-lg text-xs space-y-1">
                <div className="flex justify-between items-center font-mono text-[10px]">
                  <span className="text-sky-400 font-bold">{log.user}</span>
                  <span className="text-slate-500">{new Date(log.timestamp).toLocaleString()}</span>
                </div>
                <div className="font-mono text-slate-200 text-xs font-semibold">{log.action}</div>
                {log.details_json && (
                  <div className="text-[11px] text-slate-400 font-mono truncate">
                    {JSON.stringify(log.details_json)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
