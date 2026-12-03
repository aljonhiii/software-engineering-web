import * as THREE from './vendor/three.module.min.js';
import type { StationKit } from './stationKit';

/** PointsMaterial ignores the lens, so sizes are corrected here for the 26 degree studio camera. */
const LENS = 2.9;

/** A hidden cloud of soft round particles; the caller writes the positions. */
export function createPoints(kit: StationKit, parent: any, count: number, color: number, size: number) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      color,
      size: size * LENS,
      map: kit.particleDotTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  pts.frustumCulled = false;
  pts.visible = false;
  parent.add(pts);
  return pts;
}

/** Fades a cloud in or out. Returns false when there is nothing to animate. */
export function showPoints(pts: any, amount: number, strength = 0.9): boolean {
  pts.visible = amount > 0.015;
  pts.material.opacity = amount * strength;
  return pts.visible;
}
