import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { evaluateCleaningSimFrame, getTimeline, type CleaningSimFrame, type SimOptions } from './cleaningSimulation';
import type { CameraPreset, ShoeMode, StationSceneController, ViewMode } from './createStationScene';

export interface CanvasHandle {
  zoomBy: (factor: number) => void;
  /** Re-frame the current preset or part after free orbiting */
  reframe: () => void;
}

interface Props {
  view: ViewMode;
  shoeMode: ShoeMode;
  preset: CameraPreset;
  /** Part the camera flies to (null = the preset) */
  focusKey: string | null;
  /** Drag, scroll and pinch control the camera (Full View only) */
  interactive: boolean;
  autoRotate: boolean;
  /** Pixels covered by a panel, so the machine stays centred in what is left */
  insetRight: number;
  insetBottom: number;
  insetTop: number;
  options: SimOptions;
  simActive: boolean;
  simPaused: boolean;
  /** Increment to restart the cycle */
  simResetToken: number;
  reducedMotion: boolean;
  onSimFrame: (frame: CleaningSimFrame) => void;
  /** Called after each drawn frame with every part's position, 0..1 */
  onProject: (key: string, x: number, y: number, inFront: boolean) => void;
  onReady: () => void;
}

/**
 * Owns the one WebGL context. Props are read through a ref, so switching kiosks, views or Full View
 * never rebuilds the scene or resets the running cycle.
 */
export const ShoeCareStationCanvas = forwardRef<CanvasHandle, Props>((props, handle) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<StationSceneController | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const elapsedRef = useRef(0);
  /** Frames still to draw even though nothing is animating */
  const dirtyRef = useRef(0);
  const [ready, setReady] = useState(false);

  const { view, shoeMode, preset, focusKey, interactive, autoRotate, insetRight, insetBottom, insetTop } = props;
  const { simActive, simPaused, simResetToken, options, reducedMotion } = props;

  useImperativeHandle(handle, () => ({
    zoomBy: (factor) => controllerRef.current?.zoomBy(factor),
    reframe: () => {
      const p = propsRef.current;
      controllerRef.current?.setShot(p.preset, p.focusKey, p.reducedMotion);
    },
  }));

  // Build the scene once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let controller: StationSceneController | null = null;

    import('./createStationScene')
      .then(({ createStationScene }) =>
        createStationScene(canvas, propsRef.current.view, () => {
          dirtyRef.current = 3;
        })
      )
      .then((instance) => {
        if (disposed) {
          instance.dispose();
          return;
        }
        controller = instance;
        controllerRef.current = instance;
        setReady(true);
        propsRef.current.onReady();
      })
      .catch((err) => {
        // The static renders underneath stay visible
        console.warn('3D station view unavailable, showing the static image instead:', err);
      });

    return () => {
      disposed = true;
      controllerRef.current = null;
      controller?.dispose();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const controller = controllerRef.current;
    if (!ready || !canvas || !controller) return;
    const sync = () => {
      if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
        controller.resize(canvas.clientWidth, canvas.clientHeight, insetRight, insetBottom, insetTop);
        controller.render(); // resizing clears the canvas, so redraw before the browser paints
        dirtyRef.current = 3;
      }
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [ready, insetRight, insetBottom, insetTop]);

  const firstShot = useRef(true);
  useEffect(() => {
    const controller = controllerRef.current;
    if (!ready || !controller) return;
    const instant = firstShot.current || reducedMotion;
    firstShot.current = false;
    controller.setLook(view, shoeMode, instant);
    controller.setShot(preset, focusKey, instant);
    dirtyRef.current = 4;
    // Shoe mode has its own effect: changing it must not move the camera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, view, preset, focusKey, interactive, reducedMotion]);

  useEffect(() => {
    if (!ready) return;
    controllerRef.current?.setLook(propsRef.current.view, shoeMode);
    dirtyRef.current = 4;
  }, [ready, shoeMode]);

  useEffect(() => {
    controllerRef.current?.setInteractive(interactive);
    controllerRef.current?.setAutoRotate(interactive && autoRotate && !reducedMotion);
  }, [ready, interactive, autoRotate, reducedMotion]);

  // Restarting or stopping returns the cycle to the beginning
  useEffect(() => {
    elapsedRef.current = 0;
    dirtyRef.current = 4;
    const p = propsRef.current;
    p.onSimFrame(evaluateCleaningSimFrame(0, p.options, p.simActive, p.simPaused));
  }, [simResetToken, simActive]);

  useEffect(() => {
    dirtyRef.current = 3;
  }, [options, simPaused]);

  // One loop for the cycle, the camera and the view transitions. It idles when nothing moves.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!ready || !canvas) return;
    let raf = 0;
    let last = performance.now();
    let lastEmit = 0;
    let onScreen = true;
    let moving = true;
    let reportedEnd = false;
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      dirtyRef.current = 3;
    });
    visibility.observe(canvas);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const controller = controllerRef.current;
      if (!controller) return;

      const p = propsRef.current;
      const total = getTimeline(p.options).totalS;
      const playing = p.simActive && !p.simPaused && elapsedRef.current < total;
      if (playing) elapsedRef.current = Math.min(total, elapsedRef.current + dt);
      const ambient = p.interactive && !p.reducedMotion && p.view !== 'exterior';
      if (!onScreen && !playing) return;
      if (!playing && !moving && !ambient && dirtyRef.current <= 0) return;

      const frame = evaluateCleaningSimFrame(elapsedRef.current, p.options, p.simActive, p.simPaused);
      if (onScreen) {
        dirtyRef.current--;
        moving = controller.step(frame, p.simActive && p.simPaused ? 0 : dt, {
          mode: p.options.mode,
          heat: p.options.heat,
          ambient,
          instant: p.reducedMotion,
          cameraDt: dt,
        });
        controller.render();
        controller.projectAnchors(p.onProject);
      }

      // React only needs a few updates a second; the 3D view runs at full speed
      if (!frame.finished) reportedEnd = false;
      if ((playing && now - lastEmit > 110) || (frame.finished && !reportedEnd)) {
        lastEmit = now;
        reportedEnd = frame.finished;
        p.onSimFrame(frame);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      visibility.disconnect();
    };
  }, [ready]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`absolute inset-0 h-full w-full select-none outline-none ${
        interactive ? 'cursor-grab touch-none active:cursor-grabbing' : 'pointer-events-none'
      }`}
      style={{ opacity: ready ? 1 : 0, transition: 'opacity 260ms ease' }}
    />
  );
});
ShoeCareStationCanvas.displayName = 'ShoeCareStationCanvas';
