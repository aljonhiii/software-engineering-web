import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Loader } from 'lucide-react';
import type { AdminKiosk, HardwarePartHealth } from '../../types';
import { STAGE_HOTSPOTS, getKioskParts, getOverallHealth, healthTone, kioskStatusLabel } from './hardware';

interface Props {
  kiosk: AdminKiosk | null;
  kioskIndex: number;
  kioskCount: number;
  onCycleKiosk: (direction: 1 | -1) => void;
  selectedPartKey: string | null;
  onSelectPart: (key: string) => void;
}

/** Render size of /machine/*.png; the overlay box keeps this ratio so pins stay on the parts. */
const IMAGE_RATIO = '1400 / 1640';

export const ShoeCareStationStage: React.FC<Props> = ({
  kiosk,
  kioskIndex,
  kioskCount,
  onCycleKiosk,
  selectedPartKey,
  onSelectPart,
}) => {
  const [view, setView] = useState<'exterior' | 'internal'>('exterior');
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const parts = getKioskParts(kiosk);
  const partByKey = new Map<string, HardwarePartHealth>(parts.map((p) => [p.key, p]));
  const overall = getOverallHealth(kiosk);
  const overallTone = healthTone(overall);
  const statusText = kioskStatusLabel(kiosk, overall);
  const busy = kiosk?.status === 'busy';
  const callout = STAGE_HOTSPOTS.find((h) => h.key === (hoverKey ?? selectedPartKey)) ?? null;
  const calloutPart = callout ? partByKey.get(callout.key) : null;

  return (
    <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-b from-[#F1F2F3] to-[#ECEEEF]">
      {/* Status pill */}
      <div className="absolute left-1/2 top-4 z-20 -translate-x-1/2">
        <div className="flex items-center gap-2 rounded-2xl border border-white/80 bg-white/60 px-4 py-2 text-[13px] font-medium text-[#111827] shadow-[0_8px_24px_-12px_rgba(17,24,39,0.35)] backdrop-blur-md">
          {busy ? (
            <Loader className="h-4 w-4 animate-[spin_2.4s_linear_infinite] text-[#5B6CF0]" aria-hidden />
          ) : (
            <span className="relative flex h-2.5 w-2.5" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: overallTone.color }} />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: overallTone.color }} />
            </span>
          )}
          <span aria-live="polite">{statusText}</span>
        </div>
      </div>

      {/* Exterior / Internal toggle */}
      <div className="absolute right-4 top-4 z-20 flex rounded-full border border-white/80 bg-white/60 p-1 text-[11px] font-semibold shadow-sm backdrop-blur-md" role="group" aria-label="Machine view">
        {(['exterior', 'internal'] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            aria-pressed={view === v}
            className={`rounded-full px-3 py-1 capitalize transition ${view === v ? 'bg-[#111827] text-white' : 'text-[#4B5563] hover:text-[#111827]'}`}
          >
            {v}
          </button>
        ))}
      </div>

      {/* Machine renders + hotspots */}
      <div className="px-2 pt-12">
        <div className="relative mx-auto w-full max-w-[560px]" style={{ aspectRatio: IMAGE_RATIO }}>
          <img
            src="/machine/shoe-care-station-hero.png"
            alt="Shoe Care Station exterior render"
            className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-700 ${view === 'exterior' ? 'opacity-100' : 'opacity-0'}`}
            draggable={false}
          />
          <img
            src="/machine/shoe-care-station-internal.png"
            alt="Shoe Care Station cutaway render showing the tanks, pumps and electronics"
            className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-700 ${view === 'internal' ? 'opacity-100' : 'opacity-0'}`}
            draggable={false}
          />

          {/* Callout line + label for the hovered / selected pin */}
          {callout && calloutPart && (
            <div className="pointer-events-none absolute inset-0 z-30" aria-hidden>
              {(() => {
                const toRight = callout.x < 52;
                const labelX = toRight ? Math.min(callout.x + 20, 76) : Math.max(callout.x - 20, 24);
                const labelY = Math.max(10, callout.y - 9);
                const tone = healthTone(calloutPart.healthPercent);
                return (
                  <>
                    <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                      <polyline
                        points={`${callout.x},${callout.y} ${callout.x + (toRight ? 6 : -6)},${labelY + 4} ${labelX},${labelY + 4}`}
                        fill="none"
                        stroke="#111827"
                        strokeOpacity="0.35"
                        strokeWidth="0.25"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                    <div
                      className="absolute whitespace-nowrap rounded-xl bg-white/75 px-2.5 py-1.5 shadow-[0_8px_20px_-10px_rgba(17,24,39,0.35)] backdrop-blur-md"
                      style={{
                        left: `${labelX}%`,
                        top: `${labelY}%`,
                        transform: `translate(${toRight ? '4px' : 'calc(-100% - 4px)'}, -50%)`,
                      }}
                    >
                      <p className="text-[11px] font-medium text-[#6B7280]">{calloutPart.name}</p>
                      <p className="font-display text-xl font-semibold leading-tight text-[#111827]">
                        {Math.round(calloutPart.healthPercent)}
                        <span className="text-sm">%</span>{' '}
                        <span className="text-[11px] font-semibold" style={{ color: tone.text }}>
                          {tone.label}
                        </span>
                      </p>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {STAGE_HOTSPOTS.map((spot) => {
            const part = partByKey.get(spot.key);
            if (!part) return null;
            const tone = healthTone(part.healthPercent);
            const isActive = selectedPartKey === spot.key;
            return (
              <button
                key={spot.key}
                type="button"
                onClick={() => onSelectPart(spot.key)}
                onMouseEnter={() => setHoverKey(spot.key)}
                onMouseLeave={() => setHoverKey(null)}
                onFocus={() => setHoverKey(spot.key)}
                onBlur={() => setHoverKey(null)}
                aria-label={`${part.name}: ${Math.round(part.healthPercent)}% ${tone.label}`}
                aria-pressed={isActive}
                className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-full focus:outline-none"
                style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
              >
                <span
                  className={`absolute -inset-2 rounded-full ${part.status !== 'optimal' || isActive ? 'animate-ping' : ''}`}
                  style={{ background: tone.ring, animationDuration: '2.2s' }}
                />
                <span
                  className={`relative flex items-center justify-center rounded-full border bg-white/85 shadow-[0_0_0_4px_rgba(255,255,255,0.45),0_6px_16px_-4px_rgba(17,24,39,0.35)] backdrop-blur transition group-hover:scale-110 group-focus-visible:ring-2 group-focus-visible:ring-[#5B6CF0] ${isActive ? 'h-7 w-7' : 'h-6 w-6'}`}
                  style={{ borderColor: isActive ? '#111827' : 'rgba(255,255,255,0.95)' }}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: tone.color }} />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Kiosk cycler */}
      <div className="absolute right-4 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-1 rounded-full border border-white/80 bg-white/60 p-1 shadow-sm backdrop-blur-md">
        <button
          type="button"
          onClick={() => onCycleKiosk(-1)}
          disabled={kioskCount < 2}
          aria-label="Previous kiosk"
          className="flex h-8 w-8 items-center justify-center rounded-full text-[#374151] transition hover:bg-white disabled:opacity-40"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <span className="px-1 text-[10px] font-semibold tabular-nums text-[#6B7280]">
          {kioskCount ? kioskIndex + 1 : 0}/{kioskCount}
        </span>
        <button
          type="button"
          onClick={() => onCycleKiosk(1)}
          disabled={kioskCount < 2}
          aria-label="Next kiosk"
          className="flex h-8 w-8 items-center justify-center rounded-full text-[#374151] transition hover:bg-white disabled:opacity-40"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {/* Overall health card */}
      <div className="absolute bottom-4 left-4 z-20 rounded-[20px] bg-white px-4 py-3 shadow-[0_12px_30px_-14px_rgba(17,24,39,0.35)]">
        <p className="text-[11px] font-medium text-[#6B7280]">Overall health</p>
        <p className="font-display text-[26px] font-semibold leading-tight text-[#111827]">
          {overall}
          <span className="text-base">%</span>
        </p>
        <p className="mt-1 inline-flex max-w-[180px] items-center gap-1.5 truncate rounded-full bg-[#F3F4F6] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#374151]" title={kiosk?.name}>
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: overallTone.color }} />
          {kiosk?.id ?? 'No kiosk'}
        </p>
      </div>
    </div>
  );
};
