import React, { useState } from 'react';
import {
  RotateCcw,
  Snowflake,
  Fuel,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
} from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';

export const OperationalHUD: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const {
    dosData,
    vehicles,
    locations,
    selectedClassId,
    setSelectedClassId,
    injectRoadClosure,
    injectFuelLeak,
    resetSimulation,
    actionNotice,
  } = useLogistics();

  const criticalCount = dosData?.critical_count ?? 0;
  const avgDos = dosData?.items?.length
    ? (dosData.items.reduce((acc, cur) => acc + cur.dos_p50, 0) / dosData.items.length).toFixed(1)
    : '0.0';

  const supplyClasses = [
    { id: 'all', label: 'All' },
    { id: 'fuel_pol', label: 'Fuel' },
    { id: 'rations', label: 'Rations' },
    { id: 'water', label: 'Water' },
    { id: 'medical', label: 'Medical' },
    { id: 'ammo', label: 'Ammo' },
  ];

  return (
    <div className="absolute top-3 left-3 z-[1000] w-[310px] sm:w-[360px] max-w-[calc(100vw-24px)] select-none">
      {/* Toast Notice */}
      {actionNotice && (
        <div className="mb-2 bg-white border border-[#5a6851] text-[#212523] text-xs px-3 py-2 rounded shadow-md flex items-center space-x-2 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 text-[#5a6851] flex-shrink-0" />
          <span className="leading-snug text-xs font-medium">{actionNotice}</span>
        </div>
      )}

      {/* Main Floating Toolset */}
      <div className="bg-white/95 backdrop-blur-md border border-[#d5d0c3] rounded-md shadow-md overflow-hidden">
        {/* Compact Header Bar */}
        <div className="px-3 py-2 bg-[#f5f4ef] border-b border-[#d5d0c3] flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-[#5a6851]" />
            <span className="text-xs font-semibold text-[#212523]">
              Sector Status
            </span>
            <span className="text-[11px] text-[#212523]/60 font-mono-num">
              ({locations.length} nodes)
            </span>
          </div>

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1 text-[#212523]/60 hover:text-[#212523] hover:bg-[#d5d0c3]/40 rounded transition"
            title={collapsed ? 'Expand Controls' : 'Collapse Controls'}
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Collapsible Content */}
        {!collapsed && (
          <div className="p-3 space-y-2.5">
            {/* Visual Metric Chips */}
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div
                className={`p-1.5 rounded border ${
                  criticalCount > 0
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : 'bg-[#f5f4ef] border-[#d5d0c3] text-[#212523]'
                }`}
              >
                <div className="text-[10px] text-[#212523]/60 uppercase font-medium">Critical</div>
                <div className="text-base font-bold font-mono-num leading-tight">{criticalCount}</div>
              </div>

              <div className="p-1.5 bg-[#f5f4ef] rounded border border-[#d5d0c3]">
                <div className="text-[10px] text-[#212523]/60 uppercase font-medium">Mean DoS</div>
                <div className="text-base font-bold font-mono-num text-[#212523] leading-tight">{avgDos}d</div>
              </div>

              <div className="p-1.5 bg-[#f5f4ef] rounded border border-[#d5d0c3]">
                <div className="text-[10px] text-[#212523]/60 uppercase font-medium">Active Fleet</div>
                <div className="text-base font-bold font-mono-num text-[#212523] leading-tight">{vehicles.length}</div>
              </div>
            </div>

            {/* Compact Filter Strip */}
            <div>
              <div className="text-[10px] text-[#212523]/60 mb-1 flex items-center justify-between font-medium">
                <span>Supply Filter</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {supplyClasses.map((cls) => {
                  const isActive = selectedClassId === cls.id;
                  return (
                    <button
                      key={cls.id}
                      onClick={() => setSelectedClassId(cls.id)}
                      className={`px-2 py-0.5 rounded text-[11px] transition ${
                        isActive
                          ? 'bg-[#5a6851] text-white font-semibold border border-[#5a6851]'
                          : 'bg-[#f5f4ef] text-[#212523] hover:bg-[#d5d0c3]/40 border border-[#d5d0c3]'
                      }`}
                    >
                      {cls.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Simulation Triggers */}
            <div className="pt-2 border-t border-[#d5d0c3]">
              <div className="text-[10px] text-[#212523]/60 mb-1 flex items-center justify-between font-medium">
                <span>Scenario Injection</span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[11px]">
                <button
                  onClick={() => injectRoadClosure('edge_kestrel_pass')}
                  className="py-1 px-1.5 bg-[#f5f4ef] hover:bg-[#d5d0c3]/50 border border-[#d5d0c3] text-[#212523] rounded transition flex items-center justify-center space-x-1"
                  title="Simulate pass closure at Kestrel Pass"
                >
                  <Snowflake className="w-3 h-3 text-[#5a6851]" />
                  <span>Blizzard</span>
                </button>

                <button
                  onClick={() => injectFuelLeak('post_delta')}
                  className="py-1 px-1.5 bg-[#f5f4ef] hover:bg-[#d5d0c3]/50 border border-[#d5d0c3] text-[#212523] rounded transition flex items-center justify-center space-x-1"
                  title="Simulate sudden rupture at Post Delta"
                >
                  <Fuel className="w-3 h-3 text-[#ba834a]" />
                  <span>Fuel Leak</span>
                </button>

                <button
                  onClick={() => resetSimulation()}
                  className="py-1 px-1.5 bg-[#f5f4ef] hover:bg-[#d5d0c3]/50 border border-[#d5d0c3] text-[#212523] rounded transition flex items-center justify-center space-x-1"
                  title="Reset simulation"
                >
                  <RotateCcw className="w-3 h-3 text-[#212523]/70" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
