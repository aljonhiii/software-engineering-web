/**
 * Visual-only treatment timeline for the Shoe Care Station wash bay (Design A).
 *
 * Every value is a pure function of elapsed time and the selected options, so the cycle can be
 * paused, restarted or moved into Full View without drifting. Nothing here reads or writes the
 * connected kiosk's telemetry.
 *
 * Interlocks built into the timeline:
 *  - clamps closed and caps seated before any wash water
 *  - soap is dosed during Wash only; Rinse is plain water
 *  - the spray stops completely (gap) before the interior drying fan starts
 *  - drying-only never runs a pump (so it never washes either)
 *  - the door stays locked for the whole treatment
 */

export type CareMode = 'sanitize' | 'deodorize' | 'dry';

export interface SimOptions {
  mode: CareMode;
  /** Wash and brush the outside first */
  wash: boolean;
  /** Run interior drying after the mist */
  dryAfter: boolean;
  /** Heat the drying air */
  heat: boolean;
  /** Full 10-step customer sequence, from payment to retrieval */
  demo: boolean;
}

export const DEFAULT_SIM_OPTIONS: SimOptions = {
  mode: 'sanitize',
  wash: true,
  dryAfter: true,
  heat: true,
  demo: false,
};

export const CARE_MODES: { id: CareMode; label: string; short: string; description: string }[] = [
  { id: 'sanitize', label: 'Sanitizing', short: 'Disinfectant mist', description: 'Fine disinfectant mist from its own tank and pump.' },
  { id: 'deodorize', label: 'Deodorizing', short: 'Deodorizer mist', description: 'Deodorizer mist from a separate tank, pump and nozzle.' },
  { id: 'dry', label: 'Drying Only', short: 'Air only', description: 'Fan and optional heater only. No pump runs.' },
];

export type PhaseId =
  | 'select'
  | 'pay'
  | 'unlock'
  | 'place'
  | 'lock'
  | 'boot'
  | 'secure'
  | 'wash'
  | 'rinse'
  | 'outerDry'
  | 'reach'
  | 'liquid'
  | 'gap'
  | 'interiorDry'
  | 'release'
  | 'retrieve'
  | 'complete';

export type PipelineStepId = 'wash' | 'rinse' | 'outerDry' | 'liquid' | 'gap' | 'interiorDry' | 'complete';

export const PIPELINE_STEPS: { id: PipelineStepId; label: string }[] = [
  { id: 'wash', label: 'Wash + Brush' },
  { id: 'rinse', label: 'Rinse' },
  { id: 'outerDry', label: 'Outer Dry' },
  { id: 'liquid', label: 'Liquid Treatment' },
  { id: 'gap', label: 'Spray Stops' },
  { id: 'interiorDry', label: 'Interior Drying' },
  { id: 'complete', label: 'Complete' },
];

export const DEMO_STEPS = [
  'Select a service on the touchscreen',
  'Pay with coins or a QR code',
  'The acrylic door unlocks',
  'Place both shoes on the grate, toe forward',
  'The door locks and the end clamps close',
  'The ESP32 confirms every sensor is ready',
  'The carriage clears and the head arms seat',
  'Wash, rinse, mist and drying run for set times',
  'Everything stops automatically',
  'The door unlocks and you take your shoes',
];

/** Mechanical targets a phase ends in. Each one eases from the previous phase's value. */
interface Pose {
  /** 0 closed, 1 open */
  door: number;
  /** 0 outside the machine, 1 on the grate */
  shoes: number;
  /** 0 open, 1 gripping the sole edge */
  clamp: number;
  /** Carriage park position: -1 heel end, 0 middle, 1 toe end */
  park: number;
  /** 0 raised, 1 cap and hood seated */
  head: number;
  /** 0 cap sealed, 1 lowered further with the nozzles inside the shoe */
  reach: number;
}

type PoseTiming = Partial<Record<keyof Pose, [delay: number, duration: number]>>;

interface Phase {
  id: PhaseId;
  duration: number;
  pose: Pose;
  timing?: PoseTiming;
  demoStep?: number;
}

export interface SimTimeline {
  phases: (Phase & { start: number })[];
  startPose: Pose;
  totalS: number;
  steps: PipelineStepId[];
}

const IDLE_POSE: Pose = { door: 0, shoes: 1, clamp: 0, park: 0, head: 0, reach: 0 };
const EMPTY_POSE: Pose = { door: 0, shoes: 0, clamp: 0, park: -1, head: 0, reach: 0 };
const SEALED_POSE: Pose = { door: 0, shoes: 1, clamp: 1, park: 1, head: 1, reach: 0 };
/** The carriage waits at the heel end here, which leaves the shoes in clear view. */
const REACH_POSE: Pose = { ...SEALED_POSE, reach: 1, park: -1 };

/** Drying-only never touches a pump, so it cannot wash first. */
export function washesFirst(o: SimOptions): boolean {
  return o.wash && o.mode !== 'dry';
}

export function driesInside(o: SimOptions): boolean {
  return o.mode === 'dry' || o.dryAfter;
}

/** Options that change the sequence itself (heat only changes how the air looks). */
export function timelineKey(o: SimOptions): string {
  return [o.mode, washesFirst(o), driesInside(o), o.demo].join('|');
}

const timelineCache = new Map<string, SimTimeline>();

export function getTimeline(o: SimOptions): SimTimeline {
  const key = timelineKey(o);
  const cached = timelineCache.get(key);
  if (cached) return cached;

  const list: Phase[] = [];
  const steps: PipelineStepId[] = [];

  if (o.demo) {
    list.push(
      { id: 'select', duration: 2.2, pose: EMPTY_POSE, demoStep: 1 },
      { id: 'pay', duration: 2.6, pose: EMPTY_POSE, demoStep: 2 },
      { id: 'unlock', duration: 1.8, pose: { ...EMPTY_POSE, door: 1 }, timing: { door: [0.35, 1.2] }, demoStep: 3 },
      { id: 'place', duration: 3, pose: { ...EMPTY_POSE, door: 1, shoes: 1 }, timing: { shoes: [0.1, 2.6] }, demoStep: 4 },
      {
        id: 'lock',
        duration: 2.4,
        pose: { ...EMPTY_POSE, shoes: 1, clamp: 1 },
        timing: { door: [0, 1.1], clamp: [1.2, 0.9] },
        demoStep: 5,
      },
      { id: 'boot', duration: 1.5, pose: { ...EMPTY_POSE, shoes: 1, clamp: 1 }, demoStep: 6 }
    );
  }

  // Clamps close, the carriage clears to the toe end, and only then do the head arms come down
  list.push({
    id: 'secure',
    duration: 3,
    pose: SEALED_POSE,
    timing: { clamp: [0, 0.8], park: [0.4, 1.1], head: [1.6, 1.2] },
    demoStep: o.demo ? 7 : undefined,
  });

  const treat = (phase: Omit<Phase, 'demoStep'>) => list.push({ ...phase, demoStep: o.demo ? 8 : undefined });

  if (washesFirst(o)) {
    treat({ id: 'wash', duration: 8, pose: SEALED_POSE });
    treat({ id: 'rinse', duration: 5.5, pose: SEALED_POSE });
    treat({ id: 'outerDry', duration: 4, pose: SEALED_POSE });
    steps.push('wash', 'rinse', 'outerDry');
  }
  treat({ id: 'reach', duration: 1.7, pose: REACH_POSE, timing: { reach: [0.05, 0.95], park: [0.1, 1.5] } });
  if (o.mode !== 'dry') {
    treat({ id: 'liquid', duration: 6, pose: REACH_POSE });
    treat({ id: 'gap', duration: 1.8, pose: REACH_POSE });
    steps.push('liquid', 'gap');
  }
  if (driesInside(o)) {
    treat({ id: 'interiorDry', duration: 6, pose: REACH_POSE });
    steps.push('interiorDry');
  }

  // The carriage moves clear of the head arms before they lift
  list.push({
    id: 'release',
    duration: 3.6,
    pose: { ...IDLE_POSE, park: 1 },
    timing: { reach: [0, 0.6], park: [0, 1.3], head: [1.4, 1.1], clamp: [2.6, 0.8] },
    demoStep: o.demo ? 9 : undefined,
  });
  if (o.demo) {
    list.push({
      id: 'retrieve',
      duration: 4,
      pose: { ...EMPTY_POSE, door: 1 },
      timing: { park: [0, 1.1], door: [0, 1.1], shoes: [1.2, 2.6] },
      demoStep: 10,
    });
  }
  list.push({
    id: 'complete',
    duration: 1.4,
    pose: o.demo ? EMPTY_POSE : IDLE_POSE,
    timing: { door: [0, 1.2] },
    demoStep: o.demo ? 10 : undefined,
  });
  steps.push('complete');

  let start = 0;
  const phases = list.map((p) => {
    const row = { ...p, start };
    start += p.duration;
    return row;
  });
  const timeline: SimTimeline = { phases, startPose: o.demo ? EMPTY_POSE : IDLE_POSE, totalS: start, steps };
  timelineCache.set(key, timeline);
  return timeline;
}

export interface SimActuators {
  clamps: boolean;
  sweep: boolean;
  brushes: boolean;
  washPump: boolean;
  dosingPump: boolean;
  pumpS: boolean;
  pumpD: boolean;
  fan: boolean;
  heater: boolean;
}

export interface CleaningSimFrame {
  active: boolean;
  paused: boolean;
  elapsedS: number;
  totalS: number;
  progressPct: number;
  finished: boolean;
  phase: PhaseId | 'idle';
  /** Seconds left in the current phase */
  remainingS: number;
  /** Pipeline chip to highlight (null before and after the treatment itself) */
  step: PipelineStepId | null;
  /** 1-10 while the customer demo runs */
  demoStep: number | null;
  title: string;
  subtitle: string;

  // Mechanics
  doorOpen: number;
  locked: boolean;
  shoes: number;
  clamp: number;
  /** -1 heel end .. 1 toe end */
  carriage: number;
  brushSpin: number;
  head: number;
  reach: number;

  // Fluids and air, all 0..1
  washSpray: number;
  soap: number;
  foam: number;
  drain: number;
  outerAir: number;
  mistS: number;
  mistD: number;
  interiorAir: number;
  fan: number;
  heater: number;

  /** Control wiring that should pulse */
  signal: number;
  actuators: SimActuators;
}

const NO_ACTUATORS: SimActuators = {
  clamps: false,
  sweep: false,
  brushes: false,
  washPump: false,
  dosingPump: false,
  pumpS: false,
  pumpD: false,
  fan: false,
  heater: false,
};

export const IDLE_SIM_FRAME: CleaningSimFrame = {
  active: false,
  paused: false,
  elapsedS: 0,
  totalS: 0,
  progressPct: 0,
  finished: false,
  phase: 'idle',
  remainingS: 0,
  step: null,
  demoStep: null,
  title: 'Ready to simulate',
  subtitle: 'Visual demonstration of the wash bay',
  doorOpen: 0,
  locked: true,
  shoes: 1,
  clamp: 0,
  carriage: 0,
  brushSpin: 0,
  head: 0,
  reach: 0,
  washSpray: 0,
  soap: 0,
  foam: 0,
  drain: 0,
  outerAir: 0,
  mistS: 0,
  mistD: 0,
  interiorAir: 0,
  fan: 0,
  heater: 0,
  signal: 0,
  actuators: NO_ACTUATORS,
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** 0 -> 1 -> 0 over a phase: ramps up after `from`, and is fully off `tail` seconds before the end. */
const envelope = (t: number, duration: number, from: number, ramp: number, tail: number) =>
  smoothstep(from, from + ramp, t) * (1 - smoothstep(duration - tail - ramp, duration - tail, t));

const COPY: Record<PhaseId, { title: string; subtitle: string }> = {
  select: { title: 'Select Service', subtitle: 'The customer picks a treatment on the touchscreen' },
  pay: { title: 'Pay by Coin or QR', subtitle: 'The coin acceptor or QR scanner reports payment to the ESP32' },
  unlock: { title: 'Door Unlocked', subtitle: 'The electronic lock releases and the acrylic door opens' },
  place: { title: 'Place Shoes', subtitle: 'Both shoes go on the fixed grate, sole down and toe forward' },
  lock: { title: 'Door Locked', subtitle: 'The door locks, then the padded end clamps close on the soles' },
  boot: { title: 'ESP32 Ready', subtitle: 'Door, clamp, limit switch and waste float inputs all check out' },
  secure: { title: 'Securing the Shoes', subtitle: 'Clamps grip, the carriage clears, then the caps and hoods seat' },
  wash: { title: 'Wash + Brush', subtitle: 'Soapy water and three sweeping brushes clean the sides while the roller scrubs the soles' },
  rinse: { title: 'Rinse', subtitle: 'Soap dosing is off. Plain water flushes foam down to the waste tank' },
  outerDry: { title: 'Outer Dry', subtitle: 'Side air bars dry the outside while the caps stay sealed' },
  reach: { title: 'Opening the Caps', subtitle: 'The heads lower a little further and the nozzles reach inside the shoes' },
  liquid: { title: 'Liquid Treatment', subtitle: 'Fine mist reaches the toe box and heel. Only the selected pump runs' },
  gap: { title: 'Spray Stopped', subtitle: 'Every pump is off before any drying air can start' },
  interiorDry: { title: 'Interior Drying', subtitle: 'Air circulates inside both shoes. No pump is running' },
  release: { title: 'Auto-Stop', subtitle: 'The heads lift, the carriage parks and the clamps open' },
  retrieve: { title: 'Take Your Shoes', subtitle: 'The door unlocks and the pair is ready' },
  complete: { title: 'Complete', subtitle: 'The cycle finished and everything is switched off' },
};

const STEP_FOR_PHASE: Partial<Record<PhaseId, PipelineStepId>> = {
  wash: 'wash',
  rinse: 'rinse',
  outerDry: 'outerDry',
  liquid: 'liquid',
  gap: 'gap',
  interiorDry: 'interiorDry',
  release: 'complete',
  retrieve: 'complete',
  complete: 'complete',
};

const UNLOCKED_PHASES: PhaseId[] = ['unlock', 'place', 'retrieve', 'complete'];

export function evaluateCleaningSimFrame(
  elapsedS: number,
  options: SimOptions,
  active: boolean,
  paused: boolean
): CleaningSimFrame {
  if (!active) return IDLE_SIM_FRAME;

  const timeline = getTimeline(options);
  const t = Math.max(0, Math.min(timeline.totalS, elapsedS));
  let index = timeline.phases.findIndex((p) => t < p.start + p.duration);
  if (index < 0) index = timeline.phases.length - 1;
  const phase = timeline.phases[index];
  const local = Math.min(t - phase.start, phase.duration);
  const u = local / phase.duration;
  const from = index > 0 ? timeline.phases[index - 1].pose : timeline.startPose;

  const pose = (key: keyof Pose) => {
    const [delay, duration] = phase.timing?.[key] ?? [0, Math.min(1, phase.duration)];
    return from[key] + (phase.pose[key] - from[key]) * smoothstep(delay, delay + duration, local);
  };

  const is = (id: PhaseId) => phase.id === id;
  const washing = is('wash') || is('rinse');

  // The carriage starts and ends each sweep parked at the toe end, so it never jumps
  const sweeps = is('wash') ? 2 : 1;
  const carriage = washing ? Math.cos(u * Math.PI * 2 * sweeps) : pose('park');
  const brushSpin = washing ? envelope(local, phase.duration, 0, 0.6, 0.1) * (is('wash') ? 1 : 0.7) : 0;

  const washSpray = is('wash')
    ? smoothstep(0.1, 0.8, local)
    : is('rinse')
    ? 1 - smoothstep(phase.duration - 1.1, phase.duration - 0.3, local)
    : 0;
  const soap = is('wash') ? smoothstep(0.1, 0.8, local) * (1 - smoothstep(phase.duration - 0.8, phase.duration - 0.1, local)) : 0;
  const foam = is('wash') ? smoothstep(0.08, 0.75, u) : is('rinse') ? 1 - smoothstep(0.05, 0.78, u) : 0;
  const drain = is('wash') ? smoothstep(0.6, 1.8, local) : is('rinse') ? 1 : is('outerDry') ? 1 - smoothstep(0, 1.6, local) : 0;
  const outerAir = is('outerDry') ? envelope(local, phase.duration, 0.1, 0.5, 0.1) : 0;
  const mist = is('liquid') ? envelope(local, phase.duration, 0.1, 0.5, 0.15) : 0;
  const interiorAir = is('interiorDry') ? envelope(local, phase.duration, 0.2, 0.6, 0.1) : 0;
  const fan = Math.max(outerAir, interiorAir);
  const heater = options.heat ? fan : 0;

  const pipelineStep =
    STEP_FOR_PHASE[phase.id] ??
    (is('secure') || is('reach')
      ? timeline.phases.slice(index).map((p) => STEP_FOR_PHASE[p.id]).find(Boolean) ?? null
      : null);

  const copy = COPY[phase.id];
  const title =
    is('liquid') ? (options.mode === 'deodorize' ? 'Deodorizing Mist' : 'Sanitizing Mist')
    : is('interiorDry') && !options.heat ? 'Interior Drying (No Heat)'
    : copy.title;

  return {
    active: true,
    paused,
    elapsedS: t,
    totalS: timeline.totalS,
    progressPct: Math.round((t / timeline.totalS) * 100),
    finished: t >= timeline.totalS,
    phase: phase.id,
    remainingS: Math.max(0, phase.duration - local),
    step: pipelineStep,
    demoStep: phase.demoStep ?? null,
    title,
    subtitle: copy.subtitle,
    doorOpen: pose('door'),
    locked: !UNLOCKED_PHASES.includes(phase.id),
    shoes: pose('shoes'),
    clamp: pose('clamp'),
    carriage,
    brushSpin,
    head: pose('head'),
    reach: pose('reach'),
    washSpray,
    soap,
    foam,
    drain,
    outerAir,
    mistS: options.mode === 'sanitize' ? mist : 0,
    mistD: options.mode === 'deodorize' ? mist : 0,
    interiorAir,
    fan,
    heater,
    signal: ['select', 'pay'].includes(phase.id) ? 0.35 : is('complete') ? 0.2 : 1,
    actuators: {
      clamps: pose('clamp') > 0.02,
      sweep: washing,
      brushes: brushSpin > 0.02,
      washPump: washSpray > 0.02,
      dosingPump: soap > 0.02,
      pumpS: options.mode === 'sanitize' && mist > 0.02,
      pumpD: options.mode === 'deodorize' && mist > 0.02,
      fan: fan > 0.02,
      heater: heater > 0.02,
    },
  };
}
