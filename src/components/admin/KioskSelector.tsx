import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import type { AdminKiosk, KioskOperatingStatus } from '../../types';
import { getOverallHealth } from './hardware';

interface Props {
  kiosks: AdminKiosk[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const SEARCH_THRESHOLD = 5;

const STATUS_DOT: Record<KioskOperatingStatus, string> = {
  online: '#10B981',
  busy: '#0EA5E9',
  maintenance: '#F59E0B',
  offline: '#94A3B8',
  error: '#F43F5E',
};

/** emerald >= 80, amber 50-79, rose < 50 */
function healthPill(pct: number) {
  if (pct >= 80) return { bg: '#ECFDF5', text: '#047857' };
  if (pct >= 50) return { bg: '#FFFBEB', text: '#B45309' };
  return { bg: '#FFF1F2', text: '#BE123C' };
}

function dotFor(k: AdminKiosk) {
  return k.isActive ? STATUS_DOT[k.status] ?? STATUS_DOT.offline : STATUS_DOT.offline;
}

/** Accessible kiosk picker (combobox + listbox) for the machine stage. */
export const KioskSelector: React.FC<Props> = ({ kiosks, selectedId, onSelect }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const baseId = useId();
  const listId = `${baseId}-list`;

  const selected = kiosks.find((k) => k.id === selectedId) ?? null;
  const showSearch = kiosks.length >= SEARCH_THRESHOLD;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return kiosks;
    return kiosks.filter((k) =>
      `${k.id} ${k.name} ${k.city} ${k.location} ${k.address}`.toLowerCase().includes(q)
    );
  }, [kiosks, query]);

  const openMenu = () => {
    setQuery('');
    const idx = Math.max(0, kiosks.findIndex((k) => k.id === selectedId));
    setActiveIndex(idx);
    setOpen(true);
  };

  const close = (returnFocus = true) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  const choose = (id: string) => {
    onSelect(id);
    close();
  };

  // Focus the search box (or the list) when the menu opens
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => (showSearch ? searchRef.current : listRef.current)?.focus(), 0);
    return () => clearTimeout(t);
  }, [open, showSearch]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Keep the highlighted option in view
  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    if (!el) return;
    const list = listRef.current;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
    }
  }, [activeIndex, open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // don't also reset the machine zoom
      close();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(Math.max(0, filtered.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const k = filtered[activeIndex];
      if (k) choose(k.id);
    } else if (e.key === 'Tab') {
      close(false);
    }
  };

  const activeOptionId = filtered[activeIndex] ? `${baseId}-opt-${filtered[activeIndex].id}` : undefined;
  const selectedHealth = selected ? getOverallHealth(selected) : null;

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            openMenu();
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={selected ? `Selected kiosk: ${selected.name} (${selected.id})` : 'Select a kiosk'}
        className="flex w-full max-w-[260px] items-center gap-2.5 rounded-2xl border border-white bg-white px-3 py-2 text-left shadow-[0_8px_24px_-14px_rgba(17,24,39,0.35)] transition hover:border-[#E5E7EB] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B6CF0]/40"
      >
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: selected ? dotFor(selected) : STATUS_DOT.offline }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold leading-tight text-[#111827]">
            {selected?.name ?? 'No kiosk'}
          </span>
          <span className="block truncate font-mono text-[10px] text-[#6B7280]">
            {selected?.id ?? '—'}
            {selectedHealth !== null && ` · ${selectedHealth}%`}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#6B7280] transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className="absolute left-0 top-[calc(100%+8px)] z-40 w-[min(340px,calc(100vw-4rem))] overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
          onKeyDown={onKeyDown}
        >
          {showSearch && (
            <div className="border-b border-[#F3F4F6] p-2">
              <label className="relative block">
                <span className="sr-only">Search kiosks</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  ref={searchRef}
                  type="text"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls={listId}
                  aria-activedescendant={activeOptionId}
                  aria-autocomplete="list"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  placeholder={`Search ${kiosks.length} kiosks...`}
                  className="h-9 w-full rounded-xl bg-[#F3F4F6] pl-8 pr-3 text-xs text-[#111827] outline-none placeholder:text-[#9CA3AF] focus:ring-2 focus:ring-[#5B6CF0]/25"
                />
              </label>
            </div>
          )}

          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Kiosks"
            tabIndex={showSearch ? -1 : 0}
            aria-activedescendant={showSearch ? undefined : activeOptionId}
            className="relative max-h-[320px] overflow-y-auto p-1.5 outline-none"
          >
            {filtered.length === 0 && (
              <li className="px-3 py-6 text-center text-xs text-[#9CA3AF]">No kiosks match “{query}”.</li>
            )}
            {filtered.map((k, i) => {
              const health = getOverallHealth(k);
              const pill = healthPill(health);
              const isSelected = k.id === selectedId;
              const isActive = i === activeIndex;
              return (
                <li
                  key={k.id}
                  id={`${baseId}-opt-${k.id}`}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(k.id)}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 ${isActive ? 'bg-[#F3F4F6]' : ''}`}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dotFor(k) }} title={k.isActive ? k.status : 'deactivated'} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-1.5">
                      <span className="truncate text-[13px] font-medium text-[#111827]">{k.name}</span>
                    </span>
                    <span className="block truncate text-[11px] text-[#6B7280]">
                      <span className="font-mono text-[10px]">{k.id}</span>
                      {(k.city || k.location) && ` · ${k.city || k.location}`}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums" style={{ background: pill.bg, color: pill.text }}>
                    {health}%
                  </span>
                  <Check className={`h-3.5 w-3.5 shrink-0 text-[#111827] ${isSelected ? 'opacity-100' : 'opacity-0'}`} aria-hidden />
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
