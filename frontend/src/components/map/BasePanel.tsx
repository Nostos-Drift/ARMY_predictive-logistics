import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ExternalLink, Info, Loader2, MapPin, RefreshCw, Search, X } from 'lucide-react';
import { api } from '../../api/client';
import { useLogistics } from '../../context/LogisticsContext';
import type { BaseInventory, BaseInventoryItem } from '../../types/supply';
import {
  fmtAge, fmtDateTime, fmtQty, INVENTORY_STATUS, LOCATION_TYPE_LABEL, STATUS_SEVERITY,
} from '../../map/presentation';
import { StatusChip } from './StatusChip';
import { SupplyResultView } from './SupplyResultView';

type LoadState =
  | { kind: 'loading'; baseId: string }
  | { kind: 'ready'; baseId: string; data: BaseInventory; refreshing: boolean }
  | { kind: 'error'; baseId: string; message: string };

/** Default supply item: the most severe deficit (status, then largest shortage relative to target). */
function defaultSupplyItem(items: BaseInventoryItem[]): BaseInventoryItem | null {
  const short = items.filter((i) => (i.shortage ?? 0) > 0);
  const pool = short.length ? short : [];
  if (!pool.length) return null;
  return [...pool].sort((a, b) => {
    const s = STATUS_SEVERITY[a.status] - STATUS_SEVERITY[b.status];
    if (s !== 0) return s;
    const ra = (a.shortage ?? 0) / Math.max(1, a.target ?? 1);
    const rb = (b.shortage ?? 0) / Math.max(1, b.target ?? 1);
    return rb - ra || a.class_id.localeCompare(b.class_id);
  })[0];
}

const InventoryRow: React.FC<{
  item: BaseInventoryItem;
  onFindSupply: (classId: string) => void;
  onOpenProposal: (id: string) => void;
  busy: boolean;
}> = ({ item, onFindSupply, onOpenProposal, busy }) => {
  const [open, setOpen] = useState(false);
  const pct = item.target && item.usable !== null ? Math.min(100, Math.round(((item.usable + item.confirmed_incoming) / item.target) * 100)) : 0;
  const style = INVENTORY_STATUS[item.status];
  const unitDiv = item.divisible;
  return (
    <li className="inv-row">
      <div className="inv-row__head">
        <button type="button" className="inv-row__toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <span className="inv-row__name">{item.class_name}</span>
          <ChevronDown className={`w-3.5 h-3.5 inv-row__chev ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <StatusChip style={style} />
      </div>

      {item.status === 'unknown' ? (
        <p className="inv-row__muted">
          {item.has_reading ? `Stock reading is invalid (${item.data_problem}).` : 'No stock reading recorded for this item.'}
        </p>
      ) : (
        <>
          <div
            className="inv-bar"
            role="meter"
            aria-label={`${item.class_name}: usable plus confirmed incoming is ${pct}% of target`}
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span className="inv-bar__fill" style={{ width: `${pct}%`, background: style.fg }} />
            <span className="inv-bar__target" title="Target" />
          </div>
          <div className="inv-row__nums">
            <span>
              <strong>{fmtQty(item.usable, item.unit, unitDiv)}</strong> usable / {fmtQty(item.target, item.unit, unitDiv)} target
            </span>
            {(item.shortage ?? 0) > 0 ? (
              <span className="inv-row__short">Short {fmtQty(item.shortage, item.unit, unitDiv)}</span>
            ) : (
              <span className="inv-row__muted">{item.confirmed_incoming > 0 ? 'Covered with confirmed incoming' : 'Meets target'}</span>
            )}
          </div>
          <div className="inv-row__meta">
            <span title="Days of supply at forecast P50 demand vs. required reserve">
              {item.dos_days ?? '—'} d supply · reserve {item.required_reserve_days ?? '—'} d
            </span>
            {item.confirmed_incoming > 0 && <span>+{fmtQty(item.confirmed_incoming, item.unit, unitDiv)} confirmed incoming</span>}
            {item.freshness === 'stale' && (
              <span className="inv-row__stale">
                <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Reading {fmtAge(item.age_hours)}
              </span>
            )}
          </div>
        </>
      )}

      {open && (
        <dl className="inv-row__detail">
          <div><dt>On hand</dt><dd>{fmtQty(item.on_hand, item.unit, unitDiv)}</dd></div>
          <div><dt>Reserved</dt><dd>{item.reserved_tracked ? fmtQty(item.reserved, item.unit, unitDiv) : 'not tracked for bases'}</dd></div>
          <div><dt>Target</dt><dd>{item.target_days ?? '—'} days × P90 demand</dd></div>
          <div>
            <dt>Forecast ({item.forecast_horizon_days ?? 7}-day avg)</dt>
            <dd>
              {item.daily_demand_p50 !== null
                ? `${fmtQty(item.daily_demand_p50, item.unit)}/day P50 · ${fmtQty(item.daily_demand_p90, item.unit)}/day P90`
                : 'not available'}
            </dd>
          </div>
          <div><dt>Forecast method</dt><dd>{item.forecast_method ?? 'not available'}</dd></div>
          <div><dt>Last reading</dt><dd>{fmtDateTime(item.last_updated)} ({item.source ?? 'source unknown'})</dd></div>
          {item.dos_explanation && <p className="inv-row__explain">{item.dos_explanation}</p>}
        </dl>
      )}

      <div className="inv-row__actions">
        {item.pending_proposal_id && (
          <button type="button" className="link-btn" onClick={() => onOpenProposal(item.pending_proposal_id!)}>
            Proposal pending approval →
          </button>
        )}
        {(item.shortage ?? 0) > 0 && !item.pending_proposal_id && (
          <button type="button" className="link-btn" disabled={busy} onClick={() => onFindSupply(item.class_id)}>
            Find supply for this item
          </button>
        )}
      </div>
    </li>
  );
};

export const BasePanel: React.FC = () => {
  const {
    mapState, closeBasePanel, findSupply, openProposal, dataVersion, setCurrentTab, locations,
  } = useLogistics();
  const baseId = mapState.view.kind === 'base' ? mapState.view.baseId : null;
  const supply = mapState.view.kind === 'base' ? mapState.view.supply : null;
  const [load, setLoad] = useState<LoadState | null>(null);
  const [chosenClass, setChosenClass] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const location = locations.find((l) => l.id === baseId);

  // Fresh load whenever the base changes: never show the previous base's data.
  useEffect(() => {
    if (!baseId) return;
    const controller = new AbortController();
    setLoad({ kind: 'loading', baseId });
    setChosenClass(null);
    api.getBaseInventory(baseId, controller.signal)
      .then((data) => setLoad({ kind: 'ready', baseId, data, refreshing: false }))
      .catch((err) => {
        if (err?.name !== 'AbortError') setLoad({ kind: 'error', baseId, message: err?.message || 'Inventory could not be loaded.' });
      });
    // Move focus to the heading (not a button): a keyboard Enter that opened the panel must not activate anything in it.
    const raf = requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
    return () => {
      controller.abort();
      cancelAnimationFrame(raf);
    };
  }, [baseId, reloadKey]);

  // Background refresh when backend data may have changed (poll/push), keeping the current view.
  const supplyStatus = supply?.status;
  useEffect(() => {
    if (!baseId) return;
    const controller = new AbortController();
    setLoad((prev) => (prev?.kind === 'ready' && prev.baseId === baseId ? { ...prev, refreshing: true } : prev));
    api.getBaseInventory(baseId, controller.signal)
      .then((data) => setLoad((prev) => (prev && prev.baseId === baseId ? { kind: 'ready', baseId, data, refreshing: false } : prev)))
      .catch(() => setLoad((prev) => (prev?.kind === 'ready' && prev.baseId === baseId ? { ...prev, refreshing: false } : prev)));
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataVersion, supplyStatus]);

  // Bring the supply section into view when a search starts (it may have been launched from a row lower down).
  const supplyRequestId = supply && supply.status !== 'none' ? supply.requestId : null;
  useEffect(() => {
    if (supplyRequestId === null) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    bodyRef.current?.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }, [supplyRequestId]);

  // Escape closes the panel (and with it every temporary supply visual).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as HTMLElement)?.closest?.('input,select,textarea,.leaflet-popup')) closeBasePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeBasePanel]);

  const data = load?.kind === 'ready' && load.baseId === baseId ? load.data : null;
  const items = useMemo(() => [...(data?.items ?? [])].sort((a, b) => STATUS_SEVERITY[a.status] - STATUS_SEVERITY[b.status] || a.class_name.localeCompare(b.class_name)), [data]);
  const suggested = useMemo(() => defaultSupplyItem(items), [items]);
  const selectedClass = chosenClass ?? suggested?.class_id ?? items[0]?.class_id ?? '';
  const supplyBusy = supply?.status === 'loading';
  const showSupply = supply && supply.status !== 'none';

  if (!baseId) return null;

  return (
    <aside className="base-panel" aria-label={`${location?.name ?? 'Location'} inventory`}>
      <header className="base-panel__header">
        <div className="min-w-0">
          <div className="base-panel__eyebrow">
            <MapPin className="w-3 h-3" aria-hidden="true" />
            {LOCATION_TYPE_LABEL[location?.type ?? ''] ?? location?.type ?? 'Location'} · <span className="font-mono">{baseId}</span>
          </div>
          <h2 ref={titleRef} tabIndex={-1} className="base-panel__title">{location?.name ?? baseId}</h2>
          <div className="base-panel__sub">
            {data ? (
              <>
                <StatusChip style={INVENTORY_STATUS[data.overall_status]} prefix="Overall" />
                <span>{data.location.altitude_m?.toLocaleString() ?? '—'} m · {data.location.strength ?? '—'} personnel</span>
              </>
            ) : (
              <span className="skeleton w-40 h-4" />
            )}
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={closeBasePanel} aria-label="Close panel and clear map selection" title="Close (Esc)">
          <X className="w-4 h-4" />
        </button>
      </header>

      <div className="base-panel__body" ref={bodyRef}>
        <div className="data-note">
          <Info className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
          <span>
            Synthetic demonstration data.{' '}
            {data ? <>Last reading {fmtDateTime(data.last_updated)}{data.any_stale ? ' — some readings are stale' : ''}.</> : null}
            {load?.kind === 'ready' && load.refreshing && <Loader2 className="inline w-3 h-3 ml-1 animate-spin" aria-label="Refreshing" />}
          </span>
        </div>

        {load?.kind === 'loading' && (
          <ul className="inv-list" aria-busy="true" aria-label="Loading inventory">
            {[0, 1, 2, 3].map((i) => <li key={i} className="inv-row"><span className="skeleton w-full h-12" /></li>)}
          </ul>
        )}

        {load?.kind === 'error' && (
          <div className="state-box state-box--error" role="alert">
            <p>{load.message}</p>
            <div className="flex gap-2">
              <button type="button" className="btn btn--primary" onClick={() => setReloadKey((k) => k + 1)}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Retry
              </button>
              <button type="button" className="btn btn--secondary" onClick={closeBasePanel}>
                Close
              </button>
            </div>
          </div>
        )}

        {data && (
          <>
            {showSupply ? (
              <SupplyResultView />
            ) : (
              <section className="supply-entry" aria-label="Find nearby supply">
                <div className="section-title">Nearby supply</div>
                {suggested ? (
                  <p className="section-help">
                    {items.filter((i) => (i.shortage ?? 0) > 0).length} item(s) below target. Default selection is the most severe
                    deficit; change it if needed.
                  </p>
                ) : (
                  <p className="section-help">
                    No item has an uncovered shortage (confirmed incoming supply included). You can still check nearby canteen stock
                    for any item.
                  </p>
                )}
                <div className="supply-entry__row">
                  <label className="sr-only" htmlFor="supply-item">Item</label>
                  <select
                    id="supply-item"
                    className="select"
                    value={selectedClass}
                    onChange={(e) => setChosenClass(e.target.value)}
                  >
                    {items.map((i) => (
                      <option key={i.class_id} value={i.class_id} disabled={i.status === 'unknown'}>
                        {i.class_name} — {INVENTORY_STATUS[i.status].label}
                        {(i.shortage ?? 0) > 0 ? ` (short ${fmtQty(i.shortage, i.unit, i.divisible)})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={!selectedClass || supplyBusy}
                    onClick={() => findSupply(selectedClass)}
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" /> Find nearby supply
                  </button>
                </div>
              </section>
            )}

            <section aria-label="Inventory">
              <div className="section-title flex items-center justify-between">
                <span>Inventory</span>
                <span className="section-hint" title={data.target_definition}>Target definition ⓘ</span>
              </div>
              <ul className="inv-list">
                {items.map((item) => (
                  <InventoryRow
                    key={item.class_id}
                    item={item}
                    busy={supplyBusy}
                    onFindSupply={(cls) => { setChosenClass(cls); findSupply(cls); }}
                    onOpenProposal={openProposal}
                  />
                ))}
              </ul>
            </section>
          </>
        )}
      </div>

      <footer className="base-panel__footer">
        <button type="button" className="link-btn" onClick={() => setCurrentTab('location_detail')}>
          <ExternalLink className="w-3 h-3" aria-hidden="true" /> Full location detail
        </button>
        <button type="button" className="link-btn" onClick={() => setCurrentTab('forecasting')}>
          Forecast
        </button>
        <button type="button" className="link-btn" onClick={() => setCurrentTab('plans')}>
          Movement plans
        </button>
      </footer>
    </aside>
  );
};
