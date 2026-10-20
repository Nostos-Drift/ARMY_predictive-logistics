import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Building2,
  Package,
  Layers,
  ShieldCheck,
  Lock,
  ArrowUpRight,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Fuel,
  Utensils,
  Droplets,
  HeartPulse,
  Crosshair,
  Battery,
  SlidersHorizontal,
  Check,
  X,
  Warehouse
} from 'lucide-react';
import { api } from '../api/client';
import { useLogistics } from '../context/LogisticsContext';
import type { FacilityInventoryRow, ProposalAction, ProposalStatus, SupplyFacility, SupplyProposal } from '../types/supply';
import { fmtDateTime, fmtQty, PROPOSAL_STATUS, unitLabel } from '../map/presentation';
import { StatusChip } from '../components/map/StatusChip';

const STATUS_FILTERS: Array<{ id: '' | ProposalStatus; label: string }> = [
  { id: '', label: 'All' },
  { id: 'pending_approval', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'received', label: 'Received' },
  { id: 'stale', label: 'Stale' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'cancelled', label: 'Cancelled' },
];

const getClassIcon = (classId: string) => {
  const c = classId.toLowerCase();
  if (c.includes('fuel') || c.includes('pol')) return <Fuel className="w-3.5 h-3.5 text-[#5a6851]" />;
  if (c.includes('ration')) return <Utensils className="w-3.5 h-3.5 text-[#ba834a]" />;
  if (c.includes('water')) return <Droplets className="w-3.5 h-3.5 text-[#3b6b88]" />;
  if (c.includes('med')) return <HeartPulse className="w-3.5 h-3.5 text-[#c0392b]" />;
  if (c.includes('ammo')) return <Crosshair className="w-3.5 h-3.5 text-[#786b59]" />;
  if (c.includes('batt')) return <Battery className="w-3.5 h-3.5 text-[#ba834a]" />;
  return <Package className="w-3.5 h-3.5 text-[#5a6851]" />;
};

const EditRow: React.FC<{
  facility: SupplyFacility;
  row: FacilityInventoryRow;
  canEdit: boolean;
  onSaved: () => void;
}> = ({ facility, row, canEdit, onSaved }) => {
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState({
    on_hand: String(row.on_hand),
    reserved: String(row.reserved),
    protected_minimum: String(row.protected_minimum),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (markCounted = false) => {
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, number | boolean> = { mark_counted: markCounted };
      if (editing) {
        for (const k of ['on_hand', 'reserved', 'protected_minimum'] as const) {
          const n = Number(values[k]);
          if (!Number.isFinite(n) || n < 0) throw new Error(`${k.replace('_', ' ')} must be a non-negative number`);
          body[k] = n;
        }
      }
      await api.updateFacilityInventory(facility.id, row.class_id, body);
      setEditing(false);
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const u = unitLabel(row.recorded_unit);
  const isStale = row.freshness === 'stale';

  const transferablePct =
    row.on_hand > 0 && row.transferable !== null
      ? Math.max(0, Math.min(100, Math.round((row.transferable / row.on_hand) * 100)))
      : 0;

  return (
    <tr className={`hover:bg-[#f5f4ef]/60 transition ${isStale ? 'bg-amber-50/40' : ''}`}>
      <td className="py-2.5 px-3">
        <div className="flex items-center space-x-2.5">
          <div className="p-1.5 rounded-md bg-[#f5f4ef] border border-[#d5d0c3]/60 flex-shrink-0">
            {getClassIcon(row.class_id)}
          </div>
          <div>
            <span className="font-semibold text-xs text-[#212523] block leading-snug">{row.class_name}</span>
            <span className="text-[10px] text-[#6b7268] font-mono">{row.class_id}</span>
          </div>
        </div>
      </td>

      {editing ? (
        <>
          {(['on_hand', 'reserved', 'protected_minimum'] as const).map((k) => (
            <td key={k} className="py-2.5 px-3 text-right">
              <input
                className="w-20 px-2 py-1 text-right text-xs bg-white border border-[#5a6851] rounded focus:outline-none font-mono"
                inputMode="decimal"
                aria-label={`${k.replace('_', ' ')} (${u})`}
                value={values[k]}
                onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
              />
            </td>
          ))}
        </>
      ) : (
        <>
          <td className="py-2.5 px-3 text-right font-mono text-xs text-[#212523]">
            {fmtQty(row.on_hand, row.recorded_unit)}
          </td>
          <td className="py-2.5 px-3 text-right font-mono text-xs text-[#ba834a]">
            {fmtQty(row.reserved, row.recorded_unit)}
          </td>
          <td className="py-2.5 px-3 text-right font-mono text-xs text-[#6b7268]">
            {fmtQty(row.protected_minimum, row.recorded_unit)}
          </td>
        </>
      )}

      <td className="py-2.5 px-3 text-right">
        {row.transferable === null ? (
          <span className="text-[11px] text-[#6b7268] italic" title={`No defined conversion from ${row.recorded_unit} to ${row.unit}`}>
            Not comparable
          </span>
        ) : (
          <div className="inline-flex flex-col items-end">
            <span className="font-mono text-xs font-bold text-[#5a6851]">
              {fmtQty(row.transferable, row.unit)}
            </span>
            <span className="text-[10px] font-mono text-[#6b7268]">
              {transferablePct}% available
            </span>
          </div>
        )}
      </td>

      <td className="py-2.5 px-3 text-xs text-[#6b7268]">
        <div className="flex items-center space-x-1.5">
          <Clock className="w-3 h-3 text-[#6b7268] flex-shrink-0" />
          <span className="font-mono text-[11px]">{fmtDateTime(row.last_updated)}</span>
          {isStale && (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-100 text-amber-800 border border-amber-300">
              stale
            </span>
          )}
        </div>
      </td>

      <td className="py-2.5 px-3 text-right">
        {canEdit && !editing && (
          <div className="flex items-center justify-end space-x-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-[11px] text-[#5a6851] hover:text-[#212523] font-medium hover:underline"
            >
              Adjust
            </button>
            <span className="text-[#d5d0c3]">·</span>
            <button
              type="button"
              disabled={saving}
              onClick={() => save(true)}
              title="Record that this stock was physically counted now (updates freshness)"
              className="text-[11px] text-[#6b7268] hover:text-[#212523] font-medium hover:underline disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3 h-3 animate-spin inline" /> : 'Mark counted'}
            </button>
          </div>
        )}
        {editing && (
          <div className="flex items-center justify-end space-x-1.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => save(false)}
              className="px-2 py-0.5 bg-[#5a6851] text-white rounded text-[11px] font-medium hover:bg-[#4a5542] transition flex items-center space-x-1 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-2 py-0.5 bg-[#f5f4ef] text-[#212523] rounded text-[11px] hover:bg-[#edebe2] transition border border-[#d5d0c3]"
            >
              Cancel
            </button>
          </div>
        )}
        {error && (
          <div className="text-[10px] text-rose-600 mt-1" role="alert">
            {error}
          </div>
        )}
      </td>
    </tr>
  );
};

export const CanteensWorkspace: React.FC = () => {
  const {
    facilities,
    session,
    refreshData,
    focusFacility,
    setOverlay,
    setCurrentTab,
    closeBasePanel,
    showProposalOnMap,
    dataVersion,
  } = useLogistics();

  const canEdit = session?.role === 'planner' || session?.role === 'admin';
  const [proposals, setProposals] = useState<SupplyProposal[] | null>(null);
  const [filter, setFilter] = useState<'' | ProposalStatus>('pending_approval');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showProposals, setShowProposals] = useState(false);

  // Canteen directory selection state
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [canteenSearch, setCanteenSearch] = useState('');
  const [canteenFilter, setCanteenFilter] = useState<'all' | 'transferable' | 'stale'>('all');

  const loadProposals = useCallback(() => {
    api
      .getProposals(filter ? { status: filter } : {})
      .then(setProposals)
      .catch((e) => setError(e.message));
  }, [filter]);

  useEffect(() => {
    loadProposals();
  }, [loadProposals, dataVersion]);

  const sorted = useMemo(
    () => [...facilities].sort((a, b) => a.code.localeCompare(b.code)),
    [facilities]
  );

  // Default selection to first canteen
  useEffect(() => {
    if (!selectedFacilityId && sorted.length > 0) {
      setSelectedFacilityId(sorted[0].id);
    }
  }, [sorted, selectedFacilityId]);

  const selectedFacility = useMemo(() => {
    return sorted.find((f) => f.id === selectedFacilityId) || sorted[0] || null;
  }, [sorted, selectedFacilityId]);

  const act = async (p: SupplyProposal, action: ProposalAction) => {
    setBusy(p.id);
    setError(null);
    try {
      await api.decideProposal(p.id, action);
    } catch (e: any) {
      setError(`${p.class_name} → ${p.base_name}: ${e.message}`);
    } finally {
      setBusy(null);
      loadProposals();
      refreshData();
    }
  };

  const showFacility = (id: string) => {
    closeBasePanel();
    setOverlay('canteens', true);
    setCurrentTab('map');
    focusFacility(id);
  };

  // Filter canteens in the directory
  const filteredCanteens = useMemo(() => {
    return sorted.filter((f) => {
      const q = canteenSearch.toLowerCase().trim();
      const matchesSearch =
        !q ||
        f.name.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q) ||
        f.inventory.some(
          (r) =>
            r.class_name.toLowerCase().includes(q) ||
            r.class_id.toLowerCase().includes(q)
        );

      if (!matchesSearch) return false;

      if (canteenFilter === 'transferable') {
        return f.inventory.some((r) => (r.transferable ?? 0) > 0);
      }
      if (canteenFilter === 'stale') {
        return f.any_stale;
      }
      return true;
    });
  }, [sorted, canteenSearch, canteenFilter]);

  // Overall metrics across all canteens
  const networkMetrics = useMemo(() => {
    let totalTransferable = 0;
    let totalOnHand = 0;
    let totalReserved = 0;
    let totalProtected = 0;
    let staleFacilities = 0;

    sorted.forEach((f) => {
      if (f.any_stale) staleFacilities++;
      f.inventory.forEach((r) => {
        totalOnHand += r.on_hand;
        totalReserved += r.reserved;
        totalProtected += r.protected_minimum;
        if (r.transferable !== null) {
          totalTransferable += r.transferable;
        }
      });
    });

    return {
      totalTransferable,
      totalOnHand,
      totalReserved,
      totalProtected,
      staleFacilities,
    };
  }, [sorted]);

  // Metrics for active selected canteen
  const facilityTotals = useMemo(() => {
    if (!selectedFacility) return { onHand: 0, reserved: 0, protected: 0, transferable: 0 };
    let onHand = 0;
    let reserved = 0;
    let protectedMin = 0;
    let transferable = 0;

    selectedFacility.inventory.forEach((row) => {
      onHand += row.on_hand;
      reserved += row.reserved;
      protectedMin += row.protected_minimum;
      if (row.transferable !== null) {
        transferable += row.transferable;
      }
    });

    return { onHand, reserved, protected: protectedMin, transferable };
  }, [selectedFacility]);

  // Allocation ratios for visual progress bar
  const totalFacilityStock = facilityTotals.onHand;
  const transPct =
    totalFacilityStock > 0
      ? Math.round((facilityTotals.transferable / totalFacilityStock) * 100)
      : 0;
  const resPct =
    totalFacilityStock > 0
      ? Math.round((facilityTotals.reserved / totalFacilityStock) * 100)
      : 0;
  const protPct =
    totalFacilityStock > 0
      ? Math.max(0, 100 - transPct - resPct)
      : 0;

  // Proposals linked to selected canteen
  const linkedProposals = useMemo(() => {
    if (!proposals || !selectedFacility) return [];
    return proposals.filter((p) =>
      p.lines.some(
        (l) =>
          l.facility_id === selectedFacility.id ||
          l.facility_code === selectedFacility.code
      )
    );
  }, [proposals, selectedFacility]);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 font-sans text-[#212523]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#d5d0c3]/60">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-lg font-bold text-[#212523] tracking-tight">
              Canteens &amp; Supply Proposals
            </h1>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#f5f4ef] text-[#5a6851] font-mono border border-[#d5d0c3]">
              {sorted.length} Canteen Depots
            </span>
          </div>
          <p className="text-xs text-[#5b625d] max-w-3xl mt-0.5">
            Synthetic canteen supply points utilized for nearby-supply recommendations. Transferable stock = on hand − reserved − protected minimum.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => refreshData()}
            className="px-3 py-1.5 bg-white hover:bg-[#edebe2]/50 text-[#212523] rounded-lg text-xs font-medium flex items-center space-x-1.5 transition border border-[#d5d0c3] shadow-2xs"
            title="Refresh Canteen Data"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#5a6851]" />
            <span>Sync Network</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: PROPOSALS (COLLAPSIBLE WITH STATUS TABS) */}
      <section className="bg-white border border-[#d5d0c3] rounded-xl overflow-hidden shadow-2xs">
        <div className="p-3 bg-[#f5f4ef] flex flex-wrap items-center justify-between gap-2 border-b border-[#d5d0c3]/60">
          <button
            type="button"
            onClick={() => setShowProposals(!showProposals)}
            className="flex items-center space-x-2 text-left"
          >
            <Layers className="w-4 h-4 text-[#5a6851]" />
            <span className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
              Resupply Proposals {proposals ? `(${proposals.length})` : ''}
            </span>
            {showProposals ? (
              <ChevronUp className="w-3.5 h-3.5 text-[#6b7268]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#6b7268]" />
            )}
          </button>

          <div className="flex flex-wrap items-center gap-1" role="tablist">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id || 'all'}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                  filter === f.id
                    ? 'bg-[#5a6851] text-white shadow-2xs'
                    : 'bg-white text-[#6b7268] hover:text-[#212523] border border-[#d5d0c3]/60'
                }`}
                onClick={() => {
                  setFilter(f.id);
                  setShowProposals(true);
                }}
              >
                {f.label}
              </button>
            ))}
            <button
              type="button"
              className="p-1 bg-white hover:bg-[#edebe2] text-[#6b7268] hover:text-[#212523] rounded border border-[#d5d0c3]/60 transition ml-1"
              onClick={loadProposals}
              aria-label="Reload proposals"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-50 border-b border-rose-200 text-rose-700 text-xs" role="alert">
            {error}
          </div>
        )}

        {showProposals && (
          <div className="p-3">
            {proposals === null ? (
              <p className="text-[#6b7268] text-xs p-3 flex items-center">
                <Loader2 className="inline w-3.5 h-3.5 animate-spin mr-1.5 text-[#5a6851]" />
                Loading proposals...
              </p>
            ) : proposals.length === 0 ? (
              <div className="text-center py-6 text-xs text-[#6b7268]">
                <p>No proposals matching status &ldquo;{filter || 'all'}&rdquo;.</p>
                <p className="text-[11px] mt-0.5 text-[#6b7268]/70">
                  Generate nearby canteen supply proposals from forward bases on the Operations Map.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse font-sans">
                  <thead>
                    <tr className="border-b border-[#d5d0c3]/60 text-[#6b7268] bg-[#f5f4ef]/60">
                      <th className="py-2 px-3 font-medium">Target Base</th>
                      <th className="py-2 px-3 font-medium">Supply Class</th>
                      <th className="py-2 px-3 text-right font-medium">Proposed</th>
                      <th className="py-2 px-3 text-right font-medium">Remaining</th>
                      <th className="py-2 px-3 font-medium">Canteens Used</th>
                      <th className="py-2 px-3 text-center font-medium">Status</th>
                      <th className="py-2 px-3 font-medium">Created</th>
                      <th className="py-2 px-3 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edebe2] text-[#212523]">
                    {proposals.map((p) => (
                      <tr key={p.id} className="hover:bg-[#f5f4ef]/60 transition">
                        <td className="py-2 px-3 font-semibold">{p.base_name}</td>
                        <td className="py-2 px-3 text-[#5a6851]">{p.class_name}</td>
                        <td className="py-2 px-3 text-right font-mono font-medium">{fmtQty(p.total_quantity, p.unit)}</td>
                        <td className="py-2 px-3 text-right font-mono text-[#ba834a]">{fmtQty(p.remaining_shortage, p.unit)}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">{p.lines.map((l) => l.facility_code).join(', ')}</td>
                        <td className="py-2 px-3 text-center">
                          <StatusChip style={PROPOSAL_STATUS[p.status]} compact />
                        </td>
                        <td className="py-2 px-3 text-[11px] text-[#6b7268]">
                          {fmtDateTime(p.created_at)}
                          <div className="text-[10px] text-[#6b7268]/70">{p.created_by}</div>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="flex items-center justify-end space-x-1.5">
                            <button
                              type="button"
                              className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#f5f4ef] hover:bg-[#edebe2] text-[#212523] border border-[#d5d0c3]/60 transition flex items-center space-x-1"
                              onClick={() => showProposalOnMap(p)}
                            >
                              <MapPin className="w-3 h-3 text-[#5a6851]" />
                              <span>Map</span>
                            </button>
                            {canEdit && p.status === 'pending_approval' && (
                              <>
                                <button
                                  type="button"
                                  className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#5a6851] text-white hover:bg-[#4a5542] transition disabled:opacity-50"
                                  disabled={busy === p.id}
                                  onClick={() => act(p, 'approve')}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition disabled:opacity-50"
                                  disabled={busy === p.id}
                                  onClick={() => act(p, 'reject')}
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {canEdit && p.status === 'approved' && (
                              <>
                                <button
                                  type="button"
                                  className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#5a6851] text-white hover:bg-[#4a5542] transition disabled:opacity-50"
                                  disabled={busy === p.id}
                                  onClick={() => act(p, 'receive')}
                                >
                                  Receive
                                </button>
                                <button
                                  type="button"
                                  className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#f5f4ef] text-[#6b7268] hover:text-[#212523] border border-[#d5d0c3] transition disabled:opacity-50"
                                  disabled={busy === p.id}
                                  onClick={() => act(p, 'cancel')}
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: CANTEEN MASTER-DETAIL COMMAND WORKSPACE */}
      <section className="space-y-3">
        {/* Section Heading & Quick Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center space-x-2">
              <Warehouse className="w-4 h-4 text-[#5a6851]" />
              <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                Canteen Inventory Directory
              </h2>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f5f4ef] text-[#6b7268] border border-[#d5d0c3]">
                {sorted.length} Facilities
              </span>
            </div>
            <p className="text-[11px] text-[#6b7268] mt-0.5">
              Click any canteen in the directory to inspect its stock, allocation ratios, and live adjustments.
            </p>
          </div>

          {/* Directory Search & Filters */}
          <div className="flex items-center space-x-2">
            <div className="relative w-52 sm:w-64">
              <input
                type="text"
                placeholder="Search canteens or items..."
                value={canteenSearch}
                onChange={(e) => setCanteenSearch(e.target.value)}
                className="w-full pl-7 pr-7 py-1.5 bg-white border border-[#d5d0c3] rounded-lg text-xs text-[#212523] placeholder-[#6b7268]/60 focus:outline-none focus:border-[#5a6851] shadow-2xs"
              />
              <Search className="w-3.5 h-3.5 text-[#5a6851] absolute left-2 top-2" />
              {canteenSearch && (
                <button
                  type="button"
                  onClick={() => setCanteenSearch('')}
                  className="absolute right-2 top-2 text-[#6b7268] hover:text-[#212523]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center bg-[#f5f4ef] rounded-lg p-0.5 border border-[#d5d0c3]/60 text-[11px]">
              <button
                type="button"
                onClick={() => setCanteenFilter('all')}
                className={`px-2 py-0.5 rounded font-medium transition ${
                  canteenFilter === 'all'
                    ? 'bg-white text-[#212523] shadow-xs font-semibold'
                    : 'text-[#6b7268] hover:text-[#212523]'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setCanteenFilter('transferable')}
                className={`px-2 py-0.5 rounded font-medium transition ${
                  canteenFilter === 'transferable'
                    ? 'bg-white text-[#212523] shadow-xs font-semibold'
                    : 'text-[#6b7268] hover:text-[#212523]'
                }`}
              >
                Available
              </button>
              <button
                type="button"
                onClick={() => setCanteenFilter('stale')}
                className={`px-2 py-0.5 rounded font-medium transition ${
                  canteenFilter === 'stale'
                    ? 'bg-white text-[#212523] shadow-xs font-semibold'
                    : 'text-[#6b7268] hover:text-[#212523]'
                }`}
              >
                Stale
              </button>
            </div>
          </div>
        </div>

        {/* Master-Detail Split Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Canteen Directory Cards (4 cols) */}
          <div className="lg:col-span-4 space-y-2">
            <div className="bg-[#f5f4ef]/60 px-3 py-1.5 rounded-lg border border-[#d5d0c3]/50 flex items-center justify-between text-[11px] text-[#6b7268]">
              <span>Facilities Matching ({filteredCanteens.length})</span>
              <span>Select to inspect</span>
            </div>

            <div className="space-y-1.5 max-h-[720px] overflow-y-auto pr-1">
              {filteredCanteens.length === 0 ? (
                <div className="p-6 bg-white border border-[#d5d0c3] rounded-xl text-center text-xs text-[#6b7268]">
                  No canteens match your query.
                </div>
              ) : (
                filteredCanteens.map((facility) => {
                  const isSelected = selectedFacility?.id === facility.id;

                  // Calculate quick facility summary
                  let transferableSum = 0;
                  facility.inventory.forEach((r) => {
                    if (r.transferable !== null) transferableSum += r.transferable;
                  });

                  return (
                    <button
                      key={facility.id}
                      type="button"
                      onClick={() => setSelectedFacilityId(facility.id)}
                      className={`w-full p-3 rounded-xl border text-left transition-all relative ${
                        isSelected
                          ? 'bg-white border-[#5a6851] shadow-sm ring-1 ring-[#5a6851]/30'
                          : 'bg-white border-[#d5d0c3] hover:border-[#bbb4a2] hover:bg-[#f5f4ef]/40 shadow-2xs'
                      }`}
                    >
                      {/* Left Active Indicator Bar */}
                      {isSelected && (
                        <div className="absolute left-0 top-2 bottom-2 w-1 bg-[#5a6851] rounded-r" />
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center space-x-1.5">
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#f5f4ef] text-[#212523] border border-[#d5d0c3]">
                              {facility.code}
                            </span>
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            <span className="text-[10px] text-emerald-800 font-medium">Active</span>
                          </div>
                          <h3 className="font-semibold text-xs text-[#212523] mt-1 truncate">
                            {facility.name}
                          </h3>
                        </div>

                        <ChevronRight
                          className={`w-4 h-4 transition-transform flex-shrink-0 ${
                            isSelected ? 'text-[#5a6851] translate-x-0.5' : 'text-[#6b7268]/50'
                          }`}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[#6b7268] mt-2 pt-2 border-t border-[#edebe2]">
                        <span className="flex items-center gap-1 font-mono text-[10px]">
                          <MapPin className="w-3 h-3 text-[#6b7268]" />
                          {facility.latitude?.toFixed(2)}, {facility.longitude?.toFixed(2)}
                        </span>
                        <div className="flex items-center space-x-2">
                          <span className="font-mono text-[11px] font-semibold text-[#5a6851]">
                            {Math.round(transferableSum).toLocaleString()} avail
                          </span>
                          {facility.any_stale && (
                            <span className="w-2 h-2 rounded-full bg-amber-500" title="Stale inventory detected" />
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Selected Canteen Detailed Dossier (8 cols) */}
          <div className="lg:col-span-8">
            {selectedFacility ? (
              <div className="bg-white border border-[#d5d0c3] rounded-xl overflow-hidden shadow-2xs space-y-4 p-4 sm:p-5">
                {/* Dossier Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#edebe2] pb-4">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[#5a6851]/12 text-[#5a6851] border border-[#5a6851]/30">
                        {selectedFacility.code}
                      </span>
                      <h3 className="text-base font-bold text-[#212523]">
                        {selectedFacility.name}
                      </h3>
                    </div>
                    <p className="text-xs text-[#6b7268] mt-1 flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#5a6851]" />
                        Synthetic Depot · {selectedFacility.latitude?.toFixed(3)}°N, {selectedFacility.longitude?.toFixed(3)}°E
                      </span>
                      {selectedFacility.notes && (
                        <>
                          <span className="text-[#d5d0c3]">·</span>
                          <span className="italic text-[#6b7268]">{selectedFacility.notes}</span>
                        </>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => showFacility(selectedFacility.id)}
                    className="px-3 py-1.5 bg-[#f5f4ef] hover:bg-[#edebe2] text-[#212523] rounded-lg text-xs font-medium border border-[#d5d0c3] transition flex items-center space-x-1.5 shadow-2xs self-start sm:self-auto"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#5a6851]" />
                    <span>Show on Operations Map</span>
                  </button>
                </div>

                {/* 4 Metric KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 bg-[#f5f4ef]/60 rounded-xl border border-[#d5d0c3]/70">
                    <div className="flex items-center justify-between text-[10px] text-[#6b7268] uppercase font-semibold">
                      <span>Transferable</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#5a6851]" />
                    </div>
                    <div className="text-base sm:text-lg font-bold font-mono text-[#5a6851] mt-1">
                      {Math.round(facilityTotals.transferable).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#6b7268] mt-0.5">Ready for resupply</div>
                  </div>

                  <div className="p-3 bg-[#f5f4ef]/60 rounded-xl border border-[#d5d0c3]/70">
                    <div className="flex items-center justify-between text-[10px] text-[#6b7268] uppercase font-semibold">
                      <span>Total On Hand</span>
                      <Package className="w-3.5 h-3.5 text-[#212523]" />
                    </div>
                    <div className="text-base sm:text-lg font-bold font-mono text-[#212523] mt-1">
                      {Math.round(facilityTotals.onHand).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#6b7268] mt-0.5">Gross on-site stock</div>
                  </div>

                  <div className="p-3 bg-[#f5f4ef]/60 rounded-xl border border-[#d5d0c3]/70">
                    <div className="flex items-center justify-between text-[10px] text-[#6b7268] uppercase font-semibold">
                      <span>Reserved</span>
                      <Lock className="w-3.5 h-3.5 text-[#ba834a]" />
                    </div>
                    <div className="text-base sm:text-lg font-bold font-mono text-[#ba834a] mt-1">
                      {Math.round(facilityTotals.reserved).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#6b7268] mt-0.5">Allocated in proposals</div>
                  </div>

                  <div className="p-3 bg-[#f5f4ef]/60 rounded-xl border border-[#d5d0c3]/70">
                    <div className="flex items-center justify-between text-[10px] text-[#6b7268] uppercase font-semibold">
                      <span>Protected Floor</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-[#6b7268]" />
                    </div>
                    <div className="text-base sm:text-lg font-bold font-mono text-[#6b7268] mt-1">
                      {Math.round(facilityTotals.protected).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#6b7268] mt-0.5">Local emergency buffer</div>
                  </div>
                </div>

                {/* Stock Allocation Distribution Bar */}
                <div className="p-3 bg-white border border-[#d5d0c3]/80 rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#212523] text-[11px] uppercase tracking-wider">
                      Stock Allocation Ratio
                    </span>
                    <span className="text-[11px] font-mono text-[#6b7268]">
                      {Math.round(totalFacilityStock).toLocaleString()} Total Units
                    </span>
                  </div>

                  {/* Segmented Meter */}
                  <div className="w-full h-3 rounded-full bg-[#edebe2] overflow-hidden flex shadow-inner">
                    <div
                      style={{ width: `${transPct}%` }}
                      className="bg-[#5a6851] h-full transition-all"
                      title={`Transferable: ${transPct}%`}
                    />
                    <div
                      style={{ width: `${resPct}%` }}
                      className="bg-[#ba834a] h-full transition-all"
                      title={`Reserved: ${resPct}%`}
                    />
                    <div
                      style={{ width: `${protPct}%` }}
                      className="bg-[#212523] h-full transition-all"
                      title={`Protected Minimum: ${protPct}%`}
                    />
                  </div>

                  {/* Meter Legend */}
                  <div className="flex items-center justify-between flex-wrap gap-2 text-[10px] pt-1 text-[#6b7268]">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#5a6851]" />
                      <span className="font-medium text-[#212523]">Transferable:</span> {transPct}%
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#ba834a]" />
                      <span className="font-medium text-[#212523]">Reserved:</span> {resPct}%
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#212523]" />
                      <span className="font-medium text-[#212523]">Protected Minimum:</span> {protPct}%
                    </span>
                  </div>
                </div>

                {/* Detailed Inventory Table */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                      Stock Inventory Register ({selectedFacility.inventory.length} Classes)
                    </h4>
                    <span className="text-[10px] text-[#6b7268]">
                      Click &ldquo;Adjust&rdquo; to modify physical counts
                    </span>
                  </div>

                  <div className="border border-[#d5d0c3]/80 rounded-xl overflow-x-auto shadow-2xs">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#d5d0c3]/60 text-[#6b7268] bg-[#f5f4ef]/60">
                          <th className="py-2.5 px-3 font-medium">Supply Class &amp; Item</th>
                          <th className="py-2.5 px-3 text-right font-medium">On Hand</th>
                          <th className="py-2.5 px-3 text-right font-medium">Reserved</th>
                          <th className="py-2.5 px-3 text-right font-medium">Protected</th>
                          <th className="py-2.5 px-3 text-right font-medium">Transferable</th>
                          <th className="py-2.5 px-3 font-medium">Last Count</th>
                          <th className="py-2.5 px-3 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#edebe2]">
                        {selectedFacility.inventory.map((row) => (
                          <EditRow
                            key={`${row.class_id}-${row.version}`}
                            facility={selectedFacility}
                            row={row}
                            canEdit={canEdit}
                            onSaved={refreshData}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Linked Proposals for this Canteen */}
                {linkedProposals.length > 0 && (
                  <div className="pt-2 border-t border-[#edebe2] space-y-2">
                    <div className="flex items-center space-x-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#5a6851]" />
                      <h4 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                        Active Proposals Linked to {selectedFacility.code} ({linkedProposals.length})
                      </h4>
                    </div>

                    <div className="border border-[#d5d0c3]/70 rounded-xl overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse font-sans">
                        <thead>
                          <tr className="border-b border-[#d5d0c3]/60 text-[#6b7268] bg-[#f5f4ef]/40">
                            <th className="py-2 px-3">Base</th>
                            <th className="py-2 px-3">Item</th>
                            <th className="py-2 px-3 text-right">Qty</th>
                            <th className="py-2 px-3 text-center">Status</th>
                            <th className="py-2 px-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#edebe2]">
                          {linkedProposals.map((p) => (
                            <tr key={p.id} className="hover:bg-[#f5f4ef]/40">
                              <td className="py-2 px-3 font-medium">{p.base_name}</td>
                              <td className="py-2 px-3 text-[#5a6851]">{p.class_name}</td>
                              <td className="py-2 px-3 text-right font-mono font-medium">
                                {fmtQty(p.total_quantity, p.unit)}
                              </td>
                              <td className="py-2 px-3 text-center">
                                <StatusChip style={PROPOSAL_STATUS[p.status]} compact />
                              </td>
                              <td className="py-2 px-3 text-right">
                                <button
                                  type="button"
                                  className="text-[11px] text-[#5a6851] hover:underline font-medium"
                                  onClick={() => showProposalOnMap(p)}
                                >
                                  View on map
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-12 bg-white border border-[#d5d0c3] rounded-xl text-center text-xs text-[#6b7268] space-y-2">
                <Building2 className="w-8 h-8 text-[#5a6851] mx-auto opacity-40" />
                <p className="font-medium text-[#212523]">No Canteen Selected</p>
                <p className="text-[11px]">Choose a canteen from the directory on the left to inspect its detailed stock and adjustments.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
