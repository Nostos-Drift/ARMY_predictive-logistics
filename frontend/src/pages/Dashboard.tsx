import React from 'react';
import { TopKpiStrip } from '../components/TopKpiStrip';
import { TacticalMap } from '../components/TacticalMap';
import { TacticalDetailPanel } from '../components/TacticalDetailPanel';
import { BottomDashboardPanels } from '../components/BottomDashboardPanels';
import { useLogistics } from '../context/LogisticsContext';

export const Dashboard: React.FC<{
  onOpenFullDetail: (locId: string) => void;
}> = ({ onOpenFullDetail }) => {
  const { flyToLocation } = useLogistics();

  return (
    <div className="w-full flex flex-col bg-[#f5f4ef] text-[#212523] select-none pb-4">
      {/* 1. Top 5 KPI Executive Summary Strip */}
      <TopKpiStrip />

      {/* 2. Middle Row: Tactical Map (Left) + Alerts & Inventory Status (Right) */}
      <div className="w-full px-4 py-1">
        <div className="flex flex-col xl:flex-row gap-3.5">
          {/* Tactical GIS Map */}
          <div className="flex-1 min-w-0 h-[460px] xl:h-[480px]">
            <TacticalMap
              className="w-full h-full shadow-2xs"
              onMarkerClick={(locId) => flyToLocation(locId)}
            />
          </div>

          {/* Right Column: Alerts + Inventory Status */}
          <TacticalDetailPanel onOpenFullDetail={onOpenFullDetail} />
        </div>
      </div>

      {/* 3. Bottom Row: Demand Forecast + Convoy Status + Top Risk Posts */}
      <BottomDashboardPanels />
    </div>
  );
};
