import React from 'react';
import { Check, Cog, Droplets, Pause, Play, RotateCcw, Sparkles, Square, Wind } from 'lucide-react';
import {
  CARE_MODES,
  DEMO_STEPS,
  PIPELINE_STEPS,
  driesInside,
  getTimeline,
  washesFirst,
  type CleaningSimFrame,
  type SimActuators,
  type SimOptions,
} from './cleaningSimulation';

export interface SimulationState {
  options: SimOptions;
  active: boolean;
  paused: boolean;
  frame: CleaningSimFrame;
  onOptions: (change: Partial<SimOptions>) => void;
  onPlayPause: () => void;
  onRestart: () => void;
  onStop: () => void;
}

const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500';

/** Play / Pause / Restart / Stop, shared by the dashboard card and the Full View bar. */
export const PlaybackButtons: React.FC<{ sim: SimulationState; compact?: boolean }> = ({ sim, compact }) => {
  const running = sim.active && !sim.paused && !sim.frame.finished;
  const label = !sim.active ? (compact ? 'Play' : 'Simulate Cleaning') : sim.frame.finished ? 'Play Again' : sim.paused ? 'Resume' : 'Pause';
  const iconButton = `inline-flex h-8 w-8 items-center justify-center rounded-full transition ${focusRing}`;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={sim.onPlayPause}
        className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#10394F] px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0B2A3B] ${focusRing}`}
      >
        {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
        {label}
      </button>
      {sim.active && (
        <>
          <button type="button" onClick={sim.onRestart} aria-label="Restart cycle" title="Restart" className={`${iconButton} bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]`}>
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={sim.onStop} aria-label="Stop simulation" title="Stop" className={`${iconButton} bg-rose-50 text-rose-600 hover:bg-rose-100`}>
            <Square className="h-3 w-3 fill-current" />
          </button>
        </>
      )}
    </div>
  );
};

const Toggle: React.FC<{ label: string; checked: boolean; disabled?: boolean; hint?: string; onChange: (v: boolean) => void }> = ({
  label,
  checked,
  disabled,
  hint,
  onChange,
}) => (
  <label
    title={hint}
    className={`flex min-h-8 items-center gap-2 text-[11.5px] font-medium ${disabled ? 'cursor-not-allowed text-[#94A3B8]' : 'cursor-pointer text-[#334155]'}`}
  >
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 shrink-0 rounded accent-[#10394F]"
    />
    {label}
  </label>
);

export const SimulationOptions: React.FC<{ sim: SimulationState; stacked?: boolean }> = ({ sim, stacked }) => {
  const { options, onOptions } = sim;
  const dryOnly = options.mode === 'dry';
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-3 gap-1 rounded-full bg-[#F1F5F9] p-1" role="group" aria-label="Treatment">
        {CARE_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            title={m.description}
            aria-pressed={options.mode === m.id}
            onClick={() => onOptions({ mode: m.id })}
            className={`rounded-full px-2 py-1.5 text-[11px] font-semibold leading-tight transition ${focusRing} ${
              options.mode === m.id ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className={stacked ? 'grid gap-x-4' : 'flex flex-wrap gap-x-4'}>
        <Toggle
          label="Wash & brush outside first"
          checked={washesFirst(options)}
          disabled={dryOnly}
          hint={dryOnly ? 'Drying Only never runs a pump' : undefined}
          onChange={(wash) => onOptions({ wash })}
        />
        <Toggle
          label="Interior drying after mist"
          checked={driesInside(options)}
          disabled={dryOnly}
          hint={dryOnly ? 'Always on in Drying Only' : undefined}
          onChange={(dryAfter) => onOptions({ dryAfter })}
        />
        <Toggle label="Heat drying air" checked={options.heat} onChange={(heat) => onOptions({ heat })} />
        <Toggle label="Full 10-step customer demo" checked={options.demo} onChange={(demo) => onOptions({ demo })} />
      </div>
    </div>
  );
};

/** The seven stages. Skipped stages are struck through, so the sequence always reads the same. */
export const PipelineChips: React.FC<{ sim: SimulationState }> = ({ sim }) => {
  const { steps } = getTimeline(sim.options);
  const current = sim.active ? PIPELINE_STEPS.findIndex((s) => s.id === sim.frame.step) : -1;
  return (
    <ol className="flex flex-wrap gap-1" aria-label="Cleaning stages">
      {PIPELINE_STEPS.map((s, i) => {
        const included = steps.includes(s.id);
        const isCurrent = included && i === current && !sim.frame.finished;
        const done = included && sim.active && (i < current || sim.frame.finished);
        return (
          <li
            key={s.id}
            aria-current={isCurrent ? 'step' : undefined}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-semibold transition ${
              isCurrent
                ? 'bg-[#10394F] text-white'
                : done
                ? 'bg-emerald-50 text-emerald-700'
                : included
                ? 'bg-slate-100 text-[#475569]'
                : 'text-[#A3B0C0] line-through'
            }`}
          >
            {done && <Check className="h-3 w-3" aria-hidden />}
            {s.label}
          </li>
        );
      })}
    </ol>
  );
};

const ACTUATORS: { key: keyof SimActuators; label: string; icon: 'motor' | 'water' | 'air' }[] = [
  { key: 'clamps', label: 'Clamps', icon: 'motor' },
  { key: 'sweep', label: 'Sweep', icon: 'motor' },
  { key: 'brushes', label: 'Brushes', icon: 'motor' },
  { key: 'washPump', label: 'Wash Pump', icon: 'water' },
  { key: 'dosingPump', label: 'Soap', icon: 'water' },
  { key: 'pumpS', label: 'Pump S', icon: 'water' },
  { key: 'pumpD', label: 'Pump D', icon: 'water' },
  { key: 'fan', label: 'Fan', icon: 'air' },
  { key: 'heater', label: 'Heater', icon: 'air' },
];
const ICONS = { motor: Cog, water: Droplets, air: Wind };
const ON_STYLE = {
  motor: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-500/30',
  water: 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-500/30',
  air: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-500/30',
};

export const ActuatorStatus: React.FC<{ sim: SimulationState }> = ({ sim }) => (
  <ul className="flex flex-wrap gap-1" aria-label="Simulated outputs">
    {ACTUATORS.map(({ key, label, icon }) => {
      const on = sim.frame.actuators[key];
      const Icon = ICONS[icon];
      return (
        <li key={key} className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-semibold ${on ? ON_STYLE[icon] : 'bg-slate-100/70 text-[#94A3B8]'}`}>
          <Icon className={`h-3 w-3 ${on && icon === 'motor' && !sim.paused ? 'motion-safe:animate-[spin_1.6s_linear_infinite]' : ''}`} aria-hidden />
          {label}
          <span className="sr-only">{on ? 'on' : 'off'}</span>
        </li>
      );
    })}
  </ul>
);

export const SimulationProgress: React.FC<{ sim: SimulationState }> = ({ sim }) => (
  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80" role="progressbar" aria-valuenow={sim.frame.progressPct} aria-valuemin={0} aria-valuemax={100} aria-label="Cycle progress">
    <div className="h-full rounded-full bg-[#0EA5E9] transition-[width] duration-150 ease-linear" style={{ width: `${sim.active ? sim.frame.progressPct : 0}%` }} />
  </div>
);

export const DemoSteps: React.FC<{ sim: SimulationState }> = ({ sim }) => (
  <ol className="space-y-0.5" aria-label="Customer steps">
    {DEMO_STEPS.map((text, i) => {
      const current = sim.active && sim.frame.demoStep === i + 1;
      const done = sim.active && ((sim.frame.demoStep ?? 0) > i + 1 || sim.frame.finished);
      return (
        <li
          key={text}
          aria-current={current ? 'step' : undefined}
          className={`flex gap-2 rounded-lg px-2 py-1.5 text-[11.5px] leading-snug ${current ? 'bg-sky-50 font-semibold text-[#0F172A]' : done ? 'text-emerald-700' : 'text-[#64748B]'}`}
        >
          <span className="w-4 shrink-0 text-right font-mono tabular-nums">{i + 1}</span>
          {text}
        </li>
      );
    })}
  </ol>
);

/** Card under the dashboard viewer. */
export const SimulationCard: React.FC<{ sim: SimulationState }> = ({ sim }) => (
  <section
    className="w-full space-y-2.5 rounded-[20px] border border-white/90 bg-white/90 px-4 py-3 shadow-[0_8px_24px_-14px_rgba(15,23,42,0.18)]"
    aria-label="Cleaning simulation"
  >
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 flex-1 basis-48">
        <p className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-sky-700">
          <Sparkles className="h-3 w-3" aria-hidden />
          Simulation only · not connected hardware
        </p>
        <p className="truncate text-[13px] font-semibold text-[#111827]" aria-live="polite">
          {sim.active ? sim.frame.title : 'Wash bay cleaning cycle'}
        </p>
      </div>
      <PlaybackButtons sim={sim} />
    </div>
    {sim.active && (
      <>
        <SimulationProgress sim={sim} />
        <p className="text-[11px] leading-snug text-[#475569]">{sim.frame.demoStep ? `Step ${sim.frame.demoStep} of 10 · ${DEMO_STEPS[sim.frame.demoStep - 1]}` : sim.frame.subtitle}</p>
      </>
    )}
    <PipelineChips sim={sim} />
    <SimulationOptions sim={sim} />
    {sim.active && <ActuatorStatus sim={sim} />}
  </section>
);
