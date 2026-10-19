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
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6 text-[#212523]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#d5d0c3]/60">
        <div>
          <h1 className="text-lg font-bold text-[#212523] font-mono flex items-center gap-2">
            <span>TACTICAL LOGISTICS ADMIN & MODEL GOVERNANCE</span>
            <span className="px-2 py-0.5 rounded text-[11px] bg-[#f5f4ef] text-[#6b7268] border border-[#d5d0c3] font-mono">
              System Config
            </span>
          </h1>
          <p className="text-xs text-[#5a6851] mt-0.5 font-mono">
            Operational parameter tuning, continuous learning loop, and tamper-evident audit ledger.
          </p>
        </div>

        <button
          onClick={handleRetrain}
          disabled={retraining}
          className="px-3.5 py-1.5 bg-[#5a6851] hover:bg-[#4a5542] disabled:opacity-50 text-white rounded-lg text-xs font-mono font-semibold flex items-center space-x-1.5 transition shadow-md"
        >
          <RotateCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
          <span>Retrain All Forecast Models</span>
        </button>
      </div>

      {notice && (
        <div className="p-3 bg-[#5a6851]/12 border border-[#5a6851]/30 text-[#212523] text-xs rounded-lg flex items-center gap-2 font-mono">
          <CheckCircle2 className="w-4 h-4 text-[#5a6851]" />
          <span>{notice}</span>
        </div>
      )}

      {/* Model Accuracy & Learning Loop Metrics */}
      <div className="bg-white border border-[#d5d0c3] rounded-xl p-5 space-y-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-xs font-mono uppercase tracking-wider text-[#212523] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#5a6851]" />
            <span>Forecasting Model Accuracy & Drift Tracking (Continuous Learning Loop)</span>
          </h3>
          <span className="text-xs font-mono text-[#5a6851] font-bold">Mean MAPE: 6.4%</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {accuracy.map((acc: any) => (
            <div key={acc.class_id} className="p-3 bg-[#f5f4ef] border border-[#d5d0c3] rounded-lg space-y-1">
              <span className="text-xs font-semibold text-[#212523] truncate block">{acc.class_name}</span>
              <div className="text-base font-bold font-mono text-[#212523]">{acc.mape_pct}% MAPE</div>
              <div className="text-[10px] text-[#5a6851] font-mono">{acc.status}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Config Table & Audit Log Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* System Configs */}
        <div className="bg-white border border-[#d5d0c3] rounded-xl p-5 space-y-3 shadow-2xs">
          <h3 className="font-semibold text-xs font-mono uppercase tracking-wider text-[#6b7268] flex items-center gap-1.5">
            <Settings className="w-3.5 h-3.5 text-[#5a6851]" />
            <span>Dynamic Operational Parameters</span>
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#d5d0c3]/60 text-[#6b7268] font-mono bg-[#f5f4ef]">
                  <th className="py-2 px-3">Configuration Key</th>
                  <th className="py-2 px-3">Current Value</th>
                  <th className="py-2 px-3">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edebe2] font-mono text-[#212523]">
                {configs.map((c) => (
                  <tr key={c.key} className="hover:bg-[#f5f4ef]">
                    <td className="py-2.5 px-3 font-semibold text-[#5a6851]">{c.key}</td>
                    <td className="py-2.5 px-3 font-bold text-[#212523]">{c.value}</td>
                    <td className="py-2.5 px-3 font-sans text-[#6b7268] text-[11px]">{c.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Audit Log */}
        <div className="bg-white border border-[#d5d0c3] rounded-xl p-5 space-y-3 shadow-2xs">
          <h3 className="font-semibold text-xs font-mono uppercase tracking-wider text-[#6b7268] flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#5a6851]" />
            <span>Audit Trail & Commander Action Log</span>
          </h3>

          <div className="max-h-[360px] overflow-y-auto space-y-2 pr-1">
            {auditLogs.map((log) => (
              <div key={log.id} className="p-3 bg-[#f5f4ef] border border-[#d5d0c3] rounded-lg text-xs space-y-1">
                <div className="flex justify-between items-center font-mono text-[10px]">
                  <span className="text-[#5a6851] font-bold">{log.user}</span>
                  <span className="text-[#6b7268]">{new Date(log.timestamp).toLocaleString()}</span>
                </div>
                <div className="font-mono text-[#212523] text-xs font-semibold">{log.action}</div>
                {log.details_json && (
                  <div className="text-[11px] text-[#6b7268] font-mono truncate">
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
