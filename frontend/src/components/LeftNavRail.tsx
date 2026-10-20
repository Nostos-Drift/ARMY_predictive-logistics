import React from 'react';
import {
  BarChart3, ChevronsLeft, ChevronsRight, Map as MapIcon, Package, Settings, Share2, Smartphone, Snowflake,
  Store, TrendingUp, Truck, FlaskConical,
} from 'lucide-react';
import { useLogistics, NavTab } from '../context/LogisticsContext';

interface NavItem { id: NavTab; label: string; icon: React.ElementType; hint: string }

const GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Operations',
    items: [
      { id: 'map', label: 'Operations map', icon: MapIcon, hint: 'Bases, inventory and nearby supply' },
      { id: 'inventory', label: 'Inventory', icon: Package, hint: 'Days of supply across all bases' },
      { id: 'canteens', label: 'Canteens & proposals', icon: Store, hint: 'Synthetic canteen stock and supply proposals' },
      { id: 'forecasting', label: 'Demand forecasting', icon: TrendingUp, hint: 'P10/P50/P90 demand forecasts' },
    ],
  },
  {
    label: 'Planning',
    items: [
      { id: 'plans', label: 'Movement plans', icon: Truck, hint: 'Optimised convoy, air and porter plans' },
      { id: 'network', label: 'Road & fleet network', icon: Share2, hint: 'Corridor risk and fleet status' },
      { id: 'scenarios', label: 'Scenario simulation', icon: FlaskConical, hint: 'What-if stress tests' },
      { id: 'prepositioning', label: 'Winter pre-positioning', icon: Snowflake, hint: 'Stockpile sizing for isolation windows' },
    ],
  },
  {
    label: 'Insights',
    items: [{ id: 'analytics', label: 'Analytics', icon: BarChart3, hint: 'KPIs, alerts and charts' }],
  },
];

export const LeftNavRail: React.FC<{
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}> = ({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) => {
  const { currentTab, setCurrentTab, session } = useLogistics();

  const roleItems: NavItem[] = [];
  if (session?.role === 'field_commander') roleItems.push({ id: 'field_pwa', label: 'Field commander view', icon: Smartphone, hint: 'Post reporting (offline capable)' });
  if (session?.role === 'admin') roleItems.push({ id: 'admin', label: 'Admin & settings', icon: Settings, hint: 'Thresholds, model governance, audit log' });
  const groups = roleItems.length ? [...GROUPS, { label: 'Role', items: roleItems }] : GROUPS;

  const go = (id: NavTab) => {
    setCurrentTab(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && <div className="nav-scrim" onClick={onCloseMobile} aria-hidden="true" />}
      <nav
        className={`side-nav ${collapsed ? 'side-nav--collapsed' : ''} ${mobileOpen ? 'side-nav--mobile-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="side-nav__groups">
          {groups.map((g) => (
            <div key={g.label} className="side-nav__group">
              <div className="side-nav__group-label" aria-hidden={collapsed}>{g.label}</div>
              <ul>
                {g.items.map((item) => {
                  const Icon = item.icon;
                  const active = currentTab === item.id || (item.id === 'map' && currentTab === 'location_detail');
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`side-nav__item ${active ? 'side-nav__item--active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                        aria-label={collapsed ? item.label : undefined}
                        title={collapsed ? `${item.label} — ${item.hint}` : item.hint}
                        onClick={() => go(item.id)}
                      >
                        <Icon className="side-nav__icon" aria-hidden="true" />
                        <span className="side-nav__label">{item.label}</span>
                        {collapsed && <span className="side-nav__tip" role="tooltip">{item.label}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="side-nav__collapse"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
        >
          {collapsed ? <ChevronsRight className="w-4 h-4" aria-hidden="true" /> : <ChevronsLeft className="w-4 h-4" aria-hidden="true" />}
          <span className="side-nav__label">Collapse</span>
        </button>
      </nav>
    </>
  );
};
