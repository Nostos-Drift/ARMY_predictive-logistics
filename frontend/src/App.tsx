import React, { useState, useEffect } from 'react';
import {
  Shield,
  LayoutDashboard,
  Truck,
  Sliders,
  Warehouse,
  Smartphone,
  Settings,
  LogOut,
  Radio,
  Bell
} from 'lucide-react';
import { getStoredAuth, api, UserSession } from './api/client';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { LocationDetail } from './pages/LocationDetail';
import { MovementPlans } from './pages/MovementPlans';
import { ScenarioSimulator } from './pages/ScenarioSimulator';
import { Prepositioning } from './pages/Prepositioning';
import { FieldCommanderPWA } from './pages/FieldCommanderPWA';
import { AdminConfig } from './pages/AdminConfig';

type Tab = 'dashboard' | 'location_detail' | 'plans' | 'scenarios' | 'prepositioning' | 'field_pwa' | 'admin';

export default function App() {
  const [session, setSession] = useState<UserSession | null>(getStoredAuth());
  const [currentTab, setCurrentTab] = useState<Tab>('dashboard');
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
  const [wsNotice, setWsNotice] = useState<string | null>(null);

  // Auto-route based on role on initial login
  useEffect(() => {
    if (session) {
      if (session.role === 'field_commander') {
        setCurrentTab('field_pwa');
      } else if (session.role === 'admin') {
        setCurrentTab('admin');
      } else {
        setCurrentTab('dashboard');
      }
    }
  }, [session?.username]);

  // WebSocket live notification feed
  useEffect(() => {
    const wsUrl = (import.meta.env.VITE_WS_URL || import.meta.env.VITE_API_URL || 'http://localhost:8001')
      .replace('http://', 'ws://')
      .replace('https://', 'wss://')
      .replace('/api/v1', '') + '/api/v1/ws/live';

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'NEW_ALERT') {
            setWsNotice(`ALERT: ${msg.data.message}`);
            setTimeout(() => setWsNotice(null), 5000);
          } else if (msg.type === 'STOCK_UPDATE') {
            setWsNotice(`IoT Update: ${msg.data.location_id} stock refreshed.`);
            setTimeout(() => setWsNotice(null), 3000);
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
  }, []);

  const handleLogout = () => {
    api.logout();
    setSession(null);
  };

  const handleSelectLocation = (locId: string) => {
    setSelectedLocationId(locId);
    setCurrentTab('location_detail');
  };

  if (!session) {
    return <Login onLoginSuccess={setSession} />;
  }

  return (
    <div className="min-h-screen bg-command-bg text-slate-100 flex flex-col font-sans">
      {/* Top Tactical Command HUD Navigation */}
      <header className="sticky top-0 z-50 bg-command-card/95 backdrop-blur-md border-b border-command-border px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2">
            <div className="p-1.5 bg-sky-500/20 text-sky-400 rounded-lg border border-sky-500/30">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <span className="font-mono font-bold text-sm tracking-wider text-slate-100 flex items-center gap-1.5">
                <span>PREDICTIVE LOGISTICS COP</span>
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              </span>
              <span className="text-[10px] text-slate-400 font-mono block">Tactical Forward Formations</span>
            </div>
          </div>

          <div className="hidden md:flex items-center space-x-1 pl-4 border-l border-command-border">
            <button
              onClick={() => setCurrentTab('dashboard')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center space-x-1.5 ${
                currentTab === 'dashboard' ? 'bg-sky-600 text-white font-semibold' : 'text-slate-300 hover:bg-command-hover'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>COP Dashboard</span>
            </button>

            <button
              onClick={() => setCurrentTab('plans')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center space-x-1.5 ${
                currentTab === 'plans' ? 'bg-sky-600 text-white font-semibold' : 'text-slate-300 hover:bg-command-hover'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Movement Plans</span>
            </button>

            <button
              onClick={() => setCurrentTab('scenarios')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center space-x-1.5 ${
                currentTab === 'scenarios' ? 'bg-sky-600 text-white font-semibold' : 'text-slate-300 hover:bg-command-hover'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>What-If Simulator</span>
            </button>

            <button
              onClick={() => setCurrentTab('prepositioning')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center space-x-1.5 ${
                currentTab === 'prepositioning' ? 'bg-sky-600 text-white font-semibold' : 'text-slate-300 hover:bg-command-hover'
              }`}
            >
              <Warehouse className="w-3.5 h-3.5" />
              <span>Pre-Positioning</span>
            </button>

            <button
              onClick={() => setCurrentTab('field_pwa')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center space-x-1.5 ${
                currentTab === 'field_pwa' ? 'bg-emerald-600 text-white font-semibold' : 'text-slate-300 hover:bg-command-hover'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Field PWA (Post Alpha)</span>
            </button>

            <button
              onClick={() => setCurrentTab('admin')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition flex items-center space-x-1.5 ${
                currentTab === 'admin' ? 'bg-purple-600 text-white font-semibold' : 'text-slate-300 hover:bg-command-hover'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          </div>
        </div>

        {/* User profile & session badge */}
        <div className="flex items-center space-x-3">
          <div className="text-right hidden sm:block">
            <div className="text-xs font-semibold text-slate-200">{session.name}</div>
            <div className="text-[10px] text-slate-400 font-mono capitalize">
              Role: <strong className="text-sky-400">{session.role.replace('_', ' ')}</strong>
            </div>
          </div>

          <button
            onClick={handleLogout}
            title="Log Out"
            className="p-2 text-slate-400 hover:text-red-400 hover:bg-command-hover rounded-lg transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Live WebSocket Toast Banner */}
      {wsNotice && (
        <div className="bg-sky-900 border-b border-sky-600 text-sky-100 text-xs px-4 py-2 flex items-center space-x-2 font-mono animate-fade-in shadow-md">
          <Radio className="w-4 h-4 text-sky-300 animate-pulse flex-shrink-0" />
          <span>{wsNotice}</span>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
        {currentTab === 'dashboard' && (
          <Dashboard
            onSelectLocation={handleSelectLocation}
            onNavigateToPlans={() => setCurrentTab('plans')}
          />
        )}

        {currentTab === 'location_detail' && selectedLocationId && (
          <LocationDetail
            locationId={selectedLocationId}
            onBack={() => setCurrentTab('dashboard')}
          />
        )}

        {currentTab === 'plans' && <MovementPlans />}

        {currentTab === 'scenarios' && <ScenarioSimulator />}

        {currentTab === 'prepositioning' && <Prepositioning />}

        {currentTab === 'field_pwa' && <FieldCommanderPWA />}

        {currentTab === 'admin' && <AdminConfig />}
      </main>
    </div>
  );
}
