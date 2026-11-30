import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Loader, ZoomOut } from 'lucide-react';
import type { AdminKiosk, HardwarePartHealth } from '../../types';
import {
  PART_CAMERA_TARGETS,
  STAGE_HOTSPOT_KEYS,
  type StageView,
  getKioskParts,
  getOverallHealth,
  healthTone,
  kioskStatusLabel,
} from './hardware';
import { KioskSelector } from './KioskSelector';

interface Props {
  kiosks: AdminKiosk[];
  kiosk: AdminKiosk | null;
  onSelectKiosk: (id: string) => void;
  /** Part shown in the inspector / highlighted in the log */
  selectedPartKey: string | null;
  /** Part the camera is zoomed into (null = full machine) */
  focusedPartKey: string | null;
  /** Pin click; the page toggles zoom when the same part is clicked again */
  onPartClick: (key: string) => void;
  onResetZoom: () => void;
}

/** Size of /machine/*.png; the stage keeps this ratio so pins stay on the parts. */
const IMAGE_RATIO = '1400 / 1640';
const ZOOM_MS = 650;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false
  );
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const ShoeCareStationStage: React.FC<Props> = ({
  kiosks,
  kiosk,
  onSelectKiosk,
  selectedPartKey,
  focusedPartKey,
  onPartClick,
  onResetZoom,
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const [baseView, setBaseView] = useState<StageView>('exterior');
  // Manual Exterior/Internal choice made while zoomed into a specific part
  const [zoomOverride, setZoomOverride] = useState<{ key: string; view: StageView } | null>(null);
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const parts = getKioskParts(kiosk);
  const partByKey = new Map<string, HardwarePartHealth>(parts.map((p) => [p.key, p]));
  const overall = getOverallHealth(kiosk);
  const overallTone = healthTone(overall);
  const statusText = kioskStatusLabel(kiosk, overall);
  const busy = kiosk?.status === 'busy';

  const target = focusedPartKey ? PART_CAMERA_TARGETS[focusedPartKey] ?? null : null;
  const focusedPart = focusedPartKey ? partByKey.get(focusedPartKey) ?? null : null;
  const view: StageView = target
    ? zoomOverride?.key === focusedPartKey
      ? zoomOverride.view
      : target.preferredView
    : baseView;

  const setView = (v: StageView) => {
    if (target && focusedPartKey) setZoomOverride({ key: focusedPartKey, view: v });
    else setBaseView(v);
  };

  // Camera: translate3d(tx%, ty%) scale(s) with origin 0 0, so a point p lands at t + s*p.
  // Centre the target, then clamp so the render always covers the whole stage.
  const scale = target ? target.zoomScale : 1;
  const tx = target ? clamp((0.5 - (scale * target.xPct) / 100) * 100, (1 - scale) * 100, 0) : 0;
  const ty = target ? clamp((0.5 - (scale * target.yPct) / 100) * 100, (1 - scale) * 100, 0) : 0;
  const project = (xPct: number, yPct: number) => ({ x: tx + scale * xPct, y: ty + scale * yPct });

  const zoomTransition = reducedMotion ? 'transform 1ms linear' : `transform ${ZOOM_MS}ms ${EASE}`;
  const pinTransition = reducedMotion ? 'none' : `left ${ZOOM_MS}ms ${EASE}, top ${ZOOM_MS}ms ${EASE}`;
  const fadeMs = reducedMotion ? 120 : 320;

  // Escape zooms back out to the full machine
  useEffect(() => {
    if (!focusedPartKey) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onResetZoom();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedPartKey, onResetZoom]);

  const calloutKey = !target ? hoverKey ?? selectedPartKey : null;
  const calloutTarget = calloutKey ? PART_CAMERA_TARGETS[calloutKey] : null;
  const calloutPart = calloutKey ? partByKey.get(calloutKey) : null;
  const focusPoint = target ? project(target.xPct, target.yPct) : null;

  return (
    <div className="w-full rounded-[24px] bg-[#ECEEEF]">
      <div
        className="relative mx-auto w-full max-w-[620px] overflow-hidden rounded-[24px] bg-[radial-gradient(circle_at_50%_40%,#F6F7F9_0%,#ECEEEF_68%,#E2E6EA_100%)] ring-1 ring-inset ring-black/[0.06] shadow-[0_14px_34px_-18px_rgba(15,23,42,0.22)] xl:max-w-none"
        style={{ aspectRatio: IMAGE_RATIO }}
        aria-label="Shoe Care Station hardware view"
      >
        {/* Camera layer: both renders pan and zoom together */}
        <div
          className="absolute inset-0 will-change-transform"
          style={{
            transformOrigin: '0 0',
            transform: `translate3d(${tx}%, ${ty}%, 0) scale(${scale})`,
            transition: zoomTransition,
          }}
        >
          <img
            src="/machine/shoe-care-station-hero.png"
            alt="Shoe Care Station exterior render"
            className="absolute inset-0 h-full w-full select-none object-cover"
            style={{ opacity: view === 'exterior' ? 1 : 0, transition: `opacity ${fadeMs}ms ease` }}
            draggable={false}
          />
          <img
            src="/machine/shoe-care-station-internal.png"
            alt="Shoe Care Station cutaway render showing the tanks, pumps, fan, heater and electronics"
            className="absolute inset-0 h-full w-full select-none object-cover"
            style={{ opacity: view === 'internal' ? 1 : 0, transition: `opacity ${fadeMs}ms ease` }}
            draggable={false}
          />
        </div>

        {/* Subtle studio edge vignette for depth */}
        <div
          className="pointer-events-none absolute inset-0 z-10 shadow-[inset_0_1px_0_rgba(255,255,255,0.75),inset_0_-28px_48px_-28px_rgba(15,23,42,0.14)]"
          aria-hidden
        />

        {/* Hover / selection callout (full-machine view only) */}
        {calloutTarget && calloutPart && (
          <div className="pointer-events-none absolute inset-0 z-20" aria-hidden>
            {(() => {
              const toRight = calloutTarget.xPct < 52;
              const labelX = toRight ? Math.min(calloutTarget.xPct + 19, 73) : Math.max(calloutTarget.xPct - 19, 27);
              const labelY = clamp(calloutTarget.yPct - 8, 17, 84);
              const tone = healthTone(calloutPart.healthPercent);
              const points = `${calloutTarget.xPct},${calloutTarget.yPct} ${calloutTarget.xPct + (toRight ? 5.5 : -5.5)},${labelY + 3.5} ${labelX},${labelY + 3.5}`;
              return (
                <>
                  <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <polyline
                      points={points}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeOpacity="0.7"
                      strokeWidth="3"
                      vectorEffect="non-scaling-stroke"
                    />
                    <polyline
                      points={points}
                      fill="none"
                      stroke="#111827"
                      strokeOpacity="0.48"
                      strokeWidth="1.25"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                  <div
                    className="absolute flex items-center gap-2.5 whitespace-nowrap rounded-2xl border border-white/90 bg-white/88 px-3 py-2 shadow-[0_12px_28px_-10px_rgba(17,24,39,0.38)] backdrop-blur-md"
                    style={{
                      left: `${labelX}%`,
                      top: `${labelY}%`,
                      transform: `translate(${toRight ? '4px' : 'calc(-100% - 4px)'}, -50%)`,
                    }}
                  >
                    <span className="hidden h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-[#111827] p-[2px] sm:flex">
                      <img src={calloutPart.image} alt="" className="h-full w-full rounded-[10px] object-cover" />
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[#111827]/8 px-1.5 py-0.2 font-mono text-[9px] font-bold text-[#374151]">
                          {calloutPart.shortCode}
                        </span>
                        <p className="text-[11px] font-semibold text-[#4B5563]">{calloutPart.name}</p>
                      </div>
                      <p className="font-display text-lg font-semibold leading-tight text-[#111827]">
                        {Math.round(calloutPart.healthPercent)}
                        <span className="text-xs">%</span>{' '}
                        <span className="text-[11px] font-semibold" style={{ color: tone.text }}>
                          {tone.label}
                        </span>
                      </p>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* Precision focus reticle on the zoomed part */}
        {focusPoint && focusedPart && (
          <div
            className="pointer-events-none absolute z-20"
            style={{ left: `${focusPoint.x}%`, top: `${focusPoint.y}%`, transition: pinTransition }}
            aria-hidden
          >
            <div
              key={focusedPartKey}
              className="relative -translate-x-1/2 -translate-y-1/2 animate-[kix-reticle-in_450ms_ease-out_both]"
              style={{ width: 96, height: 96, animationDelay: reducedMotion ? '0ms' : `${ZOOM_MS - 200}ms` }}
            >
              <span
                className="absolute inset-0 rounded-full border-2 motion-safe:animate-ping"
                style={{ borderColor: healthTone(focusedPart.healthPercent).color, animationDuration: '2.4s', opacity: 0.45 }}
              />
              <span className="absolute inset-0 rounded-full border border-white/95 shadow-[0_0_0_1px_rgba(17,24,39,0.22)]" />
              <span className="absolute inset-[30%] rounded-full border-2" style={{ borderColor: healthTone(focusedPart.healthPercent).color }} />
              {/* crosshair ticks */}
              <span className="absolute left-1/2 top-0 h-3 w-px -translate-x-1/2 bg-white shadow-sm" />
              <span className="absolute bottom-0 left-1/2 h-3 w-px -translate-x-1/2 bg-white shadow-sm" />
              <span className="absolute left-0 top-1/2 h-px w-3 -translate-y-1/2 bg-white shadow-sm" />
              <span className="absolute right-0 top-1/2 h-px w-3 -translate-y-1/2 bg-white shadow-sm" />
            </div>
          </div>
        )}

        {/* Hotspot pins (follow the camera, keep their size) */}
        {STAGE_HOTSPOT_KEYS.map((key) => {
          const part = partByKey.get(key);
          const spot = PART_CAMERA_TARGETS[key];
          if (!part || !spot) return null;
          const p = project(spot.xPct, spot.yPct);
          if (p.x < 3 || p.x > 97 || p.y < 3 || p.y > 97) return null;
          const tone = healthTone(part.healthPercent);
          const isFocused = focusedPartKey === key;
          const isSelected = selectedPartKey === key;
          if (isFocused) return null; // the reticle marks it
          return (
            <button
              key={key}
              type="button"
              onClick={() => onPartClick(key)}
              onMouseEnter={() => setHoverKey(key)}
              onMouseLeave={() => setHoverKey(null)}
              onFocus={() => setHoverKey(key)}
              onBlur={() => setHoverKey(null)}
              aria-label={`Zoom to ${part.name}: ${Math.round(part.healthPercent)}% ${tone.label}`}
              className="group absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full focus:outline-none"
              style={{ left: `${p.x}%`, top: `${p.y}%`, transition: pinTransition }}
            >
              <span
                className={`absolute -inset-2 rounded-full ${part.status !== 'optimal' || isSelected ? 'motion-safe:animate-ping' : ''}`}
                style={{ background: tone.ring, animationDuration: '2.2s' }}
              />
              <span
                className={`relative flex items-center justify-center rounded-full border bg-white/92 shadow-[0_0_0_3.5px_rgba(255,255,255,0.55),0_6px_16px_-3px_rgba(17,24,39,0.42)] backdrop-blur transition group-hover:scale-115 group-focus-visible:ring-2 group-focus-visible:ring-[#5B6CF0] ${isSelected ? 'h-7 w-7' : 'h-6 w-6'}`}
                style={{ borderColor: isSelected ? '#111827' : 'rgba(17,24,39,0.18)' }}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: tone.color }} />
              </span>
            </button>
          );
        })}

        {/* Header: kiosk selector + layer toggle */}
        <div className="absolute inset-x-4 top-4 z-40 flex items-start justify-between gap-2">
          <KioskSelector kiosks={kiosks} selectedId={kiosk?.id ?? null} onSelect={onSelectKiosk} />
          <div
            className="flex shrink-0 rounded-full border border-white/90 bg-white/80 p-1 text-[11px] font-semibold shadow-sm backdrop-blur-md"
            role="group"
            aria-label="Machine view"
          >
            {(['exterior', 'internal'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                aria-pressed={view === v}
                className={`rounded-full px-3 py-1 capitalize transition ${view === v ? 'bg-[#111827] text-white shadow-xs' : 'text-[#4B5563] hover:text-[#111827]'}`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        {/* Status pill, or the focused part's telemetry while zoomed */}
        <div className="pointer-events-none absolute left-1/2 top-[72px] z-30 -translate-x-1/2">
          {focusedPart ? (
            <div
              key={focusedPart.key}
              className="flex items-center gap-2.5 whitespace-nowrap rounded-2xl border border-white/90 bg-white/82 px-4 py-2 shadow-[0_10px_26px_-12px_rgba(17,24,39,0.38)] backdrop-blur-md"
              role="status"
              aria-live="polite"
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: healthTone(focusedPart.healthPercent).color }} />
              <span className="text-[13px] font-semibold text-[#111827]">{focusedPart.name}</span>
              <span className="font-display text-[15px] font-semibold tabular-nums" style={{ color: healthTone(focusedPart.healthPercent).text }}>
                {Math.round(focusedPart.healthPercent)}%
              </span>
              <span className="hidden max-w-[180px] truncate text-[11px] text-[#6B7280] sm:inline">{focusedPart.metricLabel}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 whitespace-nowrap rounded-2xl border border-white/90 bg-white/75 px-4 py-2 text-[13px] font-medium text-[#111827] shadow-[0_10px_26px_-12px_rgba(17,24,39,0.38)] backdrop-blur-md">
              {busy ? (
                <Loader className="h-4 w-4 animate-[spin_2.4s_linear_infinite] text-[#5B6CF0]" aria-hidden />
              ) : (
                <span className="relative flex h-2.5 w-2.5" aria-hidden>
                  <span className="absolute inline-flex h-full w-full rounded-full opacity-60 motion-safe:animate-ping" style={{ background: overallTone.color }} />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full" style={{ background: overallTone.color }} />
                </span>
              )}
              <span aria-live="polite">{statusText}</span>
            </div>
          )}
        </div>

        {/* Overall health card */}
        <div className="absolute bottom-4 left-4 z-30 rounded-[20px] border border-white/90 bg-white/95 px-4 py-3 shadow-[0_14px_32px_-14px_rgba(17,24,39,0.38)] backdrop-blur-sm">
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

        {/* Back to the full machine */}
        {target && (
          <button
            type="button"
            onClick={onResetZoom}
            className="absolute bottom-4 right-4 z-40 inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B6CF0]/50"
          >
            <ZoomOut className="h-4 w-4" />
            Full Machine
          </button>
        )}
      </div>
    </div>
  );
};
