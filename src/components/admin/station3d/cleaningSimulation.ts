/**
 * Realistic 4-Stage KixCleen Shoe Care Station Cleaning Simulation Model (Updated Architecture).
 * Pure deterministic animation state derived from elapsed cycle time (0..SIM_CYCLE_DURATION_S).
 * Drives the 3D WebGL internal hardware architecture:
 *  - Moving tray with open-slot drainage grate, toe/heel end clamps, hinged collar hoods & rear rack drive
 *  - Photorealistic flat toe-forward sneakers shuttling smoothly between the 3 preserved upright soft brushes
 *  - Low side-wall cleaning/rinse nozzle rows with animated tube flow & unobstructed drip-tray runoff
 *  - Rear-post lowering Sanitize, Deodorize & Warm-Air Head entering upward-facing shoe openings
 *  - Safety interlock: liquid pumps & mist stop completely before warm-air drying begins
 * Strictly isolated from live connected kiosk telemetry.
 */

export const SIM_CYCLE_DURATION_S = 24.0;

export type CleaningSimStageId =
  | 'idle'
  | 'clamp-wash-spray'
  | 'tray-shuttle-brush'
  | 'head-lower-mist'
  | 'warm-air-dry';

export interface SimMotorStates {
  clampsHood: boolean;
  trayDrive: boolean;
  washRinsePumps: boolean;
  headMistPumps: boolean;
  blowerDryer: boolean;
}

export interface CleaningSimFrame {
  active: boolean;
  paused: boolean;
  elapsedS: number;
  progressPct: number;
  stageId: CleaningSimStageId;
  stageIndex: number; // 0 = idle, 1..4 = active stages
  stageTitle: string;
  stageSubtitle: string;
  /** 0 = open standby, 1 = closed gripping shoe toe & heel */
  clampClose: number;
  /** 0 = flipped back clear behind heel, 1 = seated over upward shoe opening & laces */
  hoodEngage: number;
  /** Front-to-back sliding tray travel in scene units (-0.088 .. +0.088) */
  trayOffsetZ: number;
  /** 0 = raised parked position, 1 = lowered directly over upward-facing shoe openings */
  headLower: number;
  /** Contact sweep intensity (0..1) on the 3 preserved upright soft brushes while tray shuttles */
  brushContactPulse: number;
  /** 0..1 low side-wall wash spray intensity */
  washSprayIntensity: number;
  /** 'clean' = golden cleaning solution, 'rinse' = clear sky-cyan rinse water */
  washSprayKind: 'clean' | 'rinse';
  /** 0..1 runoff water dripping through grate into drip tray and drain line */
  drainFlowIntensity: number;
  /** 0..1 sanitizing + deodorizing mist intensity at lowering head */
  mistIntensity: number;
  /** 0..1 warm-air drying airflow intensity at lowering head */
  airDryIntensity: number;
  /** Centrifugal blower impeller angular velocity (rad/s) */
  blowerRpm: number;
  /** 0..1 PTC heating element glow intensity */
  heaterIntensity: number;
  motors: SimMotorStates;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export const IDLE_SIM_FRAME: CleaningSimFrame = {
  active: false,
  paused: false,
  elapsedS: 0,
  progressPct: 0,
  stageId: 'idle',
  stageIndex: 0,
  stageTitle: 'Standby · Ready to Simulate',
  stageSubtitle: 'Visual-only moving-tray, soft-brush & lowering-head demonstration',
  clampClose: 0.25,
  hoodEngage: 0,
  trayOffsetZ: 0,
  headLower: 0,
  brushContactPulse: 0,
  washSprayIntensity: 0,
  washSprayKind: 'clean',
  drainFlowIntensity: 0,
  mistIntensity: 0.14,
  airDryIntensity: 0,
  blowerRpm: 0,
  heaterIntensity: 0.28,
  motors: {
    clampsHood: false,
    trayDrive: false,
    washRinsePumps: false,
    headMistPumps: false,
    blowerDryer: false,
  },
};

/**
 * Evaluate deterministic kinematics across the 24s demonstration cycle:
 *  Stage 1 (0.0s - 4.5s):   Clamp Shoes, Seat Hinged Hoods & Low Side-Wall Cleaning Spray
 *  Stage 2 (4.5s - 12.5s):  Multi-Pass Rack Tray Shuttle Past 3 Upright Soft Brushes & Rinse
 *  Stage 3 (12.5s - 18.2s): Flip Hoods Back, Lower Head & Dual Sanitize/Deodorize Mist (+ Interlock Gap)
 *  Stage 4 (18.2s - 24.0s): Warm-Air Interior Drying, Lift Head & Release End Clamps
 */
export function evaluateCleaningSimFrame(
  elapsedS: number,
  active: boolean,
  paused: boolean
): CleaningSimFrame {
  if (!active) return IDLE_SIM_FRAME;

  const t = Math.max(0, Math.min(SIM_CYCLE_DURATION_S, elapsedS));
  const progressPct = Math.round((t / SIM_CYCLE_DURATION_S) * 100);

  // Stage 1: 0.0 .. 4.5s — Clamps grip toe & heel, hinged hoods cover openings, P-C cleaning spray starts
  if (t < 4.5) {
    const clampClose = smoothstep(0.15, 1.35, t);
    const hoodEngage = smoothstep(1.05, 2.3, t);
    const washSpray = smoothstep(2.15, 3.25, t);
    const drainFlow = smoothstep(2.6, 3.8, t) * 0.72;
    return {
      active: true,
      paused,
      elapsedS: t,
      progressPct,
      stageId: 'clamp-wash-spray',
      stageIndex: 1,
      stageTitle: 'Clamp, Hood & Cleaning Spray',
      stageSubtitle: 'End clamps grip shoes · hinged hoods shield openings · P-C side wash spray active',
      clampClose,
      hoodEngage,
      trayOffsetZ: 0,
      headLower: 0,
      brushContactPulse: 0,
      washSprayIntensity: washSpray,
      washSprayKind: 'clean',
      drainFlowIntensity: drainFlow,
      mistIntensity: 0,
      airDryIntensity: 0,
      blowerRpm: 0,
      heaterIntensity: 0.18,
      motors: {
        clampsHood: true,
        trayDrive: false,
        washRinsePumps: washSpray > 0.12,
        headMistPumps: false,
        blowerDryer: false,
      },
    };
  }

  // Stage 2: 4.5 .. 12.5s — Rack drive shuttles tray smoothly past the 3 upright soft brushes, then P-W rinses
  if (t < 12.5) {
    const local = t - 4.5;
    const dur = 8.0;
    const env = smoothstep(0.0, 0.75, local) * (1.0 - smoothstep(dur - 0.9, dur, local));
    const isRinse = local >= 4.6;
    // 3 smooth back-and-forth shuttle strokes across the 8s window
    const trayOffsetZ = Math.sin(local * ((Math.PI * 3.0) / dur) * 2.0) * 0.086 * env;
    const sprayBlend = isRinse
      ? smoothstep(4.6, 5.1, local) * (1.0 - smoothstep(dur - 0.85, dur, local))
      : smoothstep(0.0, 0.35, local) * (1.0 - smoothstep(4.25, 4.6, local));
    return {
      active: true,
      paused,
      elapsedS: t,
      progressPct,
      stageId: 'tray-shuttle-brush',
      stageIndex: 2,
      stageTitle: isRinse ? 'Rinse Spray & Grate Drainage' : 'Tray Shuttle & Soft-Brush Scrub',
      stageSubtitle: isRinse
        ? 'P-W rinse jets clear solution · runoff drains freely through grate into drip tray & waste tank'
        : 'Rack drive shuttles sneakers smoothly past the 3 preserved upright soft brushes',
      clampClose: 1,
      hoodEngage: 1,
      trayOffsetZ,
      headLower: 0,
      brushContactPulse: env,
      washSprayIntensity: (isRinse ? 0.96 : 0.86) * Math.max(sprayBlend, 0.25 * env),
      washSprayKind: isRinse ? 'rinse' : 'clean',
      drainFlowIntensity: 0.78 + 0.22 * env,
      mistIntensity: 0,
      airDryIntensity: 0,
      blowerRpm: 0,
      heaterIntensity: 0.2,
      motors: {
        clampsHood: true,
        trayDrive: env > 0.06,
        washRinsePumps: env > 0.08,
        headMistPumps: false,
        blowerDryer: false,
      },
    };
  }

  // Stage 3: 12.5 .. 18.2s — Hoods flip back, rear-post head lowers, P-S + P-D fine mist runs, then interlock vent pause
  if (t < 18.2) {
    const local = t - 12.5;
    const hoodEngage = 1.0 - smoothstep(0.0, 0.95, local);
    const headLower = smoothstep(0.75, 2.05, local);
    // Mist runs 2.0s .. 4.9s, then shuts off completely before Stage 4 drying (safety interlock!)
    const mistIntensity = smoothstep(1.95, 2.55, local) * (1.0 - smoothstep(4.5, 5.05, local));
    const residualDrain = (1.0 - smoothstep(0.0, 1.4, local)) * 0.45;
    return {
      active: true,
      paused,
      elapsedS: t,
      progressPct,
      stageId: 'head-lower-mist',
      stageIndex: 3,
      stageTitle: local >= 4.95 ? 'Mist Interlock · Vent Pause' : 'Lowering Head · Sanitize & Deodorize Mist',
      stageSubtitle:
        local >= 4.95
          ? 'All liquid pumps stopped (safety interlock) · preparing warm-air interior drying'
          : 'Hoods flipped back · rear-post head lowers into shoe openings for P-S & P-D fine mist',
      clampClose: 1,
      hoodEngage,
      trayOffsetZ: 0,
      headLower,
      brushContactPulse: 0,
      washSprayIntensity: 0,
      washSprayKind: 'rinse',
      drainFlowIntensity: residualDrain,
      mistIntensity,
      airDryIntensity: 0,
      blowerRpm: 0,
      heaterIntensity: 0.24 + smoothstep(4.5, 5.7, local) * 0.32,
      motors: {
        clampsHood: true,
        trayDrive: false,
        washRinsePumps: false,
        headMistPumps: mistIntensity > 0.06,
        blowerDryer: false,
      },
    };
  }

  // Stage 4: 18.2 .. 24.0s — Warm-air drying via lowered head (all pumps off!), then head lifts & clamps release
  const local = t - 18.2;
  const dryEnv = smoothstep(0.15, 0.95, local) * (1.0 - smoothstep(3.4, 4.2, local));
  const headLower = 1.0 - smoothstep(3.95, 5.0, local);
  const clampClose = 1.0 - smoothstep(4.65, 5.55, local);
  return {
    active: true,
    paused,
    elapsedS: t,
    progressPct,
    stageId: 'warm-air-dry',
    stageIndex: 4,
    stageTitle: local > 4.05 ? 'Head Lift & Clamp Release' : 'Warm-Air Interior Drying',
    stageSubtitle:
      local > 4.05
        ? 'All pumps off · lowering head parks upright and end clamps release shoes'
        : 'DC fan & PTC heater drive warm airflow up rear duct through lowered head into shoes',
    clampClose,
    hoodEngage: 0,
    trayOffsetZ: 0,
    headLower,
    brushContactPulse: 0,
    washSprayIntensity: 0,
    washSprayKind: 'rinse',
    drainFlowIntensity: 0,
    mistIntensity: 0,
    airDryIntensity: dryEnv,
    blowerRpm: 26.0 * dryEnv,
    heaterIntensity: 0.26 + 0.74 * dryEnv,
    motors: {
      clampsHood: clampClose > 0.18,
      trayDrive: false,
      washRinsePumps: false,
      headMistPumps: false,
      blowerDryer: dryEnv > 0.05,
    },
  };
}
