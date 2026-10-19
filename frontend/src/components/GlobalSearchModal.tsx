import React, { useState, useEffect, useRef } from 'react';
import { Search, MapPin, Route, Layers, X, ArrowRight } from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';

export const GlobalSearchModal: React.FC = () => {
  const {
    isSearchOpen,
    setIsSearchOpen,
    locations,
    roadEdges,
    flyToLocation,
    setSelectedClassId,
    setCurrentTab,
  } = useLogistics();

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
    }
  }, [isSearchOpen]);

  // Global hotkey Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isSearchOpen) {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen, setIsSearchOpen]);

  if (!isSearchOpen) return null;

  const filteredLocations = locations.filter(
    (l) =>
      l.name.toLowerCase().includes(query.toLowerCase()) ||
      l.code.toLowerCase().includes(query.toLowerCase()) ||
      l.type.toLowerCase().includes(query.toLowerCase())
  );

  const filteredRoutes = roadEdges.filter(
    (r) =>
      r.name.toLowerCase().includes(query.toLowerCase()) ||
      r.status.toLowerCase().includes(query.toLowerCase())
  );

  const supplyClasses = [
    { id: 'fuel_pol', name: 'Fuel (POL)' },
    { id: 'rations', name: 'Rations' },
    { id: 'water', name: 'Water' },
    { id: 'medical', name: 'Medical' },
    { id: 'ammo', name: 'Ammunition' },
  ].filter((c) => c.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="fixed inset-0 z-[1100] bg-black/50 backdrop-blur-xs flex items-start justify-center pt-20 px-4 font-sans">
      <div className="w-full max-w-md bg-white border border-[#d5d0c3] rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
        {/* Input box */}
        <div className="p-3 border-b border-[#d5d0c3]/60 flex items-center space-x-2 bg-[#f5f4ef]">
          <Search className="w-4 h-4 text-[#5a6851]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search posts, depots, corridors, or supplies..."
            className="flex-1 bg-transparent text-[#212523] placeholder-[#4a5348]/60 text-xs focus:outline-none"
          />
          <button
            onClick={() => setIsSearchOpen(false)}
            className="p-1 text-[#4a5348] hover:text-[#212523] rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-2 text-xs">
          {/* Locations */}
          {filteredLocations.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] uppercase font-semibold text-[#5a6851]">
                Formations & Depots ({filteredLocations.length})
              </div>
              <div className="space-y-0.5">
                {filteredLocations.slice(0, 5).map((loc) => (
                  <button
                    key={loc.id}
                    onClick={() => {
                      setIsSearchOpen(false);
                      flyToLocation(loc.id);
                    }}
                    className="w-full px-2 py-1.5 rounded hover:bg-[#edebe2]/50 text-left flex items-center justify-between text-[#212523] transition group"
                  >
                    <div className="flex items-center space-x-2">
                      <MapPin className="w-3.5 h-3.5 text-[#5a6851]" />
                      <div>
                        <span className="font-medium">{loc.name}</span>
                        <span className="text-[10px] text-[#6b7268] font-mono ml-1.5">({loc.altitude_m}m)</span>
                      </div>
                    </div>
                    <span className="text-[10px] text-[#6b7268] group-hover:text-[#212523] flex items-center gap-1">
                      <span>Inspect</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Routes */}
          {filteredRoutes.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] uppercase font-semibold text-[#5a6851]">
                Corridors ({filteredRoutes.length})
              </div>
              <div className="space-y-0.5">
                {filteredRoutes.slice(0, 4).map((edge) => (
                  <button
                    key={edge.id}
                    onClick={() => {
                      setIsSearchOpen(false);
                      setCurrentTab('network');
                    }}
                    className="w-full px-2 py-1.5 rounded hover:bg-[#edebe2]/50 text-left flex items-center justify-between text-[#212523] transition group"
                  >
                    <div className="flex items-center space-x-2">
                      <Route className="w-3.5 h-3.5 text-[#ba834a]" />
                      <div>
                        <span className="font-medium">{edge.name}</span>
                        <span className="text-[10px] text-[#6b7268] font-mono ml-1.5">{edge.length_km ?? edge.distance_km}km</span>
                      </div>
                    </div>
                    <span className="text-[10px] text-[#6b7268] group-hover:text-[#212523] flex items-center gap-1">
                      <span>View</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Supply classes */}
          {supplyClasses.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] uppercase font-semibold text-[#5a6851]">
                Supply Classes ({supplyClasses.length})
              </div>
              <div className="space-y-0.5">
                {supplyClasses.map((cls) => (
                  <button
                    key={cls.id}
                    onClick={() => {
                      setSelectedClassId(cls.id);
                      setIsSearchOpen(false);
                      setCurrentTab('inventory');
                    }}
                    className="w-full px-2 py-1.5 rounded hover:bg-[#edebe2]/50 text-left flex items-center justify-between text-[#212523] transition group"
                  >
                    <div className="flex items-center space-x-2">
                      <Layers className="w-3.5 h-3.5 text-[#5a6851]" />
                      <span className="font-medium">{cls.name}</span>
                    </div>
                    <span className="text-[10px] text-[#6b7268] group-hover:text-[#212523] flex items-center gap-1">
                      <span>Filter</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
