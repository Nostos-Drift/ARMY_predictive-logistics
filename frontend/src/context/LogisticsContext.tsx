import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { api, getStoredAuth, UserSession } from '../api/client';
import { LocationItem, DoSSummary, RoadEdge, FleetVehicle, OperationalAlert, MapTileMode } from '../types';

export type NavTab =
  | 'map'
  | 'inventory'
  | 'forecasting'
  | 'network'
  | 'plans'
  | 'scenarios'
  | 'prepositioning'
  | 'field_pwa'
  | 'admin'
  | 'location_detail';

interface LogisticsContextType {
  // Theme & Session
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  session: UserSession | null;
  setSession: (s: UserSession | null) => void;
  logout: () => void;

  // Active View & Filters
  currentTab: NavTab;
  setCurrentTab: (tab: NavTab) => void;
  selectedLocationId: string | null;
  setSelectedLocationId: (id: string | null) => void;
  selectedClassId: string;
  setSelectedClassId: (cls: string) => void;

  // Timeline State
  timelineDay: number;
  setTimelineDay: (day: number | ((prev: number) => number)) => void;
  isTimelinePlaying: boolean;
  setIsTimelinePlaying: (playing: boolean | ((prev: boolean) => boolean)) => void;

  // Map Controls
  mapTileMode: MapTileMode;
  setMapTileMode: (mode: MapTileMode) => void;
  showWeatherOverlay: boolean;
  setShowWeatherOverlay: (show: boolean | ((prev: boolean) => boolean)) => void;
  showConvoyTrails: boolean;
  setShowConvoyTrails: (show: boolean | ((prev: boolean) => boolean)) => void;

  // UI Drawers & Modals
  isAlertsOpen: boolean;
  setIsAlertsOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  isQuickDrawerOpen: boolean;
  setIsQuickDrawerOpen: (open: boolean) => void;
  actionNotice: string | null;
  setActionNotice: (msg: string | null) => void;

  // Data
  locations: LocationItem[];
  dosData: DoSSummary | null;
  roadEdges: RoadEdge[];
  vehicles: FleetVehicle[];
  alerts: OperationalAlert[];
  dashboardData: any | null;
  loading: boolean;
  refreshData: () => Promise<void>;

  // Actions
  ackAlert: (alertId: string) => Promise<void>;
  injectRoadClosure: (edgeId?: string) => Promise<void>;
  injectFuelLeak: (locId?: string) => Promise<void>;
  resetSimulation: () => Promise<void>;
  flyToLocation: (locId: string) => void;
}

const LogisticsContext = createContext<LogisticsContextType | undefined>(undefined);

export const LogisticsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Theme initialization
  const [theme, setThemeState] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('tactical_theme') as 'dark' | 'light') || 'light';
  });

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setThemeState(next);
    localStorage.setItem('tactical_theme', next);
    document.documentElement.setAttribute('data-theme', next);
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Auth session
  const [session, setSession] = useState<UserSession | null>(getStoredAuth());

  // Listen for auth expiration or unauthenticated status
  useEffect(() => {
    const handleAuthExpired = () => {
      setSession(null);
      setLocations([]);
      setDosData(null);
      setRoadEdges([]);
      setVehicles([]);
      setAlerts([]);
    };
    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, []);

  // Navigation & selection
  const [currentTab, setCurrentTab] = useState<NavTab>('map');
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
  const [selectedClassId, setSelectedClassId] = useState<string>('all');

  // Timeline
  const [timelineDay, setTimelineDay] = useState<number>(0);
  const [isTimelinePlaying, setIsTimelinePlaying] = useState<boolean>(false);

  // Map preferences
  const [mapTileMode, setMapTileMode] = useState<MapTileMode>('terrain');
  const [showWeatherOverlay, setShowWeatherOverlay] = useState<boolean>(true);
  const [showConvoyTrails, setShowConvoyTrails] = useState<boolean>(true);

  // Drawers
  const [isAlertsOpen, setIsAlertsOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isQuickDrawerOpen, setIsQuickDrawerOpen] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Datasets
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [dosData, setDosData] = useState<DoSSummary | null>(null);
  const [roadEdges, setRoadEdges] = useState<RoadEdge[]>([]);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [alerts, setAlerts] = useState<OperationalAlert[]>([]);
  const [dashboardData, setDashboardData] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshData = useCallback(async () => {
    try {
      const [locs, dos, roads, vehs, alrts, dash] = await Promise.all([
        api.getLocations().catch(() => []),
        api.getDoS().catch(() => null),
        api.getRoutes().catch(() => []),
        api.getVehicles().catch(() => []),
        api.getAlerts().catch(() => []),
        api.getDashboardSummary().catch(() => null),
      ]);
      setLocations(locs || []);
      setDosData(dos || null);
      setRoadEdges(roads || []);
      setVehicles(vehs || []);
      setAlerts(alrts || []);
      setDashboardData(dash || null);
    } catch (err: any) {
      if (err?.message === 'Not authenticated' || err?.message?.includes('credentials')) {
        setSession(null);
      }
      console.error('Failed refreshing tactical data', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session) {
      refreshData();
      const interval = setInterval(refreshData, 6000);
      return () => clearInterval(interval);
    }
  }, [session, refreshData]);

  // Handle timeline playback
  useEffect(() => {
    if (!isTimelinePlaying) return;
    const timer = setInterval(() => {
      setTimelineDay((prev) => (prev >= 28 ? 0 : prev + 1));
    }, 1200);
    return () => clearInterval(timer);
  }, [isTimelinePlaying]);

  const logout = () => {
    api.logout();
    setSession(null);
    setLocations([]);
    setDosData(null);
    setRoadEdges([]);
    setVehicles([]);
    setAlerts([]);
  };

  const ackAlert = async (alertId: string) => {
    try {
      await api.ackAlert(alertId);
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, is_acknowledged: true, acknowledged_by: session?.name || 'You' } : a))
      );
      setActionNotice('Alert operational status acknowledged.');
      setTimeout(() => setActionNotice(null), 3000);
    } catch (err: any) {
      alert(`Acknowledgment error: ${err.message}`);
    }
  };

  const injectRoadClosure = async (edgeId: string = 'edge_kestrel_pass') => {
    try {
      const res = await api.injectRoadClosure(edgeId);
      setActionNotice(res.message);
      await refreshData();
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const injectFuelLeak = async (locId: string = 'post_delta') => {
    try {
      const res = await api.injectFuelLeak(locId);
      setActionNotice(res.message);
      await refreshData();
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const resetSimulation = async () => {
    try {
      const res = await api.resetSimulation();
      setTimelineDay(0);
      setIsTimelinePlaying(false);
      setActionNotice(res.message);
      await refreshData();
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  const flyToLocation = (locId: string) => {
    setSelectedLocationId(locId);
    setIsQuickDrawerOpen(true);
    if (currentTab !== 'map') {
      setCurrentTab('map');
    }
  };

  return (
    <LogisticsContext.Provider
      value={{
        theme,
        toggleTheme,
        session,
        setSession,
        logout,
        currentTab,
        setCurrentTab,
        selectedLocationId,
        setSelectedLocationId,
        selectedClassId,
        setSelectedClassId,
        timelineDay,
        setTimelineDay,
        isTimelinePlaying,
        setIsTimelinePlaying,
        mapTileMode,
        setMapTileMode,
        showWeatherOverlay,
        setShowWeatherOverlay,
        showConvoyTrails,
        setShowConvoyTrails,
        isAlertsOpen,
        setIsAlertsOpen,
        isSearchOpen,
        setIsSearchOpen,
        isQuickDrawerOpen,
        setIsQuickDrawerOpen,
        actionNotice,
        setActionNotice,
        locations,
        dosData,
        roadEdges,
        vehicles,
        alerts,
        dashboardData,
        loading,
        refreshData,
        ackAlert,
        injectRoadClosure,
        injectFuelLeak,
        resetSimulation,
        flyToLocation,
      }}
    >
      {children}
    </LogisticsContext.Provider>
  );
};

export const useLogistics = () => {
  const context = useContext(LogisticsContext);
  if (!context) {
    throw new Error('useLogistics must be used within a LogisticsProvider');
  }
  return context;
};
