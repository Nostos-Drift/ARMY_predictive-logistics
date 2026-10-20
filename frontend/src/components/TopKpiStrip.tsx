import React from 'react';
import {
  User,
  Truck,
  AlertTriangle,
  Clock,
  CloudSnow
} from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';

export const TopKpiStrip: React.FC = () => {
  const { dosData, locations, vehicles, setCurrentTab, dashboardData } = useLogistics();

  // Values come from the backend (or the other live datasets); missing data shows as "—", never a placeholder number.
  const totalPosts =
    dashboardData?.total_forward_posts ??
    (locations.length ? locations.filter((l) => l.type === 'forward_post').length : '—');

  const activeConvoysCount =
    dashboardData?.active_convoys_count ??
    (vehicles.length ? vehicles.filter((v) => v.status === 'in_transit' || v.status === 'delayed' || v.status === 'moving').length : '—');

  const criticalCount = dashboardData?.critical_shortages_count ?? dosData?.critical_count ?? '—';

  const avgDeliveryTime =
    dashboardData?.avg_delivery_time_days != null
      ? `${(dashboardData.avg_delivery_time_days * 24).toFixed(1)} h`
      : '—';

  const weatherTemp =
    dashboardData?.current_weather_temp_c != null
      ? `${dashboardData.current_weather_temp_c}°C`
      : '—';

  const weatherNote = dashboardData?.weather_summary_note || 'not available';

  return (
    <div className="w-full px-4 pt-4 pb-2">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* Card 1: Total Forward Posts */}
        <div
          onClick={() => setCurrentTab('network')}
          className="bg-white border border-[#d5d0c3] rounded-xl p-3.5 flex items-center space-x-3.5 shadow-2xs cursor-pointer hover:border-[#bbb4a2] hover:bg-[#edebe2]/20 transition"
        >
          <div className="w-10 h-10 rounded-full border border-[#5a6851]/30 bg-[#5a6851]/12 flex items-center justify-center text-[#5a6851] flex-shrink-0">
            <User className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-[#4a5348] font-medium tracking-tight truncate">
              Total Forward Posts
            </div>
            <div className="text-2xl font-bold text-[#212523] leading-tight">
              {totalPosts}
            </div>
          </div>
        </div>

        {/* Card 2: Active Convoys */}
        <div
          onClick={() => setCurrentTab('plans')}
          className="bg-white border border-[#d5d0c3] rounded-xl p-3.5 flex items-center space-x-3.5 shadow-2xs cursor-pointer hover:border-[#bbb4a2] hover:bg-[#edebe2]/20 transition"
        >
          <div className="w-10 h-10 rounded-full border border-[#5a6851]/30 bg-[#5a6851]/12 flex items-center justify-center text-[#5a6851] flex-shrink-0">
            <Truck className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-[#4a5348] font-medium tracking-tight truncate">
              Active Convoys
            </div>
            <div className="text-2xl font-bold text-[#212523] leading-tight">
              {activeConvoysCount}
            </div>
          </div>
        </div>

        {/* Card 3: Critical Shortages */}
        <div
          onClick={() => setCurrentTab('inventory')}
          className="bg-white border border-[#d5d0c3] rounded-xl p-3.5 flex items-center space-x-3.5 shadow-2xs cursor-pointer hover:border-[#bbb4a2] hover:bg-[#edebe2]/20 transition"
        >
          <div className="w-10 h-10 rounded-full border border-[#ba834a]/35 bg-[#ba834a]/15 flex items-center justify-center text-[#ba834a] flex-shrink-0">
            <AlertTriangle className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-[#4a5348] font-medium tracking-tight truncate">
              Critical Shortages
            </div>
            <div className="text-2xl font-bold text-[#c0392b] leading-tight">
              {criticalCount}
            </div>
          </div>
        </div>

        {/* Card 4: Avg. Delivery Time */}
        <div
          onClick={() => setCurrentTab('plans')}
          className="bg-white border border-[#d5d0c3] rounded-xl p-3.5 flex items-center space-x-3.5 shadow-2xs cursor-pointer hover:border-[#bbb4a2] hover:bg-[#edebe2]/20 transition"
        >
          <div className="w-10 h-10 rounded-full border border-[#212523]/25 bg-[#212523]/10 flex items-center justify-center text-[#212523] flex-shrink-0">
            <Clock className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-[#4a5348] font-medium tracking-tight truncate">
              Avg. corridor driving time
            </div>
            <div className="text-2xl font-bold text-[#212523] leading-tight">
              {avgDeliveryTime}
            </div>
          </div>
        </div>

        {/* Card 5: Current Weather (Key Areas) */}
        <div
          onClick={() => setCurrentTab('prepositioning')}
          className="bg-white border border-[#d5d0c3] rounded-xl p-3.5 flex items-center space-x-3.5 shadow-2xs cursor-pointer hover:border-[#bbb4a2] hover:bg-[#edebe2]/20 transition col-span-2 sm:col-span-1"
        >
          <div className="w-10 h-10 rounded-full border border-[#5a6851]/30 bg-[#5a6851]/12 flex items-center justify-center text-[#5a6851] flex-shrink-0">
            <CloudSnow className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-[#4a5348] font-medium tracking-tight truncate">
              Current Weather (Key Areas)
            </div>
            <div className="flex items-baseline space-x-2">
              <span className="text-2xl font-bold text-[#212523] leading-tight">{weatherTemp}</span>
              <span className="text-[11px] text-[#747d72] truncate">{weatherNote}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
