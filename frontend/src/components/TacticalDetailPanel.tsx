import React from 'react';
import { useLogistics } from '../context/LogisticsContext';

export const TacticalDetailPanel: React.FC<{
  onOpenFullDetail?: (locId: string) => void;
}> = ({ onOpenFullDetail }) => {
  const {
    alerts,
    dashboardData,
    setIsAlertsOpen,
    setCurrentTab,
    setSelectedLocationId,
    ackAlert,
  } = useLogistics();

  // Dynamic alerts from backend with fallback
  const displayAlerts = (dashboardData?.alerts && dashboardData.alerts.length > 0)
    ? dashboardData.alerts.slice(0, 4)
    : (alerts && alerts.length > 0)
    ? alerts.slice(0, 4).map((a) => ({
        id: a.id,
        title: a.message.split(':')[0] || a.message,
        sector: a.location_name || 'Tactical Sector',
        time: 'Active',
        color: a.severity === 'CRITICAL' ? 'bg-rose-500' : 'bg-amber-500',
        locId: a.location_id || 'post_tawang',
      }))
    : [
        {
          id: 'alt_1',
          title: 'Heavy snowfall expected',
          sector: 'Tawang Sector',
          time: '2h ago',
          color: 'bg-amber-500',
          locId: 'post_tawang',
        },
        {
          id: 'alt_2',
          title: 'Convoy delay',
          sector: 'Tezpur → Tawang',
          time: '3h ago',
          color: 'bg-rose-500',
          locId: 'post_tawang',
        },
        {
          id: 'alt_3',
          title: 'Low ration stock (5 days)',
          sector: 'Uttarkashi FP',
          time: '5h ago',
          color: 'bg-rose-500',
          locId: 'post_uttarkashi',
        },
        {
          id: 'alt_4',
          title: 'Route blocked (landslide)',
          sector: 'Manali Sector',
          time: '6h ago',
          color: 'bg-amber-500',
          locId: 'post_manali',
        },
      ];

  // Dynamic Inventory status from backend
  const inventoryItems = (dashboardData?.inventory_status && dashboardData.inventory_status.length > 0)
    ? dashboardData.inventory_status
    : [
        { name: 'Fuel', percentage: 72, greenPct: 56, orangePct: 10, redPct: 6 },
        { name: 'Rations', percentage: 68, greenPct: 50, orangePct: 12, redPct: 6 },
        { name: 'Water', percentage: 84, greenPct: 70, orangePct: 10, redPct: 4 },
        { name: 'Medical', percentage: 61, greenPct: 45, orangePct: 10, redPct: 6 },
        { name: 'Ammunition', percentage: 76, greenPct: 60, orangePct: 10, redPct: 6 },
      ];

  return (
    <div className="w-full xl:w-80 flex flex-col space-y-3.5 flex-shrink-0">
      {/* Card 1: Alerts */}
      <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 shadow-2xs">
        <div className="flex items-center justify-between pb-3 border-b border-[#d5d0c3]/70">
          <h3 className="text-sm font-bold text-[#212523]">Alerts</h3>
          <button
            onClick={() => setIsAlertsOpen(true)}
            className="text-xs font-semibold text-[#5a6851] hover:text-[#3d4737] hover:underline transition"
          >
            View All
          </button>
        </div>

        <div className="divide-y divide-[#d5d0c3]/40 mt-1">
          {displayAlerts.map((alert: any) => (
            <div
              key={alert.id}
              onClick={() => {
                if (alert.locId) {
                  setSelectedLocationId(alert.locId);
                  if (onOpenFullDetail) onOpenFullDetail(alert.locId);
                }
              }}
              className="py-2.5 flex items-start justify-between cursor-pointer group hover:bg-[#edebe2]/50 -mx-2 px-2 rounded-lg transition"
            >
              <div className="flex items-start space-x-2.5 min-w-0 pr-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    alert.severity === 'CRITICAL' || alert.color?.includes('rose')
                      ? 'bg-[#c0392b]'
                      : 'bg-[#ba834a]'
                  } flex-shrink-0 mt-1.5`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#212523] group-hover:text-[#5a6851] transition truncate leading-tight">
                    {alert.title}
                  </div>
                  <div className="text-[11px] text-[#5a6851] mt-0.5 truncate leading-tight">
                    {alert.sector}
                  </div>
                </div>
              </div>
              <span className="text-[11px] text-[#747d72] font-mono flex-shrink-0 pt-0.5">
                {alert.time}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Card 2: Inventory Status */}
      <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 shadow-2xs flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-[#d5d0c3]/70">
            <h3 className="text-sm font-bold text-[#212523]">Inventory Status</h3>
            <button
              onClick={() => setCurrentTab('inventory')}
              className="text-xs font-semibold text-[#5a6851] hover:text-[#3d4737] hover:underline transition"
            >
              View Details
            </button>
          </div>

          {/* Progress Bars for Categories */}
          <div className="space-y-3 mt-3">
            {inventoryItems.map((item: any) => (
              <div key={item.name} className="flex items-center space-x-3 text-xs">
                <span className="w-20 text-[#212523] font-medium truncate">
                  {item.name}
                </span>

                {/* Multi-segment Progress Bar using Palette */}
                <div className="flex-1 h-3 bg-[#edebe2] rounded-sm overflow-hidden flex border border-[#d5d0c3]/60">
                  <div
                    style={{ width: `${item.greenPct}%` }}
                    className="bg-[#5a6851] h-full transition-all duration-300"
                    title={`Sufficient: ${item.greenPct}%`}
                  />
                  <div
                    style={{ width: `${item.orangePct}%` }}
                    className="bg-[#ba834a] h-full transition-all duration-300"
                    title={`Near Low: ${item.orangePct}%`}
                  />
                  <div
                    style={{ width: `${item.redPct}%` }}
                    className="bg-[#c0392b] h-full transition-all duration-300"
                    title={`Critical: ${item.redPct}%`}
                  />
                </div>

                <span className="w-9 text-right text-[#212523] font-mono text-[11px] font-semibold">
                  {item.percentage}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Legend Indicator */}
        <div className="flex items-center justify-start space-x-4 pt-4 mt-3 border-t border-[#d5d0c3]/70 text-[10px] text-[#4a5348]">
          <div className="flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-xs bg-[#5a6851] inline-block" />
            <span className="font-medium">Sufficient</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-xs bg-[#ba834a] inline-block" />
            <span className="font-medium">Near Low</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-xs bg-[#c0392b] inline-block" />
            <span className="font-medium">Critical</span>
          </div>
        </div>
      </div>
    </div>
  );
};
