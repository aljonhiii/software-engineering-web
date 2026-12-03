import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Eye,
  EyeOff,
  Expand,
  MapPin,
  Minimize2,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Rotate3d,
  ScanSearch,
  Shrink,
  X,
} from 'lucide-react';
import type { HardwarePartHealth } from '../../../types';
import {
  ASSEMBLY_GROUPS,
  SAFETY_INTERLOCKS,
  SIMULATED_CHAMBER_ASSEMBLIES,
  WASH_BAY_SENSORS,
  healthTone,
  type SimulatedChamberAssembly,
} from '../hardware';
import type { CameraPreset, ShoeMode, ViewMode } from './createStationScene';
import { DEMO_STEPS } from './cleaningSimulation';
import {
  ActuatorStatus,
  DemoSteps,
  PipelineChips,
  PlaybackButtons,
  SimulationOptions,
  SimulationProgress,
  type SimulationState,
} from './SimulationControls';

export const VIEW_MODES: { id: ViewMode; label: string }[] = [
  { id: 'exterior', label: 'Assembled' },
  { id: 'transparent', label: 'Transparent' },
  { id: 'exploded', label: 'Exploded' },
  { id: 'internal', label: 'Internal' },
];
const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'full', label: 'Full Machine' },
  { id: 'compartment', label: 'Shoe Compartment' },
  { id: 'pair', label: 'Pair Close-Up' },
  { id: 'interior', label: 'Pair Interior View' },
  { id: 'mechanism', label: 'Internal Mechanism' },
];
const SHOE_MODES: { id: ShoeMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'transparent', label: 'Transparent' },
  { id: 'cutaway', label: 'Cutaway' },
];

type Tab = 'view' | 'cleaning' | 'parts' | 'hardware';
const TABS: { id: Tab; label: string }[] = [
  { id: 'view', label: 'View' },
  { id: 'cleaning', label: 'Cleaning' },
  { id: 'parts', label: 'Parts' },
  { id: 'hardware', label: 'Hardware' },
];

const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500';
const glass = 'border border-white/90 bg-white/90 shadow-[0_14px_34px_-18px_rgba(15,23,42,0.4)] backdrop-blur-md';

const Choice: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={`min-h-9 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${focusRing} ${
      on ? 'bg-[#10394F] text-white' : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
    }`}
  >
    {children}
  </button>
);

const ToolButton: React.FC<{ label: string; on?: boolean; onClick: () => void; children: React.ReactNode }> = ({ label, on, onClick, children }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={on}
    title={label}
    onClick={onClick}
    className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${focusRing} ${on ? 'bg-[#10394F] text-white' : 'text-[#334155] hover:bg-[#F1F5F9]'}`}
  >
    {children}
  </button>
);

const Heading: React.FC<{ children: React.ReactNode }> = ({ children }) => <h3 className="mb-2 text-xs font-semibold text-[#64748B]">{children}</h3>;

export interface FullViewProps {
  slotRef: React.RefObject<HTMLDivElement | null>;
  onExit: () => void;
  /** Space the panel covers, so the machine can stay centred */
  onInset: (right: number, bottom: number, top: number) => void;
  kioskSelector: React.ReactNode;
  sim: SimulationState;
  view: ViewMode;
  onView: (v: ViewMode) => void;
  preset: CameraPreset;
  onPreset: (p: CameraPreset) => void;
  shoeMode: ShoeMode;
  onShoeMode: (m: ShoeMode) => void;
  autoRotate: boolean;
  onAutoRotate: (v: boolean) => void;
  markers: boolean;
  onMarkers: (v: boolean) => void;
  onZoom: (factor: number) => void;
  onReset: () => void;
  parts: HardwarePartHealth[];
  focusedPart: HardwarePartHealth | null;
  focusedAssembly: SimulatedChamberAssembly | null;
  onPart: (key: string) => void;
  onAssembly: (key: string) => void;
  onClearFocus: () => void;
  onCleanShowcase: (clean: boolean) => void;
}

export const StationFullView: React.FC<FullViewProps> = (p) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const exitRef = useRef<HTMLButtonElement>(null);
  const [clean, setClean] = useState(false);
  const [tab, setTab] = useState<Tab>('view');
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 900px)').matches);
  // Small screens start with the machine, not the controls
  const [drawer, setDrawer] = useState(wide);
  const [nativeFull, setNativeFull] = useState(false);

  const { onExit, onInset, onCleanShowcase } = p;

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)');
    const onMq = () => setWide(mq.matches);
    mq.addEventListener('change', onMq);
    return () => mq.removeEventListener('change', onMq);
  }, []);

  useEffect(() => {
    const open = drawer && !clean;
    // The playback bar takes the bottom edge; on small screens the panel sits below it
    const bar = clean ? 0 : 84;
    onInset(open && wide ? 348 : 0, bar + (open && !wide ? Math.round(window.innerHeight * 0.44) : 0), wide || clean ? 0 : 68);
  }, [drawer, clean, wide, onInset]);

  useEffect(() => onCleanShowcase(clean), [clean, onCleanShowcase]);

  // The page behind cannot scroll or take focus while this is open
  useEffect(() => {
    const app = document.getElementById('root');
    const returnTo = document.activeElement as HTMLElement | null;
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    app?.setAttribute('inert', '');
    exitRef.current?.focus();
    return () => {
      document.documentElement.style.overflow = overflow;
      app?.removeAttribute('inert');
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      returnTo?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') onExit();
      if (e.key.toLowerCase() === 'h' && !(e.target as HTMLElement).closest?.('input, textarea')) setClean((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  useEffect(() => {
    const onChange = () => setNativeFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleNative = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else rootRef.current?.requestFullscreen?.().catch(() => {});
  };

  const tone = p.focusedPart ? healthTone(p.focusedPart.healthPercent) : null;
  const step = p.sim.frame.demoStep;

  return createPortal(
    <div ref={rootRef} role="dialog" aria-modal="true" aria-label="Shoe Care Station full view" className="fixed inset-0 z-[90] overflow-hidden bg-[#ECEEEF] text-[#0F172A]">
      <div ref={p.slotRef} className="absolute inset-0" />

      {clean ? (
        <button
          type="button"
          onClick={() => setClean(false)}
          className={`absolute right-4 top-4 inline-flex h-10 items-center gap-2 rounded-full bg-white/85 px-4 text-xs font-semibold text-[#334155] opacity-60 transition hover:opacity-100 focus-visible:opacity-100 ${focusRing}`}
        >
          <Eye className="h-4 w-4" />
          Show controls
        </button>
      ) : (
        <>
          <header className="pointer-events-none absolute inset-x-3 top-3 z-50 flex items-start justify-between gap-2 sm:inset-x-4 sm:top-4">
            <div className="pointer-events-auto min-w-0">{p.kioskSelector}</div>
            <div className={`pointer-events-auto flex shrink-0 items-center gap-1 rounded-2xl p-1 ${glass}`}>
              <ToolButton label={drawer ? 'Hide control panel' : 'Show control panel'} onClick={() => setDrawer((v) => !v)}>
                {drawer ? <PanelRightClose className="h-4.5 w-4.5" /> : <PanelRightOpen className="h-4.5 w-4.5" />}
              </ToolButton>
              <ToolButton label="Clean showcase: hide every control (H)" onClick={() => setClean(true)}>
                <EyeOff className="h-4.5 w-4.5" />
              </ToolButton>
              <span className="hidden sm:block">
                <ToolButton label={nativeFull ? 'Leave browser fullscreen' : 'Browser fullscreen'} on={nativeFull} onClick={toggleNative}>
                  {nativeFull ? <Shrink className="h-4.5 w-4.5" /> : <Expand className="h-4.5 w-4.5" />}
                </ToolButton>
              </span>
              <button
                ref={exitRef}
                type="button"
                onClick={onExit}
                className={`inline-flex h-10 items-center gap-2 rounded-xl bg-[#111827] px-3 text-xs font-semibold text-white transition hover:bg-black sm:px-4 ${focusRing}`}
              >
                <Minimize2 className="h-4 w-4" />
                <span className="hidden sm:inline">Exit Full View</span>
                <span className="sr-only sm:hidden">Exit Full View</span>
              </button>
            </div>
          </header>

          {/* Camera tools */}
          <div className={`absolute left-3 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-1 rounded-2xl p-1 sm:left-4 sm:flex ${glass}`} role="group" aria-label="Camera">
            <ToolButton label="Zoom in" onClick={() => p.onZoom(0.8)}>
              <Plus className="h-4.5 w-4.5" />
            </ToolButton>
            <ToolButton label="Zoom out" onClick={() => p.onZoom(1.25)}>
              <Minus className="h-4.5 w-4.5" />
            </ToolButton>
            <ToolButton label="Auto-rotate" on={p.autoRotate} onClick={() => p.onAutoRotate(!p.autoRotate)}>
              <Rotate3d className="h-4.5 w-4.5" />
            </ToolButton>
            <ToolButton label="Part markers" on={p.markers} onClick={() => p.onMarkers(!p.markers)}>
              <MapPin className="h-4.5 w-4.5" />
            </ToolButton>
            <ToolButton label="Reset view" onClick={p.onReset}>
              <ScanSearch className="h-4.5 w-4.5" />
            </ToolButton>
          </div>

          <div
            className="pointer-events-none absolute left-3 z-30 flex flex-col items-start gap-2 sm:left-4"
            style={{ right: drawer && wide ? 364 : 12, bottom: drawer && !wide ? 'calc(44dvh + 10px)' : 16 }}
          >
            {(p.focusedPart || p.focusedAssembly) && (
              <div className={`pointer-events-auto flex w-full max-w-[400px] items-start gap-3 rounded-2xl p-3 ${glass}`} role="status">
                {p.focusedPart && tone ? (
                  <>
                    <img src={p.focusedPart.image} alt="" className="h-12 w-12 shrink-0 rounded-xl bg-[#111827] object-cover p-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold">{p.focusedPart.name}</p>
                      <p className="text-[11.5px] text-[#64748B]">{p.focusedPart.metricLabel}</p>
                      <p className="mt-0.5 font-display text-lg font-semibold leading-none" style={{ color: tone.text }}>
                        {Math.round(p.focusedPart.healthPercent)}% <span className="text-xs">{tone.label}</span>
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold">{p.focusedAssembly!.name}</p>
                    <p className="text-[11.5px] leading-snug text-[#475569]">{p.focusedAssembly!.subtitle}</p>
                    <p className="mt-1 text-[10.5px] font-semibold text-sky-700">Visual only, not a live sensor</p>
                  </div>
                )}
                <button type="button" aria-label="Back to the wider view" onClick={p.onClearFocus} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F1F5F9] ${focusRing}`}>
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className={`pointer-events-auto w-full max-w-[560px] space-y-2 rounded-2xl p-3 ${glass}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold">
                    {p.sim.active ? (step ? `Step ${step} of 10 · ${p.sim.frame.title}` : p.sim.frame.title) : 'Cleaning simulation'}
                  </p>
                  <p className="truncate text-[11.5px] text-[#64748B]">
                    {p.sim.active ? (step ? DEMO_STEPS[step - 1] : p.sim.frame.subtitle) : 'Visual demonstration, not connected hardware'}
                  </p>
                </div>
                <PlaybackButtons sim={p.sim} compact />
              </div>
              <SimulationProgress sim={p.sim} />
            </div>
          </div>

          {drawer && (
            <aside
              aria-label="Controls"
              className={`absolute z-40 flex flex-col overflow-hidden ${glass} ${
                wide ? 'right-4 top-[76px] max-h-[calc(100dvh-92px)] w-[332px] rounded-[22px]' : 'inset-x-0 bottom-0 h-[44dvh] rounded-t-[22px]'
              }`}
            >
              <div className="flex items-center gap-1 border-b border-[#E2E8F0] p-2" role="tablist">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    id={`station-tab-${t.id}`}
                    aria-selected={tab === t.id}
                    aria-controls="station-panel"
                    onClick={() => setTab(t.id)}
                    className={`h-9 flex-1 rounded-xl text-xs font-semibold transition ${focusRing} ${tab === t.id ? 'bg-[#E0F2FE] text-[#0C4A6E]' : 'text-[#64748B] hover:text-[#0F172A]'}`}
                  >
                    {t.label}
                  </button>
                ))}
                {!wide && (
                  <button type="button" aria-label="Hide control panel" onClick={() => setDrawer(false)} className={`flex h-9 w-9 items-center justify-center rounded-xl text-[#64748B] ${focusRing}`}>
                    <ChevronDown className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div id="station-panel" role="tabpanel" aria-labelledby={`station-tab-${tab}`} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
                {tab === 'view' && (
                  <>
                    <section>
                      <Heading>Machine</Heading>
                      <div className="grid grid-cols-2 gap-1.5">
                        {VIEW_MODES.map((v) => (
                          <Choice key={v.id} on={p.view === v.id} onClick={() => p.onView(v.id)}>
                            {v.id === 'internal' ? 'Internal Operation' : v.label}
                          </Choice>
                        ))}
                      </div>
                    </section>
                    <section>
                      <Heading>Camera</Heading>
                      <div className="grid grid-cols-2 gap-1.5">
                        {PRESETS.map((c) => (
                          <Choice key={c.id} on={p.preset === c.id && !p.focusedPart && !p.focusedAssembly} onClick={() => p.onPreset(c.id)}>
                            {c.label}
                          </Choice>
                        ))}
                      </div>
                    </section>
                    <section>
                      <Heading>Shoes</Heading>
                      <div className="grid grid-cols-3 gap-1.5">
                        {SHOE_MODES.map((m) => (
                          <Choice key={m.id} on={p.shoeMode === m.id} onClick={() => p.onShoeMode(m.id)}>
                            {m.label}
                          </Choice>
                        ))}
                      </div>
                    </section>
                    <section className="sm:hidden">
                      <Heading>Display</Heading>
                      <div className="grid grid-cols-3 gap-1.5">
                        <Choice on={p.autoRotate} onClick={() => p.onAutoRotate(!p.autoRotate)}>Auto-rotate</Choice>
                        <Choice on={p.markers} onClick={() => p.onMarkers(!p.markers)}>Markers</Choice>
                        <Choice on={false} onClick={p.onReset}>Reset</Choice>
                      </div>
                    </section>
                    <p className="text-[11.5px] leading-relaxed text-[#64748B]">
                      Drag to rotate, scroll or pinch to zoom, right-drag or use two fingers to move.
                    </p>
                  </>
                )}

                {tab === 'cleaning' && (
                  <>
                    <section>
                      <Heading>Treatment</Heading>
                      <SimulationOptions sim={p.sim} stacked />
                    </section>
                    <section>
                      <Heading>Stages</Heading>
                      <PipelineChips sim={p.sim} />
                    </section>
                    {p.sim.options.demo && (
                      <section>
                        <Heading>Customer steps</Heading>
                        <DemoSteps sim={p.sim} />
                      </section>
                    )}
                    <section>
                      <Heading>Running now</Heading>
                      <ActuatorStatus sim={p.sim} />
                    </section>
                  </>
                )}

                {tab === 'parts' && (
                  <>
                    <section>
                      <Heading>Live health ({p.parts.length})</Heading>
                      <ul className="space-y-0.5">
                        {p.parts.map((part) => {
                          const on = p.focusedPart?.key === part.key;
                          return (
                            <li key={part.key}>
                              <button
                                type="button"
                                aria-pressed={on}
                                onClick={() => p.onPart(part.key)}
                                className={`flex min-h-9 w-full items-center gap-2 rounded-xl px-2.5 text-left text-xs font-medium transition ${focusRing} ${on ? 'bg-[#E0F2FE] text-[#0C4A6E]' : 'hover:bg-[#F1F5F9]'}`}
                              >
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: healthTone(part.healthPercent).color }} />
                                <span className="min-w-0 flex-1 truncate">{part.name}</span>
                                <span className="font-mono text-[11px] tabular-nums text-[#475569]">{Math.round(part.healthPercent)}%</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                    {ASSEMBLY_GROUPS.map((group) => (
                      <section key={group}>
                        <Heading>{group}</Heading>
                        <ul className="space-y-0.5">
                          {SIMULATED_CHAMBER_ASSEMBLIES.filter((a) => a.group === group).map((a) => {
                            const on = p.focusedAssembly?.key === a.key;
                            return (
                              <li key={a.key}>
                                <button
                                  type="button"
                                  aria-pressed={on}
                                  onClick={() => p.onAssembly(a.key)}
                                  className={`flex min-h-9 w-full items-center gap-2 rounded-xl px-2.5 text-left text-xs font-medium transition ${focusRing} ${on ? 'bg-[#E0F2FE] text-[#0C4A6E]' : 'hover:bg-[#F1F5F9]'}`}
                                >
                                  <span className="h-2 w-2 shrink-0 rotate-45 rounded-[2px] border border-sky-600 bg-sky-100" />
                                  <span className="min-w-0 flex-1 truncate">{a.name}</span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    ))}
                  </>
                )}

                {tab === 'hardware' && (
                  <>
                    <section>
                      <Heading>Safety interlocks</Heading>
                      <ul className="space-y-2">
                        {SAFETY_INTERLOCKS.map((text) => (
                          <li key={text} className="flex gap-2 text-xs leading-snug text-[#334155]">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                            {text}
                          </li>
                        ))}
                      </ul>
                    </section>
                    <section>
                      <Heading>Wash bay sensors</Heading>
                      <dl className="space-y-2.5">
                        {WASH_BAY_SENSORS.map((s) => (
                          <div key={s.name}>
                            <dt className="text-xs font-semibold">{s.name}</dt>
                            <dd className="text-[11.5px] leading-snug text-[#64748B]">{s.detail}</dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                    <section>
                      <Heading>How it is driven</Heading>
                      <p className="text-xs leading-relaxed text-[#475569]">
                        The ESP32 switches the pumps, brushes, fan and heater through the relay and MOSFET module. An H-bridge drives the sweep motor both ways. A 12V supply powers every load.
                      </p>
                    </section>
                  </>
                )}
              </div>
            </aside>
          )}
        </>
      )}
    </div>,
    document.body
  );
};
