/**
 * Realistic 4-Stage KixCleen Shoe Care Station Cleaning Simulation Model.
 * Pure deterministic animation state derived from elapsed cycle time (0..SIM_CYCLE_DURATION_S).
 * Drives the 3D WebGL 5 equal-height fixed-axis vertical soft brushes:
 *  - M1 Left, M2 Center Medial, M3 Right (full-height sidewall/medial plush rollers)
 *  - M4 Front-Face (×2) (full-height front-row plush rollers cleaning the full shoe soles in place, no moving rotator)
 * Plus subtle inserted-shoe micro-flex, mist plumes, blower impeller, and PTC heater
 * while remaining strictly isolated from live connected kiosk telemetry.
 */

export const SIM_CYCLE_DURATION_S = 22.0;

export type CleaningSimStageId = 'idle' | 'mist-engage' | 'side-medial-scrub' | 'front-face-scrub' | 'warm-air-dry';

export interface SimMotorStates {
  m1Left: boolean;
  m2Center: boolean;
  m3Right: boolean;
  m4FrontFace: boolean;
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
  /** Target angular velocities (rad/s) for each fixed-axis rotating mechanism */
  sideBrushRpm: number;
  centerBrushRpm: number;
  frontFaceBrushRpm: number;
  blowerRpm: number;
  /** Subtle harmonic suspension micro-flex on inserted shoes from soft-bristle contact (rad) */
  shoeFlexRad: number;
  /** 0..1 fine-mist vapor plume intensity spraying into inward-facing shoe openings */
  mistIntensity: number;
  /** 0..1 PTC warm-air heater glow intensity */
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
  stageSubtitle: 'Visual-only 5-brush fixed-axis soft cleaning demonstration',
  sideBrushRpm: 0,
  centerBrushRpm: 0,
  frontFaceBrushRpm: 0,
  blowerRpm: 0,
  shoeFlexRad: 0,
  mistIntensity: 0.22,
  heaterIntensity: 0.35,
  motors: {
    m1Left: false,
    m2Center: false,
    m3Right: false,
    m4FrontFace: false,
    blowerDryer: false,
  },
};

/**
 * Evaluate physically eased fixed-axis rotary kinematics across the 22s demonstration cycle:
 *  Stage 1 (0.0s - 4.0s):   Pre-Mist & 5-Brush Spool-Up
 *  Stage 2 (4.0s - 11.8s):  Sidewall & Medial Soft Scrub
 *  Stage 3 (11.8s - 17.8s): Full-Height Front-Face Sole Scrub
 *  Stage 4 (17.8s - 22.0s): Warm-Air Dry & Coast-Down
 */
export function evaluateCleaningSimFrame(elapsedS: number, active: boolean, paused: boolean): CleaningSimFrame {
  if (!active) return IDLE_SIM_FRAME;

  const t = Math.max(0, Math.min(SIM_CYCLE_DURATION_S, elapsedS));
  const progressPct = Math.round((t / SIM_CYCLE_DURATION_S) * 100);

  // Stage 1: 0.0 .. 4.0s (Pre-Mist into inward-facing shoe openings & smooth fixed-axis spool-up)
  if (t < 4.0) {
    const u = smoothstep(0.0, 3.6, t);
    const spool = smoothstep(0.5, 3.8, t);
    return {
      active: true,
      paused,
      elapsedS: t,
      progressPct,
      stageId: 'mist-engage',
      stageIndex: 1,
      stageTitle: 'Pre-Mist & Brush Spool-Up',
      stageSubtitle: 'Mist entering inward shoe openings · 5 fixed-axis rollers ramping',
      sideBrushRpm: 6.4 * spool,
      centerBrushRpm: 7.0 * spool,
      frontFaceBrushRpm: 5.8 * spool,
      blowerRpm: 1.5,
      shoeFlexRad: Math.sin(t * 3.0) * 0.01 * spool,
      mistIntensity: 0.38 + 0.62 * u,
      heaterIntensity: 0.22,
      motors: {
        m1Left: spool > 0.15,
        m2Center: spool > 0.15,
        m3Right: spool > 0.15,
        m4FrontFace: spool > 0.25,
        blowerDryer: false,
      },
    };
  }

  // Stage 2: 4.0 .. 11.8s (Sidewall & Center Medial Soft Scrub + Front-Face Pre-Sweep)
  if (t < 11.8) {
    const local = t - 4.0;
    return {
      active: true,
      paused,
      elapsedS: t,
      progressPct,
      stageId: 'side-medial-scrub',
      stageIndex: 2,
      stageTitle: 'Sidewall & Medial Soft Scrub',
      stageSubtitle: '5 full-height plush rollers spinning in place across shoes',
      sideBrushRpm: 10.6,
      centerBrushRpm: 11.2,
      frontFaceBrushRpm: 8.4,
      blowerRpm: 2.0,
      shoeFlexRad: Math.sin(local * 4.0) * 0.018,
      mistIntensity: 0.65 + 0.25 * Math.sin(local * 1.9),
      heaterIntensity: 0.25,
      motors: {
        m1Left: true,
        m2Center: true,
        m3Right: true,
        m4FrontFace: true,
        blowerDryer: false,
      },
    };
  }

  // Stage 3: 11.8 .. 17.8s (Full-Height Front-Face & Sole Soft Scrub — No Moving Rotator Needed!)
  if (t < 17.8) {
    const local = t - 11.8;
    const dur = 6.0;
    const fadeOut = 1.0 - smoothstep(5.1, dur, local);
    return {
      active: true,
      paused,
      elapsedS: t,
      progressPct,
      stageId: 'front-face-scrub',
      stageIndex: 3,
      stageTitle: 'Front-Upper & Lace Polish',
      stageSubtitle: 'Twin full-height rollers scrubbing inward-facing shoe fronts & laces',
      sideBrushRpm: 7.4 * (0.35 + 0.65 * fadeOut),
      centerBrushRpm: 7.8 * (0.35 + 0.65 * fadeOut),
      frontFaceBrushRpm: 12.6 * (0.35 + 0.65 * fadeOut),
      blowerRpm: 3.5,
      shoeFlexRad: Math.sin(local * 4.6) * 0.014 * fadeOut,
      mistIntensity: 0.28 * fadeOut,
      heaterIntensity: 0.35 + 0.3 * (1 - fadeOut),
      motors: {
        m1Left: fadeOut > 0.15,
        m2Center: fadeOut > 0.15,
        m3Right: fadeOut > 0.15,
        m4FrontFace: true,
        blowerDryer: false,
      },
    };
  }

  // Stage 4: 17.8 .. 22.0s (Warm-Air Interior Dry & Smooth Coast-Down)
  const local = t - 17.8;
  const coastDown = 1.0 - smoothstep(0.0, 1.8, local);
  const dryRamp = smoothstep(0.2, 1.3, local) * (1.0 - smoothstep(3.4, 4.2, local) * 0.35);
  return {
    active: true,
    paused,
    elapsedS: t,
    progressPct,
    stageId: 'warm-air-dry',
    stageIndex: 4,
    stageTitle: 'Warm-Air Dry & Coast-Down',
    stageSubtitle: 'Warm air flowing into inward openings · brushes coasting down',
    sideBrushRpm: 3.0 * coastDown,
    centerBrushRpm: 3.2 * coastDown,
    frontFaceBrushRpm: 2.8 * coastDown,
    blowerRpm: 18.0 * dryRamp,
    shoeFlexRad: 0,
    mistIntensity: 0,
    heaterIntensity: 0.35 + 0.65 * dryRamp,
    motors: {
      m1Left: false,
      m2Center: false,
      m3Right: false,
      m4FrontFace: false,
      blowerDryer: true,
    },
  };
}
