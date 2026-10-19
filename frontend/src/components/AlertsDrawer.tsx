import React, { useState } from 'react';
import { X, Bell, Check, MapPin } from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';

export const AlertsDrawer: React.FC = () => {
  const {
    alerts,
    isAlertsOpen,
    setIsAlertsOpen,
    ackAlert,
    flyToLocation,
  } = useLogistics();

  const [filterSeverity, setFilterSeverity] = useState<'ALL' | 'CRITICAL' | 'WARNING'>('ALL');

  if (!isAlertsOpen) return null;

  const filteredAlerts = alerts.filter((a) => {
    if (filterSeverity === 'ALL') return true;
    return a.severity === filterSeverity;
  });

  return (
    <aside className="fixed inset-y-0 right-0 z-[1050] w-[340px] sm:w-[380px] max-w-full bg-white border-l border-[#d5d0c3] shadow-lg flex flex-col font-sans animate-in slide-in-from-right duration-150">
      {/* Header */}
      <div className="p-3 border-b border-[#d5d0c3]/60 flex items-center justify-between bg-[#f5f4ef]">
        <div className="flex items-center space-x-1.5">
          <Bell className="w-4 h-4 text-[#5a6851]" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#212523]">
            Alerts & Warnings ({alerts.length})
          </h2>
        </div>
        <button
          onClick={() => setIsAlertsOpen(false)}
          className="p-1 text-[#6b7268] hover:text-[#212523] hover:bg-white rounded transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="p-2 border-b border-[#d5d0c3]/60 bg-[#f5f4ef]/60 flex items-center space-x-1 text-xs">
        <button
          onClick={() => setFilterSeverity('ALL')}
          className={`px-2 py-0.5 rounded transition ${
            filterSeverity === 'ALL'
              ? 'bg-[#5a6851] text-white font-semibold border border-[#5a6851]'
              : 'text-[#4a5348] hover:bg-[#edebe2]/50 border border-transparent'
          }`}
        >
          All ({alerts.length})
        </button>
        <button
          onClick={() => setFilterSeverity('CRITICAL')}
          className={`px-2 py-0.5 rounded transition ${
            filterSeverity === 'CRITICAL'
              ? 'bg-rose-100 text-rose-800 font-semibold border border-rose-300'
              : 'text-rose-700 hover:bg-rose-50 border border-transparent'
          }`}
        >
          Critical ({alerts.filter((a) => a.severity === 'CRITICAL').length})
        </button>
        <button
          onClick={() => setFilterSeverity('WARNING')}
          className={`px-2 py-0.5 rounded transition ${
            filterSeverity === 'WARNING'
              ? 'bg-[#ba834a]/20 text-[#60330d] font-semibold border border-[#ba834a]/50'
              : 'text-[#ba834a] hover:bg-[#ba834a]/10 border border-transparent'
          }`}
        >
          Warning ({alerts.filter((a) => a.severity === 'WARNING').length})
        </button>
      </div>

      {/* Alerts list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-[#f5f4ef]/30">
        {filteredAlerts.length === 0 ? (
          <div className="text-center py-10 text-[#6b7268] text-xs">
            No active alerts under selected filter.
          </div>
        ) : (
          filteredAlerts.map((alert) => {
            const isCrit = alert.severity === 'CRITICAL';
            return (
              <div
                key={alert.id}
                className={`p-2.5 rounded-lg border text-xs transition ${
                  isCrit
                    ? 'bg-rose-50/60 border-rose-200'
                    : 'bg-white border-[#d5d0c3]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`font-semibold uppercase text-[10px] px-1.5 py-0.5 rounded ${
                      isCrit
                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-[#ba834a]/15 text-[#734316] border border-[#ba834a]/30'
                    }`}
                  >
                    {alert.severity}
                  </span>
                  <span className="text-[10px] text-[#6b7268] font-mono">
                    {new Date(alert.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                <div className="text-[#212523] leading-snug text-xs mb-2">
                  {alert.message}
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-[#d5d0c3]/50 text-[11px]">
                  {alert.location_id ? (
                    <button
                      onClick={() => {
                        setIsAlertsOpen(false);
                        flyToLocation(alert.location_id!);
                      }}
                      className="text-[#5a6851] hover:text-[#212523] font-medium flex items-center space-x-1"
                    >
                      <MapPin className="w-3 h-3 text-[#5a6851]" />
                      <span>Locate on Map</span>
                    </button>
                  ) : (
                    <span className="text-[#6b7268] text-[10px]">Sector Wide</span>
                  )}

                  {alert.is_acknowledged ? (
                    <span className="text-[#5a6851] flex items-center gap-1 text-[10px] font-medium">
                      <Check className="w-3 h-3" />
                      <span>Acknowledged</span>
                    </span>
                  ) : (
                    <button
                      onClick={() => ackAlert(alert.id)}
                      className="px-2 py-0.5 bg-[#f5f4ef] hover:bg-[#edebe2] text-[#212523] rounded border border-[#d5d0c3] text-[10px] font-medium transition"
                    >
                      Acknowledge
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
