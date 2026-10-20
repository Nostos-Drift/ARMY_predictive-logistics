// Map workspace state machine.
//
//   idle ──SELECT_BASE──▶ base(supply: none)
//   base ──SUPPLY_REQUEST──▶ base(supply: loading)
//        ◀─SUPPLY_CLEAR── (lines and canteen highlights removed, panel stays open)
//   loading ──SUPPLY_SUCCESS──▶ result ──MARK_STALE──▶ result(stale)
//           ──SUPPLY_FAILURE──▶ error
//   result ──PROPOSAL_SET──▶ proposal (pending / approved / … / stale)
//   any ──SELECT_BASE(other id)──▶ base(supply: none)   (old supply visuals never leak)
//   any ──CLOSE_PANEL──▶ idle
//
// Responses carry the requestId they were issued with; a response for an
// older request (or another base) is ignored, so out-of-order replies can
// never overwrite the current selection.
import type { Recommendation, SupplyProposal } from '../types/supply';

export type SupplyState =
  | { status: 'none' }
  | { status: 'loading'; requestId: number; classId: string; preferredFacilityId: string | null }
  | { status: 'error'; requestId: number; classId: string; preferredFacilityId: string | null; message: string; code: string | null }
  | { status: 'result'; requestId: number; classId: string; result: Recommendation; stale: string[] | null }
  | { status: 'proposal'; requestId: number; classId: string; proposal: SupplyProposal; liveStale: string[] | null };

export type MapView =
  | { kind: 'idle' }
  | { kind: 'base'; baseId: string; supply: SupplyState };

export interface FocusRequest {
  kind: 'base' | 'facility';
  id: string;
  seq: number;
}

export interface MapState {
  view: MapView;
  focus: FocusRequest | null;
}

export type MapAction =
  | { type: 'SELECT_BASE'; baseId: string; focus?: boolean }
  | { type: 'FOCUS_FACILITY'; facilityId: string }
  | { type: 'CLOSE_PANEL' }
  | { type: 'SUPPLY_REQUEST'; requestId: number; classId: string; preferredFacilityId: string | null }
  | { type: 'SUPPLY_SUCCESS'; requestId: number; result: Recommendation }
  | { type: 'SUPPLY_FAILURE'; requestId: number; message: string; code: string | null }
  | { type: 'MARK_STALE'; requestId: number; reasons: string[] }
  | { type: 'PROPOSAL_SET'; requestId: number; proposal: SupplyProposal; liveStale?: string[] | null }
  | { type: 'SUPPLY_CLEAR' };

export const initialMapState: MapState = { view: { kind: 'idle' }, focus: null };

const currentRequestId = (view: MapView): number | null =>
  view.kind === 'base' && view.supply.status !== 'none' ? view.supply.requestId : null;

export function mapReducer(state: MapState, action: MapAction): MapState {
  const { view } = state;
  switch (action.type) {
    case 'SELECT_BASE': {
      const focus = action.focus
        ? { kind: 'base' as const, id: action.baseId, seq: (state.focus?.seq ?? 0) + 1 }
        : state.focus;
      if (view.kind === 'base' && view.baseId === action.baseId) {
        return { ...state, focus };
      }
      return { ...state, focus, view: { kind: 'base', baseId: action.baseId, supply: { status: 'none' } } };
    }
    case 'FOCUS_FACILITY':
      return { ...state, focus: { kind: 'facility', id: action.facilityId, seq: (state.focus?.seq ?? 0) + 1 } };
    case 'CLOSE_PANEL':
      return { ...state, view: { kind: 'idle' } };
    case 'SUPPLY_REQUEST': {
      if (view.kind !== 'base') return state;
      return {
        ...state,
        view: { ...view, supply: { status: 'loading', requestId: action.requestId, classId: action.classId, preferredFacilityId: action.preferredFacilityId } },
      };
    }
    case 'SUPPLY_SUCCESS': {
      if (view.kind !== 'base' || currentRequestId(view) !== action.requestId || view.supply.status !== 'loading') return state;
      if (action.result.base.id !== view.baseId) return state;
      return { ...state, view: { ...view, supply: { status: 'result', requestId: action.requestId, classId: view.supply.classId, result: action.result, stale: null } } };
    }
    case 'SUPPLY_FAILURE': {
      if (view.kind !== 'base' || currentRequestId(view) !== action.requestId || view.supply.status !== 'loading') return state;
      return {
        ...state,
        view: {
          ...view,
          supply: {
            status: 'error', requestId: action.requestId, classId: view.supply.classId,
            preferredFacilityId: view.supply.preferredFacilityId, message: action.message, code: action.code,
          },
        },
      };
    }
    case 'MARK_STALE': {
      if (view.kind !== 'base' || currentRequestId(view) !== action.requestId) return state;
      if (view.supply.status === 'result') {
        return { ...state, view: { ...view, supply: { ...view.supply, stale: action.reasons } } };
      }
      if (view.supply.status === 'proposal') {
        return { ...state, view: { ...view, supply: { ...view.supply, liveStale: action.reasons } } };
      }
      return state;
    }
    case 'PROPOSAL_SET': {
      // The caller passes the current request id (submitting/deciding) or a fresh one (opening a proposal directly).
      if (view.kind !== 'base' || action.proposal.base_location_id !== view.baseId) return state;
      const current = currentRequestId(view);
      if (current !== null && action.requestId < current) return state; // superseded by a newer request
      return {
        ...state,
        view: {
          ...view,
          supply: {
            status: 'proposal', requestId: action.requestId, classId: action.proposal.class_id, proposal: action.proposal,
            liveStale: action.liveStale ?? (action.proposal.live_check && !action.proposal.live_check.is_current ? action.proposal.live_check.reasons : null),
          },
        },
      };
    }
    case 'SUPPLY_CLEAR':
      if (view.kind !== 'base') return state;
      return { ...state, view: { ...view, supply: { status: 'none' } } };
    default:
      return state;
  }
}

/** Facilities whose connections should be drawn for the current view (never anything else). */
export interface SupplyLine {
  facilityId: string;
  lat: number;
  lng: number;
  quantity: number;
  unit: string;
  distanceKm: number;
  label: string;
  stale: boolean; // drawn muted and labelled, never as a current proposal
}

export function activeSupplyLines(view: MapView): SupplyLine[] {
  if (view.kind !== 'base') return [];
  const s = view.supply;
  if (s.status === 'result' && (s.result.outcome === 'full' || s.result.outcome === 'partial')) {
    return s.result.recommended.map((l) => ({
      facilityId: l.facility_id, lat: l.latitude, lng: l.longitude, quantity: l.quantity, unit: l.unit,
      distanceKm: l.distance_km, label: l.code, stale: Boolean(s.stale),
    }));
  }
  if (s.status === 'proposal' && ['pending_approval', 'approved', 'stale'].includes(s.proposal.status)) {
    const stale = s.proposal.status === 'stale' || Boolean(s.liveStale);
    return s.proposal.lines
      .filter((l) => l.latitude != null && l.longitude != null)
      .map((l) => ({
        facilityId: l.facility_id, lat: l.latitude as number, lng: l.longitude as number, quantity: l.quantity,
        unit: l.unit, distanceKm: l.distance_km, label: l.facility_code || l.facility_id, stale,
      }));
  }
  return [];
}
