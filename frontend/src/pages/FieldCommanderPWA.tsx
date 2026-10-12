import React, { useState, useEffect } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Send,
  PlusCircle,
  Truck,
  Fuel,
  Utensils,
  Droplets,
  BatteryCharging,
  HeartPulse,
  Crosshair
} from 'lucide-react';
import { api, getOfflineQueueCount, flushOfflineQueue } from '../api/client';

export const FieldCommanderPWA: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [offlineCount, setOfflineCount] = useState<number>(getOfflineQueueCount());
  const [lastSyncTime, setLastSyncTime] = useState<string>(new Date().toLocaleTimeString());
  const [postData, setPostData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Quick stock entry state
  const [selectedClass, setSelectedClass] = useState<string>('fuel_pol');
  const [countInput, setCountInput] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const targetLocationId = 'post_alpha'; // Maj. V. Singh commanding Post Alpha (4200m)

  const loadPostData = async () => {
    try {
      const data = await api.getLocationStatus(targetLocationId);
      setPostData(data);
      setLastSyncTime(new Date().toLocaleTimeString());
    } catch (err) {
      console.warn('Network request failed, relying on offline cache', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPostData();

    const handleOnline = () => {
      setIsOnline(true);
      handleManualSync();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleManualSync = async () => {
    try {
      const flushed = await flushOfflineQueue();
      setOfflineCount(0);
      await loadPostData();
      setStatusMsg(`Synced successfully! Flushed ${flushed} offline records.`);
      setTimeout(() => setStatusMsg(null), 4000);
    } catch (err: any) {
      setStatusMsg(`Sync error: ${err.message}`);
    }
  };

  const handleStockUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(countInput);
    if (isNaN(qty)) return;

    try {
      await api.postManualStock(targetLocationId, selectedClass, qty);
      setStatusMsg(`Stock recorded (${qty}). Sent to command.`);
      setCountInput('');
      setOfflineCount(getOfflineQueueCount());
      await loadPostData();
      setTimeout(() => setStatusMsg(null), 3500);
    } catch (err) {
      // If offline
      setStatusMsg(`Saved to offline buffer (${qty}). Will auto-sync when online.`);
      setOfflineCount(getOfflineQueueCount());
      setCountInput('');
      setTimeout(() => setStatusMsg(null), 4000);
    }
  };

  const handleAckAlert = async (alertId: string) => {
    try {
      await api.ackAlert(alertId);
      await loadPostData();
      setStatusMsg('Alert acknowledged.');
      setTimeout(() => setStatusMsg(null), 3000);
    } catch (err: any) {
      setStatusMsg(`Ack buffered offline.`);
    }
  };

  const classIcons: Record<string, any> = {
    fuel_pol: Fuel,
    rations: Utensils,
    water: Droplets,
    medical: HeartPulse,
    ammunition: Crosshair,
    batteries: BatteryCharging,
  };

  return (
    <div className="max-w-xl mx-auto space-y-5">
      {/* Tactical PWA Status Bar */}
      <div className={`p-4 rounded-xl border flex items-center justify-between shadow-lg ${
        isOnline
          ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-200'
          : 'bg-red-950/50 border-red-700/60 text-red-200 animate-pulse'
      }`}>
        <div className="flex items-center space-x-3">
          {isOnline ? (
            <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
              <Wifi className="w-5 h-5" />
            </div>
          ) : (
            <div className="p-2 bg-red-500/20 text-red-400 rounded-lg">
              <WifiOff className="w-5 h-5" />
            </div>
          )}
          <div>
            <div className="font-mono font-bold text-sm tracking-wide">
              {isOnline ? 'LIVE SATELLITE COMMS (ONLINE)' : 'TACTICAL BLACKOUT (OFFLINE MODE)'}
            </div>
            <div className="text-xs text-slate-400 font-mono">
              Last synced: {lastSyncTime} {offlineCount > 0 && `• ${offlineCount} actions queued`}
            </div>
          </div>
        </div>

        <button
          onClick={handleManualSync}
          disabled={!isOnline}
          className="px-3 py-1.5 bg-slate-900/80 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition"
        >
          <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
          <span>Sync Now</span>
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 bg-sky-950/60 border border-sky-600/60 text-sky-200 text-xs rounded-lg flex items-center gap-2 font-mono">
          <CheckCircle2 className="w-4 h-4 text-sky-400 flex-shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Post Alpha Identification & Command Card */}
      <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase text-slate-400">Tactical Command Sector</span>
            <h2 className="text-lg font-bold text-slate-100 font-mono">FORWARD POST ALPHA (4,200m)</h2>
          </div>
          <span className={`px-2.5 py-1 rounded text-xs font-mono font-bold ${
            postData?.worst_severity === 'CRITICAL' ? 'bg-red-500/20 text-red-400 border border-red-500/40' :
            postData?.worst_severity === 'WARNING' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
            'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
          }`}>
            {postData?.worst_severity || 'OK'} STATUS
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs font-mono pt-1 text-slate-300">
          <div className="p-2.5 bg-slate-900/60 rounded-lg border border-command-border">
            <span className="text-slate-500 block text-[10px]">Commanding Officer</span>
            Maj. V. Singh (120 Pax)
          </div>
          <div className="p-2.5 bg-slate-900/60 rounded-lg border border-command-border">
            <span className="text-slate-500 block text-[10px]">Supply Line</span>
            Kestrel Pass Road
          </div>
        </div>
      </div>

      {/* Days of Supply Touch Gauges */}
      <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-3">
        <h3 className="font-semibold text-xs font-mono uppercase text-slate-400">
          Post Alpha Days of Supply (Touch to select)
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {(postData?.dos_summary || []).map((d: any) => {
            const Icon = classIcons[d.class_id] || Fuel;
            const isSelected = selectedClass === d.class_id;
            const isCrit = d.severity === 'CRITICAL';
            const isWarn = d.severity === 'WARNING';

            return (
              <button
                key={d.class_id}
                onClick={() => setSelectedClass(d.class_id)}
                className={`p-3 rounded-xl border text-left transition flex flex-col justify-between min-h-[90px] ${
                  isSelected
                    ? 'bg-command-hover border-sky-500 ring-2 ring-sky-500/40'
                    : 'bg-slate-900/60 border-command-border'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-sky-400' : 'text-slate-400'}`} />
                  <span className={`text-[10px] font-mono font-bold ${isCrit ? 'text-red-400' : isWarn ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {d.severity}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-200 truncate">{d.class_name}</div>
                  <div className="text-sm font-bold font-mono text-slate-100">
                    {d.dos_p50} Days
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Big-Button Stock Count Entry */}
      <div className="bg-command-card border border-command-border rounded-xl p-5 shadow-lg space-y-3">
        <div className="flex items-center space-x-2">
          <PlusCircle className="w-4 h-4 text-sky-400" />
          <h3 className="font-semibold text-xs font-mono uppercase text-slate-200">
            Quick Physical Count Input ({selectedClass.replace('_', ' ').toUpperCase()})
          </h3>
        </div>

        <form onSubmit={handleStockUpdate} className="space-y-3">
          <div className="relative">
            <input
              type="number"
              step="any"
              value={countInput}
              onChange={(e) => setCountInput(e.target.value)}
              placeholder="Enter measured reading..."
              className="w-full px-4 py-3 bg-slate-900 border border-command-border rounded-xl text-slate-100 font-mono text-base focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {['100', '500', '1000', '2500'].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setCountInput(val)}
                className="py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-mono font-semibold border border-slate-700"
              >
                {val}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="w-full py-3.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-sm font-bold font-mono flex items-center justify-center space-x-2 transition shadow-lg"
          >
            <Send className="w-4 h-4" />
            <span>SUBMIT INVENTORY REPORT</span>
          </button>
        </form>
      </div>

      {/* Incoming Resupply Convoy Banner */}
      <div className="bg-command-card border border-command-border rounded-xl p-4 shadow-lg flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-200">INCOMING TACTICAL CONVOY ETA</div>
            <div className="text-xs text-slate-400 font-mono">Convoy Column Stallion-01 (Kerosene 1,500 L)</div>
          </div>
        </div>
        <span className="text-xs font-mono font-bold text-emerald-400">ETA: 4.5 hrs</span>
      </div>

      {/* Post Alpha Local Alerts */}
      {postData?.alerts?.length > 0 && (
        <div className="bg-command-card border border-command-border rounded-xl p-4 shadow-lg space-y-2">
          <h4 className="text-xs font-mono uppercase text-slate-400">Local Sector Alerts</h4>
          {postData.alerts.slice(0, 3).map((a: any) => (
            <div key={a.id} className="p-3 bg-red-950/30 border border-red-700/50 rounded-lg text-xs space-y-1.5">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-red-400 font-bold">{a.severity}</span>
                <span className="text-slate-400">{new Date(a.created_at).toLocaleTimeString()}</span>
              </div>
              <p className="text-slate-200">{a.message}</p>
              {!a.is_acknowledged && (
                <button
                  onClick={() => handleAckAlert(a.id)}
                  className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs font-semibold"
                >
                  Acknowledge as Field Commander
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
