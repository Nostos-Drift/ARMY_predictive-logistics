import React, {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, ReactNode,
} from 'react';
import { api, ApiError, getStoredAuth, UserSession } from '../api/client';
import { LocationItem, DoSSummary, RoadEdge, FleetVehicle, OperationalAlert, MapTileMode } from '../types';
import type { BaseStatus, ProposalAction, Recommendation, SupplyFacility, SupplyProposal } from '../types/supply';
import { initialMapState, mapReducer, MapState } from '../state/mapState';
import { BasemapId, loadStoredBasemap, storeBasemap } from '../map/basemaps';

export type NavTab =
  | 'map'
  | 'inventory'
  | 'canteens'
  | 'forecasting'
  | 'network'
  | 'plans'
  | 'scenarios'
  | 'prepositioning'
  | 'analytics'
  | 'field_pwa'
  | 'admin'
  | 'location_detail';

export interface ConnectionState {
  status: 'connecting' | 'online' | 'degraded' | 'offline';
  lastSuccessAt: Date | null;
  failedEndpoints: string[];
}

export interface MapOverlays {
  canteens: boolean;
  corridors: boolean;
}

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
  selectedLocationId: string | null; // derived from mapState (single source of truth)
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
  basemap: BasemapId;
  setBasemap: (id: BasemapId) => void;
  overlays: MapOverlays;
  setOverlay: (key: keyof MapOverlays, value: boolean) => void;
  showWeatherOverlay: boolean;
  setShowWeatherOverlay: (show: boolean | ((prev: boolean) => boolean)) => void;
  showConvoyTrails: boolean;
  setShowConvoyTrails: (show: boolean | ((prev: boolean) => boolean)) => void;

  // Map workspace state machine
  mapState: MapState;
  selectBase: (id: string, opts?: { focus?: boolean }) => void;
  focusFacility: (id: string) => void;
  closeBasePanel: () => void;
  findSupply: (classId: string, preferredFacilityId?: string | null) => void;
  clearSupply: () => void;
  submitProposal: () => Promise<void>;
  openProposal: (proposalId: string) => Promise<void>;
  showProposalOnMap: (proposal: SupplyProposal) => void;
  decideProposal: (action: ProposalAction) => Promise<void>;
  supplyActionPending: boolean;
  supplyActionError: string | null;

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
  baseStatuses: Record<string, BaseStatus>;
  facilities: SupplyFacility[];
  loading: boolean;
  connection: ConnectionState;
  dataVersion: number; // bumps whenever backend data may have changed (poll or push)
  refreshData: () => Promise<void>;

  // Actions
  ackAlert: (alertId: string) => Promise<void>;
  injectRoadClosure: (edgeId?: string) => Promise<void>;
  injectFuelLeak: (locId?: string) => Promise<void>;
  resetSimulation: () => Promise<void>;
  flyToLocation: (locId: string) => void;
}

const LogisticsContext = createContext<LogisticsContextType | undefined>(undefined);

const readBool = (key: string, fallback: boolean): boolean => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === 'true';
  } catch {
    return fallback;
  }
};

const writeBool = (key: string, value: boolean) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* storage unavailable: preference is not persisted */
  }
};

const newKey = () =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const VERIFY_INTERVAL_MS = 8000;
const REFRESH_INTERVAL_MS = 6000;

export const LogisticsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // The interface is designed and verified as a light theme only; the old dark
  // palette only covered part of the components, so it is not offered.
  const theme = 'light' as const;
  const toggleTheme = () => undefined;
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'light');
  }, []);

  // Auth session
  const [session, setSession] = useState<UserSession | null>(getStoredAuth());

  // Navigation & map state
  const [currentTab, setCurrentTab] = useState<NavTab>('map');
  const [mapState, dispatch] = useReducer(mapReducer, initialMapState);
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const selectedLocationId = mapState.view.kind === 'base' ? mapState.view.baseId : null;

  // Timeline
  const [timelineDay, setTimelineDay] = useState<number>(0);
  const [isTimelinePlaying, setIsTimelinePlaying] = useState<boolean>(false);

  // Map preferences (per-viewer conveniences)
  const [basemap, setBasemapState] = useState<BasemapId>(() => loadStoredBasemap());
  const setBasemap = useCallback((id: BasemapId) => {
    setBasemapState(id);
    storeBasemap(id);
  }, []);
  const [overlays, setOverlays] = useState<MapOverlays>(() => ({
    canteens: readBool('ops_overlay_canteens', false),
    corridors: readBool('ops_overlay_corridors', false),
  }));
  const setOverlay = useCallback((key: keyof MapOverlays, value: boolean) => {
    setOverlays((prev) => ({ ...prev, [key]: value }));
    writeBool(`ops_overlay_${key}`, value);
  }, []);
  const [mapTileMode, setMapTileMode] = useState<MapTileMode>('terrain');
  const [showWeatherOverlay, setShowWeatherOverlay] = useState<boolean>(true);
  const [showConvoyTrails, setShowConvoyTrails] = useState<boolean>(true);

  // Drawers
  const [isAlertsOpen, setIsAlertsOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Datasets
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [dosData, setDosData] = useState<DoSSummary | null>(null);
  const [roadEdges, setRoadEdges] = useState<RoadEdge[]>([]);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [alerts, setAlerts] = useState<OperationalAlert[]>([]);
  const [dashboardData, setDashboardData] = useState<any | null>(null);
  const [baseStatusList, setBaseStatusList] = useState<BaseStatus[]>([]);
  const [facilities, setFacilities] = useState<SupplyFacility[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [connection, setConnection] = useState<ConnectionState>({ status: 'connecting', lastSuccessAt: null, failedEndpoints: [] });
  const [dataVersion, setDataVersion] = useState(0);

  const clearData = useCallback(() => {
    setLocations([]);
    setDosData(null);
    setRoadEdges([]);
    setVehicles([]);
    setAlerts([]);
    setBaseStatusList([]);
    setFacilities([]);
    dispatch({ type: 'CLOSE_PANEL' });
  }, []);

  // Listen for auth expiration or unauthenticated status
  useEffect(() => {
    const handleAuthExpired = () => {
      setSession(null);
      clearData();
    };
    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, [clearData]);

  const refreshInFlight = useRef(false);
  const refreshData = useCallback(async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    const failed: string[] = [];
    const guard = <T,>(name: string, p: Promise<T>, fallback: T) =>
      p.catch((err) => {
        failed.push(name);
        if (err?.status === 401) setSession(null);
        return fallback;
      });
    try {
      const [locs, dos, roads, vehs, alrts, dash, statuses, facs] = await Promise.all([
        guard('locations', api.getLocations(), null as any),
        guard('dos', api.getDoS(), null),
        guard('routes', api.getRoutes(), null as any),
        guard('vehicles', api.getVehicles(), null as any),
        guard('alerts', api.getAlerts(), null as any),
        guard('analytics', api.getDashboardSummary(), null),
        guard('supply-status', api.getBaseStatuses(), null as any),
        guard('facilities', api.getFacilities(), null as any),
      ]);
      // Keep the last good data for an endpoint that failed this round; the
      // header reports the degraded state instead of silently emptying the map.
      if (locs) setLocations(locs);
      if (dos) setDosData(dos);
      if (roads) setRoadEdges(roads);
      if (vehs) setVehicles(vehs);
      if (alrts) setAlerts(alrts);
      if (dash) setDashboardData(dash);
      if (statuses) setBaseStatusList(statuses);
      if (facs) setFacilities(facs);
      setConnection((prev) => ({
        status: failed.length === 0 ? 'online' : failed.length >= 8 ? 'offline' : 'degraded',
        lastSuccessAt: failed.length >= 8 ? prev.lastSuccessAt : new Date(),
        failedEndpoints: failed,
      }));
      setDataVersion((v) => v + 1);
    } finally {
      refreshInFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    refreshData();
    const interval = setInterval(refreshData, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [session, refreshData]);

  // Live WebSocket feed: refresh promptly on backend pushes
  useEffect(() => {
    if (!session) return;
    const wsUrl = import.meta.env.VITE_WS_URL ||
      (import.meta.env.VITE_API_URL
        ? import.meta.env.VITE_API_URL.replace('http://', 'ws://').replace('https://', 'wss://').replace(/\/api\/v1\/?$/, '') + '/api/v1/ws/live'
        : 'ws://localhost:8001/api/v1/ws/live');
    let ws: WebSocket | null = null;
    let closed = false;
    try {
      ws = new WebSocket(`${wsUrl}${wsUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(session.token)}`);
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'NEW_ALERT') {
            setActionNotice(`Alert: ${msg.data.message}`);
          }
          if (['NEW_ALERT', 'STOCK_UPDATE', 'DOS_UPDATE', 'SUPPLY_UPDATE'].includes(msg.type) && !closed) {
            refreshData();
          }
        } catch {
          /* ignore malformed frames */
        }
      };
    } catch (e) {
      console.warn('WebSocket unavailable; relying on polling', e);
    }
    return () => {
      closed = true;
      if (ws) ws.close();
    };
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
    clearData();
  };

  const notify = useCallback((msg: string, ms = 4000) => {
    setActionNotice(msg);
    window.setTimeout(() => setActionNotice((cur) => (cur === msg ? null : cur)), ms);
  }, []);

  const ackAlert = async (alertId: string) => {
    try {
      const updated = await api.ackAlert(alertId);
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, ...updated } : a)));
      notify('Alert acknowledged.', 3000);
    } catch (err: any) {
      notify(`Could not acknowledge alert: ${err.message}`);
    }
  };

  const injectRoadClosure = async (edgeId?: string) => {
    try {
      const res = await api.injectRoadClosure(edgeId);
      notify(res.message);
      await refreshData();
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  const injectFuelLeak = async (locId?: string) => {
    try {
      const res = await api.injectFuelLeak(locId);
      notify(res.message);
      await refreshData();
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  const resetSimulation = async () => {
    try {
      const res = await api.resetSimulation();
      setTimelineDay(0);
      setIsTimelinePlaying(false);
      dispatch({ type: 'SUPPLY_CLEAR' });
      notify(res.message);
      await refreshData();
    } catch (err: any) {
      notify(`Error: ${err.message}`);
    }
  };

  // ------------------------------------------------------------------ map workspace actions

  const mapStateRef = useRef(mapState);
  useLayoutEffect(() => {
    mapStateRef.current = mapState; // read by async actions; updated before any event can fire
  }, [mapState]);
  const requestCounter = useRef(1);
  const supplyAbort = useRef<AbortController | null>(null);
  const idempotencyKeys = useRef(new WeakMap<Recommendation, string>());
  const [supplyActionPending, setSupplyActionPending] = useState(false);
  const [supplyActionError, setSupplyActionError] = useState<string | null>(null);

  const abortSupply = () => {
    supplyAbort.current?.abort();
    supplyAbort.current = null;
  };

  const selectBase = useCallback((id: string, opts?: { focus?: boolean }) => {
    const view = mapStateRef.current.view;
    if (!(view.kind === 'base' && view.baseId === id)) {
      abortSupply();
      setSupplyActionError(null);
    }
    dispatch({ type: 'SELECT_BASE', baseId: id, focus: opts?.focus });
  }, []);

  const focusFacility = useCallback((id: string) => {
    dispatch({ type: 'FOCUS_FACILITY', facilityId: id });
  }, []);

  const closeBasePanel = useCallback(() => {
    abortSupply();
    setSupplyActionError(null);
    dispatch({ type: 'CLOSE_PANEL' });
  }, []);

  const clearSupply = useCallback(() => {
    abortSupply();
    setSupplyActionError(null);
    dispatch({ type: 'SUPPLY_CLEAR' });
  }, []);

  const findSupply = useCallback((classId: string, preferredFacilityId: string | null = null) => {
    const view = mapStateRef.current.view;
    if (view.kind !== 'base') return;
    abortSupply();
    setSupplyActionError(null);
    const controller = new AbortController();
    supplyAbort.current = controller;
    const requestId = requestCounter.current++;
    dispatch({ type: 'SUPPLY_REQUEST', requestId, classId, preferredFacilityId });
    api.getRecommendation({ base_location_id: view.baseId, class_id: classId, preferred_facility_id: preferredFacilityId }, controller.signal)
      .then((result) => dispatch({ type: 'SUPPLY_SUCCESS', requestId, result }))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        dispatch({
          type: 'SUPPLY_FAILURE', requestId,
          message: err?.message || 'The recommendation service did not respond.',
          code: err instanceof ApiError ? err.code : null,
        });
      });
  }, []);

  const openProposal = useCallback(async (proposalId: string) => {
    const view = mapStateRef.current.view;
    if (view.kind !== 'base') return;
    abortSupply();
    const requestId = requestCounter.current++;
    setSupplyActionError(null);
    try {
      const proposal = await api.getProposal(proposalId);
      dispatch({ type: 'PROPOSAL_SET', requestId, proposal });
    } catch (err: any) {
      setSupplyActionError(err?.message || 'Could not load the proposal.');
    }
  }, []);

  const showProposalOnMap = useCallback((proposal: SupplyProposal) => {
    abortSupply();
    setSupplyActionError(null);
    // no fly-to: the map frames the base and the proposal's canteens itself
    dispatch({ type: 'SELECT_BASE', baseId: proposal.base_location_id });
    dispatch({ type: 'PROPOSAL_SET', requestId: requestCounter.current++, proposal });
    setCurrentTab('map');
  }, []);

  const submitProposal = useCallback(async () => {
    const view = mapStateRef.current.view;
    if (view.kind !== 'base' || view.supply.status !== 'result') return;
    const { result, requestId } = view.supply;
    let key = idempotencyKeys.current.get(result);
    if (!key) {
      key = newKey();
      idempotencyKeys.current.set(result, key);
    }
    setSupplyActionPending(true);
    setSupplyActionError(null);
    try {
      const proposal = await api.createProposal(result, key);
      dispatch({ type: 'PROPOSAL_SET', requestId, proposal });
      notify('Proposal submitted for approval. No stock has been reserved or moved.');
      refreshData();
    } catch (err: any) {
      if (err instanceof ApiError && err.code === 'STALE_RECOMMENDATION') {
        dispatch({ type: 'MARK_STALE', requestId, reasons: err.body?.reasons || [err.message] });
      } else if (err instanceof ApiError && err.code === 'PROPOSAL_ALREADY_PENDING' && err.body?.proposal_id) {
        setSupplyActionError('A proposal for this item is already awaiting approval; showing it instead.');
        const proposal = await api.getProposal(err.body.proposal_id).catch(() => null);
        if (proposal) dispatch({ type: 'PROPOSAL_SET', requestId, proposal });
      } else {
        setSupplyActionError(err?.message || 'The proposal could not be submitted.');
      }
    } finally {
      setSupplyActionPending(false);
    }
  }, [notify, refreshData]);

  const decideProposal = useCallback(async (action: ProposalAction) => {
    const view = mapStateRef.current.view;
    if (view.kind !== 'base' || view.supply.status !== 'proposal') return;
    const { proposal, requestId } = view.supply;
    setSupplyActionPending(true);
    setSupplyActionError(null);
    try {
      const updated = await api.decideProposal(proposal.id, action);
      dispatch({ type: 'PROPOSAL_SET', requestId, proposal: updated, liveStale: null });
      const messages: Record<ProposalAction, string> = {
        approve: 'Proposal approved: canteen stock is reserved in this application (demo workflow, nothing is dispatched).',
        reject: 'Proposal rejected.',
        cancel: 'Proposal cancelled.',
        receive: 'Receipt recorded: canteen stock deducted and base stock updated (demo workflow).',
      };
      notify(messages[action], 5000);
      refreshData();
    } catch (err: any) {
      if (err instanceof ApiError && (err.code === 'STALE_PROPOSAL' || err.code === 'INVALID_TRANSITION' || err.code === 'CONFLICT')) {
        const fresh = await api.getProposal(proposal.id).catch(() => null);
        if (fresh) dispatch({ type: 'PROPOSAL_SET', requestId, proposal: fresh, liveStale: err.body?.reasons || null });
      }
      setSupplyActionError(err?.message || `Could not ${action} the proposal.`);
      refreshData();
    } finally {
      setSupplyActionPending(false);
    }
  }, [notify, refreshData]);

  // While a result or pending proposal is on screen, keep checking that it is still current.
  const supplyKey = mapState.view.kind === 'base' && (mapState.view.supply.status === 'result' || mapState.view.supply.status === 'proposal')
    ? `${mapState.view.supply.status}:${mapState.view.supply.requestId}`
    : null;
  useEffect(() => {
    if (!supplyKey) return;
    let cancelled = false;
    const controller = new AbortController();
    const check = async () => {
      const view = mapStateRef.current.view;
      if (view.kind !== 'base') return;
      const s = view.supply;
      try {
        if (s.status === 'result' && !s.stale && (s.result.outcome === 'full' || s.result.outcome === 'partial' || s.result.outcome === 'unavailable')) {
          const v = await api.verifyRecommendation(s.result, controller.signal);
          if (!cancelled && !v.is_current) dispatch({ type: 'MARK_STALE', requestId: s.requestId, reasons: v.reasons });
        } else if (s.status === 'proposal' && (s.proposal.status === 'pending_approval' || s.proposal.status === 'approved')) {
          const p = await api.getProposal(s.proposal.id, controller.signal);
          if (!cancelled && (p.status !== s.proposal.status || (p.live_check && !p.live_check.is_current) !== Boolean(s.liveStale))) {
            dispatch({ type: 'PROPOSAL_SET', requestId: s.requestId, proposal: p });
          }
        }
      } catch {
        /* transient failure: the next check retries; the header shows connectivity */
      }
    };
    const interval = window.setInterval(check, VERIFY_INTERVAL_MS);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [supplyKey]);

  // Pushes and polls bump dataVersion; re-check promptly when that happens.
  const lastCheckedVersion = useRef(dataVersion);
  useEffect(() => {
    if (!supplyKey || dataVersion === lastCheckedVersion.current) return;
    lastCheckedVersion.current = dataVersion;
    const view = mapStateRef.current.view;
    if (view.kind === 'base' && view.supply.status === 'result' && !view.supply.stale && view.supply.result.outcome !== 'no_shortage') {
      const { result, requestId } = view.supply;
      api.verifyRecommendation(result)
        .then((v) => { if (!v.is_current) dispatch({ type: 'MARK_STALE', requestId, reasons: v.reasons }); })
        .catch(() => undefined);
    }
  }, [dataVersion, supplyKey]);

  const setSelectedLocationId = useCallback((id: string | null) => {
    if (id) selectBase(id);
    else closeBasePanel();
  }, [selectBase, closeBasePanel]);

  const flyToLocation = useCallback((locId: string) => {
    selectBase(locId, { focus: true });
    setCurrentTab('map');
  }, [selectBase]);

  const baseStatuses = useMemo(
    () => Object.fromEntries(baseStatusList.map((s) => [s.location_id, s])),
    [baseStatusList],
  );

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
        basemap,
        setBasemap,
        overlays,
        setOverlay,
        showWeatherOverlay,
        setShowWeatherOverlay,
        showConvoyTrails,
        setShowConvoyTrails,
        mapState,
        selectBase,
        focusFacility,
        closeBasePanel,
        findSupply,
        clearSupply,
        submitProposal,
        openProposal,
        showProposalOnMap,
        decideProposal,
        supplyActionPending,
        supplyActionError,
        isAlertsOpen,
        setIsAlertsOpen,
        isSearchOpen,
        setIsSearchOpen,
        isQuickDrawerOpen: selectedLocationId !== null,
        setIsQuickDrawerOpen: (open: boolean) => { if (!open) closeBasePanel(); },
        actionNotice,
        setActionNotice,
        locations,
        dosData,
        roadEdges,
        vehicles,
        alerts,
        dashboardData,
        baseStatuses,
        facilities,
        loading,
        connection,
        dataVersion,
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
