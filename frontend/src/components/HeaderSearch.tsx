import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Search, Store } from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';
import { INVENTORY_STATUS, LOCATION_TYPE_LABEL } from '../map/presentation';

interface Result {
  kind: 'base' | 'facility';
  id: string;
  title: string;
  sub: string;
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD');

export const HeaderSearch: React.FC = () => {
  const { locations, facilities, baseStatuses, flyToLocation, focusFacility, setOverlay, setCurrentTab, closeBasePanel } = useLogistics();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // Ctrl/Cmd+K focuses search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const results = useMemo<Result[]>(() => {
    const q = norm(query.trim());
    if (!q) return [];
    const bases: Result[] = locations
      .filter((l) => norm(l.name).includes(q) || norm(l.id).includes(q))
      .map((l) => ({
        kind: 'base',
        id: l.id,
        title: l.name,
        sub: `${LOCATION_TYPE_LABEL[l.type] ?? l.type} · ${l.id}${baseStatuses[l.id] ? ` · ${INVENTORY_STATUS[baseStatuses[l.id].overall_status].label}` : ''}`,
      }));
    const facs: Result[] = facilities
      .filter((f) => norm(f.name).includes(q) || norm(f.code).includes(q) || norm(f.id).includes(q))
      .map((f) => ({ kind: 'facility', id: f.id, title: f.name, sub: `Canteen ${f.code} · synthetic${f.status !== 'active' ? ` · ${f.status}` : ''}` }));
    const rank = (r: Result) => (norm(r.title).startsWith(q) ? 0 : 1);
    return [...bases, ...facs].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title)).slice(0, 10);
  }, [query, locations, facilities, baseStatuses]);

  const choose = (r: Result) => {
    setOpen(false);
    setQuery('');
    setActive(-1);
    inputRef.current?.blur();
    if (r.kind === 'base') {
      flyToLocation(r.id);
    } else {
      closeBasePanel();
      setOverlay('canteens', true);
      setCurrentTab('map');
      focusFacility(r.id);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      // Never guess: select only an explicitly highlighted result or a single unambiguous match.
      if (active >= 0 && results[active]) choose(results[active]);
      else if (results.length === 1) choose(results[0]);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const listId = 'header-search-results';
  return (
    <div className="hdr-search" ref={boxRef}>
      <Search className="hdr-search__icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        className="hdr-search__input"
        placeholder="Search bases or canteens"
        aria-label="Search bases or canteens"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `hs-opt-${active}` : undefined}
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <kbd className="hdr-search__kbd" aria-hidden="true">⌘K</kbd>
      {open && query.trim() && (
        <ul id={listId} role="listbox" className="hdr-search__list">
          {results.length === 0 && <li className="hdr-search__empty">No base or canteen matches “{query}”.</li>}
          {results.length > 1 && active < 0 && (
            <li className="hdr-search__hint" aria-hidden="true">{results.length} matches — choose one</li>
          )}
          {results.map((r, i) => (
            <li
              key={`${r.kind}-${r.id}`}
              id={`hs-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className={`hdr-search__opt ${i === active ? 'hdr-search__opt--active' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); choose(r); }}
              onMouseEnter={() => setActive(i)}
            >
              {r.kind === 'base' ? <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> : <Store className="w-3.5 h-3.5" aria-hidden="true" />}
              <span className="min-w-0">
                <span className="hdr-search__title">{r.title}</span>
                <span className="hdr-search__sub">{r.sub}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
