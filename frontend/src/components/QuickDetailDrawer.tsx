import React, { useState, useEffect } from 'react';
import {
  X,
  Mountain,
  Users,
  Warehouse,
  Fuel,
  Utensils,
  Droplets,
  HeartPulse,
  Crosshair,
  ExternalLink,
  Truck
} from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';
import { api } from '../api/client';
import { LocationItem } from '../types';

export const QuickDetailDrawer: React.FC<{
  onOpenFullDetail: (locId: string) => void;
}> = ({ onOpenFullDetail }) => {
  const {
    selectedLocationId,
    isQuickDrawerOpen,
    setIsQuickDrawerOpen,
    locations,
    dosData,
    setCurrentTab,
    timelineDay,
  } = useLogistics();

  const [locationStatus, setLocationStatus] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const location: LocationItem | undefined = locations.find((l) => l.id === selectedLocationId);

  useEffect(() => {
    if (selectedLocationId && isQuickDrawerOpen) {
      setLoading(true);
      api.getLocationStatus(selectedLocationId)
        .then((res) => setLocationStatus(res))
        .catch((e) => console.error(e))
        .finally(() => setLoading(false));
    }
  }, [selectedLocationId, isQuickDrawerOpen]);

  if (!isQuickDrawerOpen || !location) return null;

  const locDosItems = dosData?.items?.filter((i) => i.location_id === location.id) || [];
  const worstSeverity = locationStatus?.worst_severity || 'OK';

  const getClassIcon = (classId: string) => {
    switch (classId) {
      case 'fuel_pol':
        return Fuel;
      case 'rations':
        return Utensils;
      case 'water':
        return Droplets;
      case 'medical':
        return HeartPulse;
      case 'ammo':
        return Crosshair;
      default:
        return Warehouse;
    }
  };

  return (
    <aside className="absolute top-3 right-3 bottom-16 z-[1010] w-[340px] sm:w-[380px] max-w-[calc(100vw-24px)] bg-white border border-[#d5d0c3] rounded-xl shadow-lg flex flex-col overflow-hidden animate-in slide-in-from-right duration-150">
      {/* Header */}
      <div className="p-3 border-b border-[#d5d0c3]/60 flex items-start justify-between bg-[#f5f4ef]">
        <div>
          <div className="flex items-center space-x-1.5">
            <span className="text-[10px] uppercase tracking-wider text-[#6b7268] font-medium">
              {location.type.replace('_', ' ')}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                worstSeverity === 'CRITICAL'
                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                  : worstSeverity === 'WARNING'
                  ? 'bg-[#ba834a]/15 text-[#734316] border border-[#ba834a]/30'
                  : 'bg-[#5a6851]/12 text-[#2d3827] border border-[#5a6851]/30'
              }`}
            >
              {worstSeverity}
            </span>
          </div>
          <h2 className="font-semibold text-base text-[#212523] mt-0.5">{location.name}</h2>
          <div className="flex items-center space-x-2 text-xs text-[#6b7268] font-mono mt-0.5">
            <span className="flex items-center gap-1">
              <Mountain className="w-3 h-3 text-[#5a6851]" />
              {location.altitude_m}m
            </span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Users className="w-3 h-3 text-[#5a6851]" />
              {location.strength} pax
            </span>
            <span>·</span>
            <span>Cap: {(location.storage_capacity / 1000).toFixed(0)}k</span>
          </div>
        </div>

        <button
          onClick={() => setIsQuickDrawerOpen(false)}
          className="p-1 text-[#6b7268] hover:text-[#212523] hover:bg-white rounded transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body: Stock Levels and Forecast Projection */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-[#f5f4ef]/30">
        {timelineDay > 0 && (
          <div className="p-2 rounded bg-white border border-[#d5d0c3] text-[#212523] text-xs font-mono flex items-center justify-between">
            <span>Projection: Day +{timelineDay}</span>
            <span className="font-medium text-[#ba834a]">-{timelineDay}d burn</span>
          </div>
        )}

        {/* Stock status list */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-[#212523]">
              Days of Supply (DoS)
            </span>
            <span className="text-[10px] text-[#6b7268] font-mono">Actual vs Minimum</span>
          </div>

          <div className="space-y-1.5">
            {locDosItems.map((item) => {
              const Icon = getClassIcon(item.class_id);
              const projectedDos = Math.max(0, item.dos_p50 - timelineDay);
              const isCrit = projectedDos < item.required_reserve_days;
              const isWarn = projectedDos < item.required_reserve_days + 3 && !isCrit;
              const percent = Math.min(100, Math.round((projectedDos / (item.required_reserve_days * 2)) * 100));

              return (
                <div
                  key={item.class_id}
                  className="p-2 bg-white rounded-lg border border-[#d5d0c3] hover:border-[#bbb4a2] transition shadow-2xs"
                >
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center space-x-1.5">
                      <div className="p-1 rounded bg-[#5a6851]/12 text-[#5a6851]">
                        <Icon className="w-3 h-3" />
                      </div>
                      <div>
                        <span className="text-xs font-medium text-[#212523]">{item.class_name}</span>
                        <div className="text-[10px] text-[#6b7268] font-mono">
                          {item.current_stock.toLocaleString()} {item.unit}
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono">
                      <div
                        className={`text-xs font-semibold ${
                          isCrit ? 'text-rose-700' : isWarn ? 'text-[#ba834a]' : 'text-[#5a6851]'
                        }`}
                      >
                        {projectedDos.toFixed(1)}d
                      </div>
                      <div className="text-[10px] text-[#6b7268]">Req: {item.required_reserve_days}d</div>
                    </div>
                  </div>

                  {/* Progress meter */}
                  <div className="w-full h-1 bg-[#edebe2] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isCrit ? 'bg-rose-600' : isWarn ? 'bg-[#ba834a]' : 'bg-[#5a6851]'
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Location Alerts */}
        {locationStatus?.alerts && locationStatus.alerts.length > 0 && (
          <div className="space-y-1 pt-1">
            <span className="text-xs font-semibold text-[#212523] block">
              Warnings ({locationStatus.alerts.length})
            </span>
            {locationStatus.alerts.map((al: any) => (
              <div
                key={al.id}
                className="p-2 rounded-lg bg-rose-50/60 border border-rose-200 text-xs text-[#212523]"
              >
                <div className="text-[10px] text-rose-700 font-semibold uppercase">{al.severity}</div>
                <div className="mt-0.5 leading-snug text-[#4a5348]">{al.message}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-2.5 border-t border-[#d5d0c3]/60 bg-[#f5f4ef] grid grid-cols-2 gap-2">
        <button
          onClick={() => {
            setIsQuickDrawerOpen(false);
            onOpenFullDetail(location.id);
          }}
          className="w-full py-1.5 bg-[#5a6851] hover:bg-[#4a5542] text-white rounded text-xs font-medium flex items-center justify-center space-x-1 transition shadow-2xs"
        >
          <ExternalLink className="w-3.5 h-3.5 text-white" />
          <span>Detailed View</span>
        </button>

        <button
          onClick={() => {
            setIsQuickDrawerOpen(false);
            setCurrentTab('plans');
          }}
          className="w-full py-1.5 bg-white hover:bg-[#edebe2]/50 text-[#212523] rounded text-xs font-medium flex items-center justify-center space-x-1 transition border border-[#d5d0c3]"
        >
          <Truck className="w-3.5 h-3.5 text-[#5a6851]" />
          <span>Plan Route</span>
        </button>
      </div>
    </aside>
  );
};
