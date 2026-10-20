import React, { useEffect, useState } from 'react';
import { Bell, LogOut, Menu } from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';
import { IndianArmyLogo } from './IndianArmyLogo';
import { HeaderSearch } from './HeaderSearch';

const CONNECTION_TEXT = {
  connecting: 'Connecting…',
  online: 'Live',
  degraded: 'Partial data',
  offline: 'Backend unreachable',
} as const;

export const TopNav: React.FC<{ onToggleSidebar: () => void }> = ({ onToggleSidebar }) => {
  const { session, logout, alerts, isAlertsOpen, setIsAlertsOpen, connection } = useLogistics();
  const unack = alerts.filter((a) => !a.is_acknowledged).length;
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const initials = session?.name
    ? session.name.replace(/\(.*\)/, '').split(/\s+/).filter((p) => /^[A-Z]/.test(p) && !p.endsWith('.')).map((p) => p[0]).join('').slice(0, 2)
    : '?';
  const updated = connection.lastSuccessAt
    ? connection.lastSuccessAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'never';

  return (
    <header className="top-bar">
      <div className="top-bar__left">
        <button type="button" className="icon-btn" onClick={onToggleSidebar} aria-label="Toggle navigation" title="Toggle navigation">
          <Menu className="w-4 h-4" />
        </button>
        <div className="brand">
          <IndianArmyLogo className="w-6 h-6" />
          <div className="brand__text">
            <span className="brand__name">Predictive Logistics</span>
            <span className="brand__sub">Forward Supply Chain · Indian Army</span>
          </div>
        </div>
      </div>

      <HeaderSearch />

      <div className="top-bar__right">
        <span className="data-chip" title="All locations, inventories and canteens in this application are synthetic demonstration data.">
          Synthetic data
        </span>
        <span
          className={`conn conn--${connection.status}`}
          title={`Last successful refresh: ${updated}${connection.failedEndpoints.length ? `\nFailing: ${connection.failedEndpoints.join(', ')}` : ''}`}
        >
          <span className="conn__dot" aria-hidden="true" />
          <span className="conn__text">{CONNECTION_TEXT[connection.status]}</span>
        </span>
        <time className="top-bar__time" dateTime={now.toISOString()}>
          {now.toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}{' '}
          {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </time>
        <button
          type="button"
          data-bell
          className="icon-btn icon-btn--bordered relative"
          onClick={() => setIsAlertsOpen((o) => !o)}
          aria-expanded={isAlertsOpen}
          aria-label={`Notifications, ${unack} unacknowledged`}
          title="Notifications"
        >
          <Bell className="w-4 h-4" />
          {unack > 0 && <span className="bell-count" aria-hidden="true">{unack > 99 ? '99+' : unack}</span>}
        </button>
        <div className="user-pill" title={`${session?.name ?? ''} (${session?.role ?? ''})`}>
          <span className="user-pill__avatar" aria-hidden="true">{initials}</span>
          <span className="user-pill__role">{session?.role?.replace('_', ' ')}</span>
          <button type="button" className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
