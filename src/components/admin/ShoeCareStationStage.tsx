import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  Cog,
  Crosshair,
  Loader,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Wind,
  ZoomOut,
} from 'lucide-react';
import type { AdminKiosk, HardwarePartHealth } from '../../types';
import {
  PART_CAMERA_TARGETS,
  SIMULATED_CHAMBER_ASSEMBLIES,
  STAGE_HOTSPOT_KEYS,
  type SimulatedChamberAssembly,
  type StageView,
  getKioskParts,
  getOverallHealth,
  healthTone,
  kioskStatusLabel,
} from './hardware';
import { KioskSelector } from './KioskSelector';
import { ShoeCareStationCanvas } from './station3d/ShoeCareStationCanvas';
import {
  IDLE_SIM_FRAME,
  SIM_CYCLE_DURATION_S,
  type CleaningSimFrame,
} from './station3d/cleaningSimulation';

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

const SIM_BY_KEY = new Map<string, SimulatedChamberAssembly>(
  SIMULATED_CHAMBER_ASSEMBLIES.map((item) => [item.key, item])
);

const SIM_STAGES = [
  { id: 1, label: 'Clamp & Wash' },
  { id: 2, label: 'Shuttle & Rinse' },
  { id: 3, label: 'Head Mist' },
  { id: 4, label: 'Warm Dry' },
] as const;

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
  // Manual Exterior/Internal choice made while zoomed into a specific target
  const [zoomOverride, setZoomOverride] = useState<{ key: string; view: StageView } | null>(null);
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  // Visual-only focus for simulated motor/soft-brush chamber assemblies (kept separate from live telemetry)
  const [focusedSimKey, setFocusedSimKey] = useState<string | null>(null);
  const [hoverSimKey, setHoverSimKey] = useState<string | null>(null);

  // Real-time visual-only Cleaning Simulation state (never mutates connected kiosk telemetry)
  const [simActive, setSimActive] = useState(false);
  const [simPaused, setSimPaused] = useState(false);
  const [simResetToken, setSimResetToken] = useState(0);
  const [simFrame, setSimFrame] = useState<CleaningSimFrame>(IDLE_SIM_FRAME);

  const parts = getKioskParts(kiosk);
  const partByKey = new Map<string, HardwarePartHealth>(parts.map((p) => [p.key, p]));
  const overall = getOverallHealth(kiosk);
  const overallTone = healthTone(overall);
  const statusText = kioskStatusLabel(kiosk, overall);
  const busy = kiosk?.status === 'busy';

  // Selecting any live telemetry part or switching kiosks clears visual-only chamber focus
  useEffect(() => {
    if (focusedPartKey) setFocusedSimKey(null);
  }, [focusedPartKey]);

  useEffect(() => {
    setFocusedSimKey(null);
  }, [kiosk?.id]);

  const focusedSim = !focusedPartKey && focusedSimKey ? SIM_BY_KEY.get(focusedSimKey) ?? null : null;
  const focusedPart = focusedPartKey ? partByKey.get(focusedPartKey) ?? null : null;
  const activeKey = focusedPartKey ?? focusedSim?.key ?? null;
  const target = focusedPartKey
    ? PART_CAMERA_TARGETS[focusedPartKey] ?? null
    : focusedSim?.target ?? null;

  const view: StageView = target
    ? zoomOverride?.key === activeKey
      ? zoomOverride.view
      : target.preferredView
    : baseView;

  const setView = (v: StageView) => {
    if (target && activeKey) setZoomOverride({ key: activeKey, view: v });
    else setBaseView(v);
  };

  const handleResetAllZoom = () => {
    setFocusedSimKey(null);
    onResetZoom();
  };

  const handleLivePartClick = (key: string) => {
    setFocusedSimKey(null);
    onPartClick(key);
  };

  const handleSimAssemblyClick = (simKey: string) => {
    if (focusedSimKey === simKey) {
      setFocusedSimKey(null);
      return;
    }
    if (focusedPartKey) onResetZoom();
    setFocusedSimKey(simKey);
  };

  const handleStartSimulation = () => {
    setSimActive(true);
    setSimPaused(false);
    setSimResetToken((n) => n + 1);
    // Switch to Internal Cutaway automatically if on Exterior so motors & brushes are crystal clear
    if (!target) setBaseView('internal');
  };

  const handleTogglePause = () => {
    if (!simActive) {
      handleStartSimulation();
      return;
    }
    setSimPaused((p) => !p);
  };

  const handleReplaySimulation = () => {
    setSimActive(true);
    setSimPaused(false);
    setSimResetToken((n) => n + 1);
  };

  const handleStopSimulation = () => {
    setSimActive(false);
    setSimPaused(false);
    setSimFrame(IDLE_SIM_FRAME);
  };

  const handleFocusChamber = () => {
    if (focusedSimKey === 'sim-soft-brushes') {
      setFocusedSimKey(null);
      return;
    }
    if (focusedPartKey) onResetZoom();
    setFocusedSimKey('sim-soft-brushes');
  };

  const handleSimFrame = useCallback((frame: CleaningSimFrame) => {
    setSimFrame(frame);
  }, []);

  // Camera: translate3d(tx%, ty%) scale(s) with origin 0 0, so a point p lands at t + s*p.
  const scale = target ? target.zoomScale : 1;
  const tx = target ? clamp((0.5 - (scale * target.xPct) / 100) * 100, (1 - scale) * 100, 0) : 0;
  const ty = target ? clamp((0.5 - (scale * target.yPct) / 100) * 100, (1 - scale) * 100, 0) : 0;
  const project = (xPct: number, yPct: number) => ({ x: tx + scale * xPct, y: ty + scale * yPct });

  const zoomTransition = reducedMotion ? 'transform 1ms linear' : `transform ${ZOOM_MS}ms ${EASE}`;
  const pinTransition = reducedMotion ? 'none' : `left ${ZOOM_MS}ms ${EASE}, top ${ZOOM_MS}ms ${EASE}`;
  const fadeMs = reducedMotion ? 120 : 320;

  // Escape zooms back out to the full machine
  useEffect(() => {
    if (!focusedPartKey && !focusedSimKey) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocusedSimKey(null);
        onResetZoom();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedPartKey, focusedSimKey, onResetZoom]);

  const hoverSim = !target && hoverSimKey ? SIM_BY_KEY.get(hoverSimKey) ?? null : null;
  const calloutKey = !target && !hoverSim ? hoverKey ?? selectedPartKey : null;
  const calloutTarget = calloutKey ? PART_CAMERA_TARGETS[calloutKey] : null;
  const calloutPart = calloutKey ? partByKey.get(calloutKey) : null;
  const focusPoint = target ? project(target.xPct, target.yPct) : null;

  const motorIndicators = [
    { id: 'CLM', label: 'Clamps & Hood', active: simFrame.motors.clampsHood },
    { id: 'TRY', label: 'Tray Drive', active: simFrame.motors.trayDrive },
    { id: 'WSH', label: 'Wash / Rinse', active: simFrame.motors.washRinsePumps },
    { id: 'MST', label: 'Head Mist S+D', active: simFrame.motors.headMistPumps },
    { id: 'DRY', label: 'Warm Dryer', active: simFrame.motors.blowerDryer, isAir: true },
  ];

  return (
    <div className="flex w-full flex-col gap-2.5 rounded-[24px] bg-[#ECEEEF]">
      <div
        className="relative mx-auto w-full max-w-[620px] overflow-hidden rounded-[24px] bg-[radial-gradient(circle_at_50%_40%,#F6F7F9_0%,#ECEEEF_68%,#E2E6EA_100%)] ring-1 ring-inset ring-black/[0.06] shadow-[0_14px_34px_-18px_rgba(15,23,42,0.22)] xl:max-w-none"
        style={{ aspectRatio: IMAGE_RATIO }}
        aria-label="Shoe Care Station hardware view"
      >
        {/* Camera layer: static PNG fallback + real-time Three.js WebGL 3D canvas pan and zoom together */}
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
            alt="KixCleen Shoe Care Station exterior render showing moving tray with realistic flat toe-forward sneakers, 3 preserved plush soft brushes on fixed cross-beam, and rear-post lowering mist and warm-air head"
            className="absolute inset-0 h-full w-full select-none object-cover"
            style={{ opacity: view === 'exterior' ? 1 : 0, transition: `opacity ${fadeMs}ms ease` }}
            draggable={false}
          />
          <img
            src="/machine/shoe-care-station-internal.png"
            alt="KixCleen Shoe Care Station cutaway render showing moving tray with open drainage grate, realistic sneakers, end clamps, hinged collar hoods, 3 preserved upright plush soft brushes, low side wash nozzles, rear-post lowering mist and air head, drip tray, strainer, waste tank, three reservoirs, four pumps, drying fan, heater and electronics"
            className="absolute inset-0 h-full w-full select-none object-cover"
            style={{ opacity: view === 'internal' ? 1 : 0, transition: `opacity ${fadeMs}ms ease` }}
            draggable={false}
          />
          <ShoeCareStationCanvas
            view={view}
            simActive={simActive}
            simPaused={simPaused}
            simResetToken={simResetToken}
            reducedMotion={reducedMotion}
            onSimFrame={handleSimFrame}
          />
        </div>

        {/* Subtle studio edge vignette for depth */}
        <div
          className="pointer-events-none absolute inset-0 z-10 shadow-[inset_0_1px_0_rgba(255,255,255,0.75),inset_0_-28px_48px_-28px_rgba(15,23,42,0.14)]"
          aria-hidden
        />

        {/* Hover callout for simulated visual-only chamber assemblies (distinct from live telemetry) */}
        {hoverSim && (
          <div className="pointer-events-none absolute inset-0 z-[35]" aria-hidden>
            {(() => {
              const spot = hoverSim.target;
              const toRight = spot.xPct < 52;
              const labelX = toRight ? Math.min(spot.xPct + 19, 73) : Math.max(spot.xPct - 19, 27);
              const labelY = clamp(spot.yPct - 7, 17, 84);
              const points = `${spot.xPct},${spot.yPct} ${spot.xPct + (toRight ? 5.5 : -5.5)},${labelY + 3.5} ${labelX},${labelY + 3.5}`;
              return (
                <>
                  <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <polyline
                      points={points}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeOpacity="0.78"
                      strokeWidth="3"
                      vectorEffect="non-scaling-stroke"
                    />
                    <polyline
                      points={points}
                      fill="none"
                      stroke="#0284C7"
                      strokeOpacity="0.72"
                      strokeWidth="1.35"
                      strokeDasharray="4 3"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                  <div
                    className="absolute max-w-[235px] rounded-2xl border border-sky-200/90 bg-white/92 px-3 py-2 shadow-[0_12px_28px_-10px_rgba(15,23,42,0.34)] backdrop-blur-md"
                    style={{
                      left: `${labelX}%`,
                      top: `${labelY}%`,
                      transform: `translate(${toRight ? '4px' : 'calc(-100% - 4px)'}, -50%)`,
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-sky-700 ring-1 ring-inset ring-sky-600/20">
                        <Sparkles className="h-2.5 w-2.5" />
                        {hoverSim.statusLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] font-semibold leading-snug text-[#111827]">{hoverSim.name}</p>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-[#4B5563]">{hoverSim.subtitle}</p>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* Hover / selection callout for live connected telemetry parts (full-machine view only) */}
        {!hoverSim && calloutTarget && calloutPart && (
          <div className="pointer-events-none absolute inset-0 z-[35]" aria-hidden>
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

        {/* Precision focus reticle on the zoomed live hardware part */}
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
              <span className="absolute left-1/2 top-0 h-3 w-px -translate-x-1/2 bg-white shadow-sm" />
              <span className="absolute bottom-0 left-1/2 h-3 w-px -translate-x-1/2 bg-white shadow-sm" />
              <span className="absolute left-0 top-1/2 h-px w-3 -translate-y-1/2 bg-white shadow-sm" />
              <span className="absolute right-0 top-1/2 h-px w-3 -translate-y-1/2 bg-white shadow-sm" />
            </div>
          </div>
        )}

        {/* Dashed architectural reticle on a zoomed simulated visual-only chamber assembly (hidden while actively animating so brush motion stays unobstructed) */}
        {focusPoint && focusedSim && !simActive && (
          <div
            className="pointer-events-none absolute z-20"
            style={{ left: `${focusPoint.x}%`, top: `${focusPoint.y}%`, transition: pinTransition }}
            aria-hidden
          >
            <div
              key={focusedSim.key}
              className="relative -translate-x-1/2 -translate-y-1/2 animate-[kix-reticle-in_450ms_ease-out_both]"
              style={{ width: 108, height: 108, animationDelay: reducedMotion ? '0ms' : `${ZOOM_MS - 200}ms` }}
            >
              <span className="absolute inset-0 rounded-2xl border-2 border-dashed border-sky-400/90 shadow-[0_0_0_1px_rgba(15,23,42,0.18)]" />
              <span className="absolute inset-[28%] rotate-45 rounded-md border border-white/95" />
            </div>
          </div>
        )}

        {/* Live telemetry hotspot pins (solid circular markers — 13 monitored backend parts) */}
        {STAGE_HOTSPOT_KEYS.map((key) => {
          const part = partByKey.get(key);
          const spot = PART_CAMERA_TARGETS[key];
          if (!part || !spot) return null;
          const p = project(spot.xPct, spot.yPct);
          if (p.x < 3 || p.x > 97 || p.y < 3 || p.y > 97) return null;
          const tone = healthTone(part.healthPercent);
          const isFocused = focusedPartKey === key;
          const isSelected = selectedPartKey === key;
          if (isFocused) return null;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleLivePartClick(key)}
              onMouseEnter={() => {
                setHoverSimKey(null);
                setHoverKey(key);
              }}
              onMouseLeave={() => setHoverKey(null)}
              onFocus={() => {
                setHoverSimKey(null);
                setHoverKey(key);
              }}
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

        {/* Simulated visual-only chamber markers (distinct dashed diamonds — hidden when zoomed into an active cleaning simulation) */}
        {!(simActive && focusedSim) && SIMULATED_CHAMBER_ASSEMBLIES.map((sim) => {
          const p = project(sim.target.xPct, sim.target.yPct);
          if (p.x < 4 || p.x > 96 || p.y < 4 || p.y > 96) return null;
          if (focusedSimKey === sim.key) return null;
          return (
            <button
              key={sim.key}
              type="button"
              onClick={() => handleSimAssemblyClick(sim.key)}
              onMouseEnter={() => {
                setHoverKey(null);
                setHoverSimKey(sim.key);
              }}
              onMouseLeave={() => setHoverSimKey(null)}
              onFocus={() => {
                setHoverKey(null);
                setHoverSimKey(sim.key);
              }}
              onBlur={() => setHoverSimKey(null)}
              aria-label={`Inspect simulated chamber preview: ${sim.name} (visual only, not connected)`}
              className="group absolute z-30 -translate-x-1/2 -translate-y-1/2 focus:outline-none"
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                transition: pinTransition,
                opacity: simActive ? 0.55 : 1,
              }}
            >
              <span className="relative flex h-5 w-5 rotate-45 items-center justify-center rounded-[5px] border border-dashed border-sky-600/85 bg-white/90 shadow-[0_0_0_2.5px_rgba(255,255,255,0.55),0_5px_14px_-3px_rgba(15,23,42,0.35)] backdrop-blur transition group-hover:scale-120 group-hover:opacity-100 group-focus-visible:ring-2 group-focus-visible:ring-sky-500">
                <span className="h-1.5 w-1.5 rounded-[1px] border border-sky-600 bg-sky-100" />
              </span>
            </button>
          );
        })}

        {/* Header: kiosk selector + Exterior/Internal layer toggle */}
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

        {/* Status pill: focused live part telemetry, focused simulated assembly, active sim demo banner, or live kiosk status */}
        <div className="pointer-events-none absolute left-1/2 top-[72px] z-30 max-w-[92%] -translate-x-1/2">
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
          ) : focusedSim ? (
            <div
              key={focusedSim.key}
              className="flex items-center gap-2 whitespace-nowrap rounded-2xl border border-sky-200/90 bg-white/92 px-3.5 py-1.5 shadow-[0_10px_26px_-12px_rgba(15,23,42,0.35)] backdrop-blur-md"
              role="status"
              aria-live="polite"
            >
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-sky-700 ring-1 ring-inset ring-sky-600/20">
                <Sparkles className="h-3 w-3" />
                Simulated
              </span>
              <span className="text-[12.5px] font-semibold text-[#111827]">{focusedSim.name}</span>
              <span className="hidden text-[11px] text-[#64748B] sm:inline">
                {simActive ? `Demo · ${simFrame.progressPct}%` : 'Visual only · not connected'}
              </span>
            </div>
          ) : simActive ? (
            <div
              className="flex items-center gap-2 whitespace-nowrap rounded-2xl border border-sky-200/90 bg-white/92 px-3.5 py-1.5 shadow-[0_10px_26px_-12px_rgba(15,23,42,0.35)] backdrop-blur-md"
              role="status"
              aria-live="polite"
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
                {!simPaused && (
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                )}
                <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${simPaused ? 'bg-amber-500' : 'bg-emerald-500'}`} />
              </span>
              <span className="rounded-full bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-sky-700 ring-1 ring-inset ring-sky-600/20">
                Simulated Demo
              </span>
              <span className="text-[12.5px] font-semibold text-[#111827]">{simFrame.stageTitle}</span>
              <span className="font-mono text-[11.5px] font-bold tabular-nums text-sky-700">{simFrame.progressPct}%</span>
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

        {/* Overall health card (live connected 13-part telemetry) */}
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

        {/* Bottom-right: Full Machine zoom-out button, or clear Live vs. Simulated legend */}
        {target ? (
          <button
            type="button"
            onClick={handleResetAllZoom}
            className="absolute bottom-4 right-4 z-40 inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B6CF0]/50"
          >
            <ZoomOut className="h-4 w-4" />
            Full Machine
          </button>
        ) : (
          <div className="pointer-events-none absolute bottom-4 right-4 z-30 hidden flex-col items-end gap-1 rounded-2xl border border-white/85 bg-white/82 px-3 py-2 text-[10.5px] font-medium text-[#475569] shadow-sm backdrop-blur-md sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#5B6CF0]" />
              Live telemetry ({parts.length})
            </span>
            <span className="inline-flex items-center gap-1.5 text-sky-700">
              <span className="inline-block h-2 w-2 rotate-45 rounded-[1px] border border-dashed border-sky-600 bg-sky-50" />
              Simulated brush chamber
            </span>
          </div>
        )}
      </div>

      {/* Docked Simulated Cleaning Control & Motor Telemetry Panel (Strictly Visual Demo — Isolated from Connected Kiosk Hardware) */}
      <div
        className="mx-auto w-full max-w-[620px] rounded-[20px] border border-white/90 bg-white/90 px-4 py-3 shadow-[0_8px_24px_-14px_rgba(15,23,42,0.18)] backdrop-blur-sm xl:max-w-none"
        aria-label="Simulated brush cleaning controls"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide text-sky-700 ring-1 ring-inset ring-sky-600/20">
                <Sparkles className="h-2.5 w-2.5" />
                Visual Simulation
              </span>
              <span className="text-[10.5px] font-medium text-[#64748B]">Not connected hardware</span>
            </div>
            <p className="mt-1 truncate text-[12.5px] font-semibold text-[#111827]">
              {simActive
                ? `Stage ${simFrame.stageIndex}/4 · ${simFrame.stageTitle}`
                : 'Moving Tray, Soft Brushes & Lowering Head Preview'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!simActive ? (
              <button
                type="button"
                onClick={handleStartSimulation}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#10394F] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0B2A3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Simulate Cleaning
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleFocusChamber}
                  title="Zoom closely onto the moving tray, flat shoes, preserved soft brushes, and lowering head"
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                    focusedSimKey === 'sim-soft-brushes'
                      ? 'bg-sky-600 text-white'
                      : 'bg-sky-50 text-sky-800 hover:bg-sky-100'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Chamber</span>
                </button>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  aria-label={simPaused ? 'Resume cleaning simulation' : 'Pause cleaning simulation'}
                  className="inline-flex items-center gap-1 rounded-full bg-[#10394F] px-3 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-[#0B2A3B]"
                >
                  {simPaused ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
                  {simPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={handleReplaySimulation}
                  aria-label="Replay cleaning simulation"
                  title="Restart cycle"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#F1F5F9] text-[#334155] transition hover:bg-[#E2E8F0]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleStopSimulation}
                  aria-label="Stop cleaning simulation"
                  title="Stop simulation"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-rose-50 text-rose-600 transition hover:bg-rose-100"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Active Cleaning Progress Bar, Stage Stepper & Motor Activation Indicators */}
        {simActive && (
          <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-2.5">
            {/* Progress Track & Elapsed Time */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[10.5px]">
                <span className="text-[#475569]">{simFrame.stageSubtitle}</span>
                <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                  {simFrame.elapsedS.toFixed(1)}s / {SIM_CYCLE_DURATION_S.toFixed(0)}s · {simFrame.progressPct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#10B981] transition-[width] duration-150 ease-out"
                  style={{ width: `${simFrame.progressPct}%` }}
                />
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-1 text-center">
                {SIM_STAGES.map((st) => {
                  const isCurrent = simFrame.stageIndex === st.id;
                  const isDone = simFrame.stageIndex > st.id || simFrame.progressPct === 100;
                  return (
                    <span
                      key={st.id}
                      className={`rounded-md py-0.5 text-[10px] font-semibold transition ${
                        isCurrent
                          ? 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-600/20'
                          : isDone
                          ? 'text-emerald-700'
                          : 'text-[#94A3B8]'
                      }`}
                    >
                      {st.id}. {st.label}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Individual Motor Activation Indicators */}
            <div className="flex flex-wrap items-center gap-1.5">
              {motorIndicators.map((m) => (
                <span
                  key={m.id}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition ${
                    m.active
                      ? m.isAir
                        ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-500/30'
                        : 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-500/30'
                      : 'bg-slate-100/80 text-[#94A3B8]'
                  }`}
                >
                  {m.isAir ? (
                    <Wind className={`h-3 w-3 ${m.active && !simPaused ? 'motion-safe:animate-pulse' : ''}`} />
                  ) : (
                    <Cog className={`h-3 w-3 ${m.active && !simPaused ? 'motion-safe:animate-[spin_1.6s_linear_infinite]' : ''}`} />
                  )}
                  <span className="font-mono text-[9.5px]">{m.id}</span>
                  <span>{m.label}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
