import React from 'react';
import { TopKpiStrip } from '../components/TopKpiStrip';
import { TacticalDetailPanel } from '../components/TacticalDetailPanel';
import { BottomDashboardPanels } from '../components/BottomDashboardPanels';
import { useLogistics } from '../context/LogisticsContext';

/**
 * Analytics overview: the KPI strip, alert/inventory summaries and charts that
 * used to surround the map on the landing page. The map itself now lives in
 * the Operations map view.
 */
export const AnalyticsOverview: React.FC = () => {
  const { flyToLocation } = useLogistics();

  return (
    <div className="w-full flex flex-col bg-[#f6f6f2] text-[#1f2421] pb-4">
      <div className="px-4 pt-4">
        <h1 className="text-base font-semibold">Analytics</h1>
        <p className="text-xs text-[#5b625d]">Sector-wide indicators computed by the backend from the synthetic demonstration dataset.</p>
      </div>
      <TopKpiStrip />
      <div className="w-full px-4 py-1">
        <TacticalDetailPanel onOpenFullDetail={(locId) => flyToLocation(locId)} />
      </div>
      <BottomDashboardPanels />
    </div>
  );
};

/** Backwards-compatible name. */
export const Dashboard = AnalyticsOverview;
