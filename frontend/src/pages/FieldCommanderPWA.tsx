import React, { useState, useEffect } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  Send,
  PlusCircle,
  Truck,
  Fuel,
  Utensils,
  Droplets,
  BatteryCharging,
  HeartPulse,
  Crosshair,
} from 'lucide-react';
import { api, getOfflineQueueCount, flushOfflineQueue } from '../api/client';

export const FieldCommanderPWA: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [offlineCount, setOfflineCount] = useState<number>(getOfflineQueueCount());
  const [lastSyncTime, setLastSyncTime] = useState<string>(new Date().toLocaleTimeString());
  const [postData, setPostData] = useState<any>(null);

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
      setStatusMsg(`Stock recorded (${qty.toLocaleString()}). Transmitted to Command COP.`);
      setCountInput('');
      setOfflineCount(getOfflineQueueCount());
      await loadPostData();
      setTimeout(() => setStatusMsg(null), 3500);
    } catch (err) {
      setStatusMsg(`Saved to offline ruggedized buffer (${qty.toLocaleString()}). Will auto-sync when online.`);
      setOfflineCount(getOfflineQueueCount());
      setCountInput('');
      setTimeout(() => setStatusMsg(null), 4000);
    }
  };

  const handleAckAlert = async (alertId: string) => {
    try {
      await api.ackAlert(alertId);
      await loadPostData();
      setStatusMsg('Alert acknowledged by Sector Commander.');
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
    <div className="max-w-xl mx-auto space-y-4 p-4 text-[#212523]">
      {/* Tactical PWA Status Bar */}
      <div className={`p-4 rounded border flex items-center justify-between shadow-xs ${
        isOnline
          ? 'bg-white border-[#5a6851] text-[#212523]'
          : 'bg-white border-[#ba834a] text-[#212523]'
      }`}>
        <div className="flex items-center space-x-3">
          {isOnline ? (
            <div className="p-2 bg-[#5a6851]/15 text-[#5a6851] rounded">
              <Wifi className="w-5 h-5" />
            </div>
          ) : (
            <div className="p-2 bg-[#ba834a]/15 text-[#ba834a] rounded animate-pulse">
              <WifiOff className="w-5 h-5" />
            </div>
          )}
          <div>
            <div className="font-mono font-bold text-xs tracking-wider uppercase">
              {isOnline ? 'SATCOM LINK ACTIVE (ONLINE)' : 'TACTICAL BLACKOUT (RUGGEDIZED OFFLINE)'}
            </div>
            <div className="text-[11px] text-[#212523]/60 font-mono">
              Last synced: {lastSyncTime} {offlineCount > 0 && `• ${offlineCount} actions queued`}
            </div>
          </div>
        </div>

        <button
          onClick={handleManualSync}
          disabled={!isOnline}
          className="px-3 py-1.5 bg-[#f5f4ef] hover:bg-[#d5d0c3]/50 disabled:opacity-40 border border-[#d5d0c3] rounded text-xs font-mono font-semibold flex items-center space-x-1.5 transition text-[#212523]"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#5a6851]" />
          <span>Sync</span>
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 bg-white border border-[#5a6851] text-[#212523] text-xs rounded flex items-center gap-2 font-mono shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-[#5a6851] flex-shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Post Alpha Identification & Command Card */}
      <div className="bg-white border border-[#d5d0c3] rounded p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase text-[#212523]/60">Tactical Sector Formation</span>
            <h2 className="text-base font-bold text-[#212523] font-mono tracking-wider">FORWARD POST ALPHA (4,200m)</h2>
          </div>
          <span className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border ${
            postData?.worst_severity === 'CRITICAL' ? 'bg-red-50 text-[#c0392b] border-red-200' :
            postData?.worst_severity === 'WARNING' ? 'bg-[#ba834a]/15 text-[#ba834a] border-[#ba834a]/30' :
            'bg-[#5a6851]/15 text-[#5a6851] border-[#5a6851]/30'
          }`}>
            {postData?.worst_severity || 'OK'} STATUS
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs font-mono pt-1 text-[#212523]">
          <div className="p-2.5 bg-[#f5f4ef] rounded border border-[#d5d0c3]">
            <span className="text-[#212523]/60 block text-[10px]">Commanding Officer</span>
            Maj. V. Singh (120 Pax)
          </div>
          <div className="p-2.5 bg-[#f5f4ef] rounded border border-[#d5d0c3]">
            <span className="text-[#212523]/60 block text-[10px]">Primary Supply Axis</span>
            Kestrel Pass Road
          </div>
        </div>
      </div>

      {/* Days of Supply Touch Gauges */}
      <div className="bg-white border border-[#d5d0c3] rounded p-4 space-y-3 shadow-xs">
        <h3 className="font-semibold text-xs font-mono uppercase text-[#212523]/60 tracking-wider">
          Post Alpha Days of Supply (Touch to select)
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {(postData?.dos_summary || []).map((d: any) => {
            const Icon = classIcons[d.class_id] || Fuel;
            const isSelected = selectedClass === d.class_id;
            const isCrit = d.severity === 'CRITICAL';
            const isWarn = d.severity === 'WARNING';
            const statusColor = isCrit ? 'text-[#c0392b]' : isWarn ? 'text-[#ba834a]' : 'text-[#5a6851]';

            return (
              <button
                key={d.class_id}
                onClick={() => setSelectedClass(d.class_id)}
                className={`p-3 rounded border text-left transition flex flex-col justify-between min-h-[85px] ${
                  isSelected
                    ? 'bg-[#f5f4ef] border-[#5a6851] ring-1 ring-[#5a6851]'
                    : 'bg-[#f5f4ef]/60 border-[#d5d0c3] hover:border-[#5a6851]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-[#5a6851]' : 'text-[#212523]/60'}`} />
                  <span className={`text-[10px] font-mono font-bold ${statusColor}`}>
                    {d.severity}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-medium text-[#212523] truncate">{d.class_name}</div>
                  <div className="text-sm font-bold font-mono text-[#212523]">
                    {d.dos_p50} Days
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Big-Button Stock Count Entry */}
      <div className="bg-white border border-[#d5d0c3] rounded p-4 space-y-3 shadow-xs">
        <div className="flex items-center space-x-2">
          <PlusCircle className="w-4 h-4 text-[#5a6851]" />
          <h3 className="font-semibold text-xs font-mono uppercase text-[#212523] tracking-wider">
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
              className="w-full px-4 py-2.5 bg-[#f5f4ef] border border-[#d5d0c3] rounded text-[#212523] font-mono text-sm focus:outline-none focus:border-[#5a6851]"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {['100', '500', '1000', '2500'].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setCountInput(val)}
                className="py-1.5 bg-[#f5f4ef] hover:bg-[#d5d0c3]/50 text-[#212523] rounded text-xs font-mono font-semibold border border-[#d5d0c3]"
              >
                {val}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-[#5a6851] hover:bg-[#5a6851]/90 text-white rounded text-xs font-bold font-mono flex items-center justify-center space-x-2 transition shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
            <span>SUBMIT INVENTORY REPORT</span>
          </button>
        </form>
      </div>

      {/* Incoming Resupply Convoy Banner */}
      <div className="bg-white border border-[#d5d0c3] rounded p-3.5 flex items-center justify-between shadow-xs">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-[#5a6851]/15 text-[#5a6851] rounded">
            <Truck className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#212523] font-mono">INCOMING CONVOY COLUMN</div>
            <div className="text-[11px] text-[#212523]/60 font-mono">Stallion-01 (Kerosene 1,500 L)</div>
          </div>
        </div>
        <span className="text-xs font-mono font-bold text-[#5a6851]">ETA: 4.5 hrs</span>
      </div>

      {/* Post Alpha Local Alerts */}
      {postData?.alerts?.length > 0 && (
        <div className="bg-white border border-[#d5d0c3] rounded p-4 space-y-2 shadow-xs">
          <h4 className="text-xs font-mono uppercase text-[#212523]/60 tracking-wider">Local Sector Warnings</h4>
          {postData.alerts.slice(0, 3).map((a: any) => (
            <div key={a.id} className="p-3 bg-[#f5f4ef] border border-[#d5d0c3] rounded text-xs space-y-1.5">
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-[#c0392b] font-bold">{a.severity}</span>
                <span className="text-[#212523]/60">{new Date(a.created_at).toLocaleTimeString()}</span>
              </div>
              <p className="text-[#212523]">{a.message}</p>
              {!a.is_acknowledged && (
                <button
                  onClick={() => handleAckAlert(a.id)}
                  className="px-3 py-1 bg-white hover:bg-[#f5f4ef] text-[#212523] rounded text-xs font-mono font-semibold border border-[#d5d0c3]"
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
