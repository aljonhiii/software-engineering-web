import React, { useEffect, useState } from 'react';
import { RotateCcw, TrendingDown, X } from 'lucide-react';
import type { AdminKiosk } from '../../types';
import { updateAdminKioskPartsHealth } from '../../api/client';
import { CATEGORY_LABELS, PART_ORDER, getKioskParts, getOverallHealth, healthTone } from './hardware';

interface Props {
  kiosk: AdminKiosk | null;
  onClose: () => void;
  onKioskUpdated: (kiosk: AdminKiosk) => void;
}

/** Inspection drawer: all 13 parts with photos, health bars and demo refill / wear controls. */
export const KioskPartsHealthModal: React.FC<Props> = ({ kiosk, onClose, onKioskUpdated }) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!kiosk) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [kiosk, onClose]);

  if (!kiosk) return null;
  const parts = getKioskParts(kiosk);
  const overall = getOverallHealth(kiosk);
  const overallTone = healthTone(overall);

  const apply = async (key: string, values: Record<string, number>) => {
    setBusyKey(key);
    setError(null);
    try {
      const res = await updateAdminKioskPartsHealth(kiosk.id, values);
      if (res.kiosk) onKioskUpdated(res.kiosk);
    } catch (err: any) {
      setError(err.message || 'Could not update the part.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-neutral-950/40 backdrop-blur-xs">
      <button type="button" aria-label="Close parts health" className="absolute inset-0 cursor-default" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="parts-health-title"
        className="relative flex h-full w-full max-w-lg flex-col bg-[#ECEEEF] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-[#6B7280]">{kiosk.id}</p>
            <h2 id="parts-health-title" className="font-display truncate text-lg font-semibold text-[#111827]">
              {kiosk.name}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-[#4B5563] hover:bg-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-5 flex items-center justify-between rounded-[20px] bg-white p-4">
          <div>
            <p className="text-[11px] text-[#6B7280]">Overall hardware health</p>
            <p className="font-display text-3xl font-semibold" style={{ color: overallTone.text }}>
              {overall}%
            </p>
          </div>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() => apply('all', Object.fromEntries(PART_ORDER.map((k) => [k, 100])))}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-60"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${busyKey === 'all' ? 'animate-spin' : ''}`} />
            Restore all to 100%
          </button>
        </div>

        {error && (
          <p role="alert" className="mx-5 mt-3 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
            {error}
          </p>
        )}

        <ul className="mt-3 flex-1 space-y-2 overflow-y-auto px-5 pb-6">
          {parts.map((p) => {
            const tone = healthTone(p.healthPercent);
            const pct = Math.round(p.healthPercent);
            return (
              <li key={p.key} className="rounded-[18px] bg-white p-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 overflow-hidden rounded-[14px] bg-[#111827] p-[3px]">
                    <img src={p.image} alt="" className="h-full w-full rounded-[11px] object-cover" loading="lazy" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[13px] font-semibold text-[#111827]">{p.name}</p>
                      <p className="text-sm font-bold tabular-nums" style={{ color: tone.text }}>
                        {pct}%
                      </p>
                    </div>
                    <p className="truncate text-[11px] text-[#6B7280]">
                      {CATEGORY_LABELS[p.category]} · {p.metricLabel}
                    </p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#F3F4F6]">
                      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: tone.color }} />
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => apply(p.key, { [p.key]: 100 })}
                    className="inline-flex items-center gap-1 rounded-full border border-neutral-200 px-2.5 py-1 text-[11px] font-medium text-[#374151] hover:border-neutral-950 disabled:opacity-60"
                  >
                    <RotateCcw className={`h-3 w-3 ${busyKey === p.key ? 'animate-spin' : ''}`} />
                    {p.category === 'consumables' ? 'Refill' : 'Restore'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => apply(p.key, { [p.key]: 42 })}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:border-amber-400 disabled:opacity-60"
                  >
                    <TrendingDown className="h-3 w-3" />
                    Simulate 42%
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
};
