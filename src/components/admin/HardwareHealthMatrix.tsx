import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { AdminKiosk, HardwarePartCategory } from '../../types';
import { SUBSYSTEM_FILTERS, getKioskParts, healthTone } from './hardware';

interface Props {
  kiosk: AdminKiosk | null;
  selectedPartKey: string | null;
  onSelectPart: (key: string) => void;
}

/** "Port matrix" style card: one column per part, a marker at its health %, threshold bands. */
export const HardwareHealthMatrix: React.FC<Props> = ({ kiosk, selectedPartKey, onSelectPart }) => {
  const [filter, setFilter] = useState<'all' | HardwarePartCategory>('all');
  const allParts = getKioskParts(kiosk);
  const parts = filter === 'all' ? allParts : allParts.filter((p) => p.category === filter);
  const optimalCount = parts.filter((p) => p.healthPercent >= 80).length;

  // Chart band: 40%..100% mapped to the plot height so differences stay readable
  const MIN = 40;
  const yFor = (pct: number) => 100 - ((Math.max(MIN, Math.min(100, pct)) - MIN) / (100 - MIN)) * 100;

  return (
    <div className="rounded-[24px] bg-white/80 p-5 shadow-[0_1px_0_rgba(255,255,255,0.9)_inset]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#111827]">Hardware matrix</h2>
          <p className="text-[11px] text-[#6B7280]">
            {optimalCount} of {parts.length} parts optimal · tap a column to inspect
          </p>
        </div>
        <label className="relative">
          <span className="sr-only">Subsystem filter</span>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as 'all' | HardwarePartCategory)}
            className="appearance-none rounded-full bg-transparent py-1 pl-3 pr-7 text-xs font-medium text-[#374151] outline-none hover:bg-[#F3F4F6] focus:ring-2 focus:ring-[#5B6CF0]/30"
          >
            {SUBSYSTEM_FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
        </label>
      </div>

      {parts.length === 0 ? (
        <p className="py-10 text-center text-xs text-[#9CA3AF]">No kiosk selected.</p>
      ) : (
        <div className="overflow-x-auto">
          <div style={{ minWidth: Math.max(parts.length * 28, 240) }}>
            {/* Column codes */}
            <div className="grid" style={{ gridTemplateColumns: `repeat(${parts.length}, minmax(0, 1fr))` }}>
              {parts.map((p) => (
                <span
                  key={p.key}
                  className={`text-center font-mono text-[10px] font-semibold tracking-wide ${selectedPartKey === p.key ? 'text-[#111827]' : 'text-[#9CA3AF]'}`}
                >
                  {p.shortCode}
                </span>
              ))}
            </div>

            {/* Plot */}
            <div className="relative mt-2 h-40">
              {/* Threshold bands */}
              <div className="absolute inset-x-0 border-t border-dashed border-[#5B6CF0]/40" style={{ top: `${yFor(80)}%` }}>
                <span className="absolute -top-2.5 right-0 rounded-full bg-white px-1.5 text-[9px] font-semibold text-[#5B6CF0]">Optimal ≥ 80</span>
              </div>
              <div className="absolute inset-x-0 border-t border-dashed border-rose-400/50" style={{ top: `${yFor(50)}%` }}>
                <span className="absolute -top-2.5 right-0 rounded-full bg-white px-1.5 text-[9px] font-semibold text-rose-500">Critical &lt; 50</span>
              </div>

              <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${parts.length}, minmax(0, 1fr))` }}>
                {parts.map((p) => {
                  const tone = healthTone(p.healthPercent);
                  const active = selectedPartKey === p.key;
                  const y = yFor(p.healthPercent);
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => onSelectPart(p.key)}
                      aria-label={`${p.name}: ${Math.round(p.healthPercent)}%`}
                      aria-pressed={active}
                      title={`${p.name} · ${Math.round(p.healthPercent)}%`}
                      className={`group relative h-full rounded-xl transition ${active ? 'bg-[#F3F4F6]' : 'hover:bg-[#F7F7F8]'}`}
                    >
                      <span className="absolute inset-y-1 left-1/2 w-px -translate-x-1/2 bg-[#E5E7EB]" />
                      {/* Range from the critical line up to the reading */}
                      <span
                        className="absolute left-1/2 w-[3px] -translate-x-1/2 rounded-full"
                        style={{ top: `${y}%`, bottom: `${100 - yFor(50)}%`, background: tone.color, opacity: 0.35 }}
                      />
                      <span
                        className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ${active ? 'h-4 w-4' : 'h-3 w-3'}`}
                        style={{ top: `${y}%`, background: tone.color }}
                      />
                      <span
                        className={`absolute left-1/2 -translate-x-1/2 rounded-full bg-[#111827] px-1.5 py-0.5 text-[9px] font-semibold text-white transition ${active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                        style={{ top: `calc(${y}% - 24px)` }}
                      >
                        {Math.round(p.healthPercent)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Segmented status strip */}
      {parts.length > 0 && (
        <div className="mt-4 flex h-3 gap-1 overflow-hidden" aria-hidden>
          {parts.map((p) => {
            const tone = healthTone(p.healthPercent);
            return (
              <span
                key={p.key}
                className="flex-1 rounded-[4px]"
                style={{
                  background:
                    p.healthPercent >= 80
                      ? tone.color
                      : `repeating-linear-gradient(135deg, ${tone.color} 0 3px, ${tone.soft} 3px 6px)`,
                  opacity: selectedPartKey && selectedPartKey !== p.key ? 0.55 : 1,
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
