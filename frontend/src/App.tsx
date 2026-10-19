import React, { useState, useEffect } from 'react';
import { Radio } from 'lucide-react';
import { LogisticsProvider, useLogistics } from './context/LogisticsContext';
import { TopNav } from './components/TopNav';
import { LeftNavRail } from './components/LeftNavRail';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { AlertsDrawer } from './components/AlertsDrawer';
import { QuickDetailDrawer } from './components/QuickDetailDrawer';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { InventoryWorkspace } from './pages/InventoryWorkspace';
import { ForecastingWorkspace } from './pages/ForecastingWorkspace';
import { SupplyNetworkWorkspace } from './pages/SupplyNetworkWorkspace';
import { MovementPlans } from './pages/MovementPlans';
import { ScenarioSimulator } from './pages/ScenarioSimulator';
import { Prepositioning } from './pages/Prepositioning';
import { FieldCommanderPWA } from './pages/FieldCommanderPWA';
import { AdminConfig } from './pages/AdminConfig';
import { LocationDetail } from './pages/LocationDetail';

function AppContent() {
  const {
    session,
    setSession,
    currentTab,
    setCurrentTab,
    selectedLocationId,
    setSelectedLocationId,
    actionNotice,
    setActionNotice,
  } = useLogistics();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Role-based initial navigation
  useEffect(() => {
    if (session) {
      if (session.role === 'field_commander') {
        setCurrentTab('field_pwa');
      } else if (session.role === 'admin') {
        setCurrentTab('admin');
      }
    }
  }, [session?.role, setCurrentTab]);

  // Live WebSocket feed listener
  useEffect(() => {
    const wsUrl = import.meta.env.VITE_WS_URL || 
      (import.meta.env.VITE_API_URL 
        ? import.meta.env.VITE_API_URL.replace('http://', 'ws://').replace('https://', 'wss://').replace(/\/api\/v1\/?$/, '') + '/api/v1/ws/live'
        : 'ws://localhost:8001/api/v1/ws/live');

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'NEW_ALERT') {
            setActionNotice(`DEFENCE ALERT: ${msg.data.message}`);
          } else if (msg.type === 'STOCK_UPDATE') {
            setActionNotice(`IoT Sensor Stream: ${msg.data.location_id} dip reading updated.`);
          }
        } catch (e) {
          // ignore
        }
      };
    } catch (e) {
      console.warn('WS connection notice', e);
    }

    return () => {
      if (ws) ws.close();
    };
  }, [setActionNotice]);

  if (!session) {
    return <Login onLoginSuccess={setSession} />;
  }

  const handleOpenFullDetail = (locId: string) => {
    setSelectedLocationId(locId);
    setCurrentTab('location_detail');
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#f5f4ef] text-[#212523] flex flex-col font-sans select-none antialiased">
      {/* Top Tactical Command Header Bar */}
      <TopNav onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)} />

      {/* Global Search Dialog */}
      <GlobalSearchModal />

      {/* Slide-out Operational Warnings Drawer */}
      <AlertsDrawer />

      {/* Slide-out Location Quick Detail Drawer */}
      <QuickDetailDrawer onOpenFullDetail={handleOpenFullDetail} />

      {/* Action Notification Toast Banner */}
      {actionNotice && (
        <div className="fixed top-16 right-4 z-[9999] bg-white border border-[#5a6851] text-[#212523] text-xs px-4 py-2.5 rounded-lg shadow-xl flex items-center space-x-2 font-mono max-w-md animate-fade-in">
          <Radio className="w-4 h-4 text-[#5a6851] animate-pulse flex-shrink-0" />
          <span className="truncate">{actionNotice}</span>
          <button
            onClick={() => setActionNotice(null)}
            className="ml-auto text-[#6b7268] hover:text-[#212523] text-xs pl-2 font-bold"
          >
            ×
          </button>
        </div>
      )}

      {/* Center Layout: Left Nav Rail + Dynamic Workspace */}
      <div className="flex-1 flex overflow-hidden w-full">
        {/* Left Navigation Rail */}
        <LeftNavRail
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        />

        {/* Dynamic Main Workspace */}
        <main className="flex-1 min-w-0 bg-[#f5f4ef] overflow-y-auto overflow-x-hidden">
          {currentTab === 'map' && (
            <Dashboard onOpenFullDetail={handleOpenFullDetail} />
          )}

          {currentTab === 'inventory' && (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto">
              <InventoryWorkspace />
            </div>
          )}

          {currentTab === 'forecasting' && (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto">
              <ForecastingWorkspace />
            </div>
          )}

          {currentTab === 'network' && (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto">
              <SupplyNetworkWorkspace />
            </div>
          )}

          {currentTab === 'plans' && (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto">
              <MovementPlans />
            </div>
          )}

          {currentTab === 'scenarios' && (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto">
              <ScenarioSimulator />
            </div>
          )}

          {currentTab === 'prepositioning' && (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto">
              <Prepositioning />
            </div>
          )}

          {currentTab === 'field_pwa' && (
            <div className="p-4 sm:p-6 max-w-4xl mx-auto">
              <FieldCommanderPWA />
            </div>
          )}

          {currentTab === 'admin' && (
            <div className="p-4 sm:p-6 max-w-7xl mx-auto">
              <AdminConfig />
            </div>
          )}

          {currentTab === 'location_detail' && (
            <LocationDetail
              locationId={selectedLocationId || 'post_alpha'}
              onBack={() => setCurrentTab('map')}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <LogisticsProvider>
      <AppContent />
    </LogisticsProvider>
  );
}
