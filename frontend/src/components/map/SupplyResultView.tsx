import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, Loader2, RefreshCw, X } from 'lucide-react';
import { useLogistics } from '../../context/LogisticsContext';
import type { Recommendation, SupplyCandidate, SupplyProposal } from '../../types/supply';
import { fmtDateTime, fmtKm, fmtQty, OUTCOME_STYLE, PROPOSAL_STATUS, shortFacilityName } from '../../map/presentation';
import { StatusChip } from './StatusChip';

const DEMO_NOTE =
  'Demonstration approval workflow: approving reserves canteen stock inside this application only. It does not dispatch transport or move real inventory.';

const Header: React.FC<{ title: string; chip?: React.ReactNode; onClear: () => void }> = ({ title, chip, onClear }) => (
  <div className="supply-head">
    <div className="min-w-0">
      <div className="section-title">Nearby supply</div>
      <div className="supply-head__title">{title}</div>
      {chip}
    </div>
    <button type="button" className="btn btn--ghost" onClick={onClear} title="Remove supply lines and canteen highlights; keep this base open">
      <X className="w-3.5 h-3.5" aria-hidden="true" /> Clear supply view
    </button>
  </div>
);

const StaleBanner: React.FC<{ reasons: string[]; onRecalculate: () => void; label?: string }> = ({ reasons, onRecalculate, label }) => (
  <div className="state-box state-box--warn" role="status">
    <div className="flex items-start gap-2">
      <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
      <div>
        <p className="font-semibold">{label ?? 'This result is out of date.'}</p>
        <ul className="list-disc pl-4 mt-1">
          {reasons.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </div>
    </div>
    <button type="button" className="btn btn--primary mt-2" onClick={onRecalculate}>
      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Recalculate
    </button>
  </div>
);

const ShortageMath: React.FC<{ rec: Recommendation }> = ({ rec }) => {
  const c = rec.calculation;
  const u = rec.item.unit;
  const d = rec.item.divisible;
  return (
    <div className="calc" aria-label="Shortage calculation">
      <div><span>Target</span><strong>{fmtQty(c.target, u, d)}</strong></div>
      <div><span>− Usable</span><strong>{fmtQty(c.usable, u, d)}</strong></div>
      <div><span>− Confirmed incoming</span><strong>{fmtQty(c.confirmed_incoming, u, d)}</strong></div>
      <div className="calc__total"><span>= Shortage</span><strong>{fmtQty(c.shortage, u, d)}</strong></div>
    </div>
  );
};

const CandidateList: React.FC<{ rec: Recommendation; onUseFirst: (id: string) => void; disabled: boolean }> = ({ rec, onUseFirst, disabled }) => {
  const [open, setOpen] = useState(false);
  const others = rec.candidates.filter((c) => c.role !== 'recommended');
  if (!others.length && rec.facilities_without_item === 0) return null;
  const alternatives = others.filter((c) => c.role === 'alternative');
  const ineligible = others.filter((c) => c.role === 'ineligible');
  const item = (c: SupplyCandidate) => (
    <li key={c.facility_id} className={`cand cand--${c.role}`}>
      <div className="cand__head">
        <span className="cand__name">{shortFacilityName(c.name)} <span className="font-mono">{c.code}</span></span>
        <span className="cand__dist">{fmtKm(c.distance_km)}</span>
      </div>
      <div className="cand__meta">
        {c.transferable !== null ? <>Transferable {fmtQty(c.transferable, c.unit, rec.item.divisible)}</> : <>Not comparable</>}
        {c.recorded_unit !== c.unit && c.conversion_factor ? <> · recorded in {c.recorded_unit}</> : null}
        {c.can_cover_full_shortage ? <> · can cover full shortage</> : null}
      </div>
      {c.reasons.length > 0 && <div className="cand__reason">{c.reasons.join('; ')}</div>}
      {c.role === 'alternative' && (
        <button type="button" className="link-btn" disabled={disabled} onClick={() => onUseFirst(c.facility_id)}>
          Use this canteen first
        </button>
      )}
    </li>
  );
  return (
    <div className="cand-block">
      <button type="button" className="disclosure" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <ChevronDown className={`w-3.5 h-3.5 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        Other canteens considered ({alternatives.length} eligible, {ineligible.length} not eligible)
      </button>
      {open && (
        <>
          <ul className="cand-list">{alternatives.map(item)}{ineligible.map(item)}</ul>
          <p className="section-help">
            {rec.facilities_without_item > 0 && `${rec.facilities_without_item} canteen(s) do not stock this item. `}
            {rec.further_facilities_omitted > 0 && `${rec.further_facilities_omitted} more stock it beyond the ${rec.search_radius_km} km radius.`}
          </p>
        </>
      )}
    </div>
  );
};

const Allocation: React.FC<{ lines: Array<{ key: string; name: string; code: string | null; quantity: number; distance: number; rationale: string | null; transferable?: number }>; unit: string; divisible: boolean }> = ({ lines, unit, divisible }) => (
  <ol className="alloc">
    {lines.map((l, i) => (
      <li key={l.key} className="alloc__line">
        <span className="alloc__seq" aria-hidden="true">{i + 1}</span>
        <div className="min-w-0 flex-1">
          <div className="alloc__head">
            <span className="alloc__name">{shortFacilityName(l.name)} <span className="font-mono">{l.code}</span></span>
            <strong>{fmtQty(l.quantity, unit, divisible)}</strong>
          </div>
          <div className="alloc__meta">
            {fmtKm(l.distance)} straight-line{l.transferable !== undefined ? ` · ${fmtQty(l.transferable, unit, divisible)} transferable` : ''}
          </div>
          {l.rationale && <div className="alloc__why">{l.rationale}</div>}
        </div>
      </li>
    ))}
  </ol>
);

const ResultBody: React.FC<{ rec: Recommendation; stale: string[] | null }> = ({ rec, stale }) => {
  const { findSupply, submitProposal, supplyActionPending, supplyActionError, openProposal } = useLogistics();
  const [showWhy, setShowWhy] = useState(false);
  const u = rec.item.unit;
  const d = rec.item.divisible;
  const proposable = (rec.outcome === 'full' || rec.outcome === 'partial') && !stale;
  const recalc = () => findSupply(rec.item.class_id, rec.preferred_facility_id);
  return (
    <>
      {stale && <StaleBanner reasons={stale} onRecalculate={recalc} />}
      {rec.base_data.warning && (
        <div className="state-box state-box--warn" role="note"><AlertTriangle className="w-4 h-4 inline mr-1" aria-hidden="true" />{rec.base_data.warning}</div>
      )}
      <ShortageMath rec={rec} />
      <p className="supply-summary">{rec.summary}</p>

      {rec.recommended.length > 0 && (
        <>
          <Allocation
            unit={u}
            divisible={d}
            lines={rec.recommended.map((l) => ({ key: l.facility_id, name: l.name, code: l.code, quantity: l.quantity, distance: l.distance_km, rationale: l.rationale, transferable: l.transferable }))}
          />
          <div className="totals">
            <span>Proposed <strong>{fmtQty(rec.total_proposed, u, d)}</strong></span>
            <span className={rec.remaining_shortage > 0 ? 'totals__remaining' : ''}>
              Remaining shortage <strong>{fmtQty(rec.remaining_shortage, u, d)}</strong>
            </span>
          </div>
        </>
      )}
      {rec.outcome === 'unavailable' && (
        <div className="state-box state-box--error" role="status">
          Remaining shortage <strong>{fmtQty(rec.remaining_shortage, u, d)}</strong>. Consider a depot movement plan.
        </div>
      )}

      <CandidateList rec={rec} disabled={supplyActionPending} onUseFirst={(id) => findSupply(rec.item.class_id, id)} />

      <button type="button" className="disclosure" aria-expanded={showWhy} onClick={() => setShowWhy((o) => !o)}>
        <ChevronDown className={`w-3.5 h-3.5 ${showWhy ? 'rotate-180' : ''}`} aria-hidden="true" /> How this was calculated
      </button>
      {showWhy && (
        <div className="why">
          <p><strong>Strategy:</strong> {rec.strategy_description}</p>
          <ul className="list-disc pl-4">
            {rec.explanation.slice(1).map((e) => <li key={e}>{e}</li>)}
          </ul>
          <p>{rec.calculation.target_definition}</p>
          <p>Forecast method: {rec.calculation.forecast_method ?? 'not available'}.</p>
          <p>{rec.distance_note}</p>
          <p>Eligible canteens: matching item, convertible unit, active, data newer than {Math.round(rec.stale_after_hours / 24)} days, within {rec.search_radius_km} km, transferable &gt; 0 (on hand − reserved − protected).</p>
          <p className="section-help">Calculated {fmtDateTime(rec.calculated_at)}.</p>
        </div>
      )}

      <p className="section-help">{rec.decision_support_note}</p>
      {supplyActionError && <div className="state-box state-box--error" role="alert">{supplyActionError}</div>}
      {rec.existing_pending_proposal_id ? (
        <button type="button" className="btn btn--secondary w-full" onClick={() => openProposal(rec.existing_pending_proposal_id!)}>
          A proposal for this item is already pending — view it
        </button>
      ) : proposable ? (
        <>
          {rec.stale_pending_proposal_id && (
            <p className="section-help">An earlier pending proposal for this item is out of date; submitting replaces it (it will be marked stale).</p>
          )}
        <button type="button" className="btn btn--primary w-full" disabled={supplyActionPending} onClick={submitProposal}>
          {supplyActionPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : null}
          Submit proposal for approval
        </button>
        </>
      ) : null}
    </>
  );
};

const ProposalBody: React.FC<{ proposal: SupplyProposal; liveStale: string[] | null }> = ({ proposal, liveStale }) => {
  const { decideProposal, findSupply, session, supplyActionPending, supplyActionError } = useLogistics();
  const canDecide = session?.role === 'planner' || session?.role === 'admin';
  const isCreator = session?.username === proposal.created_by;
  const u = proposal.unit;
  const divisible = !['kits', 'crates', 'units'].includes(u);
  const staleReasons = proposal.status === 'stale'
    ? [proposal.status_reason || 'Inventory changed since the proposal was created.']
    : liveStale;
  return (
    <>
      {staleReasons && (
        <StaleBanner
          reasons={staleReasons}
          label={proposal.status === 'stale' ? 'This proposal was invalidated.' : 'Inventory changed since this proposal was created; approval will be refused.'}
          onRecalculate={() => findSupply(proposal.class_id)}
        />
      )}
      <Allocation
        unit={u}
        divisible={divisible}
        lines={proposal.lines.map((l) => ({ key: l.facility_id, name: l.facility_name, code: l.facility_code, quantity: l.quantity, distance: l.distance_km, rationale: l.rationale }))}
      />
      <div className="totals">
        <span>Proposed <strong>{fmtQty(proposal.total_quantity, u, divisible)}</strong> of {fmtQty(proposal.shortage, u, divisible)}</span>
        <span className={proposal.remaining_shortage > 0 ? 'totals__remaining' : ''}>Remaining <strong>{fmtQty(proposal.remaining_shortage, u, divisible)}</strong></span>
      </div>
      <dl className="kv">
        <div><dt>Created</dt><dd>{fmtDateTime(proposal.created_at)} by {proposal.created_by}</dd></div>
        {proposal.decided_at && <div><dt>Decided</dt><dd>{fmtDateTime(proposal.decided_at)}{proposal.decided_by ? ` by ${proposal.decided_by}` : ''}</dd></div>}
        {proposal.received_at && <div><dt>Received</dt><dd>{fmtDateTime(proposal.received_at)}</dd></div>}
      </dl>
      <p className="section-help">{DEMO_NOTE}</p>
      {supplyActionError && <div className="state-box state-box--error" role="alert">{supplyActionError}</div>}
      <div className="proposal-actions">
        {proposal.status === 'pending_approval' && canDecide && (
          <>
            <button type="button" className="btn btn--primary" disabled={supplyActionPending || Boolean(liveStale)} onClick={() => decideProposal('approve')}>
              Approve &amp; reserve
            </button>
            <button type="button" className="btn btn--secondary" disabled={supplyActionPending} onClick={() => decideProposal('reject')}>
              Reject
            </button>
          </>
        )}
        {proposal.status === 'pending_approval' && !canDecide && (
          <p className="section-help">Awaiting a logistics planner's approval.</p>
        )}
        {proposal.status === 'pending_approval' && (isCreator || canDecide) && (
          <button type="button" className="btn btn--ghost" disabled={supplyActionPending} onClick={() => decideProposal('cancel')}>
            Cancel proposal
          </button>
        )}
        {proposal.status === 'approved' && canDecide && (
          <>
            <button type="button" className="btn btn--primary" disabled={supplyActionPending} onClick={() => decideProposal('receive')}>
              Record receipt (demo)
            </button>
            <button type="button" className="btn btn--ghost" disabled={supplyActionPending} onClick={() => decideProposal('cancel')}>
              Cancel &amp; release reservation
            </button>
          </>
        )}
        {['received', 'rejected', 'cancelled'].includes(proposal.status) && (
          <button type="button" className="btn btn--secondary" onClick={() => findSupply(proposal.class_id)}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Check supply again
          </button>
        )}
      </div>
    </>
  );
};

export const SupplyResultView: React.FC = () => {
  const { mapState, clearSupply, findSupply } = useLogistics();
  if (mapState.view.kind !== 'base') return null;
  const s = mapState.view.supply;

  if (s.status === 'loading') {
    return (
      <section className="supply-block" aria-busy="true" aria-live="polite">
        <Header title="Calculating…" onClear={clearSupply} />
        <div className="state-box"><Loader2 className="w-4 h-4 animate-spin inline mr-2" aria-hidden="true" />Checking canteen stock, reservations and distances…</div>
      </section>
    );
  }
  if (s.status === 'error') {
    return (
      <section className="supply-block" aria-live="polite">
        <Header title="Supply search failed" onClear={clearSupply} />
        <div className="state-box state-box--error" role="alert">
          <p>{s.message}</p>
          {s.code !== 'UNKNOWN_INVENTORY' && (
            <button type="button" className="btn btn--primary mt-2" onClick={() => findSupply(s.classId, s.preferredFacilityId)}>
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Try again
            </button>
          )}
        </div>
      </section>
    );
  }
  if (s.status === 'result') {
    const rec = s.result;
    return (
      <section className="supply-block" aria-live="polite">
        <Header
          title={rec.item.class_name}
          chip={<div className="flex gap-1.5 flex-wrap mt-1"><StatusChip style={OUTCOME_STYLE[rec.outcome]} />{s.stale && <StatusChip style={PROPOSAL_STATUS.stale} compact />}{rec.preferred_facility_id && <span className="tag">Alternative selected</span>}</div>}
          onClear={clearSupply}
        />
        <ResultBody rec={rec} stale={s.stale} />
      </section>
    );
  }
  if (s.status === 'proposal') {
    const p = s.proposal;
    return (
      <section className="supply-block" aria-live="polite">
        <Header
          title={`Proposal · ${p.class_name}`}
          chip={<div className="flex gap-1.5 flex-wrap mt-1"><StatusChip style={PROPOSAL_STATUS[p.status]} /><StatusChip style={OUTCOME_STYLE[p.outcome]} compact /></div>}
          onClear={clearSupply}
        />
        <ProposalBody proposal={p} liveStale={s.liveStale} />
      </section>
    );
  }
  return null;
};
