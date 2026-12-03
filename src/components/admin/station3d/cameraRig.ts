/**
 * Small orbit camera: shots are framed by size (not distance), so the same shot fits the portrait
 * dashboard card and a wide Full View screen without stretching or cropping.
 */
import * as THREE from './vendor/three.module.min.js';

export interface Shot {
  target: [number, number, number];
  /** Direction from the target toward the camera */
  dir: [number, number, number];
  /** Scene height and width that must stay in frame */
  height: number;
  width: number;
}

const FOV = 26;
const HALF_TAN = Math.tan((FOV * Math.PI) / 360);
const MIN_PHI = 0.08;
const MAX_PHI = Math.PI * 0.53;

interface Pose {
  target: any;
  theta: number;
  phi: number;
  radius: number;
}

export function createCameraRig(canvas: HTMLCanvasElement, onChange: () => void) {
  const camera = new THREE.PerspectiveCamera(FOV, 1400 / 1640, 0.05, 50);
  const current: Pose = { target: new THREE.Vector3(), theta: 0, phi: 1.4, radius: 5 };
  const goal: Pose = { target: new THREE.Vector3(), theta: 0, phi: 1.4, radius: 5 };
  let shot: Shot = { target: [0, 1, 0], dir: [0, 0, 1], height: 2.6, width: 2.2 };
  let zoom = 1;
  let aspect = 1400 / 1640;
  let interactive = false;
  let autoRotate = false;

  const fitRadius = () => Math.max(shot.height, shot.width / aspect) / (2 * HALF_TAN);
  const applyZoom = () => {
    goal.radius = fitRadius() * zoom;
  };

  const place = () => {
    const sin = Math.sin(current.phi);
    camera.position.set(
      current.target.x + current.radius * sin * Math.sin(current.theta),
      current.target.y + current.radius * Math.cos(current.phi),
      current.target.z + current.radius * sin * Math.cos(current.theta)
    );
    camera.lookAt(current.target);
    camera.updateMatrixWorld();
  };

  const snap = () => {
    current.target.copy(goal.target);
    current.theta = goal.theta;
    current.phi = goal.phi;
    current.radius = goal.radius;
    place();
  };

  const setShot = (next: Shot, instant = false) => {
    shot = next;
    zoom = 1;
    goal.target.set(...next.target);
    const [x, y, z] = next.dir;
    const theta = Math.atan2(x, z);
    // Turn the short way round
    goal.theta = theta + Math.round((current.theta - theta) / (Math.PI * 2)) * Math.PI * 2;
    goal.phi = Math.min(MAX_PHI, Math.max(MIN_PHI, Math.acos(y / Math.hypot(x, y, z))));
    applyZoom();
    if (instant) snap();
    onChange();
  };

  /** The insets keep the model centred in the part no panel covers. */
  const resize = (width: number, height: number, insetRight = 0, insetBottom = 0, insetTop = 0) => {
    const freeW = Math.max(120, width - insetRight);
    const freeH = Math.max(120, height - insetBottom - insetTop);
    aspect = freeW / freeH;
    camera.aspect = aspect;
    camera.setViewOffset(freeW, freeH, 0, -insetTop, width, height);
    camera.updateProjectionMatrix();
    const wasSettled = Math.abs(current.radius - goal.radius) < 0.002;
    applyZoom();
    if (wasSettled) current.radius = goal.radius;
    place();
  };

  const zoomBy = (factor: number) => {
    zoom = Math.min(2.2, Math.max(0.16, zoom * factor));
    applyZoom();
    onChange();
  };

  /** Eases toward the goal. Returns true while the camera is still moving. */
  const update = (dt: number, instant: boolean) => {
    if (autoRotate && interactive && pointers.size === 0) goal.theta += dt * 0.22;
    if (instant && !autoRotate) {
      snap();
      return false;
    }
    const k = 1 - Math.exp(-dt * (pointers.size > 0 ? 22 : 6.5));
    current.target.lerp(goal.target, k);
    current.theta += (goal.theta - current.theta) * k;
    current.phi += (goal.phi - current.phi) * k;
    current.radius += (goal.radius - current.radius) * k;
    place();
    return (
      (autoRotate && interactive) ||
      current.target.distanceToSquared(goal.target) > 1e-7 ||
      Math.abs(goal.theta - current.theta) + Math.abs(goal.phi - current.phi) > 0.0004 ||
      Math.abs(goal.radius - current.radius) > 0.0006
    );
  };

  // ─── Pointer input: drag to orbit, right-drag or two fingers to pan, wheel or pinch to zoom ───
  const pointers = new Map<number, { x: number; y: number }>();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();

  const pan = (dx: number, dy: number) => {
    const perPixel = (2 * HALF_TAN * current.radius) / Math.max(1, canvas.clientHeight);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    goal.target.addScaledVector(right, -dx * perPixel).addScaledVector(up, dy * perPixel);
    goal.target.set(
      Math.min(1.2, Math.max(-1.2, goal.target.x)),
      Math.min(2.2, Math.max(0, goal.target.y)),
      Math.min(1.2, Math.max(-1.2, goal.target.z))
    );
  };

  const onDown = (e: PointerEvent) => {
    if (!interactive) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: PointerEvent) => {
    const last = pointers.get(e.pointerId);
    if (!interactive || !last) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    if (pointers.size === 1) {
      if (e.buttons & 2 || e.shiftKey) pan(dx, dy);
      else {
        goal.theta -= dx * 0.0062;
        goal.phi = Math.min(MAX_PHI, Math.max(MIN_PHI, goal.phi - dy * 0.0062));
      }
    } else if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0 && after > 0) zoomBy(before / after);
      pan(dx / 2, dy / 2);
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    onChange();
  };
  const onUp = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    onChange();
  };
  const onWheel = (e: WheelEvent) => {
    if (!interactive) return;
    e.preventDefault();
    zoomBy(Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0014));
  };
  const onMenu = (e: Event) => {
    if (interactive) e.preventDefault();
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onMenu);

  return {
    camera,
    setShot,
    resize,
    zoomBy,
    update,
    setInteractive: (v: boolean) => {
      interactive = v;
      pointers.clear();
    },
    setAutoRotate: (v: boolean) => {
      autoRotate = v;
      onChange();
    },
    dispose: () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onMenu);
    },
  };
}
