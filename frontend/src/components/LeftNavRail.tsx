import React, { useState } from 'react';
import {
  Home,
  Package,
  TrendingUp,
  Share2,
  Truck,
  Play,
  Snowflake,
  ChevronLeft,
  ChevronRight,
  Shield,
  Smartphone,
  Settings
} from 'lucide-react';
import { useLogistics, NavTab } from '../context/LogisticsContext';

export const LeftNavRail: React.FC<{
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}> = ({ collapsed: propCollapsed, onToggleCollapse }) => {
  const { currentTab, setCurrentTab, session } = useLogistics();
  const [internalCollapsed, setInternalCollapsed] = useState(false);

  const isCollapsed = propCollapsed !== undefined ? propCollapsed : internalCollapsed;
  const toggleCollapse = onToggleCollapse || (() => setInternalCollapsed((prev) => !prev));

  const navItems: Array<{ id: NavTab; label: string; icon: React.ElementType }> = [
    { id: 'map', label: 'Overview', icon: Home },
    { id: 'inventory', label: 'Inventory', icon: Package },
    { id: 'forecasting', label: 'Forecasting', icon: TrendingUp },
    { id: 'network', label: 'Network', icon: Share2 },
    { id: 'plans', label: 'Routes', icon: Truck },
    { id: 'scenarios', label: 'Simulation', icon: Play },
    { id: 'prepositioning', label: 'Winter Planning', icon: Snowflake },
  ];

  return (
    <aside
      className={`h-[calc(100vh-3.5rem)] bg-white border-r border-[#d5d0c3] flex flex-col justify-between py-3 select-none z-30 flex-shrink-0 transition-all duration-200 ${
        isCollapsed ? 'w-16 items-center px-2' : 'w-52 px-3'
      }`}
    >
      {/* Top Nav Items */}
      <nav className="flex flex-col space-y-1 w-full">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setCurrentTab(item.id)}
              className={`flex items-center rounded-lg transition-colors group relative ${
                isCollapsed
                  ? 'w-11 h-11 justify-center'
                  : 'w-full px-3 py-2.5 justify-start space-x-3'
              } ${
                isActive
                  ? 'bg-[#5a6851]/12 text-[#212523] font-semibold border-l-2 border-[#5a6851]'
                  : 'text-[#4a5348] hover:text-[#212523] hover:bg-[#edebe2]/60'
              }`}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon
                className={`w-4.5 h-4.5 flex-shrink-0 ${
                  isActive ? 'text-[#5a6851]' : 'text-[#5a6851]/70 group-hover:text-[#212523]'
                }`}
              />

              {!isCollapsed && (
                <span className="text-xs font-medium tracking-tight truncate">
                  {item.label}
                </span>
              )}

              {/* Tooltip on collapsed hover */}
              {isCollapsed && (
                <span className="absolute left-14 px-2 py-1 bg-[#212523] text-[#f5f4ef] text-[11px] font-sans rounded shadow-md opacity-0 group-hover:opacity-100 pointer-events-none transition whitespace-nowrap z-50">
                  {item.label}
                </span>
              )}
            </button>
          );
        })}

        {/* Role-specific shortcuts */}
        {session?.role === 'field_commander' && (
          <button
            onClick={() => setCurrentTab('field_pwa')}
            className={`flex items-center rounded-lg transition-colors group mt-2 ${
              isCollapsed
                ? 'w-11 h-11 justify-center'
                : 'w-full px-3 py-2.5 justify-start space-x-3'
            } ${
              currentTab === 'field_pwa'
                ? 'bg-[#5a6851]/12 text-[#212523] font-semibold border-l-2 border-[#5a6851]'
                : 'text-[#4a5348] hover:text-[#212523] hover:bg-[#edebe2]'
            }`}
            title="Field PWA"
          >
            <Smartphone className="w-4.5 h-4.5 text-[#5a6851]/80 group-hover:text-[#212523]" />
            {!isCollapsed && (
              <span className="text-xs font-medium tracking-tight">Field PWA</span>
            )}
          </button>
        )}

        {session?.role === 'admin' && (
          <button
            onClick={() => setCurrentTab('admin')}
            className={`flex items-center rounded-lg transition-colors group mt-1 ${
              isCollapsed
                ? 'w-11 h-11 justify-center'
                : 'w-full px-3 py-2.5 justify-start space-x-3'
            } ${
              currentTab === 'admin'
                ? 'bg-[#5a6851]/12 text-[#212523] font-semibold border-l-2 border-[#5a6851]'
                : 'text-[#4a5348] hover:text-[#212523] hover:bg-[#edebe2]'
            }`}
            title="Admin Config"
          >
            <Settings className="w-4.5 h-4.5 text-[#5a6851]/80 group-hover:text-[#212523]" />
            {!isCollapsed && (
              <span className="text-xs font-medium tracking-tight">Admin Config</span>
            )}
          </button>
        )}
      </nav>

      {/* Bottom: Collapse Button */}
      <div className="w-full pt-2 border-t border-[#d5d0c3]">
        <button
          onClick={toggleCollapse}
          className={`flex items-center text-[#4a5348] hover:text-[#212523] hover:bg-[#edebe2] rounded-lg py-2 transition w-full ${
            isCollapsed ? 'justify-center px-0' : 'px-3 space-x-2'
          }`}
          title={isCollapsed ? 'Expand navigation' : 'Collapse navigation'}
        >
          {isCollapsed ? (
            <ChevronRight className="w-4 h-4 text-[#5a6851]" />
          ) : (
            <>
              <ChevronLeft className="w-4 h-4 text-gray-500 flex-shrink-0" />
              <span className="text-xs font-medium tracking-tight">Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
};
