import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Loader, Maximize2, ZoomOut } from 'lucide-react';
import type { AdminKiosk, HardwarePartHealth } from '../../types';
import {
  PART_CAMERA_TARGETS,
  PART_ORDER,
  SIMULATED_CHAMBER_ASSEMBLIES,
  STAGE_HOTSPOT_KEYS,
  getKioskParts,
  getOverallHealth,
  healthTone,
  kioskStatusLabel,
} from './hardware';
import { KioskSelector } from './KioskSelector';
import { ShoeCareStationCanvas, type CanvasHandle } from './station3d/ShoeCareStationCanvas';
import { SimulationCard, type SimulationState } from './station3d/SimulationControls';
import { StationFullView } from './station3d/StationFullView';
import {
  DEFAULT_SIM_OPTIONS,
  IDLE_SIM_FRAME,
  timelineKey,
  type CleaningSimFrame,
  type PhaseId,
  type SimOptions,
} from './station3d/cleaningSimulation';
import type { CameraPreset, ShoeMode, ViewMode } from './station3d/createStationScene';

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

/** Size of /machine/*.png; the card keeps this ratio so the static fallback lines up. */
const IMAGE_RATIO = '1400 / 1640';

function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
const usePrefersReducedMotion = () =>
  useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false
  );

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ASSEMBLY_BY_KEY = new Map(SIMULATED_CHAMBER_ASSEMBLIES.map((a) => [a.key, a]));
const PINNED = new Set<string>(STAGE_HOTSPOT_KEYS);

/** Where the camera goes while the 10-step customer demo plays. */
function demoShot(phase: PhaseId | 'idle'): { preset: CameraPreset; view: ViewMode; shoes: ShoeMode } | null {
  switch (phase) {
    case 'select':
    case 'unlock':
    case 'retrieve':
      return { preset: 'full', view: 'exterior', shoes: 'normal' };
    case 'secure':
      return { preset: 'compartment', view: 'transparent', shoes: 'normal' };
    case 'wash':
      return { preset: 'pair', view: 'transparent', shoes: 'normal' };
    case 'outerDry':
    case 'release':
      return { preset: 'compartment', view: 'transparent', shoes: 'normal' };
    case 'reach':
      return { preset: 'interior', view: 'transparent', shoes: 'cutaway' };
    default:
      return null;
  }
}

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
  const canvasRef = useRef<CanvasHandle>(null);

  // Look of the machine. Shared by the card and Full View, so nothing resets between them.
  const [baseView, setBaseView] = useState<ViewMode>('exterior');
  // Manual view choice made while zoomed into a specific part
  const [zoomOverride, setZoomOverride] = useState<{ key: string; view: ViewMode } | null>(null);
  const [preset, setPreset] = useState<CameraPreset>('full');
  const [shoeMode, setShoeMode] = useState<ShoeMode>('normal');
  const [autoRotate, setAutoRotate] = useState(false);
  const [markers, setMarkers] = useState(true);
  // Visual-only wash bay assembly in focus (separate from live telemetry)
  const [focusedSimKey, setFocusedSimKey] = useState<string | null>(null);

  const [fullView, setFullView] = useState(false);
  const [inset, setInset] = useState({ right: 0, bottom: 0, top: 0 });
  const [cleanShowcase, setCleanShowcase] = useState(false);
  const [webglReady, setWebglReady] = useState(false);

  // Visual simulation. It never reads or writes the connected kiosk.
  const [options, setOptions] = useState<SimOptions>(DEFAULT_SIM_OPTIONS);
  const [simActive, setSimActive] = useState(false);
  const [simPaused, setSimPaused] = useState(false);
  const [simResetToken, setSimResetToken] = useState(0);
  const [simFrame, setSimFrame] = useState<CleaningSimFrame>(IDLE_SIM_FRAME);

  const parts = useMemo(() => getKioskParts(kiosk), [kiosk]);
  const partByKey = useMemo(() => new Map<string, HardwarePartHealth>(parts.map((p) => [p.key, p])), [parts]);
  const overall = getOverallHealth(kiosk);
  const overallTone = healthTone(overall);

  useEffect(() => {
    if (focusedPartKey) setFocusedSimKey(null);
  }, [focusedPartKey]);
  useEffect(() => {
    setFocusedSimKey(null);
  }, [kiosk?.id]);

  const focusedPart = focusedPartKey ? partByKey.get(focusedPartKey) ?? null : null;
  const focusedSim = !focusedPartKey && focusedSimKey ? ASSEMBLY_BY_KEY.get(focusedSimKey) ?? null : null;
  const focusKey = focusedPart?.key ?? focusedSim?.key ?? null;
  const target = focusedPart ? PART_CAMERA_TARGETS[focusedPart.key] ?? null : focusedSim?.target ?? null;

  // Zooming into an internal part opens the cabinet; a control-panel part needs the outside view
  const autoView: ViewMode =
    target?.preferredView === 'internal' && baseView === 'exterior'
      ? 'internal'
      : target?.preferredView === 'exterior' && baseView === 'internal'
      ? 'exterior'
      : baseView;
  const view = focusKey && zoomOverride?.key === focusKey ? zoomOverride.view : autoView;

  const changeView = (v: ViewMode) => {
    if (focusKey) setZoomOverride({ key: focusKey, view: v });
    setBaseView(v);
  };

  const clearFocus = useCallback(() => {
    setFocusedSimKey(null);
    onResetZoom();
  }, [onResetZoom]);

  const choosePreset = useCallback(
    (next: CameraPreset) => {
      clearFocus();
      setPreset(next);
      setAutoRotate(false);
      // The interior view needs cut-open shoes; leaving it closes them again
      setShoeMode((m) => (next === 'interior' ? 'cutaway' : preset === 'interior' && m === 'cutaway' ? 'normal' : m));
      setBaseView((v) => (next === 'mechanism' ? 'internal' : next !== 'full' && v === 'exterior' ? 'transparent' : v));
    },
    [clearFocus, preset]
  );

  const resetLook = () => {
    clearFocus();
    setPreset('full');
    setBaseView('exterior');
    setShoeMode('normal');
    setAutoRotate(false);
    canvasRef.current?.reframe();
  };

  const focusLivePart = (key: string) => {
    setFocusedSimKey(null);
    setAutoRotate(false);
    onPartClick(key);
  };
  const focusAssembly = (key: string) => {
    setAutoRotate(false);
    if (focusedPartKey) onResetZoom();
    setFocusedSimKey((current) => (current === key ? null : key));
  };

  // ─── Simulation controls ───
  const restart = useCallback(() => {
    setSimActive(true);
    setSimPaused(false);
    setSimResetToken((n) => n + 1);
  }, []);

  const playPause = () => {
    if (!simActive) {
      if (!options.demo && !focusKey && baseView === 'exterior') setBaseView('internal');
      restart();
    } else if (simFrame.finished) restart();
    else setSimPaused((p) => !p);
  };

  const stop = () => {
    setSimActive(false);
    setSimPaused(false);
  };

  const changeOptions = (change: Partial<SimOptions>) => {
    const next = { ...options, ...change };
    setOptions(next);
    // A different sequence starts from the beginning; heat only changes how the air looks
    if (simActive && timelineKey(next) !== timelineKey(options)) restart();
  };

  const sim: SimulationState = {
    options,
    active: simActive,
    paused: simPaused,
    frame: simFrame,
    onOptions: changeOptions,
    onPlayPause: playPause,
    onRestart: restart,
    onStop: stop,
  };

  // The customer demo directs the camera; picking a part or pausing hands control back
  const demoPhase = simActive && options.demo ? simFrame.phase : 'idle';
  useEffect(() => {
    const shot = demoShot(demoPhase);
    if (!shot || focusedPartKey || focusedSimKey) return;
    setPreset(shot.preset);
    setBaseView(shot.view);
    setShoeMode(shot.shoes);
    // Only a new phase moves the camera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPhase]);

  // ─── One 3D host element that moves between the card and Full View ───
  const [host] = useState(() => {
    const el = document.createElement('div');
    el.className = 'absolute inset-0';
    return el;
  });
  const cardSlot = useRef<HTMLDivElement>(null);
  const fullSlot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    (fullView ? fullSlot.current : cardSlot.current)?.appendChild(host);
  }, [fullView, host]);

  const closeFullView = useCallback(() => {
    setFullView(false);
    setInset({ right: 0, bottom: 0, top: 0 });
    setCleanShowcase(false);
  }, []);
  const changeInset = useCallback((right: number, bottom: number, top: number) => setInset({ right, bottom, top }), []);

  // Escape zooms back out on the dashboard (Full View handles its own Escape)
  useEffect(() => {
    if (fullView || !focusKey) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clearFocus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullView, focusKey, clearFocus]);

  // ─── Markers follow the 3D parts; positions are written straight to the DOM every frame ───
  const markerEls = useRef(new Map<string, HTMLElement>());
  const markerRef = useCallback(
    (key: string) => (el: HTMLElement | null) => {
      if (el) markerEls.current.set(key, el);
      else markerEls.current.delete(key);
    },
    []
  );
  const place = useCallback((key: string, x: number, y: number, inFront: boolean) => {
    for (const el of [markerEls.current.get(key), markerEls.current.get(`focus:${key}`)]) {
      if (!el) continue;
      const visible = inFront && x > 0.02 && x < 0.98 && y > 0.03 && y < 0.97;
      el.style.left = `${(x * 100).toFixed(2)}%`;
      el.style.top = `${(y * 100).toFixed(2)}%`;
      el.style.visibility = visible ? 'visible' : 'hidden';
      el.dataset.side = x > 0.55 ? 'left' : 'right';
    }
  }, []);
  const onReady = useCallback(() => setWebglReady(true), []);

  // Static fallback only: pan and zoom the picture until the 3D view is ready
  const scale = target && !webglReady ? target.zoomScale : 1;
  const tx = target ? clamp((0.5 - (scale * target.xPct) / 100) * 100, (1 - scale) * 100, 0) : 0;
  const ty = target ? clamp((0.5 - (scale * target.yPct) / 100) * 100, (1 - scale) * 100, 0) : 0;
  const start = (key: string): React.CSSProperties => {
    const spot = PART_CAMERA_TARGETS[key] ?? ASSEMBLY_BY_KEY.get(key)?.target;
    return spot ? { left: `${tx + scale * spot.xPct}%`, top: `${ty + scale * spot.yPct}%` } : {};
  };

  const showMarkers = fullView ? markers && !cleanShowcase : true;
  const liveKeys = PART_ORDER.filter((k) => fullView || PINNED.has(k));
  const assemblies = SIMULATED_CHAMBER_ASSEMBLIES.filter((a) =>
    // Parts behind the closed service panel only get a marker once it is see-through
    view === 'exterior' ? fullView && a.group !== 'Tanks & pumps' : fullView || a.featured
  );
  const labelClass =
    'pointer-events-none absolute top-1/2 z-10 hidden -translate-y-1/2 whitespace-nowrap rounded-xl border border-white bg-white/95 px-2.5 py-1.5 text-left shadow-[0_12px_28px_-10px_rgba(17,24,39,0.4)] group-hover:block group-focus-visible:block group-data-[side=left]:right-[calc(100%+6px)] group-data-[side=right]:left-[calc(100%+6px)]';

  const scene = (
    <>
      <div
        className="absolute inset-0 origin-top-left"
        style={{ transform: `translate(${tx}%, ${ty}%) scale(${scale})`, opacity: webglReady ? 0 : 1, transition: 'opacity 260ms ease' }}
      >
        {(['exterior', 'internal'] as const).map((layer) => (
          <img
            key={layer}
            src={`/machine/shoe-care-station-${layer === 'exterior' ? 'hero' : 'internal'}.png`}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full select-none object-contain"
            style={{ opacity: (view === 'exterior') === (layer === 'exterior') ? 1 : 0 }}
          />
        ))}
      </div>

      <ShoeCareStationCanvas
        ref={canvasRef}
        view={view}
        shoeMode={shoeMode}
        preset={preset}
        focusKey={focusKey}
        interactive={fullView}
        autoRotate={autoRotate}
        insetRight={inset.right}
        insetBottom={inset.bottom}
        insetTop={inset.top}
        options={options}
        simActive={simActive}
        simPaused={simPaused}
        simResetToken={simResetToken}
        reducedMotion={reducedMotion}
        onSimFrame={setSimFrame}
        onProject={place}
        onReady={onReady}
      />

      {focusedPart && (
        <div ref={markerRef(`focus:${focusedPart.key}`)} className="pointer-events-none absolute z-20" style={start(focusedPart.key)} aria-hidden>
          <span
            key={focusedPart.key}
            className="absolute -ml-11 -mt-11 block h-[88px] w-[88px] rounded-full border-2 shadow-[0_0_0_1px_rgba(255,255,255,0.8)] motion-safe:animate-[kix-reticle-in_450ms_ease-out_both]"
            style={{ borderColor: healthTone(focusedPart.healthPercent).color }}
          />
        </div>
      )}

      {showMarkers &&
        liveKeys.map((key) => {
          const part = partByKey.get(key);
          if (!part || focusKey === key) return null;
          const tone = healthTone(part.healthPercent);
          const selected = selectedPartKey === key;
          return (
            <button
              key={key}
              ref={markerRef(key)}
              type="button"
              onClick={() => focusLivePart(key)}
              aria-label={`Zoom to ${part.name}: ${Math.round(part.healthPercent)}% ${tone.label}`}
              className="group absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full hover:z-40 focus:outline-none focus-visible:z-40"
              style={start(key)}
            >
              <span
                className={`absolute -inset-1.5 rounded-full ${part.status !== 'optimal' ? 'motion-safe:animate-ping' : ''}`}
                style={{ background: tone.ring, animationDuration: '2.4s' }}
              />
              <span
                className={`relative flex items-center justify-center rounded-full border bg-white/95 shadow-[0_5px_14px_-3px_rgba(17,24,39,0.45)] transition-transform group-hover:scale-110 group-focus-visible:ring-2 group-focus-visible:ring-[#5B6CF0] ${selected ? 'h-7 w-7' : 'h-5.5 w-5.5'}`}
                style={{ borderColor: selected ? '#111827' : 'rgba(17,24,39,0.18)' }}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: tone.color }} />
              </span>
              <span className={labelClass}>
                <span className="block text-[11.5px] font-semibold text-[#111827]">{part.name}</span>
                <span className="block text-[11px] font-semibold" style={{ color: tone.text }}>
                  {Math.round(part.healthPercent)}% {tone.label}
                </span>
              </span>
            </button>
          );
        })}

      {showMarkers &&
        assemblies.map((a) =>
          focusKey === a.key ? null : (
            <button
              key={a.key}
              ref={markerRef(a.key)}
              type="button"
              onClick={() => focusAssembly(a.key)}
              aria-label={`Inspect ${a.name} (visual only)`}
              className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 p-1.5 hover:z-40 focus:outline-none focus-visible:z-40"
              style={start(a.key)}
            >
              <span className="block h-3 w-3 rotate-45 rounded-[3px] border-[1.5px] border-sky-600 bg-white/90 shadow-[0_3px_10px_-2px_rgba(15,23,42,0.5)] transition-transform group-hover:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-sky-500" />
              <span className={labelClass}>
                <span className="block text-[11.5px] font-semibold text-[#111827]">{a.name}</span>
                <span className="block text-[11px] text-sky-700">Visual only</span>
              </span>
            </button>
          )
        )}
    </>
  );

  const selector = <KioskSelector kiosks={kiosks} selectedId={kiosk?.id ?? null} onSelect={onSelectKiosk} />;
  const pillClass =
    'flex items-center gap-2 whitespace-nowrap rounded-2xl border border-white/90 bg-white/90 px-3.5 py-1.5 text-[12.5px] font-semibold text-[#111827] shadow-[0_10px_26px_-12px_rgba(17,24,39,0.38)]';

  return (
    <div className="flex w-full flex-col gap-2.5 rounded-[24px] bg-[#ECEEEF]">
      {createPortal(scene, host)}

      <div
        className="relative mx-auto w-full max-w-[620px] overflow-hidden rounded-[24px] bg-[#ECEEEF] shadow-[0_14px_34px_-18px_rgba(15,23,42,0.22)] ring-1 ring-inset ring-black/[0.06] xl:max-w-none"
        style={{ aspectRatio: IMAGE_RATIO }}
        role="group"
        aria-label="Shoe Care Station 3D hardware view"
      >
        <div ref={cardSlot} className="absolute inset-0" />

        <div className="absolute inset-x-4 top-4 z-40 flex items-start justify-between gap-2">
          <div className="min-w-0">{selector}</div>
          <div className="flex shrink-0 rounded-full border border-white/90 bg-white/90 p-1 text-[11px] font-semibold shadow-sm" role="group" aria-label="Machine view">
            {(['exterior', 'internal'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => changeView(v)}
                aria-pressed={view === v}
                className={`rounded-full px-3 py-1 capitalize transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${view === v ? 'bg-[#111827] text-white' : 'text-[#4B5563] hover:text-[#111827]'}`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="pointer-events-none absolute left-1/2 top-[72px] z-30 max-w-[92%] -translate-x-1/2" role="status">
          {focusedPart ? (
            <div className={pillClass}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: healthTone(focusedPart.healthPercent).color }} />
              {focusedPart.name}
              <span className="font-display text-[15px] tabular-nums" style={{ color: healthTone(focusedPart.healthPercent).text }}>
                {Math.round(focusedPart.healthPercent)}%
              </span>
            </div>
          ) : focusedSim ? (
            <div className={pillClass}>
              <span className="h-2 w-2 rotate-45 rounded-[2px] border border-sky-600 bg-sky-100" />
              <span className="truncate">{focusedSim.name}</span>
              <span className="hidden text-[11px] font-medium text-sky-700 sm:inline">Visual only</span>
            </div>
          ) : simActive ? (
            <div className={pillClass}>
              <span className={`h-2.5 w-2.5 rounded-full ${simPaused ? 'bg-amber-500' : 'bg-emerald-500'}`} />
              <span className="text-[11px] text-sky-700">Simulation</span>
              {simFrame.title}
              <span className="tabular-nums text-[#475569]">{simFrame.progressPct}%</span>
            </div>
          ) : (
            <div className={pillClass}>
              {kiosk?.status === 'busy' ? (
                <Loader className="h-4 w-4 animate-[spin_2.4s_linear_infinite] text-[#5B6CF0]" aria-hidden />
              ) : (
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: overallTone.color }} />
              )}
              {kioskStatusLabel(kiosk, overall)}
            </div>
          )}
        </div>

        <div className="pointer-events-none absolute bottom-4 left-4 z-30 rounded-[20px] border border-white/90 bg-white/95 px-4 py-3 shadow-[0_14px_32px_-14px_rgba(17,24,39,0.38)]">
          <p className="text-[11px] font-medium text-[#6B7280]">Overall health</p>
          <p className="font-display text-[26px] font-semibold leading-tight text-[#111827]">
            {overall}
            <span className="text-base">%</span>
          </p>
          <p className="mt-1 inline-flex max-w-[180px] items-center gap-1.5 truncate rounded-full bg-[#F3F4F6] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#374151]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: overallTone.color }} />
            {kiosk?.id ?? 'No kiosk'}
          </p>
        </div>

        <div className="absolute bottom-4 right-4 z-40 flex flex-col items-end gap-2">
          {(focusKey || preset !== 'full') && (
            <button
              type="button"
              onClick={() => choosePreset('full')}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white bg-white/95 px-3.5 text-xs font-semibold text-[#111827] shadow-md transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <ZoomOut className="h-4 w-4" />
              Full Machine
            </button>
          )}
          <button
            type="button"
            onClick={() => setFullView(true)}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#111827] px-4 text-[13px] font-semibold text-white shadow-lg transition hover:bg-black focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
          >
            <Maximize2 className="h-4 w-4" />
            Full View
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[620px] xl:max-w-none">
        <SimulationCard sim={sim} />
      </div>

      {fullView && (
        <StationFullView
          slotRef={fullSlot}
          onExit={closeFullView}
          onInset={changeInset}
          onCleanShowcase={setCleanShowcase}
          kioskSelector={selector}
          sim={sim}
          view={view}
          onView={changeView}
          preset={preset}
          onPreset={choosePreset}
          shoeMode={shoeMode}
          onShoeMode={setShoeMode}
          autoRotate={autoRotate}
          onAutoRotate={setAutoRotate}
          markers={markers}
          onMarkers={setMarkers}
          onZoom={(f) => canvasRef.current?.zoomBy(f)}
          onReset={resetLook}
          parts={parts}
          focusedPart={focusedPart}
          focusedAssembly={focusedSim}
          onPart={focusLivePart}
          onAssembly={focusAssembly}
          onClearFocus={clearFocus}
        />
      )}
    </div>
  );
};
