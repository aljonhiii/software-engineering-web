import React, { useState } from 'react';
import { AlertTriangle, Check, RotateCcw, TrendingDown, X } from 'lucide-react';
import type { AdminKiosk } from '../../types';
import { updateAdminKioskPartsHealth } from '../../api/client';
import { CATEGORY_LABELS, getKioskParts, healthTone } from './hardware';

interface Props {
  kiosk: AdminKiosk | null;
  selectedPartKey: string | null;
  /** Called with the backend's updated kiosk after a refill / simulation */
  onKioskUpdated?: (kiosk: AdminKiosk) => void;
  className?: string;
}

/** "Module port" style inspector for the selected part, with demo refill / wear controls. */
export const ModulePortInspector: React.FC<Props> = ({ kiosk, selectedPartKey, onKioskUpdated, className = '' }) => {
  const parts = getKioskParts(kiosk);
  const part = parts.find((p) => p.key === selectedPartKey) ?? parts[0] ?? null;
  const [busy, setBusy] = useState<'restore' | 'low' | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const apply = async (value: number, mode: 'restore' | 'low') => {
    if (!kiosk || !part) return;
    setBusy(mode);
    setMessage(null);
    try {
      const res = await updateAdminKioskPartsHealth(kiosk.id, { [part.key]: value });
      if (res.kiosk) onKioskUpdated?.(res.kiosk);
      setMessage({
        type: 'ok',
        text: mode === 'restore' ? `${part.name} restored to 100%.` : `${part.name} set to ${value}%; owners were alerted.`,
      });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Could not update the part.' });
    } finally {
      setBusy(null);
    }
  };

  const tone = healthTone(part?.healthPercent ?? 100);
  const BadgeIcon = !part ? Check : part.healthPercent >= 80 ? Check : part.healthPercent >= 50 ? AlertTriangle : X;
  const isTank = part?.category === 'consumables';

  return (
    <div className={`flex min-h-0 flex-col rounded-[24px] bg-white/80 p-5 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-[#111827]">Module inspector</h2>
        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#374151] shadow-sm">
          {parts.length} specs
        </span>
      </div>

      {!part ? (
        <p className="py-8 text-center text-xs text-[#9CA3AF]">Select a kiosk to inspect its parts.</p>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] text-[#6B7280]">Health score</p>
              <p className="font-display text-2xl font-semibold text-[#111827]">
                {Math.round(part.healthPercent)}
                <span className="text-sm">%</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#6B7280]">Status</p>
              <p className="font-display text-2xl font-semibold" style={{ color: tone.text }}>
                {tone.label}
              </p>
            </div>
          </div>

          <div className="relative mx-auto my-3 flex aspect-square w-full max-w-[220px] items-center justify-center rounded-[22px] bg-gradient-to-b from-white to-[#F3F4F6] p-4 shadow-[inset_0_0_0_1px_rgba(17,24,39,0.04)]">
            <img src={part.image} alt={part.name} className="h-full w-full rounded-2xl object-contain mix-blend-multiply" />
            <span
              className="absolute bottom-4 left-1/2 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-xl text-white shadow-lg"
              style={{ background: tone.color }}
              aria-hidden
            >
              <BadgeIcon className="h-5 w-5" strokeWidth={2.4} />
            </span>
          </div>

          <p className="text-center text-sm font-semibold text-[#111827]">{part.name}</p>
          <p className="text-center text-[11px] text-[#6B7280]">
            {CATEGORY_LABELS[part.category]} · {part.metricLabel}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => apply(100, 'restore')}
              disabled={busy !== null}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#111827] px-3 py-2 text-xs font-semibold text-white transition hover:bg-black disabled:opacity-60"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${busy === 'restore' ? 'animate-spin' : ''}`} />
              {isTank ? 'Refill 100%' : 'Restore 100%'}
            </button>
            <button
              type="button"
              onClick={() => apply(42, 'low')}
              disabled={busy !== null}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#B45309] shadow-sm transition hover:bg-amber-50 disabled:opacity-60"
            >
              <TrendingDown className="h-3.5 w-3.5" />
              Simulate Low 42%
            </button>
          </div>
          {message && (
            <p role="status" className={`mt-2 text-center text-[11px] ${message.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>
              {message.text}
            </p>
          )}
        </>
      )}
    </div>
  );
};
