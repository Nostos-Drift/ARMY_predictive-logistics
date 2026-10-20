import type {
  BaseInventory, BaseStatus, ProposalAction, Recommendation, SupplyFacility, SupplyProposal, VerifyResult,
} from '../types/supply';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8001/api/v1';

/** Error carrying the backend's structured error body ({error, code, detail, ...extra}). */
export class ApiError extends Error {
  status: number;
  code: string;
  body: Record<string, any>;
  constructor(message: string, status: number, code: string, body: Record<string, any>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

const errorMessage = (body: any, fallback: string): string => {
  const detail = body?.detail ?? body?.error;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    // FastAPI validation errors
    return detail.map((d: any) => `${(d.loc || []).slice(1).join('.')}: ${d.msg}`).join('; ') || fallback;
  }
  return fallback;
};

export interface UserSession {
  token: string;
  role: 'planner' | 'field_commander' | 'admin';
  username: string;
  name: string;
  location_id?: string;
}

export const getStoredAuth = (): UserSession | null => {
  const data = localStorage.getItem('tactical_auth');
  return data ? JSON.parse(data) : null;
};

export const setStoredAuth = (session: UserSession | null) => {
  if (session) {
    localStorage.setItem('tactical_auth', JSON.stringify(session));
  } else {
    localStorage.removeItem('tactical_auth');
  }
};

export const notifyAuthExpired = () => {
  setStoredAuth(null);
  window.dispatchEvent(new CustomEvent('auth:expired'));
};

async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const auth = getStoredAuth();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (auth?.token) {
    headers['Authorization'] = `Bearer ${auth.token}`;
  } else if (!endpoint.includes('/auth/login') && !endpoint.includes('/health')) {
    notifyAuthExpired();
    throw new Error('Not authenticated');
  }

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    if (!res.ok) {
      if (res.status === 401) {
        notifyAuthExpired();
      }
      const body = await res.json().catch(() => ({ detail: res.statusText }));
      throw new ApiError(errorMessage(body, 'API request failed'), res.status, body?.code || 'HTTP_ERROR', body || {});
    }

    return await res.json();
  } catch (error) {
    // If network fetch fails and user is recording offline changes
    const aborted = (error as any)?.name === 'AbortError';
    if (!aborted && !navigator.onLine && options.method && options.method !== 'GET' && !endpoint.startsWith('/supply')) {
      queueOfflineAction({ endpoint, options });
    }
    throw error;
  }
}

// Offline queue storage
const OFFLINE_QUEUE_KEY = 'tactical_offline_queue';

function queueOfflineAction(action: { endpoint: string; options: RequestInit }) {
  const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  queue.push({ ...action, queuedAt: new Date().toISOString() });
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
}

export function getOfflineQueueCount(): number {
  const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  return queue.length;
}

export async function flushOfflineQueue(): Promise<number> {
  const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  if (queue.length === 0) return 0;

  let successCount = 0;
  for (const item of queue) {
    try {
      await apiRequest(item.endpoint, item.options);
      successCount++;
    } catch (e) {
      console.warn('Offline flush failed for item', item, e);
    }
  }

  localStorage.removeItem(OFFLINE_QUEUE_KEY);
  return successCount;
}

export const api = {
  // Auth
  login: async (username: string, password: string) => {
    const data = await apiRequest<{
      access_token: string;
      role: 'planner' | 'field_commander' | 'admin';
      username: string;
      name: string;
      location_id?: string;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    const session: UserSession = {
      token: data.access_token,
      role: data.role,
      username: data.username,
      name: data.name,
      location_id: data.location_id,
    };
    setStoredAuth(session);
    return session;
  },
  logout: () => {
    notifyAuthExpired();
  },

  // Locations & Status
  getLocations: () => apiRequest<any[]>('/locations'),
  getLocationStatus: (locId: string) => apiRequest<any>(`/locations/${locId}/status`),

  // DoS
  getDoS: () => apiRequest<any>('/dos'),

  // Forecast
  getForecast: (locationId: string, classId: string, horizonDays: number = 14) => {
    const cid = classId === 'ammo' ? 'ammunition' : classId;
    return apiRequest<any>(`/forecast?location_id=${locationId}&class_id=${cid}&horizon_days=${horizonDays}`);
  },

  // Stock
  getStock: (locationId?: string, classId?: string) => {
    const cid = classId === 'ammo' ? 'ammunition' : classId;
    return apiRequest<any[]>(`/stock?${locationId ? `location_id=${locationId}&` : ''}${cid ? `class_id=${cid}` : ''}`);
  },
  postManualStock: (locationId: string, classId: string, quantity: number) => {
    const cid = classId === 'ammo' ? 'ammunition' : classId;
    return apiRequest<any>('/stock/manual', {
      method: 'POST',
      body: JSON.stringify({ location_id: locationId, class_id: cid, quantity }),
    });
  },

  // Alerts
  getAlerts: () => apiRequest<any[]>('/alerts'),
  ackAlert: (alertId: string) =>
    apiRequest<any>(`/alerts/${alertId}/ack`, {
      method: 'POST',
    }),

  // Routes & Vehicles
  getRoutes: async () => {
    const data = await apiRequest<any[]>('/routes');
    return (data || []).map((e) => ({
      ...e,
      id: e.id || e.edge_id,
      name: e.name || e.edge_name || e.id || 'Corridor',
      length_km: e.length_km ?? e.distance_km ?? 45,
      transit_time_hrs: e.transit_time_hrs ?? (e.length_km ? Math.max(1, Math.round(e.length_km / (e.base_speed_kph || 25))) : 3),
    }));
  },
  getVehicles: () => apiRequest<any[]>('/vehicles'),

  // Movement Plans
  generatePlan: (targetLocations?: string[], urgencyFilter: string = 'all') =>
    apiRequest<any>('/plan/generate', {
      method: 'POST',
      body: JSON.stringify({ target_locations: targetLocations, urgency_filter: urgencyFilter }),
    }),
  getPlans: () => apiRequest<any[]>('/plan'),
  getPlan: (planId: string) => apiRequest<any>(`/plan/${planId}`),
  approvePlan: (planId: string) =>
    apiRequest<any>(`/plan/${planId}/approve`, {
      method: 'POST',
    }),

  // Scenarios
  runScenario: (payload: {
    name: string;
    closed_edge_ids: string[];
    strength_multiplier_pct: number;
    convoy_delay_days: number;
    temp_drop_c: number;
    disabled_modes: string[];
  }) =>
    apiRequest<any>('/scenario/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getScenarios: () => apiRequest<any[]>('/scenario'),

  // Prepositioning
  getPrepositioning: (horizonWeeks: number = 12) =>
    apiRequest<any>(`/prepositioning?horizon_weeks=${horizonWeeks}`),

  // Analytics
  getDashboardSummary: () => apiRequest<any>('/analytics/dashboard'),
  getForecastAccuracy: () => apiRequest<any[]>('/analytics/forecast-accuracy'),
  retrainModels: () =>
    apiRequest<any>('/models/retrain', {
      method: 'POST',
    }),

  // Demo Simulation Injections
  injectRoadClosure: (edgeId: string = 'edge_kestrel_pass') =>
    apiRequest<any>('/demo/inject', {
      method: 'POST',
      body: JSON.stringify({ event_type: 'road_closure', target_edge_id: edgeId }),
    }),
  injectFuelLeak: (locationId: string = 'post_delta') =>
    apiRequest<any>('/demo/inject', {
      method: 'POST',
      body: JSON.stringify({ event_type: 'fuel_leak', target_location_id: locationId }),
    }),
  resetSimulation: () => apiRequest<any>('/demo/reset', { method: 'POST' }),

  // Config & Logs
  getConfig: () => apiRequest<any[]>('/admin/config'),
  getAuditLogs: () => apiRequest<any[]>('/admin/audit'),

  // Connected inventory network (synthetic canteens, recommendations, proposals)
  getFacilities: () => apiRequest<SupplyFacility[]>('/supply/facilities'),
  updateFacilityInventory: (
    facilityId: string,
    classId: string,
    body: { on_hand?: number; reserved?: number; protected_minimum?: number; mark_counted?: boolean },
  ) =>
    apiRequest<SupplyFacility>(`/supply/facilities/${encodeURIComponent(facilityId)}/inventory/${encodeURIComponent(classId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  getBaseStatuses: () => apiRequest<BaseStatus[]>('/supply/bases/status'),
  getBaseInventory: (locationId: string, signal?: AbortSignal) =>
    apiRequest<BaseInventory>(`/supply/bases/${encodeURIComponent(locationId)}/inventory`, { signal }),
  getRecommendation: (
    body: { base_location_id: string; class_id: string; preferred_facility_id?: string | null },
    signal?: AbortSignal,
  ) =>
    apiRequest<Recommendation>('/supply/recommendations', { method: 'POST', body: JSON.stringify(body), signal }),
  verifyRecommendation: (rec: Recommendation, signal?: AbortSignal) =>
    apiRequest<VerifyResult>('/supply/recommendations/verify', {
      method: 'POST',
      signal,
      body: JSON.stringify({
        base_location_id: rec.base.id,
        class_id: rec.item.class_id,
        inventory_fingerprint: rec.inventory_fingerprint,
        fingerprint_components: rec.fingerprint_components,
      }),
    }),
  createProposal: (rec: Recommendation, idempotencyKey: string) =>
    apiRequest<SupplyProposal>('/supply/proposals', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({
        base_location_id: rec.base.id,
        class_id: rec.item.class_id,
        inventory_fingerprint: rec.inventory_fingerprint,
        fingerprint_components: rec.fingerprint_components,
        preferred_facility_id: rec.preferred_facility_id,
      }),
    }),
  getProposals: (params: { base_location_id?: string; status?: string } = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return apiRequest<SupplyProposal[]>(`/supply/proposals${q ? `?${q}` : ''}`);
  },
  getProposal: (proposalId: string, signal?: AbortSignal) =>
    apiRequest<SupplyProposal>(`/supply/proposals/${encodeURIComponent(proposalId)}`, { signal }),
  decideProposal: (proposalId: string, action: ProposalAction, note?: string) =>
    apiRequest<SupplyProposal>(`/supply/proposals/${encodeURIComponent(proposalId)}/${action}`, {
      method: 'POST',
      body: note ? JSON.stringify({ note }) : undefined,
    }),
};
