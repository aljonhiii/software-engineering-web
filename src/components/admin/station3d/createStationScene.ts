/**
 * Real-time Three.js scene of the KixCleen Shoe Care Station.
 *
 * Uses the vendored MIT Three.js r170 runtime in ./vendor (no CDN). The cabinet keeps KixCleen's
 * studio look; the mechanics follow Design A:
 *  - washBay.ts     fixed grate, end clamps, sweeping brush carriage, nozzles and head arms
 *  - serviceBay.ts  four tanks, four pumps, waste tank, air system and electronics
 *  - stationKit.ts  textures, materials and the signature plush brushes
 * This file builds the cabinet, door and control panel, and handles views and camera shots.
 */
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { createCameraRig, type Shot } from './cameraRig';
import { IDLE_SIM_FRAME, type CareMode, type CleaningSimFrame } from './cleaningSimulation';
import { createFallbackSneaker } from './fallbackSneaker';
import { buildServiceBay } from './serviceBay';
import { createStationKit } from './stationKit';
import { buildWashBay, type ShoeMode, type StationAnchor } from './washBay';

export type ViewMode = 'exterior' | 'transparent' | 'exploded' | 'internal';
export type CameraPreset = 'full' | 'compartment' | 'pair' | 'interior' | 'mechanism';
export type { ShoeMode } from './washBay';

export interface StepOptions {
  mode: CareMode;
  heat: boolean;
  /** Keeps a little flow moving in the pipes while the machine is idle */
  ambient: boolean;
  /** Skip easing (reduced motion) */
  instant: boolean;
  /** Real time since the last frame. The camera keeps moving while the cycle is paused. */
  cameraDt?: number;
}

export interface StationSceneController {
  setLook: (view: ViewMode, shoes: ShoeMode, instant?: boolean) => void;
  /** Frames one part, or a preset when `anchorKey` is null */
  setShot: (preset: CameraPreset, anchorKey: string | null, instant?: boolean) => void;
  setInteractive: (on: boolean) => void;
  setAutoRotate: (on: boolean) => void;
  zoomBy: (factor: number) => void;
  resize: (width: number, height: number, insetRight?: number, insetBottom?: number, insetTop?: number) => void;
  /** Advances the pose. Returns true while something other than the cycle is still moving. */
  step: (frame: CleaningSimFrame, dt: number, options: StepOptions) => boolean;
  render: () => void;
  /** Screen position of every part, 0..1 from the top left */
  projectAnchors: (write: (key: string, x: number, y: number, inFront: boolean) => void) => void;
  /** Positions on the static 1400 x 1640 renders, for PART_CAMERA_TARGETS */
  getProjectedTargets: () => Record<string, { xPct: number; yPct: number }>;
  dispose: () => void;
}

/** Same framing as the static renders in /public/machine */
const FULL_SHOT: Shot = { target: [0.01, 1.01, 0], dir: [-1.39, 0.23, 5.48], height: 2.64, width: 2.26 };

const LOOKS: Record<ViewMode, { shell: number; side: number; glass: number; explode: number }> = {
  exterior: { shell: 1, side: 1, glass: 1, explode: 0 },
  transparent: { shell: 0.1, side: 0.1, glass: 0.45, explode: 0 },
  exploded: { shell: 0.78, side: 0.78, glass: 0.6, explode: 1 },
  internal: { shell: 0, side: 0.08, glass: 0, explode: 0 },
};

export async function createStationScene(
  canvas: HTMLCanvasElement,
  initialView: ViewMode = 'exterior',
  onCameraChange: () => void = () => {}
): Promise<StationSceneController> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ECEEEF');

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.74;
  roomEnv.dispose();

  // ─── Studio product lighting ───
  scene.add(new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.56));
  const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.95);
  keyLight.position.set(2.6, 5.0, 4.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  Object.assign(keyLight.shadow.camera, { near: 0.5, far: 16, left: -2.3, right: 2.3, top: 2.9, bottom: -0.5 });
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.014;
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.96);
  rimLight.position.set(-3.8, 3.0, -2.0);
  scene.add(rimLight);
  const fillLight = new THREE.DirectionalLight(0xf1f5f9, 0.66);
  fillLight.position.set(-2.6, 1.4, 3.5);
  scene.add(fillLight);

  const kit = createStationKit();
  const { addMesh } = kit;

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 2.4),
    new THREE.MeshBasicMaterial({ map: kit.makeSoftFloorShadowTex(), transparent: true, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(-0.08, 0.002, -0.02);
  scene.add(contactShadow);

  const machine = new THREE.Group();
  scene.add(machine);

  // Cabinet envelope. CD is deeper than before so the front wash lanes and rear mist lanes both fit.
  const CW = 1.24;
  const CH = 1.94;
  const CD = 0.8;
  const Y0 = 0.06;
  const SPLIT_Y = 0.86;
  const SPLIT_X = 0.21;
  const postT = 0.042;
  const front = CD / 2;

  // Panels that fade and pull apart. Their home position is kept for the exploded view.
  const exploding: { object: any; home: any; offset: any }[] = [];
  const explode = (object: any, x: number, y: number, z: number) => {
    exploding.push({ object, home: object.position.clone(), offset: new THREE.Vector3(x, y, z) });
    return object;
  };
  const matShell = kit.matPowderWhite.clone();
  const matSide = kit.matPowderWhite.clone();
  for (const m of [matShell, matSide]) m.transparent = true;
  const shellMeshes: any[] = [];
  const sideMeshes: any[] = [];

  // ─── Feet and aluminium frame ───
  for (const x of [-0.51, 0.51]) {
    for (const z of [-front + 0.09, front - 0.09]) {
      addMesh(machine, new THREE.CylinderGeometry(0.045, 0.05, 0.032, 20), kit.matRubberGasket, x, 0.016, z, false, true);
      addMesh(machine, new THREE.CylinderGeometry(0.018, 0.018, 0.036, 14), kit.matStainlessBright, x, 0.044, z, false, true);
    }
  }
  const beam = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    addMesh(machine, new RoundedBoxGeometry(w, h, d, 2, 0.005), kit.matAluminumFrame, x, y, z);
  const levels = [Y0 + postT / 2, SPLIT_Y, Y0 + CH - postT / 2];
  for (const x of [-CW / 2 + postT / 2, CW / 2 - postT / 2]) {
    for (const z of [-front + postT / 2, front - postT / 2]) beam(postT, CH, postT, x, Y0 + CH / 2, z);
    for (const y of levels) beam(postT, postT, CD - postT * 1.5, x, y, 0);
  }
  for (const y of levels) for (const z of [-front + postT / 2, front - postT / 2]) beam(CW, postT, postT, 0, y, z);

  const upperH = Y0 + CH - postT - (SPLIT_Y + postT / 2);
  const upperY = SPLIT_Y + postT / 2 + upperH / 2;
  beam(0.038, upperH + 0.02, postT, SPLIT_X, upperY, front - postT / 2);
  addMesh(machine, new THREE.BoxGeometry(CW - 0.05, 0.022, CD - 0.05), kit.matAluminumFrame, 0, SPLIT_Y, 0);
  addMesh(machine, new THREE.BoxGeometry(CW - 0.05, 0.024, CD - 0.05), kit.matAluminumFrame, 0, Y0 + 0.028, 0);
  explode(addMesh(machine, new RoundedBoxGeometry(CW - 0.01, 0.024, CD - 0.01, 2, 0.006), kit.matPowderWhite, 0, Y0 + CH + 0.008, 0), 0, 0.42, 0);

  // ─── Wash chamber ───
  const chLeft = -CW / 2 + postT;
  const chRight = SPLIT_X - 0.019;
  const chW = chRight - chLeft;
  const chX = (chLeft + chRight) / 2;
  const chBot = SPLIT_Y + 0.018;
  const chTop = Y0 + CH - postT;
  const chH = chTop - chBot;
  const chY = (chBot + chTop) / 2;

  addMesh(machine, new THREE.BoxGeometry(chW + 0.02, chH, 0.022), kit.matChamberWall, chX, chY, -front + 0.05);
  addMesh(machine, new THREE.BoxGeometry(chW, 0.018, CD - 0.12), kit.matChamberWall, chX, chTop - 0.01, -0.01);
  addMesh(machine, new THREE.BoxGeometry(0.018, chH, CD - 0.1), kit.matChamberWall, chRight + 0.008, chY, -0.01);

  const chamberLed = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x7dd3fc, emissiveIntensity: 1.75 });
  for (const z of [-0.16, 0.24]) addMesh(machine, new THREE.BoxGeometry(chW - 0.08, 0.012, 0.022), chamberLed, chX, chTop - 0.024, z, false, false);
  const chamberLight = new THREE.PointLight(0xf4f9ff, 0.8, 2);
  chamberLight.position.set(chX - 0.1, chTop - 0.16, 0.26);
  machine.add(chamberLight);
  const chamberFill = new THREE.PointLight(0xe3efff, 0.16, 1.5);
  chamberFill.position.set(chX - 0.14, 1.16, 0.38);
  machine.add(chamberFill);

  // ─── Sneakers ───
  let template: any = null;
  try {
    template = (await new GLTFLoader().loadAsync('/models/kixcleen-sneaker.glb')).scene;
    template.traverse((o: any) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if (o.material) o.material.envMapIntensity = 1.25;
    });
  } catch (err) {
    console.warn('KixCleen 3D sneaker GLB unavailable; falling back to procedural sneaker:', err);
  }
  const makeSneaker = (isRight: boolean) => {
    const pair = new THREE.Group();
    if (!template) {
      pair.add(createFallbackSneaker(kit, isRight));
      return pair;
    }
    // +X (toe) turns to face +Z, the acrylic door
    const turned = new THREE.Group();
    turned.rotation.y = -Math.PI / 2;
    turned.add(template.clone(true));
    const mirrored = new THREE.Group();
    mirrored.add(turned);
    if (isRight) mirrored.scale.x = -1;
    pair.add(mirrored);
    return pair;
  };

  const washBay = buildWashBay(kit, machine, { x: chX, y: chBot, z: 0.012 }, makeSneaker);
  const serviceBay = buildServiceBay(kit, machine, { bayBot: Y0 + 0.042, bayTop: SPLIT_Y - 0.015, depth: CD }, washBay);
  explode(serviceBay.electronics, 0.16, 0, 0.62);
  const anchors: Record<string, StationAnchor> = { ...washBay.anchors, ...serviceBay.anchors };

  // ─── Acrylic door: swings on its left hinge and carries the handle and electronic lock ───
  const doorZ = front - 0.012;
  const hingeX = chLeft - 0.008;
  const door = new THREE.Group();
  door.position.set(hingeX, 0, doorZ);
  machine.add(door);
  const onDoor = (geo: any, mat: any, x: number, y: number, z: number, cast = true) => addMesh(door, geo, mat, x - hingeX, y, z - doorZ, cast);

  const frameW = chW + 0.016;
  const frameH = chH + 0.016;
  const stile = 0.03;
  for (const y of [chTop - stile / 2 + 0.004, chBot + stile / 2 - 0.004]) onDoor(new RoundedBoxGeometry(frameW, stile, 0.022, 2, 0.004), kit.matAluminumFrame, chX, y, doorZ);
  for (const x of [chLeft + stile / 2 - 0.006, chRight - stile / 2 + 0.006]) onDoor(new RoundedBoxGeometry(stile, frameH, 0.022, 2, 0.004), kit.matAluminumFrame, x, chY, doorZ);
  const glassW = frameW - stile * 1.7;
  const glassH = frameH - stile * 1.7;
  for (const s of [-1, 1]) {
    onDoor(new THREE.BoxGeometry(glassW, 0.008, 0.016), kit.matRubberGasket, chX, chY + (s * glassH) / 2, doorZ - 0.002);
    onDoor(new THREE.BoxGeometry(0.008, glassH, 0.016), kit.matRubberGasket, chX + (s * glassW) / 2, chY, doorZ - 0.002);
  }
  // Acrylic: nearly clear face-on, brighter at glancing angles
  const matAcrylic = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { strength: { value: 1 } },
    vertexShader: `
      varying vec3 vNormal2; varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal2 = normalize(normalMatrix * normal); vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float strength; varying vec3 vNormal2; varying vec3 vView;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vNormal2), normalize(vView))), 2.4);
        gl_FragColor = vec4(mix(vec3(0.74, 0.87, 0.95), vec3(1.0), f), (0.035 + f * 0.5) * strength);
      }`,
  });
  const matReflection = new THREE.MeshBasicMaterial({ map: kit.glassReflTex, transparent: true, depthWrite: false });
  const acrylic = onDoor(new THREE.PlaneGeometry(glassW - 0.006, glassH - 0.006), matAcrylic, chX, chY, doorZ + 0.006, false);
  const reflection = onDoor(new THREE.PlaneGeometry(glassW - 0.006, glassH - 0.006), matReflection, chX, chY, doorZ + 0.008, false);
  for (const m of [acrylic, reflection]) m.receiveShadow = false;

  for (const y of [chBot + 0.14, chY, chTop - 0.14]) {
    addMesh(machine, new THREE.CylinderGeometry(0.011, 0.011, 0.068, 14), kit.matStainlessBright, hingeX, y, doorZ + 0.01);
    onDoor(new THREE.BoxGeometry(0.022, 0.056, 0.008), kit.matStainlessBright, chLeft + 0.006, y, doorZ + 0.012);
  }
  const handleX = chRight - 0.018;
  const handleY = chY - 0.02;
  for (const s of [-0.09, 0.09]) onDoor(new THREE.CylinderGeometry(0.007, 0.007, 0.028, 12).rotateX(Math.PI / 2), kit.matStainlessBright, handleX, handleY + s, doorZ + 0.022);
  onDoor(new THREE.CylinderGeometry(0.01, 0.01, 0.22, 16), kit.matStainlessBright, handleX, handleY, doorZ + 0.036);

  const lock = new THREE.Group();
  lock.position.set(chRight - 0.012 - hingeX, chY - 0.235, 0.018);
  door.add(lock);
  addMesh(lock, new RoundedBoxGeometry(0.036, 0.098, 0.024, 2, 0.006), kit.matRubberGasket, 0, 0, 0);
  addMesh(lock, new RoundedBoxGeometry(0.024, 0.034, 0.01, 2, 0.003), kit.matStainlessBright, 0, -0.022, 0.01);
  const matLockLed = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 2.2 });
  addMesh(lock, new THREE.SphereGeometry(0.0075, 12, 12), matLockLed, 0, 0.026, 0.012, false, false);
  anchors.doorLock = { object: lock, dir: [-0.25, 0.1, 1], span: 0.4 };

  // ─── Control and payment panel ───
  const fasLeft = SPLIT_X + 0.019;
  const fasRight = CW / 2 - postT;
  const fasX = (fasLeft + fasRight) / 2;
  const fasZ = front - 0.018;
  const fascia = new THREE.Group();
  machine.add(fascia);
  addMesh(fascia, new RoundedBoxGeometry(fasRight - fasLeft + 0.006, chH + 0.006, 0.024, 2, 0.004), kit.matFasciaPetrol, fasX, chY, fasZ);
  const scrY = chTop - 0.245;
  addMesh(fascia, new RoundedBoxGeometry(0.285, 0.365, 0.022, 2, 0.006), kit.matRubberGasket, fasX, scrY, fasZ + 0.012);
  addMesh(fascia, new RoundedBoxGeometry(0.273, 0.353, 0.008, 2, 0.004), kit.matAluminumFrame, fasX, scrY, fasZ + 0.02);

  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 384;
  screenCanvas.height = 510;
  const screenTex = kit.trackTex(new THREE.CanvasTexture(screenCanvas));
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.anisotropy = 4;
  addMesh(fascia, new THREE.PlaneGeometry(0.252, 0.332), new THREE.MeshBasicMaterial({ map: screenTex }), fasX, scrY, fasZ + 0.025, false, false);

  const glow = (color: number, emissive: number, intensity: number) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.15 });
  const qr = new THREE.Group();
  qr.position.set(fasX, chY - 0.065, fasZ + 0.014);
  fascia.add(qr);
  addMesh(qr, new RoundedBoxGeometry(0.185, 0.115, 0.024, 2, 0.006), kit.matAluminumFrame, 0, 0, 0);
  addMesh(qr, new RoundedBoxGeometry(0.155, 0.085, 0.016, 2, 0.004), kit.matRubberGasket, 0, 0, 0.006);
  addMesh(qr, new THREE.PlaneGeometry(0.132, 0.064), glow(0xbae6fd, 0x38bdf8, 0.72), -0.006, 0, 0.015, false, false);
  addMesh(qr, new THREE.SphereGeometry(0.007, 10, 10), glow(0x38bdf8, 0x38bdf8, 2), 0.068, 0, 0.016, false, false);
  anchors.qrScanner = { object: qr, dir: [-0.2, 0.08, 1], span: 0.46 };

  const coin = new THREE.Group();
  coin.position.set(fasX, chBot + 0.175, fasZ + 0.014);
  fascia.add(coin);
  addMesh(coin, new RoundedBoxGeometry(0.185, 0.225, 0.024, 2, 0.006), kit.matStainlessBright, 0, 0, 0);
  addMesh(coin, new RoundedBoxGeometry(0.158, 0.198, 0.008, 2, 0.003), kit.matFasciaPetrol, 0, 0, 0.01);
  addMesh(coin, new THREE.PlaneGeometry(0.052, 0.022), glow(0xef4444, 0xef4444, 1.4), -0.036, 0.066, 0.015, false, false);
  addMesh(coin, new RoundedBoxGeometry(0.024, 0.058, 0.014, 2, 0.003), kit.matStainlessBright, 0.032, 0.055, 0.016);
  addMesh(coin, new THREE.BoxGeometry(0.005, 0.038, 0.016), kit.matRubberGasket, 0.032, 0.055, 0.018);
  addMesh(coin, new THREE.CylinderGeometry(0.013, 0.013, 0.016, 16).rotateX(Math.PI / 2), kit.matStainlessBright, -0.032, 0.012, 0.018);
  addMesh(coin, new RoundedBoxGeometry(0.095, 0.062, 0.018, 2, 0.004), kit.matRubberGasket, 0, -0.056, 0.012);
  addMesh(coin, new THREE.BoxGeometry(0.078, 0.036, 0.006), kit.matStainlessBright, 0, -0.048, 0.018);
  anchors.coinAcceptor = { object: coin, dir: [-0.2, 0.08, 1], span: 0.46 };

  // ─── White sheet-metal skin ───
  const lowerH = SPLIT_Y - postT / 2 - (Y0 + postT);
  const lowerY = Y0 + postT + lowerH / 2;
  const panel = (list: any[], mat: any, w: number, h: number, d: number, x: number, y: number, z: number, p: any = machine) => {
    const m = addMesh(p, new RoundedBoxGeometry(w, h, d, 2, 0.004), mat, x, y, z);
    list.push(m);
    return m;
  };
  const serviceDoor = new THREE.Group();
  machine.add(serviceDoor);
  panel(shellMeshes, matShell, CW - postT * 2 - 0.006, lowerH - 0.006, 0.02, 0, lowerY, front - 0.018, serviceDoor);
  const trim = new THREE.Group();
  serviceDoor.add(trim);
  addMesh(trim, new THREE.BoxGeometry(CW - postT * 2, 0.004, 0.022), kit.matSeamDark, 0, SPLIT_Y - postT / 2 - 0.002, front - 0.018, false, false);
  addMesh(trim, new THREE.PlaneGeometry(0.28, 0.07), new THREE.MeshBasicMaterial({ map: kit.makeNameplateTex() }), -0.37, SPLIT_Y - 0.115, front - 0.006, false, false);
  addMesh(trim, new RoundedBoxGeometry(0.28, 0.008, 0.008, 2, 0.003), glow(0xbae6fd, 0x38bdf8, 1.6), -0.37, SPLIT_Y - 0.165, front - 0.006, false, false);
  addMesh(trim, new THREE.CylinderGeometry(0.016, 0.016, 0.012, 16).rotateX(Math.PI / 2), kit.matStainlessBright, 0.5, lowerY + 0.04, front - 0.006);
  addMesh(trim, new THREE.CylinderGeometry(0.008, 0.008, 0.015, 14).rotateX(Math.PI / 2), kit.matRubberGasket, 0.5, lowerY + 0.04, front - 0.005);
  const louver = new THREE.Group();
  louver.position.set(serviceBay.fanX, serviceBay.fanY, front - 0.012);
  trim.add(louver);
  addMesh(louver, new RoundedBoxGeometry(0.185, 0.165, 0.012, 2, 0.003), kit.matAluminumFrame, 0, 0, 0);
  addMesh(louver, new THREE.BoxGeometry(0.162, 0.142, 0.014), kit.matRubberGasket, 0, 0, 0.002);
  for (let i = -3; i <= 3; i++) addMesh(louver, new THREE.BoxGeometry(0.156, 0.011, 0.016), kit.matStainlessBright, 0, i * 0.02, 0.009).rotation.x = 0.42;

  const sideD = CD - postT * 2;
  for (const [h, y] of [
    [upperH, upperY],
    [lowerH, lowerY],
  ]) {
    explode(panel(shellMeshes, matShell, 0.018, h, sideD, -CW / 2 + 0.016, y, 0), -0.46, 0, 0);
    explode(panel(sideMeshes, matSide, 0.018, h, sideD, CW / 2 - 0.016, y, 0), 0.46, 0, 0);
  }
  explode(addMesh(machine, new THREE.BoxGeometry(CW - postT * 2, lowerH, 0.016), kit.matPowderWhite, 0, lowerY, -front + 0.02), 0, 0, -0.4);
  explode(addMesh(machine, new THREE.BoxGeometry(CW - postT * 2, upperH, 0.012), kit.matPowderWhite, 0, upperY, -front + 0.012), 0, 0, -0.4);
  explode(serviceDoor, 0, -0.02, 0.95);
  explode(fascia, 0.3, 0.04, 0.5);
  explode(door, -0.24, 0, 0.42);

  // ─── Live touchscreen ───
  let screenKey = '';
  const CARE_LABEL: Record<CareMode, string> = { sanitize: 'SANITIZING', deodorize: 'DEODORIZING', dry: 'DRYING ONLY' };
  const SCREEN: Record<string, [string, string, string]> = {
    idle: ['TOUCH TO START', 'SOFT-BRUSH + MIST CARE', '#38bdf8'],
    select: ['SELECT SERVICE', '', '#38bdf8'],
    pay: ['INSERT COIN', 'OR SCAN QR CODE', '#fbbf24'],
    unlock: ['DOOR UNLOCKED', 'OPEN THE DOOR', '#34d399'],
    place: ['PLACE SHOES', 'SOLE DOWN, TOE FORWARD', '#34d399'],
    lock: ['DOOR LOCKED', 'CLAMPS CLOSING', '#fb7185'],
    boot: ['ESP32 READY', 'SENSORS CHECKED', '#34d399'],
    secure: ['PREPARING', 'CAPS SEATING', '#fbbf24'],
    wash: ['WASH + BRUSH', 'SOAP ON', '#c4a1f5'],
    rinse: ['RINSING', 'PLAIN WATER', '#7dd3fc'],
    outerDry: ['OUTER DRY', 'SIDE AIR BARS', '#fbbf24'],
    reach: ['PREPARING', 'OPENING CAPS', '#fbbf24'],
    liquid: ['', 'FINE MIST', '#38bdf8'],
    gap: ['SPRAY STOPPED', 'ALL PUMPS OFF', '#fbbf24'],
    interiorDry: ['INTERIOR DRY', 'PUMPS OFF', '#fb923c'],
    release: ['AUTO-STOP', 'RELEASING SHOES', '#34d399'],
    retrieve: ['TAKE YOUR SHOES', 'DOOR UNLOCKED', '#34d399'],
    complete: ['COMPLETE', 'THANK YOU', '#34d399'],
  };
  const drawScreen = (frame: CleaningSimFrame, mode: CareMode) => {
    const [label, detail, color] = SCREEN[frame.phase];
    const title = frame.phase === 'liquid' ? CARE_LABEL[mode] : label;
    const sub = frame.phase === 'select' ? CARE_LABEL[mode] : detail;
    const seconds = Math.ceil(frame.remainingS);
    const key = [title, sub, seconds, frame.locked, frame.progressPct].join('|');
    if (key === screenKey) return false;
    screenKey = key;

    const c = screenCanvas.getContext('2d')!;
    const g = c.createLinearGradient(0, 0, 0, 510);
    g.addColorStop(0, '#0c1d2c');
    g.addColorStop(1, '#07111b');
    c.fillStyle = g;
    c.fillRect(0, 0, 384, 510);
    c.fillStyle = '#0ea5e9';
    c.fillRect(0, 0, 384, 8);
    c.textAlign = 'left';
    c.fillStyle = '#38bdf8';
    c.font = 'bold 18px sans-serif';
    c.fillText('KIXCLEEN', 26, 42);
    c.textAlign = 'right';
    c.fillStyle = frame.locked ? '#fb7185' : '#34d399';
    c.font = '700 14px sans-serif';
    c.fillText(frame.locked ? '● LOCKED' : '● UNLOCKED', 358, 41);

    const ring = (from: number, to: number, stroke: string) => {
      c.strokeStyle = stroke;
      c.lineWidth = 15;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(192, 196, 84, -Math.PI / 2 + from * Math.PI * 2, -Math.PI / 2 + to * Math.PI * 2);
      c.stroke();
    };
    ring(0, 1, 'rgba(148,163,184,0.18)');
    if (frame.active) ring(0, Math.max(0.001, frame.progressPct / 100), color);
    c.textAlign = 'center';
    c.fillStyle = '#f8fafc';
    c.font = 'bold 44px sans-serif';
    c.fillText(frame.active ? `${seconds}s` : 'READY', 192, frame.active ? 206 : 211);
    if (frame.active) {
      c.fillStyle = '#94a3b8';
      c.font = '600 14px sans-serif';
      c.fillText('THIS STEP', 192, 232);
    }
    c.fillStyle = 'rgba(14,165,233,0.16)';
    c.beginPath();
    c.roundRect(26, 318, 332, 92, 18);
    c.fill();
    c.fillStyle = color;
    c.font = 'bold 28px sans-serif';
    c.fillText(title, 192, 360);
    c.fillStyle = '#cbd5e1';
    c.font = '600 16px sans-serif';
    c.fillText(sub, 192, 390);
    c.fillStyle = '#64748b';
    c.font = '600 15px sans-serif';
    c.fillText(frame.active ? `${frame.progressPct}% OF CYCLE` : 'COIN OR QR PAYMENT', 192, 458);
    screenTex.needsUpdate = true;
    return true;
  };

  // ─── Views ───
  const look = { ...LOOKS[initialView] };
  let lookGoal = LOOKS[initialView];
  let view: ViewMode = initialView;
  const applyLook = () => {
    for (const [meshes, mat, opacity] of [
      [shellMeshes, matShell, look.shell],
      [sideMeshes, matSide, look.side],
    ] as const) {
      mat.opacity = opacity;
      mat.depthWrite = opacity > 0.9;
      for (const m of meshes) {
        m.visible = opacity > 0.01;
        m.castShadow = opacity > 0.6;
      }
    }
    trim.visible = look.shell > 0.3;
    matAcrylic.uniforms.strength.value = look.glass;
    matReflection.opacity = look.glass;
    acrylic.visible = reflection.visible = look.glass > 0.02;
    for (const e of exploding) e.object.position.copy(e.home).addScaledVector(e.offset, look.explode);
  };
  applyLook();

  const setLook: StationSceneController['setLook'] = (nextView, shoes, instant = false) => {
    view = nextView;
    lookGoal = LOOKS[nextView];
    washBay.setShoeMode(shoes);
    if (instant) {
      Object.assign(look, lookGoal);
      applyLook();
    }
    renderer.shadowMap.needsUpdate = true;
  };

  // ─── Camera ───
  const rig = createCameraRig(canvas, onCameraChange);
  const shoesAt = washBay.toWorld(0, 0.5, 0);
  const PRESETS: Record<CameraPreset, Shot> = {
    full: FULL_SHOT,
    compartment: { target: [chX, chY - 0.04, 0.05], dir: [-0.34, 0.2, 1], height: 1.28, width: 1.02 },
    pair: { target: shoesAt, dir: [-0.42, 0.4, 1], height: 0.66, width: 0.66 },
    interior: { target: [shoesAt[0], shoesAt[1] - 0.045, shoesAt[2] + 0.02], dir: [-0.5, 0.6, 1], height: 0.58, width: 0.6 },
    mechanism: { target: [-0.02, 0.52, 0], dir: [-0.22, 0.16, 1], height: 1.06, width: 1.36 },
  };
  const world = new THREE.Vector3();
  const setShot: StationSceneController['setShot'] = (preset, anchorKey, instant = false) => {
    const a = anchorKey ? anchors[anchorKey] : null;
    if (a) {
      // Aim at where the part will be once the exploded view has finished opening or closing
      const now = look.explode;
      look.explode = lookGoal.explode;
      applyLook();
      machine.updateMatrixWorld(true);
      a.object.getWorldPosition(world);
      look.explode = now;
      applyLook();
      rig.setShot({ target: [world.x, world.y, world.z], dir: a.dir, height: a.span * 1.2, width: a.span * 1.2 }, instant);
      return;
    }
    const shot = PRESETS[preset];
    rig.setShot(
      preset === 'full' && view === 'exploded'
        ? { target: [0.04, 1.06, 0.2], dir: [-0.42, 0.26, 1], height: 3.5, width: 3.2 }
        : shot,
      instant
    );
  };
  rig.setShot(FULL_SHOT, true);

  // ─── Per-frame update ───
  let clock = 0;
  let shadowTick = 0;
  const moodWarm = new THREE.Color(0xffc27a);
  const moodWater = new THREE.Color(0x7dd3fc);
  const moodMint = new THREE.Color(0x6ee7b7);

  const step: StationSceneController['step'] = (frame, dt, o) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    clock += safeDt;
    const realDt = Math.min(o.cameraDt ?? safeDt, 0.05);

    const k = o.instant ? 1 : 1 - Math.exp(-realDt * 7);
    let settling = false;
    for (const key of ['shell', 'side', 'glass', 'explode'] as const) {
      const d = lookGoal[key] - look[key];
      if (Math.abs(d) < 0.002) look[key] = lookGoal[key];
      else {
        look[key] += d * k;
        settling = true;
      }
    }
    applyLook();

    const seeThrough = view !== 'exterior';
    washBay.update(frame, safeDt, clock, o.heat);
    serviceBay.update(frame, safeDt, clock, { signals: seeThrough, ambient: seeThrough && o.ambient ? 0.32 : 0 });
    door.rotation.y = -Math.max(frame.doorOpen, look.explode * 0.5) * 1.75;

    matLockLed.color.setHex(frame.locked ? 0xf43f5e : 0x22c55e);
    matLockLed.emissive.copy(matLockLed.color);
    const screenChanged = drawScreen(frame, o.mode);

    const mood = frame.fan > 0.1 ? (o.heat ? moodWarm : moodWater) : frame.mistD > 0.1 ? moodMint : moodWater;
    chamberLed.emissive.lerp(mood, 1 - Math.exp(-safeDt * 4));
    chamberLight.intensity = frame.active ? 0.9 : 0.8;

    const cameraMoving = rig.update(realDt, o.instant);
    washBay.updateCutaway(rig.camera.position);
    if (frame.active || settling || shadowTick === 0) {
      // Shadows refresh every second frame: invisible to the eye, half the cost
      renderer.shadowMap.needsUpdate = shadowTick % 2 === 0;
    }
    shadowTick++;
    return settling || cameraMoving || screenChanged;
  };

  const projectAnchors: StationSceneController['projectAnchors'] = (write) => {
    for (const key in anchors) {
      anchors[key].object.getWorldPosition(world);
      world.project(rig.camera);
      write(key, world.x * 0.5 + 0.5, 0.5 - world.y * 0.5, world.z < 1);
    }
  };

  const getProjectedTargets = () => {
    const ref = new THREE.PerspectiveCamera(26, 1400 / 1640, 0.1, 50);
    const [x, y, z] = FULL_SHOT.dir;
    const dist = Math.max(FULL_SHOT.height, FULL_SHOT.width / ref.aspect) / (2 * Math.tan((13 * Math.PI) / 180));
    ref.position.set(x, y, z).normalize().multiplyScalar(dist).add(new THREE.Vector3(...FULL_SHOT.target));
    ref.lookAt(...FULL_SHOT.target);
    ref.updateMatrixWorld();
    machine.updateMatrixWorld(true);
    const out: Record<string, { xPct: number; yPct: number }> = {};
    for (const key in anchors) {
      anchors[key].object.getWorldPosition(world);
      world.project(ref);
      out[key] = { xPct: Number(((world.x * 0.5 + 0.5) * 100).toFixed(1)), yPct: Number(((0.5 - world.y * 0.5) * 100).toFixed(1)) };
    }
    return out;
  };

  const resize: StationSceneController['resize'] = (width, height, insetRight, insetBottom, insetTop) => {
    if (width <= 0 || height <= 0) return;
    // Crisp on high-density screens, without asking a large Full View for too many pixels
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5_200_000 / (width * height)));
    renderer.setPixelRatio(Math.max(0.75, ratio));
    renderer.setSize(width, height, false);
    rig.resize(width, height, insetRight, insetBottom, insetTop);
  };

  const onContextLost = (e: Event) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', onContextLost);

  step(IDLE_SIM_FRAME, 0.016, { mode: 'sanitize', heat: true, ambient: false, instant: true });
  renderer.shadowMap.needsUpdate = true;

  // Compile and upload everything once, hidden parts included, while the static picture is still
  // on screen. Otherwise the first zoom or cycle would stall.
  const hidden: any[] = [];
  scene.traverse((o: any) => {
    if (!o.visible) hidden.push(o);
    o.visible = true;
  });
  await renderer.compileAsync(scene, rig.camera);
  renderer.render(scene, rig.camera);
  for (const o of hidden) o.visible = false;
  applyLook();
  renderer.shadowMap.needsUpdate = true;

  return {
    setLook,
    setShot,
    setInteractive: rig.setInteractive,
    setAutoRotate: rig.setAutoRotate,
    zoomBy: rig.zoomBy,
    resize,
    step,
    render: () => renderer.render(scene, rig.camera),
    projectAnchors,
    getProjectedTargets,
    dispose: () => {
      canvas.removeEventListener('webglcontextlost', onContextLost);
      rig.dispose();
      envRT.dispose();
      pmrem.dispose();
      kit.createdTextures.forEach((t: any) => t.dispose?.());
      scene.traverse((o: any) => {
        o.geometry?.dispose?.();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: any) => m?.dispose?.());
      });
      renderer.dispose();
    },
  };
}
