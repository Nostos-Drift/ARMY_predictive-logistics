import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { LogisticsProvider, useLogistics } from './context/LogisticsContext';
import { TopNav } from './components/TopNav';
import { LeftNavRail } from './components/LeftNavRail';
import { AlertsDrawer } from './components/AlertsDrawer';
import { Login } from './pages/Login';
import { MapWorkspace } from './pages/MapWorkspace';
import { AnalyticsOverview } from './pages/Dashboard';
import { InventoryWorkspace } from './pages/InventoryWorkspace';
import { CanteensWorkspace } from './pages/CanteensWorkspace';
import { ForecastingWorkspace } from './pages/ForecastingWorkspace';
import { SupplyNetworkWorkspace } from './pages/SupplyNetworkWorkspace';
import { MovementPlans } from './pages/MovementPlans';
import { ScenarioSimulator } from './pages/ScenarioSimulator';
import { Prepositioning } from './pages/Prepositioning';
import { FieldCommanderPWA } from './pages/FieldCommanderPWA';
import { AdminConfig } from './pages/AdminConfig';
import { LocationDetail } from './pages/LocationDetail';

const SIDEBAR_KEY = 'ops_sidebar_collapsed';

const readCollapsed = () => {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === 'true';
  } catch {
    return false;
  }
};

function AppContent() {
  const { session, setSession, currentTab, setCurrentTab, selectedLocationId, actionNotice, setActionNotice } = useLogistics();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Role-based initial navigation
  useEffect(() => {
    if (session?.role === 'field_commander') setCurrentTab('field_pwa');
    else if (session?.role === 'admin') setCurrentTab('admin');
  }, [session?.role, setCurrentTab]);

  const toggleSidebar = () => {
    if (window.matchMedia('(max-width: 767px)').matches) {
      setMobileNavOpen((o) => !o);
      return;
    }
    setCollapsed((c) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, String(!c));
      } catch {
        /* preference not persisted */
      }
      return !c;
    });
  };

  if (!session) {
    return <Login onLoginSuccess={setSession} />;
  }

  const page = (node: React.ReactNode, width = 'max-w-7xl') => (
    <div className="page-scroll">
      <div className={`p-4 sm:p-6 ${width} mx-auto`}>{node}</div>
    </div>
  );

  return (
    <div className="app-shell">
      <TopNav onToggleSidebar={toggleSidebar} />
      <AlertsDrawer />

      {actionNotice && (
        <div className="toast" role="status">
          <span>{actionNotice}</span>
          <button type="button" className="icon-btn" onClick={() => setActionNotice(null)} aria-label="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="app-body">
        <LeftNavRail
          collapsed={collapsed}
          onToggleCollapse={toggleSidebar}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />
        <main className="app-main" id="main">
          {currentTab === 'map' && <MapWorkspace />}
          {currentTab === 'inventory' && page(<InventoryWorkspace />)}
          {currentTab === 'canteens' && page(<CanteensWorkspace />)}
          {currentTab === 'forecasting' && page(<ForecastingWorkspace />)}
          {currentTab === 'network' && page(<SupplyNetworkWorkspace />)}
          {currentTab === 'plans' && page(<MovementPlans />)}
          {currentTab === 'scenarios' && page(<ScenarioSimulator />)}
          {currentTab === 'prepositioning' && page(<Prepositioning />)}
          {currentTab === 'analytics' && <div className="page-scroll"><AnalyticsOverview /></div>}
          {currentTab === 'field_pwa' && page(<FieldCommanderPWA />, 'max-w-4xl')}
          {currentTab === 'admin' && page(<AdminConfig />)}
          {currentTab === 'location_detail' && (
            <div className="page-scroll">
              {selectedLocationId ? (
                <LocationDetail locationId={selectedLocationId} onBack={() => setCurrentTab('map')} />
              ) : (
                <div className="p-6 text-sm">
                  Select a base on the map first.{' '}
                  <button type="button" className="link-btn" onClick={() => setCurrentTab('map')}>Open the map</button>
                </div>
              )}
            </div>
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
