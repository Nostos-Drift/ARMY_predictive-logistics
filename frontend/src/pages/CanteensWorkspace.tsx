import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, MapPin, RefreshCw } from 'lucide-react';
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

const EditRow: React.FC<{
  facility: SupplyFacility;
  row: FacilityInventoryRow;
  canEdit: boolean;
  onSaved: () => void;
}> = ({ facility, row, canEdit, onSaved }) => {
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState({ on_hand: String(row.on_hand), reserved: String(row.reserved), protected_minimum: String(row.protected_minimum) });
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
  return (
    <tr className={row.freshness === 'stale' ? 'row--stale' : ''}>
      <td>{row.class_name}</td>
      {editing ? (
        <>
          {(['on_hand', 'reserved', 'protected_minimum'] as const).map((k) => (
            <td key={k} className="num">
              <input
                className="num-input"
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
          <td className="num">{fmtQty(row.on_hand, row.recorded_unit)}</td>
          <td className="num">{fmtQty(row.reserved, row.recorded_unit)}</td>
          <td className="num">{fmtQty(row.protected_minimum, row.recorded_unit)}</td>
        </>
      )}
      <td className="num">
        {row.transferable === null ? (
          <span title={`No defined conversion from ${row.recorded_unit} to ${row.unit}`}>not comparable</span>
        ) : (
          <>
            <strong>{fmtQty(row.transferable, row.unit)}</strong>
            {row.recorded_unit !== row.unit && <span className="muted"> ({row.recorded_unit}→{unitLabel(row.unit)})</span>}
          </>
        )}
      </td>
      <td>
        {fmtDateTime(row.last_updated)} {row.freshness === 'stale' && <span className="tag tag--warn">stale</span>}
      </td>
      <td className="actions">
        {canEdit && !editing && (
          <>
            <button type="button" className="link-btn" onClick={() => setEditing(true)}>Adjust</button>
            <button type="button" className="link-btn" disabled={saving} onClick={() => save(true)} title="Record that this stock was physically counted now (updates freshness)">
              Mark counted
            </button>
          </>
        )}
        {editing && (
          <>
            <button type="button" className="btn btn--primary btn--xs" disabled={saving} onClick={() => save(false)}>
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Save'}
            </button>
            <button type="button" className="link-btn" onClick={() => setEditing(false)}>Cancel</button>
          </>
        )}
        {error && <div className="error-text" role="alert">{error}</div>}
      </td>
    </tr>
  );
};

export const CanteensWorkspace: React.FC = () => {
  const { facilities, session, refreshData, focusFacility, setOverlay, setCurrentTab, closeBasePanel, showProposalOnMap, dataVersion } = useLogistics();
  const canEdit = session?.role === 'planner' || session?.role === 'admin';
  const [proposals, setProposals] = useState<SupplyProposal[] | null>(null);
  const [filter, setFilter] = useState<'' | ProposalStatus>('pending_approval');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProposals = useCallback(() => {
    api.getProposals(filter ? { status: filter } : {})
      .then(setProposals)
      .catch((e) => setError(e.message));
  }, [filter]);

  useEffect(() => { loadProposals(); }, [loadProposals, dataVersion]);

  const sorted = useMemo(() => [...facilities].sort((a, b) => a.code.localeCompare(b.code)), [facilities]);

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

  return (
    <div className="space-y-6 text-[#1f2421]">
      <header>
        <h1 className="text-base font-semibold">Canteens &amp; supply proposals</h1>
        <p className="text-xs text-[#5b625d] max-w-3xl">
          Synthetic canteen supply points used by the nearby-supply recommendations. Transferable stock = on hand − reserved −
          protected minimum. Approving a proposal reserves stock here; recording receipt deducts it. This is a demonstration
          workflow and does not dispatch real transport.
        </p>
      </header>

      <section aria-labelledby="proposals-h" className="card">
        <div className="card__head">
          <h2 id="proposals-h">Proposals</h2>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter by status">
            {STATUS_FILTERS.map((f) => (
              <button key={f.id || 'all'} type="button" role="tab" aria-selected={filter === f.id} className={`chip-btn ${filter === f.id ? 'chip-btn--active' : ''}`} onClick={() => setFilter(f.id)}>
                {f.label}
              </button>
            ))}
            <button type="button" className="icon-btn" onClick={loadProposals} aria-label="Reload proposals"><RefreshCw className="w-3.5 h-3.5" /></button>
          </div>
        </div>
        {error && <div className="state-box state-box--error" role="alert">{error}</div>}
        {proposals === null ? (
          <p className="muted text-xs p-3"><Loader2 className="inline w-3 h-3 animate-spin mr-1" />Loading…</p>
        ) : proposals.length === 0 ? (
          <p className="muted text-xs p-3">No proposals with this status. Create one from a base on the Operations map.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Base</th><th>Item</th><th className="num">Proposed</th><th className="num">Remaining</th><th>Canteens</th><th>Status</th><th>Created</th><th />
                </tr>
              </thead>
              <tbody>
                {proposals.map((p) => (
                  <tr key={p.id}>
                    <td>{p.base_name}</td>
                    <td>{p.class_name}</td>
                    <td className="num">{fmtQty(p.total_quantity, p.unit)}</td>
                    <td className="num">{fmtQty(p.remaining_shortage, p.unit)}</td>
                    <td>{p.lines.map((l) => l.facility_code).join(', ')}</td>
                    <td><StatusChip style={PROPOSAL_STATUS[p.status]} compact /></td>
                    <td>{fmtDateTime(p.created_at)}<div className="muted">{p.created_by}</div></td>
                    <td className="actions">
                      <button type="button" className="link-btn" onClick={() => showProposalOnMap(p)}><MapPin className="w-3 h-3" /> Map</button>
                      {canEdit && p.status === 'pending_approval' && (
                        <>
                          <button type="button" className="link-btn" disabled={busy === p.id} onClick={() => act(p, 'approve')}>Approve</button>
                          <button type="button" className="link-btn" disabled={busy === p.id} onClick={() => act(p, 'reject')}>Reject</button>
                        </>
                      )}
                      {canEdit && p.status === 'approved' && (
                        <>
                          <button type="button" className="link-btn" disabled={busy === p.id} onClick={() => act(p, 'receive')}>Record receipt</button>
                          <button type="button" className="link-btn" disabled={busy === p.id} onClick={() => act(p, 'cancel')}>Cancel</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="canteens-h" className="space-y-3">
        <h2 id="canteens-h" className="text-sm font-semibold">Canteen inventory ({sorted.length})</h2>
        {sorted.length === 0 && <p className="muted text-xs">No canteens are loaded. Restart the backend or run <code>python -m app.db.seed_supply</code>.</p>}
        {sorted.map((f) => (
          <article key={f.id} className="card">
            <div className="card__head">
              <div>
                <h3 className="font-semibold text-sm">{f.name} <span className="font-mono text-xs muted">{f.code}</span></h3>
                <p className="muted text-xs">
                  {f.status !== 'active' ? <span className="tag tag--warn mr-1">{f.status}</span> : null}
                  Synthetic · {f.latitude?.toFixed(3)}, {f.longitude?.toFixed(3)}{f.notes ? ` · ${f.notes}` : ''}
                </p>
              </div>
              <button type="button" className="link-btn" onClick={() => showFacility(f.id)}><MapPin className="w-3 h-3" /> Show on map</button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Item</th><th className="num">On hand</th><th className="num">Reserved</th><th className="num">Protected</th><th className="num">Transferable</th><th>Last count</th><th />
                  </tr>
                </thead>
                <tbody>
                  {f.inventory.map((row) => (
                    <EditRow key={`${row.class_id}-${row.version}`} facility={f} row={row} canEdit={canEdit} onSaved={refreshData} />
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
};
