import React, { useEffect, useRef } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import type { AdminKiosk } from '../../types';
import { CATEGORY_LABELS, getKioskParts, healthTone } from './hardware';

interface Props {
  kiosk: AdminKiosk | null;
  selectedPartKey: string | null;
  onSelectPart: (key: string) => void;
  className?: string;
}

/** "Identification log" style list of every part with its photo and health. */
export const PartsHealthLogCard: React.FC<Props> = ({ kiosk, selectedPartKey, onSelectPart, className = '' }) => {
  const parts = getKioskParts(kiosk);
  const listRef = useRef<HTMLUListElement>(null);

  // Keep the selected row visible when a hotspot or matrix column selects it.
  // Scroll only this list (scrollIntoView would also scroll the whole page).
  useEffect(() => {
    const list = listRef.current;
    if (!selectedPartKey || !list) return;
    const row = list.querySelector<HTMLElement>(`[data-part="${selectedPartKey}"]`);
    if (!row) return;
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < list.scrollTop) list.scrollTo({ top, behavior: 'smooth' });
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTo({ top: bottom - list.clientHeight, behavior: 'smooth' });
    }
  }, [selectedPartKey]);

  return (
    <div className={`flex min-h-0 flex-col rounded-[24px] bg-white/80 p-5 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-[#111827]">Parts health log</h2>
        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#374151] shadow-sm">
          {parts.length} total
        </span>
      </div>

      {parts.length === 0 ? (
        <p className="py-8 text-center text-xs text-[#9CA3AF]">No kiosk selected.</p>
      ) : (
        <ul ref={listRef} className="relative -mx-2 max-h-[360px] flex-1 overflow-y-auto pr-1">
          {parts.map((p) => {
            const tone = healthTone(p.healthPercent);
            const active = selectedPartKey === p.key;
            const Icon = p.healthPercent >= 80 ? Check : p.healthPercent >= 50 ? AlertTriangle : X;
            return (
              <li key={p.key} data-part={p.key}>
                <button
                  type="button"
                  onClick={() => onSelectPart(p.key)}
                  aria-pressed={active}
                  className={`flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition ${active ? 'bg-white shadow-sm' : 'hover:bg-white/70'}`}
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-[#111827] p-[3px]">
                    <img src={p.image} alt="" className="h-full w-full rounded-[11px] object-cover" loading="lazy" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-[#111827]">{p.name}</span>
                    <span className="block truncate text-[11px] text-[#6B7280]">
                      {CATEGORY_LABELS[p.category]} · {Math.round(p.healthPercent)}%
                    </span>
                  </span>
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ background: tone.color }}
                    aria-label={tone.label}
                    title={tone.label}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={2.6} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
