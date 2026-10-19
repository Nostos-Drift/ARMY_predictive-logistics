import React, { useState, useMemo } from 'react';
import {
  Layers,
  Search,
  Filter,
  MapPin,
  PlusCircle,
  Fuel,
  Utensils,
  Droplets,
  HeartPulse,
  Crosshair,
  Warehouse,
  CheckCircle2,
  RefreshCw,
  BarChart3,
  ChevronDown,
  ChevronUp,
  AlertTriangle
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Legend,
  CartesianGrid,
  ReferenceLine,
  Cell
} from 'recharts';
import { useLogistics } from '../context/LogisticsContext';
import { api } from '../api/client';
import { DoSItem } from '../types';

export const InventoryWorkspace: React.FC = () => {
  const {
    dosData,
    locations,
    selectedClassId,
    setSelectedClassId,
    flyToLocation,
    refreshData,
  } = useLogistics();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocFilter, setSelectedLocFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [targetLocation, setTargetLocation] = useState(locations[0]?.id || 'post_alpha');
  const [targetClass, setTargetClass] = useState('fuel_pol');
  const [manualQuantity, setManualQuantity] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const supplyClasses = [
    { id: 'all', label: 'All Classes' },
    { id: 'fuel_pol', label: 'Fuel' },
    { id: 'rations', label: 'Rations' },
    { id: 'water', label: 'Water' },
    { id: 'medical', label: 'Medical' },
    { id: 'ammo', label: 'Ammunition' },
  ];

  const filteredItems = useMemo(() => {
    if (!dosData?.items) return [];
    return dosData.items.filter((item) => {
      const matchQuery =
        item.location_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.class_name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchClass = selectedClassId === 'all' || item.class_id === selectedClassId;
      const matchLoc = selectedLocFilter === 'all' || item.location_id === selectedLocFilter;
      const matchSeverity = severityFilter === 'all' || item.severity === severityFilter;
      return matchQuery && matchClass && matchLoc && matchSeverity;
    });
  }, [dosData, searchQuery, selectedClassId, selectedLocFilter, severityFilter]);

  // Chart A: Days of Coverage per Depot for current class filter
  const coverageData = useMemo(() => {
    if (!dosData?.items) return [];
    const groupedByLoc: Record<string, { name: string; id: string; dos: number; req: number; severity: string }> = {};

    dosData.items.forEach((item) => {
      if (selectedClassId !== 'all' && item.class_id !== selectedClassId) return;
      if (!groupedByLoc[item.location_id]) {
        groupedByLoc[item.location_id] = {
          id: item.location_id,
          name: item.location_name.replace('Forward Post ', 'FP ').replace('Base Logistics Depot ', 'Depot ').replace('Transit Junction ', 'TJ '),
          dos: item.dos_p50,
          req: item.required_reserve_days,
          severity: item.severity,
        };
      } else {
        // Average or minimum if all classes
        if (item.dos_p50 < groupedByLoc[item.location_id].dos) {
          groupedByLoc[item.location_id].dos = item.dos_p50;
          groupedByLoc[item.location_id].severity = item.severity;
        }
      }
    });

    return Object.values(groupedByLoc).sort((a, b) => a.dos - b.dos);
  }, [dosData, selectedClassId]);

  // Chart B: Supply Class Distribution comparison across top forward posts
  const categoryComparisonData = useMemo(() => {
    if (!dosData?.items) return [];
    const locMap: Record<string, any> = {};

    dosData.items.forEach((item) => {
      const shortName = item.location_name.replace('Forward Post ', 'FP ').replace('Base Logistics Depot ', 'Depot ');
      if (!locMap[shortName]) {
        locMap[shortName] = { name: shortName };
      }
      locMap[shortName][item.class_id] = Math.round(item.dos_p50);
    });

    return Object.values(locMap).slice(0, 8);
  }, [dosData]);

  // Chart C: Stock vs Required Reserve comparison
  const stockRatioData = useMemo(() => {
    return filteredItems.slice(0, 10).map((item) => {
      const reqQty = Math.round(item.current_stock * (item.required_reserve_days / Math.max(1, item.dos_p50)));
      return {
        name: `${item.location_name.replace('Forward Post ', 'FP ')} (${item.class_name.split(' ')[0]})`,
        current: Math.round(item.current_stock),
        required: reqQty,
        deficit: Math.max(0, reqQty - item.current_stock),
        unit: item.unit,
        severity: item.severity,
      };
    });
  }, [filteredItems]);

  const handleManualStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(manualQuantity);
    if (isNaN(qty) || qty < 0) return;

    setSubmitting(true);
    try {
      await api.postManualStock(targetLocation, targetClass, qty);
      setActionMsg(`Stock verified: ${targetClass} set to ${qty} at ${targetLocation}`);
      setIsModalOpen(false);
      setManualQuantity('');
      await refreshData();
      setTimeout(() => setActionMsg(null), 3500);
    } catch (err: any) {
      alert(`Stock update failed: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 font-sans text-[#212523]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#d5d0c3]/60">
        <div>
          <h1 className="text-lg font-bold text-[#212523] tracking-tight">
            Inventory
          </h1>
          <p className="text-xs text-[#5a6851] mt-0.5">
            Stock coverage, reserve thresholds, and multi-depot sustainment analysis.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-3 py-1.5 bg-white hover:bg-[#edebe2]/50 text-[#212523] rounded-lg text-xs font-medium flex items-center space-x-1.5 transition border border-[#d5d0c3] shadow-2xs"
          >
            <PlusCircle className="w-3.5 h-3.5 text-[#5a6851]" />
            <span>Record Dip</span>
          </button>
          <button
            onClick={() => refreshData()}
            className="p-1.5 bg-white text-[#5a6851] hover:text-[#212523] rounded-lg border border-[#d5d0c3] transition shadow-2xs"
            title="Refresh Data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="bg-[#5a6851]/12 border border-[#5a6851]/30 text-[#212523] text-xs px-3 py-2 rounded-lg flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-[#5a6851] flex-shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* Compact Filter Controls */}
      <div className="p-2.5 bg-white border border-[#d5d0c3] rounded-xl shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Class Filter Tabs */}
        <div className="flex flex-wrap gap-1">
          {supplyClasses.map((cls) => {
            const isActive = selectedClassId === cls.id;
            return (
              <button
                key={cls.id}
                onClick={() => setSelectedClassId(cls.id)}
                className={`px-2.5 py-1 rounded-lg text-xs transition ${
                  isActive
                    ? 'bg-[#5a6851] text-white font-semibold shadow-2xs'
                    : 'text-[#4a5348] hover:bg-[#edebe2]/50 border border-transparent'
                }`}
              >
                {cls.label}
              </button>
            );
          })}
        </div>

        {/* Location & Status Filters */}
        <div className="flex items-center space-x-2">
          <select
            value={selectedLocFilter}
            onChange={(e) => setSelectedLocFilter(e.target.value)}
            className="bg-[#f5f4ef] border border-[#d5d0c3] text-[#212523] px-2 py-1 rounded-lg text-xs focus:outline-none"
          >
            <option value="all">All Locations</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="bg-[#f5f4ef] border border-[#d5d0c3] text-[#212523] px-2 py-1 rounded-lg text-xs focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="CRITICAL">Critical Only</option>
            <option value="WARNING">Warning</option>
            <option value="OK">Sustained</option>
          </select>
        </div>
      </div>

      {/* Visual Analytics Area: Primary Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Visual A: Days of Supply Coverage Bar Chart */}
        <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                Days of Coverage (DoS) by Formation
              </h2>
              <span className="text-[11px] text-[#6b7268]">
                {selectedClassId === 'all' ? 'Lowest class coverage' : `Class: ${selectedClassId}`} vs 14d reserve requirement
              </span>
            </div>
            <span className="text-xs text-[#5a6851] font-mono font-medium">
              {coverageData.filter((d) => d.dos < 14).length} Under Threshold
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={coverageData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#edebe2" vertical={false} />
                <XAxis dataKey="name" stroke="#6b7268" fontSize={10} angle={-30} textAnchor="end" />
                <YAxis stroke="#6b7268" fontSize={10} unit="d" />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#d5d0c3',
                    borderRadius: '8px',
                    fontSize: '11px',
                    color: '#212523',
                  }}
                  formatter={(val: any) => [`${val} days`, 'Days of Supply']}
                />
                <ReferenceLine y={14} stroke="#c0392b" strokeDasharray="3 3" label={{ value: '14d Reserve', position: 'top', fill: '#c0392b', fontSize: 10 }} />
                <Bar dataKey="dos" radius={[2, 2, 0, 0]}>
                  {coverageData.map((entry, idx) => (
                    <Cell
                      key={`cell-${idx}`}
                      fill={entry.dos < 7 ? '#c0392b' : entry.dos < 14 ? '#ba834a' : '#5a6851'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Visual B: Multi-Class Sustainment Breakdown Across Formations */}
        <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
                Supply Class Sustainment by Post
              </h2>
              <span className="text-[11px] text-[#6b7268]">
                Coverage days across Fuel, Rations, Water, Medical, Ammo
              </span>
            </div>
            <div className="flex items-center space-x-2 text-[10px] text-[#6b7268]">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#5a6851]" /> POL</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#ba834a]" /> Rations</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#212523]" /> Water</span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryComparisonData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#edebe2" vertical={false} />
                <XAxis dataKey="name" stroke="#6b7268" fontSize={10} angle={-30} textAnchor="end" />
                <YAxis stroke="#6b7268" fontSize={10} unit="d" />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#d5d0c3',
                    borderRadius: '8px',
                    fontSize: '11px',
                    color: '#212523',
                  }}
                />
                <Bar dataKey="fuel_pol" name="Fuel (POL)" fill="#5a6851" stackId="a" />
                <Bar dataKey="rations" name="Rations" fill="#ba834a" stackId="a" />
                <Bar dataKey="water" name="Water" fill="#212523" stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Supporting Visualization: Current vs Required Stock Levels */}
      <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold text-[#212523] uppercase tracking-wider">
              Stock vs Required Reserve Quantities
            </h2>
            <span className="text-[11px] text-[#6b7268]">
              Current inventory compared against strategic reserve target
            </span>
          </div>
          <span className="text-xs text-[#5a6851] font-mono">
            Showing top {stockRatioData.length} active positions
          </span>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stockRatioData} layout="vertical" margin={{ top: 5, right: 20, left: 60, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#edebe2" horizontal={false} />
              <XAxis type="number" stroke="#6b7268" fontSize={10} />
              <YAxis dataKey="name" type="category" stroke="#212523" fontSize={10} width={80} />
              <RechartsTooltip
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#d5d0c3',
                  borderRadius: '8px',
                  fontSize: '11px',
                  color: '#212523',
                }}
              />
              <Bar dataKey="current" name="Current Stock" fill="#5a6851" barSize={10} radius={[0, 2, 2, 0]} />
              <Bar dataKey="required" name="Required Reserve" fill="#ba834a" barSize={10} radius={[0, 2, 2, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Expandable Detailed Inventory Registry */}
      <div className="bg-white border border-[#d5d0c3] rounded-xl overflow-hidden shadow-2xs">
        <button
          onClick={() => setShowTable(!showTable)}
          className="w-full p-3 bg-[#f5f4ef] flex items-center justify-between text-xs font-semibold text-[#212523] hover:bg-[#edebe2]/60 transition"
        >
          <div className="flex items-center space-x-2">
            <Layers className="w-4 h-4 text-[#5a6851]" />
            <span>Detailed Inventory Records ({filteredItems.length})</span>
          </div>
          <div className="flex items-center space-x-1.5 text-[#6b7268]">
            <span className="text-[11px]">{showTable ? 'Hide Table' : 'Show Table'}</span>
            {showTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </div>
        </button>

        {showTable && (
          <div className="p-3 border-t border-[#d5d0c3]/60 space-y-3">
            <div className="flex items-center justify-between">
              <div className="relative w-64">
                <input
                  type="text"
                  placeholder="Filter records..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-7 pr-2 py-1 bg-[#f5f4ef] border border-[#d5d0c3] rounded-lg text-xs text-[#212523] focus:outline-none"
                />
                <Search className="w-3.5 h-3.5 text-[#5a6851] absolute left-2 top-1.5" />
              </div>
              <span className="text-xs text-[#6b7268] font-mono">
                {filteredItems.length} matching entries
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse font-mono">
                <thead>
                  <tr className="border-b border-[#d5d0c3]/60 text-[#6b7268] bg-[#f5f4ef] font-sans">
                    <th className="py-2 px-3">Location</th>
                    <th className="py-2 px-3">Supply Class</th>
                    <th className="py-2 px-3 text-right">Current Stock</th>
                    <th className="py-2 px-3 text-right">Burn Rate/Day</th>
                    <th className="py-2 px-3 text-right">Days of Supply</th>
                    <th className="py-2 px-3 text-right">Required Reserve</th>
                    <th className="py-2 px-3 text-center">Status</th>
                    <th className="py-2 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edebe2] text-[#212523]">
                  {filteredItems.map((item) => (
                    <tr key={`${item.location_id}-${item.class_id}`} className="hover:bg-[#f5f4ef]">
                      <td className="py-2 px-3 font-medium font-sans">{item.location_name}</td>
                      <td className="py-2 px-3 font-sans text-[#4a5348]">{item.class_name}</td>
                      <td className="py-2 px-3 text-right font-semibold">
                        {item.current_stock.toLocaleString()} {item.unit}
                      </td>
                      <td className="py-2 px-3 text-right text-[#6b7268]">
                        {Math.round(item.current_stock / Math.max(1, item.dos_p50)).toLocaleString()} {item.unit}
                      </td>
                      <td className={`py-2 px-3 text-right font-bold ${
                        item.severity === 'CRITICAL' ? 'text-rose-700' : item.severity === 'WARNING' ? 'text-[#ba834a]' : 'text-[#5a6851]'
                      }`}>
                        {item.dos_p50.toFixed(1)}d
                      </td>
                      <td className="py-2 px-3 text-right text-[#6b7268]">
                        {item.required_reserve_days}d
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          item.severity === 'CRITICAL'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : item.severity === 'WARNING'
                            ? 'bg-[#ba834a]/15 text-[#734316] border border-[#ba834a]/30'
                            : 'bg-[#5a6851]/12 text-[#2d3827] border border-[#5a6851]/30'
                        }`}>
                          {item.severity}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center">
                        <button
                          onClick={() => flyToLocation(item.location_id)}
                          className="p-1 hover:bg-[#edebe2] rounded text-[#5a6851] hover:text-[#212523]"
                          title="Locate on Map"
                        >
                          <MapPin className="w-3.5 h-3.5" />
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

      {/* Manual Stock Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#d5d0c3] rounded-xl p-4 max-w-sm w-full shadow-xl space-y-3">
            <h3 className="text-sm font-semibold text-[#212523]">Record Physical Stock Count</h3>
            <form onSubmit={handleManualStockSubmit} className="space-y-3">
              <div>
                <label className="text-xs text-[#4a5348] block mb-1">Target Location</label>
                <select
                  value={targetLocation}
                  onChange={(e) => setTargetLocation(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[#f5f4ef] border border-[#d5d0c3] rounded-lg text-xs text-[#212523] focus:outline-none"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-[#4a5348] block mb-1">Supply Class</label>
                <select
                  value={targetClass}
                  onChange={(e) => setTargetClass(e.target.value)}
                  className="w-full px-2 py-1.5 bg-[#f5f4ef] border border-[#d5d0c3] rounded-lg text-xs text-[#212523] focus:outline-none"
                >
                  <option value="fuel_pol">Fuel (POL)</option>
                  <option value="rations">Rations</option>
                  <option value="water">Water</option>
                  <option value="medical">Medical</option>
                  <option value="ammo">Ammunition</option>
                </select>
              </div>

              <div>
                <label className="text-xs text-[#4a5348] block mb-1">Measured Quantity</label>
                <input
                  type="number"
                  required
                  step="any"
                  value={manualQuantity}
                  onChange={(e) => setManualQuantity(e.target.value)}
                  placeholder="e.g. 3500"
                  className="w-full px-2 py-1.5 bg-[#f5f4ef] border border-[#d5d0c3] rounded-lg text-xs text-[#212523] font-mono focus:outline-none"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-[#d5d0c3]/60">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1 bg-[#f5f4ef] hover:bg-[#edebe2] text-[#212523] rounded-lg text-xs transition border border-[#d5d0c3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-3 py-1 bg-[#5a6851] text-white hover:bg-[#4a5542] rounded-lg text-xs font-medium transition disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save & Sync'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
