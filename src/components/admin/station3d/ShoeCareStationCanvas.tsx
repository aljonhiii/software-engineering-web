import React, { useEffect, useRef, useState } from 'react';
import type { StageView } from '../hardware';
import {
  IDLE_SIM_FRAME,
  SIM_CYCLE_DURATION_S,
  evaluateCleaningSimFrame,
  type CleaningSimFrame,
} from './cleaningSimulation';
import type { StationSceneController } from './createStationScene';

interface Props {
  view: StageView;
  simActive: boolean;
  simPaused: boolean;
  /** Incrementing token to reset elapsed simulation time to 0 */
  simResetToken: number;
  reducedMotion: boolean;
  onSimFrame?: (frame: CleaningSimFrame) => void;
  onReady?: () => void;
}

export const ShoeCareStationCanvas: React.FC<Props> = ({
  view,
  simActive,
  simPaused,
  simResetToken,
  reducedMotion,
  onSimFrame,
  onReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<StationSceneController | null>(null);
  const [webglReady, setWebglReady] = useState(false);

  // Refs to avoid restarting the WebGL context when props change
  const stateRef = useRef({
    view,
    simActive,
    simPaused,
    reducedMotion,
    elapsedS: 0,
    onSimFrame,
  });
  stateRef.current.view = view;
  stateRef.current.simActive = simActive;
  stateRef.current.simPaused = simPaused;
  stateRef.current.reducedMotion = reducedMotion;
  stateRef.current.onSimFrame = onSimFrame;

  // Reset elapsed cycle time when starting or clicking replay
  useEffect(() => {
    stateRef.current.elapsedS = 0;
    const ctrl = controllerRef.current;
    if (ctrl) {
      const f = evaluateCleaningSimFrame(0, stateRef.current.simActive, stateRef.current.simPaused);
      ctrl.applySimulation(f, 0.016);
      ctrl.renderOnce();
      stateRef.current.onSimFrame?.(f);
    }
  }, [simResetToken]);

  // Reset to clean idle pose when stopping simulation
  useEffect(() => {
    if (!simActive) {
      stateRef.current.elapsedS = 0;
      const ctrl = controllerRef.current;
      if (ctrl) {
        // Snap cleanly back to idle resting pose
        for (let i = 0; i < 18; i++) ctrl.applySimulation(IDLE_SIM_FRAME, 0.05);
        ctrl.renderOnce();
      }
      stateRef.current.onSimFrame?.(IDLE_SIM_FRAME);
    }
  }, [simActive]);

  // Sync Exterior / Internal Cutaway view immediately
  useEffect(() => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.setView(view);
    ctrl.renderOnce();
  }, [view]);

  // Initialize Three.js WebGL scene once on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let resizeObs: ResizeObserver | null = null;
    let ctrl: StationSceneController | null = null;

    import('./createStationScene')
      .then(({ createStationScene }) => createStationScene(canvas, stateRef.current.view))
      .then((instance) => {
        if (disposed) {
          instance.dispose();
          return;
        }
        ctrl = instance;
        controllerRef.current = instance;

        const syncSize = () => {
          const rect = canvas.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            instance.resize(Math.round(rect.width), Math.round(rect.height));
            instance.renderOnce();
          }
        };
        syncSize();

        if (typeof ResizeObserver !== 'undefined') {
          resizeObs = new ResizeObserver(syncSize);
          resizeObs.observe(canvas);
        }

        // Apply initial idle or active pose
        const f0 = evaluateCleaningSimFrame(
          stateRef.current.elapsedS,
          stateRef.current.simActive,
          stateRef.current.simPaused
        );
        instance.applySimulation(f0, 0.016);
        instance.renderOnce();
        setWebglReady(true);
        onReady?.();
      })
      .catch(() => {
        // Graceful fallback: static 1400x1640 PNGs underneath remain fully visible
      });

    return () => {
      disposed = true;
      resizeObs?.disconnect();
      controllerRef.current = null;
      ctrl?.dispose();
    };
  }, [onReady]);

  // 60 FPS Animation Loop — active only while cleaning simulation is playing
  useEffect(() => {
    if (!webglReady || !simActive || simPaused) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastHudEmit = 0;
    let holdAfterComplete = 0;

    const tick = (now: number) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;

      const rawDt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      const dt = stateRef.current.reducedMotion ? rawDt * 0.35 : rawDt;

      if (stateRef.current.elapsedS >= SIM_CYCLE_DURATION_S) {
        holdAfterComplete += dt;
        if (holdAfterComplete >= 1.4) {
          holdAfterComplete = 0;
          stateRef.current.elapsedS = 0;
        }
      } else {
        stateRef.current.elapsedS = Math.min(SIM_CYCLE_DURATION_S, stateRef.current.elapsedS + dt);
      }

      const frame = evaluateCleaningSimFrame(stateRef.current.elapsedS, true, false);
      ctrl.applySimulation(frame, dt);
      ctrl.renderOnce();

      // Emit HUD state at ~14 Hz so React DOM updates stay lightweight while WebGL runs at 60 FPS
      if (now - lastHudEmit >= 70 || frame.progressPct === 100) {
        lastHudEmit = now;
        stateRef.current.onSimFrame?.(frame);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [webglReady, simActive, simPaused]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
      style={{
        opacity: webglReady ? 1 : 0,
        transition: 'opacity 260ms ease',
      }}
    />
  );
};
