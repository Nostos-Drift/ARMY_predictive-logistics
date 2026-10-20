import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, MapPin, X } from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';
import { fmtDateTime } from '../map/presentation';

type Filter = 'ALL' | 'CRITICAL' | 'WARNING' | 'SUPPLY';

const SEVERITY_CLASS: Record<string, string> = {
  CRITICAL: 'sev sev--critical',
  WARNING: 'sev sev--warning',
  WATCH: 'sev sev--watch',
};

/** Compact notifications panel anchored to the header bell. Backed by persisted /alerts state. */
export const AlertsDrawer: React.FC = () => {
  const { alerts, isAlertsOpen, setIsAlertsOpen, ackAlert, flyToLocation, closeBasePanel, locations } = useLogistics();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [showAcknowledged, setShowAcknowledged] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const names = useMemo(() => new Map(locations.map((l) => [l.id, l.name])), [locations]);

  useEffect(() => {
    if (!isAlertsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation(); // close only the notifications, not the base panel
        setIsAlertsOpen(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!panelRef.current?.contains(t) && !t.closest?.('[data-bell]')) setIsAlertsOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    panelRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [isAlertsOpen, setIsAlertsOpen]);

  if (!isAlertsOpen) return null;

  const isSupply = (t: string) => t.startsWith('SUPPLY_');
  const visible = alerts.filter((a) => {
    if (!showAcknowledged && a.is_acknowledged) return false;
    if (filter === 'ALL') return true;
    if (filter === 'SUPPLY') return isSupply(a.type ?? a.alert_type ?? '');
    return a.severity === filter;
  });
  const open = alerts.filter((a) => !a.is_acknowledged);
  const count = (f: Filter) => open.filter((a) => (f === 'SUPPLY' ? isSupply(a.type ?? '') : a.severity === f)).length;

  return (
    <div className="notif" role="dialog" aria-label="Notifications" ref={panelRef} tabIndex={-1}>
      <div className="notif__head">
        <h2>Notifications</h2>
        <span className="notif__count">{open.length} unacknowledged</span>
        <button type="button" className="icon-btn" onClick={() => setIsAlertsOpen(false)} aria-label="Close notifications">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="notif__filters" role="tablist" aria-label="Filter">
        {(['ALL', 'CRITICAL', 'WARNING', 'SUPPLY'] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            className={`chip-btn ${filter === f ? 'chip-btn--active' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f === 'ALL' ? `All (${open.length})` : `${f[0]}${f.slice(1).toLowerCase()} (${count(f)})`}
          </button>
        ))}
        <label className="notif__toggle">
          <input type="checkbox" checked={showAcknowledged} onChange={(e) => setShowAcknowledged(e.target.checked)} /> Show acknowledged
        </label>
      </div>
      <ul className="notif__list">
        {visible.length === 0 && <li className="notif__empty">Nothing to show under this filter.</li>}
        {visible.map((a) => {
          const type: string = a.type ?? a.alert_type ?? '';
          return (
            <li key={a.id} className={`notif__item ${a.is_acknowledged ? 'notif__item--ack' : ''}`}>
              <div className="notif__meta">
                <span className={SEVERITY_CLASS[a.severity] ?? 'sev'}>{a.severity}</span>
                <span className="notif__type">{type.replace(/_/g, ' ').toLowerCase()}</span>
                <span className="notif__time">{fmtDateTime(a.created_at)}</span>
              </div>
              <p className="notif__msg">{a.message}</p>
              {a.location_id && <p className="notif__loc">{names.get(a.location_id) ?? a.location_id}</p>}
              <div className="notif__actions">
                {a.location_id && names.has(a.location_id) && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      setIsAlertsOpen(false);
                      closeBasePanel(); // opens the base fresh: no supply connections are drawn
                      flyToLocation(a.location_id!);
                    }}
                  >
                    <MapPin className="w-3 h-3" aria-hidden="true" /> Show on map
                  </button>
                )}
                {a.is_acknowledged ? (
                  <span className="notif__acked"><Check className="w-3 h-3" aria-hidden="true" /> {a.acknowledged_by === 'system' ? 'Closed by system' : `Acknowledged${a.acknowledged_by ? ` by ${a.acknowledged_by}` : ''}`}</span>
                ) : (
                  <button type="button" className="btn btn--secondary btn--xs" onClick={() => ackAlert(a.id)}>
                    Acknowledge
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
