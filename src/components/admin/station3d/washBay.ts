/**
 * Wash bay, Design A: the shoes stay still on a fixed grate while a brush carriage sweeps over them.
 *
 * Everything is modelled in the prototype's own units inside one scaled group (BAY_SCALE), so the
 * clearances between carriage, clamps, nozzles and head arms match the engineering layout.
 * Local axes: x across the chamber, y up from the chamber floor, +z toward the acrylic door.
 */
import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import type { CleaningSimFrame } from './cleaningSimulation';
import { createPoints, showPoints } from './particles';
import type { StationKit } from './stationKit';

export const BAY_SCALE = 0.523;

export type ShoeMode = 'normal' | 'transparent' | 'cutaway';

/** A point the camera can fly to. `dir` points from the part toward the camera. */
export interface StationAnchor {
  object: any;
  dir: [number, number, number];
  /** Height of the scene (in metres of the model) that should fill the view */
  span: number;
}

const LANES = [-0.25, 0.25];
const GRATE_Y = 0.31;
const SHOE_LENGTH = 0.88;
/** Centre of the shoe opening, behind the middle of the shoe */
const OPENING_Z = -0.235;
const SWEEP = 0.36;

const HEAD_UP = 1.52;
const HEAD_SEALED = 0.85;
const HEAD_REACH = 0.79;
const NOZZLE_DROP = 0.245;
const HOSE_TOP = 1.9;
const BACK_Z = -0.615;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Stable pseudo-random value per particle index */
const hash = (i: number) => {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

export function buildWashBay(
  kit: StationKit,
  parent: any,
  origin: { x: number; y: number; z: number },
  makeSneaker: (isRight: boolean) => any
) {
  const { addMesh } = kit;
  const bay = new THREE.Group();
  bay.position.set(origin.x, origin.y, origin.z);
  bay.scale.setScalar(BAY_SCALE);
  parent.add(bay);

  const toWorld = (x: number, y: number, z: number): [number, number, number] => [
    origin.x + x * BAY_SCALE,
    origin.y + y * BAY_SCALE,
    origin.z + z * BAY_SCALE,
  ];

  const anchors: Record<string, StationAnchor> = {};
  const anchor = (key: string, p: any, x: number, y: number, z: number, dir: [number, number, number], span: number) => {
    const object = new THREE.Object3D();
    object.position.set(x, y, z);
    p.add(object);
    anchors[key] = { object, dir, span };
  };

  const box = (w: number, h: number, d: number, mat: any, x: number, y: number, z: number, p: any = bay, r = 0.008) =>
    addMesh(p, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) * 0.45)), mat, x, y, z);
  const cyl = (r: number, h: number, mat: any, x: number, y: number, z: number, p: any = bay, axis: 'x' | 'y' | 'z' = 'y') => {
    const geo = new THREE.CylinderGeometry(r, r, h, 22);
    if (axis === 'x') geo.rotateZ(Math.PI / 2);
    if (axis === 'z') geo.rotateX(Math.PI / 2);
    return addMesh(p, geo, mat, x, y, z);
  };

  const steel = kit.matStainlessBright;
  const petrol = kit.matHangerPetrol;
  const matPipe = new THREE.MeshStandardMaterial({ color: 0xb9c6d4, metalness: 0.9, roughness: 0.2 });
  const matPad = new THREE.MeshStandardMaterial({ color: 0x1b222b, metalness: 0.02, roughness: 0.92 });
  const matLimit = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.45, roughness: 0.35 });
  const matSky = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.45, roughness: 0.28 });
  const matMotorLed = kit.makeStatusLedMat(0x38bdf8, 0x0284c7);
  const matSweepLed = kit.makeStatusLedMat(0x38bdf8, 0x0284c7);
  const matWashTip = kit.makeStatusLedMat(0x7dd3fc, 0x0ea5e9);
  const matAirTip = kit.makeStatusLedMat(0xfbbf24, 0xf59e0b);

  // ─── Sloped drip tray, pull-out strainer basket and fixed grate ───
  const basin = new THREE.Group();
  basin.position.y = 0.052;
  basin.rotation.set(-0.022, 0, -0.022); // falls toward the strainer corner (+x, -z)
  bay.add(basin);
  box(1.4, 0.02, 1.16, steel, 0, 0, 0, basin, 0.004);
  for (const z of [-0.6, 0.6]) box(1.46, 0.085, 0.02, kit.matPolymerSlate, 0, 0.05, z);
  for (const x of [-0.725, 0.725]) box(0.02, 0.085, 1.2, kit.matPolymerSlate, x, 0.05, 0);

  const strainer = { x: 0.56, y: 0.05, z: -0.49 };
  cyl(0.075, 0.075, kit.matPerforated, strainer.x, strainer.y, strainer.z);
  addMesh(bay, new THREE.TorusGeometry(0.076, 0.009, 10, 26).rotateX(Math.PI / 2), petrol, strainer.x, strainer.y + 0.04, strainer.z);
  addMesh(bay, new THREE.TorusGeometry(0.036, 0.006, 8, 18, Math.PI), matSky, strainer.x, strainer.y + 0.042, strainer.z);

  for (let i = 0; i < 13; i++) box(0.022, 0.02, 1.15, steel, -0.6 + i * 0.1, GRATE_Y - 0.01, 0, bay, 0.006);
  for (const z of [-0.575, 0.575]) box(1.24, 0.02, 0.03, steel, 0, GRATE_Y - 0.012, z);
  for (const x of [-0.6, 0.6]) for (const z of [-0.555, 0.555]) box(0.03, 0.2, 0.03, kit.matPolymerSlate, x, 0.19, z);

  // ─── Overhead rails, belt, sweep motor and end-of-travel limit switches ───
  for (const x of [-0.7, 0.7]) {
    box(0.028, 0.028, 1.12, steel, x, 1.1, 0);
    for (const z of [-0.54, 0.54]) box(0.05, 0.07, 0.04, petrol, x, 1.1, z);
    for (const z of [-0.47, 0.47]) box(0.034, 0.034, 0.034, matLimit, x, 1.135, z);
  }
  box(0.012, 0.016, 1.12, kit.matRubberGasket, 0.645, 1.115, 0);
  const sweepMotor = new THREE.Group();
  sweepMotor.position.set(0.645, 1.115, 0.585);
  bay.add(sweepMotor);
  cyl(0.048, 0.12, kit.matMotorBody, 0, 0, 0, sweepMotor, 'z');
  cyl(0.05, 0.014, matSweepLed, 0, 0, 0.02, sweepMotor, 'z');

  // ─── Sweeping carriage: gantry, three upright brushes, sole roller ───
  const carriage = new THREE.Group();
  bay.add(carriage);
  box(1.37, 0.05, 0.11, steel, 0, 1.05, 0, carriage);
  box(1.26, 0.012, 0.006, matSky, 0, 1.05, 0.056, carriage, 0.002);
  for (const x of [-0.695, 0.695]) {
    box(0.024, 0.9, 0.1, kit.matAluminumFrame, x, 0.61, 0, carriage);
    box(0.05, 0.055, 0.15, petrol, x, 1.075, 0, carriage);
  }
  box(1.37, 0.022, 0.06, steel, 0, 0.184, 0, carriage);

  const brushes: { roller: any; dir: number }[] = [];
  const BRUSH_Y = 0.455;
  const BRUSH_LEN = 0.225; // tops out just below the side collar of the shoe
  const brushKeys = ['sim-brush-left', 'sim-brush-center', 'sim-brush-right'];
  [-0.5, 0, 0.5].forEach((x, i) => {
    const dir = i === 1 ? -1 : 1;
    const holder = new THREE.Group();
    holder.position.set(x, BRUSH_Y, 0);
    carriage.add(holder);
    const roller = kit.buildPlushBrushCylinderGroup(BRUSH_LEN * BAY_SCALE, 0.031, 0.053, dir, true);
    roller.scale.setScalar(1 / BAY_SCALE);
    holder.add(roller);
    brushes.push({ roller, dir });
    cyl(0.062, 0.02, kit.matPolymerSlate, 0, BRUSH_LEN / 2 + 0.008, 0, holder);
    cyl(0.062, 0.018, kit.matPolymerSlate, 0, -BRUSH_LEN / 2 - 0.006, 0, holder);
    cyl(0.014, 0.5, steel, 0, 0.34, 0, holder);
    // 12V gear motor on top of the beam, above the splash zone
    cyl(0.05, 0.13, kit.matMotorBody, x, 1.145, 0, carriage);
    cyl(0.052, 0.014, matMotorLed, x, 1.17, 0, carriage);
    cyl(0.03, 0.02, kit.matCopper, x, 1.22, 0, carriage);
    anchor(brushKeys[i], carriage, x, BRUSH_Y + 0.04, 0.1, [-0.32, 0.34, 1], 0.42);
  });

  const roller = kit.buildPlushBrushCylinderGroup(1.16 * BAY_SCALE, 0.016, 0.0275, 1, false);
  const rollerPivot = new THREE.Group();
  rollerPivot.position.set(0, 0.258, 0);
  roller.rotation.z = Math.PI / 2;
  roller.scale.setScalar(1 / BAY_SCALE);
  rollerPivot.add(roller);
  carriage.add(rollerPivot);
  cyl(0.034, 0.07, kit.matMotorBody, 0.63, 0.258, 0, carriage, 'x');

  // ─── Nozzle manifolds: one water header feeds every row ───
  interface Jet {
    from: any;
    to: any;
  }
  const waterJets: Jet[] = [];
  const airJets: Jet[] = [];
  const nozzleMatrices: { water: any[]; air: any[] } = { water: [], air: [] };
  const UP = new THREE.Vector3(0, 1, 0);
  const nozzle = (x: number, y: number, z: number, tx: number, ty: number, tz: number, air = false) => {
    const from = new THREE.Vector3(x, y, z);
    const to = new THREE.Vector3(tx, ty, tz);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize());
    nozzleMatrices[air ? 'air' : 'water'].push(new THREE.Matrix4().compose(from, q, new THREE.Vector3(1, 1, 1)));
    (air ? airJets : waterJets).push({ from, to });
  };
  const pipe = (w: number, h: number, d: number, x: number, y: number, z: number) => box(w, h, d, matPipe, x, y, z, bay, 0.012);

  const HEADER_Y = 0.125;
  pipe(1.33, 0.026, 0.026, 0, HEADER_Y, 0.5);
  pipe(0.024, 0.024, 0.82, -0.62, HEADER_Y, 0.1);
  for (const s of [-1, 1]) {
    const x = s * 0.655;
    // Low row: full shoe length, aimed at the sole and midsole
    pipe(0.024, 0.39, 0.024, x, 0.315, 0.5);
    pipe(0.024, 0.024, 1.0, x, 0.36, 0);
    [-0.4, -0.2, 0, 0.2, 0.4].forEach((z) => nozzle(x - s * 0.016, 0.36, z, s * 0.425, 0.37, z));
    // Toe row: front half only, aimed down and forward, away from the opening
    pipe(0.022, 0.022, 0.46, x, 0.505, 0.27);
    [0.1, 0.21, 0.32, 0.43].forEach((z) => nozzle(x - s * 0.016, 0.5, z, s * 0.36, 0.42, Math.min(0.44, z + 0.08)));
    // Outer blow-dry bar, fed by the drying fan
    box(0.026, 0.055, 0.34, kit.matAluminumFrame, s * 0.665, 0.45, -0.27);
    [-0.4, -0.27, -0.14].forEach((z) => nozzle(s * 0.648, 0.45, z, s * 0.4, 0.41, z, true));
    pipe(0.03, 0.03, 0.2, s * 0.665, 0.46, -0.53);
  }
  pipe(1.36, 0.032, 0.032, 0, 0.46, -0.625);
  // Shared manifold between the shoes, below the centre brush
  pipe(0.024, 0.19, 0.024, 0, 0.215, 0.5);
  pipe(0.024, 0.024, 1.0, 0, 0.322, 0);
  [-0.3, -0.1, 0.1, 0.3].forEach((z) => {
    nozzle(-0.014, 0.322, z, -0.1, 0.365, z);
    nozzle(0.014, 0.322, z, 0.1, 0.365, z);
  });
  // Under-grate pipes spray up through the slots
  for (const z of [-0.3, 0.3]) {
    pipe(1.24, 0.024, 0.024, 0, HEADER_Y, z);
    [-0.35, -0.15, 0.15, 0.35].forEach((x) => nozzle(x, 0.13, z, x, GRATE_Y, z));
  }

  const bodyGeo = new THREE.CylinderGeometry(0.013, 0.014, 0.02, 6).translate(0, 0.008, 0);
  const tipGeo = new THREE.CylinderGeometry(0.005, 0.011, 0.018, 12).translate(0, 0.024, 0);
  for (const [kind, tipMat] of [
    ['water', matWashTip],
    ['air', matAirTip],
  ] as const) {
    const list = nozzleMatrices[kind];
    const bodies = new THREE.InstancedMesh(bodyGeo, kit.matBrass, list.length);
    const tips = new THREE.InstancedMesh(tipGeo, tipMat, list.length);
    list.forEach((m: any, i: number) => {
      bodies.setMatrixAt(i, m);
      tips.setMatrixAt(i, m);
    });
    bay.add(bodies, tips);
  }

  // Flat-fan sheets: each one spreads along the shoe and stays thin vertically
  const fanGeo = new THREE.BufferGeometry();
  fanGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, -0.32, 0, 1, 0.32], 3));
  const makeFans = (jets: Jet[], color: number) => {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.InstancedMesh(fanGeo, mat, jets.length);
    const m = new THREE.Matrix4();
    const scale = new THREE.Vector3();
    jets.forEach((jet, i) => {
      const y = jet.to.clone().sub(jet.from);
      const length = y.length();
      y.normalize();
      const x = new THREE.Vector3().crossVectors(y, new THREE.Vector3(0, 0, 1)).normalize();
      const z = new THREE.Vector3().crossVectors(x, y);
      m.makeBasis(x, y, z).scale(scale.setScalar(length)).setPosition(jet.from.x, jet.from.y, jet.from.z);
      mesh.setMatrixAt(i, m);
    });
    mesh.frustumCulled = false;
    mesh.visible = false;
    bay.add(mesh);
    return mesh;
  };
  const waterFans = makeFans(waterJets, 0xbfe9ff);
  const airFans = makeFans(airJets, 0xf59e0b);
  const showFans = (mesh: any, amount: number, color: any, strength: number) => {
    mesh.visible = amount > 0.015;
    mesh.material.opacity = amount * strength;
    mesh.material.color.copy(color);
  };

  // ─── Particles ───
  const makePoints = (count: number, color: number, size: number, p: any = bay) => createPoints(kit, p, count, color, size);

  const JET_STEPS = 14;
  const waterPts = makePoints(waterJets.length * JET_STEPS, 0xbfe9ff, 0.0125);
  const airPts = makePoints(airJets.length * 16, 0xf59e0b, 0.02);
  const dripPts = makePoints(90, 0xa5dcff, 0.013);
  const colorRinse = new THREE.Color(0xb6e6ff);
  const colorSoap = new THREE.Color(0xc9a7f5);
  const colorWarm = new THREE.Color(0xf59e0b);
  const colorCool = new THREE.Color(0xb8cce0);

  function runJets(jets: Jet[], pts: any, steps: number, clock: number, spread: number) {
    const arr = pts.geometry.attributes.position.array as Float32Array;
    const n = jets.length;
    for (let i = 0; i < n * steps; i++) {
      const jet = jets[i % n];
      const u = (Math.floor(i / n) / steps + clock * 1.5 + hash(i % n) * 0.5) % 1;
      const a = hash(i * 7 + 1) - 0.5;
      const b = hash(i * 3 + 5) - 0.5;
      // Flat fan: wide along the shoe, thin vertically
      arr[i * 3] = lerp(jet.from.x, jet.to.x, u) + a * 0.02 * u;
      arr[i * 3 + 1] = lerp(jet.from.y, jet.to.y, u) + b * 0.03 * u - 0.05 * u * (1 - u);
      arr[i * 3 + 2] = lerp(jet.from.z, jet.to.z, u) + a * spread * u;
    }
    pts.geometry.attributes.position.needsUpdate = true;
  }

  // ─── Shoes, end clamps, head arms ───
  const matCap = new THREE.MeshPhysicalMaterial({ color: 0xe8edf3, roughness: 0.55, sheen: 0.4, side: THREE.DoubleSide });
  const matHood = new THREE.MeshPhysicalMaterial({
    color: 0xbfe6fb,
    transparent: true,
    opacity: 0.4,
    roughness: 0.12,
    clearcoat: 0.8,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const makeNozzleMat = (color: number, emissive: number) =>
    new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.35 });
  const matNzS = makeNozzleMat(0x38bdf8, 0x0284c7);
  const matNzD = makeNozzleMat(0x34d399, 0x059669);
  const matAo = makeNozzleMat(0xfbbf24, 0xf59e0b);
  const matHoseS = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0, roughness: 0.2, clearcoat: 1 });
  const matHoseD = new THREE.MeshPhysicalMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0, roughness: 0.2, clearcoat: 1 });
  const matBellows = new THREE.MeshStandardMaterial({ color: 0x8796a8, metalness: 0.35, roughness: 0.5, emissive: 0xf59e0b, emissiveIntensity: 0 });

  // Coiled hoses and air bellows are one unit tall and stretch with the head arm
  class Helix extends (THREE.Curve as any) {
    getPoint(t: number, target = new THREE.Vector3()) {
      const a = t * Math.PI * 2 * 11;
      return target.set(Math.cos(a) * 0.024, -t, Math.sin(a) * 0.024);
    }
  }
  const coilGeo = new THREE.TubeGeometry(new Helix() as any, 190, 0.0085, 6, false);
  const bellowsProfile = Array.from({ length: 41 }, (_, i) => new THREE.Vector2(i % 2 ? 0.027 : 0.036, -i / 40));
  const bellowsGeo = new THREE.LatheGeometry(bellowsProfile, 18);
  matBellows.side = THREE.DoubleSide;

  const mistCurves = (air: boolean) => {
    const nz = (x: number) => new THREE.Vector3(x, HEAD_REACH - NOZZLE_DROP - GRATE_Y, OPENING_Z);
    const path = (start: any, pts: number[][]) =>
      new THREE.CatmullRomCurve3([start, ...pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))], false, 'centripetal').getSpacedPoints(60);
    if (air) {
      const a = new THREE.Vector3(0, nz(0).y, OPENING_Z - 0.06);
      return [
        path(a, [[0, 0.16, -0.1], [0, 0.125, 0.16], [0.045, 0.125, 0.3], [0.075, 0.15, 0.12], [0.07, 0.2, -0.1], [0.045, 0.36, -0.2]]),
        path(a, [[0, 0.16, -0.1], [0, 0.125, 0.16], [-0.045, 0.125, 0.3], [-0.075, 0.15, 0.12], [-0.07, 0.2, -0.1], [-0.045, 0.36, -0.2]]),
        path(a, [[0, 0.15, -0.31], [0, 0.14, -0.37], [0.04, 0.2, -0.33], [0.05, 0.36, -0.26]]),
      ];
    }
    return [
      path(nz(0), [[0, 0.17, -0.12], [0, 0.14, 0.05], [0, 0.125, 0.22], [0, 0.115, 0.34]]),
      path(nz(0), [[0, 0.16, -0.3], [0, 0.13, -0.37]]),
      path(nz(0), [[-0.05, 0.16, -0.08], [-0.07, 0.13, 0.14]]),
      path(nz(0), [[0.05, 0.16, -0.08], [0.07, 0.13, 0.14]]),
    ];
  };
  const MIST_PATHS = mistCurves(false);
  const AIR_PATHS = mistCurves(true);

  const foamGeo = new THREE.SphereGeometry(0.0115, 8, 6);
  const matFoam = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 0.6, transparent: true, opacity: 0.9 });

  const stations = LANES.map((laneX, index) => {
    const isRight = index === 1;
    const shoe = new THREE.Group();
    shoe.position.set(laneX, GRATE_Y, 0);
    bay.add(shoe);

    // Fit the sneaker: sole on the grate, toe toward the door, opening up
    const model = makeSneaker(isRight);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const fit = new THREE.Group();
    const s = SHOE_LENGTH / size.z;
    fit.scale.setScalar(s);
    fit.position.set(-center.x * s, -bounds.min.y * s, -center.z * s);
    fit.add(model);
    shoe.add(fit);
    shoe.updateMatrixWorld(true);

    const materials: any[] = [];
    const foamSpots: any[] = [];
    const inverse = shoe.matrixWorld.clone().invert();
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    model.traverse((o: any) => {
      if (!o.isMesh) return;
      // Own materials per shoe, so the cutaway plane can differ per lane
      o.material = Array.isArray(o.material) ? o.material.map((m: any) => m.clone()) : o.material.clone();
      materials.push(...(Array.isArray(o.material) ? o.material : [o.material]));
      const pos = o.geometry.attributes.position;
      const nor = o.geometry.attributes.normal;
      if (!pos || !nor) return;
      const toShoe = inverse.clone().multiply(o.matrixWorld);
      const normalM = new THREE.Matrix3().getNormalMatrix(toShoe);
      for (let i = 0, tries = 0; foamSpots.length < 120 && tries < 9000; tries++) {
        i = Math.floor(hash(tries * 5 + index * 91 + pos.count) * pos.count);
        v.fromBufferAttribute(pos, i).applyMatrix4(toShoe);
        n.fromBufferAttribute(nor, i).applyMatrix3(normalM).normalize();
        const outward = n.x * Math.sign(v.x) > 0.5 || n.z * Math.sign(v.z) > 0.75;
        if (v.y < 0.012 || v.y > 0.19 || !outward) continue;
        if (foamSpots.some((f) => f.distanceToSquared(v) < 0.0003)) continue;
        foamSpots.push(v.clone().addScaledVector(n, 0.004));
      }
    });
    const foam = new THREE.InstancedMesh(foamGeo, matFoam, Math.max(1, foamSpots.length));
    foam.visible = false;
    shoe.add(foam);

    const plane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);

    // Mist and air stay inside the shoe, so they read best in Transparent or Cutaway mode
    const mist = makePoints(150, 0x38bdf8, 0.014, shoe);
    const air = makePoints(130, 0xf59e0b, 0.015, shoe);
    const lineMat = (color: number) => new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
    const mistLine = lineMat(0x38bdf8);
    const airLine = lineMat(0xf59e0b);
    const streamlines = new THREE.Group();
    shoe.add(streamlines);
    MIST_PATHS.forEach((p: any) => streamlines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), mistLine)));
    AIR_PATHS.forEach((p: any) => streamlines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), airLine)));

    // Motorised padded V-cups press on the sole edge, never on the upper
    const makeClamp = (dir: 1 | -1) => {
      const g = new THREE.Group();
      g.position.set(laneX, GRATE_Y + 0.045, dir * 0.545);
      bay.add(g);
      box(0.13, 0.055, 0.024, matPad, 0, 0, 0, g);
      for (const q of [-1, 1]) {
        const wing = box(0.07, 0.055, 0.02, matPad, q * 0.09, 0, -dir * 0.022, g);
        wing.rotation.y = q * dir * 0.6;
      }
      box(0.09, 0.034, 0.016, petrol, 0, 0, dir * 0.018, g);
      cyl(0.011, 0.1, steel, 0, 0, dir * 0.06, g, 'z');
      box(0.1, 0.07, 0.05, petrol, laneX, GRATE_Y + 0.045, dir * 0.628);
      return g;
    };
    const toeClamp = makeClamp(1);
    const heelClamp = makeClamp(-1);
    for (const q of [-1, 1]) for (const z of [-0.53, 0.53]) box(0.026, 0.085, 0.07, kit.matPolymerSlate, laneX + q * 0.2, GRATE_Y + 0.045, z);

    // Head arm on its own rear rail
    cyl(0.018, 1.2, steel, laneX, 1.33, BACK_Z);
    cyl(0.009, 1.2, kit.matAluminumFrame, laneX + 0.034, 1.33, BACK_Z - 0.008);
    box(0.1, 0.06, 0.07, petrol, laneX, 0.73, BACK_Z - 0.01);

    const head = new THREE.Group();
    head.position.set(laneX, HEAD_UP, OPENING_Z);
    bay.add(head);
    box(0.28, 0.085, 0.2, petrol, 0, 0, 0, head, 0.02);
    box(0.24, 0.014, 0.17, steel, 0, 0.046, 0, head);
    box(0.05, 0.045, 0.3, kit.matAluminumFrame, 0, 0.01, -0.22, head);
    box(0.12, 0.13, 0.075, petrol, 0, 0.01, BACK_Z - OPENING_Z, head);

    // Soft cone plugs the opening during the wet steps and folds up for the mist
    const cap = new THREE.Group();
    cap.position.y = -0.043;
    head.add(cap);
    const coneGeo = new THREE.CylinderGeometry(0.1, 0.066, 0.26, 28, 6, true);
    const conePos = coneGeo.attributes.position;
    for (let i = 0; i < conePos.count; i++) {
      const fold = 1 + Math.sin((conePos.getY(i) + 0.13) * 48) * 0.035;
      conePos.setX(i, conePos.getX(i) * fold);
      conePos.setZ(i, conePos.getZ(i) * fold * 1.3);
    }
    coneGeo.computeVertexNormals();
    addMesh(cap, coneGeo, matCap, 0, -0.13, 0);
    const capTip = addMesh(cap, new THREE.CylinderGeometry(0.066, 0.056, 0.012, 24), matCap, 0, -0.262, 0);
    capTip.scale.z = 1.3;

    // Hood shields the tongue and laces; it hinges up when the head reaches inside
    const hood = new THREE.Group();
    hood.position.set(0, -0.012, 0.105);
    head.add(hood);
    const hoodTilt = new THREE.Group();
    hoodTilt.rotation.x = 0.55;
    hood.add(hoodTilt);
    box(0.27, 0.008, 0.4, matHood, 0, 0, 0.2, hoodTilt, 0.003);
    for (const q of [-1, 1]) box(0.01, 0.05, 0.38, matHood, q * 0.132, -0.022, 0.2, hoodTilt, 0.003);
    box(0.27, 0.016, 0.014, kit.matAluminumFrame, 0, 0, 0.005, hoodTilt, 0.003);
    box(0.27, 0.012, 0.012, kit.matAluminumFrame, 0, 0, 0.398, hoodTilt, 0.003);

    const lance = (x: number, z: number, mat: any, r: number) => {
      cyl(r, NOZZLE_DROP - 0.06, steel, x, -0.03 - (NOZZLE_DROP - 0.06) / 2, z, head);
      cyl(r * 1.45, 0.03, mat, x, -NOZZLE_DROP + 0.015, z, head);
    };
    lance(-0.036, 0.012, matNzS, 0.009);
    lance(0.036, 0.012, matNzD, 0.009);
    lance(0, -0.055, matAo, 0.02);

    const hoses = [
      { geo: coilGeo, mat: matHoseS, dx: -0.085 },
      { geo: coilGeo, mat: matHoseD, dx: 0.085 },
      { geo: bellowsGeo, mat: matBellows, dx: 0.155 },
    ].map(({ geo, mat, dx }) => addMesh(bay, geo, mat, laneX + dx, HOSE_TOP, BACK_Z, false, false));
    box(0.34, 0.03, 0.05, petrol, 0.035, 0.075, BACK_Z - OPENING_Z, head);

    return { laneX, shoe, materials, plane, mist, air, mistLine, airLine, foam, foamSpots, toeClamp, heelClamp, head, cap, hood, hoses };
  });

  // Manifold that splits both mist lines and the warm air to the two heads
  box(1.08, 0.075, 0.09, petrol, 0.05, HOSE_TOP + 0.03, BACK_Z);

  // ─── Camera anchors for the visual-only assemblies ───
  const FRONT: [number, number, number] = [-0.3, 0.3, 1];
  anchor('sim-drip-tray', bay, 0.3, 0.06, -0.1, [0.25, 0.75, 1], 0.62);
  anchor('sim-grate', bay, 0, GRATE_Y, 0.35, [-0.2, 0.7, 1], 0.6);
  anchor('sim-brush-motors', carriage, 0, 1.17, 0, [-0.25, 0.5, 1], 0.5);
  anchor('sim-carriage', carriage, -0.3, 1.05, 0.06, FRONT, 0.72);
  anchor('sim-sweep-drive', bay, 0.645, 1.115, 0.5, [-0.55, 0.45, 1], 0.36);
  anchor('sim-sole-roller', carriage, 0, 0.258, 0.06, [-0.15, 0.12, 1], 0.42);
  anchor('sim-low-row', bay, -0.64, 0.36, 0.1, [0.75, 0.5, 1], 0.5);
  anchor('sim-toe-row', bay, 0.64, 0.5, 0.3, [-0.8, 0.5, 1], 0.42);
  anchor('sim-center-row', bay, 0, 0.33, 0.35, [-0.12, 0.6, 1], 0.42);
  anchor('sim-under-row', bay, -0.2, 0.14, 0.3, [-0.1, 0.06, 1], 0.36);
  anchor('sim-air-bars', bay, -0.64, 0.45, -0.27, [0.9, 0.5, 1], 0.42);
  anchor('sim-toe-clamps', stations[0].toeClamp, 0, 0, 0.03, [-0.35, 0.45, 1], 0.32);
  anchor('sim-heel-clamps', stations[0].heelClamp, 0, 0.02, 0, [-1, 0.5, 0.3], 0.4);
  anchor('sim-head-arms', stations[0].head, 0, 0, 0.1, [-0.35, 0.25, 1], 0.5);
  anchor('mistNozzles', stations[1].head, 0, -0.12, 0.06, [-0.3, 0.12, 1], 0.42);

  let shoeMode: ShoeMode = 'normal';
  const setShoeMode = (mode: ShoeMode) => {
    shoeMode = mode;
    for (const st of stations) {
      for (const m of st.materials) {
        m.transparent = mode === 'transparent';
        m.opacity = mode === 'transparent' ? 0.24 : 1;
        m.depthWrite = mode !== 'transparent';
        m.side = mode === 'cutaway' ? THREE.DoubleSide : THREE.FrontSide;
        m.clippingPlanes = mode === 'cutaway' ? [st.plane] : null;
        m.needsUpdate = true;
      }
    }
  };

  const scratch = new THREE.Vector3();
  /** The cutaway always removes the half of each shoe that faces the camera. */
  const updateCutaway = (cameraPos: any) => {
    if (shoeMode !== 'cutaway') return;
    for (const st of stations) {
      st.shoe.getWorldPosition(scratch);
      const side = cameraPos.x < scratch.x ? 1 : -1;
      st.plane.normal.set(side, 0, 0);
      st.plane.constant = -scratch.x * side;
    }
  };

  const foamMatrix = new THREE.Matrix4();
  let foamShown = -1;

  function runPaths(paths: any[], pts: any, count: number, clock: number, speed: number, spread: number) {
    const arr = pts.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < count; i++) {
      const path = paths[i % paths.length];
      const u = (i / count + clock * speed) % 1;
      const at = u * (path.length - 1);
      const k = Math.floor(at);
      const a = path[k];
      const b = path[Math.min(path.length - 1, k + 1)];
      const f = at - k;
      const open = Math.min(1, u * 3) * spread;
      arr[i * 3] = lerp(a.x, b.x, f) + (hash(i * 3) - 0.5) * open;
      arr[i * 3 + 1] = lerp(a.y, b.y, f) + (hash(i * 5 + 1) - 0.5) * open * 0.6;
      arr[i * 3 + 2] = lerp(a.z, b.z, f) + (hash(i * 7 + 2) - 0.5) * open * 0.6;
    }
    pts.geometry.attributes.position.needsUpdate = true;
  }

  const update = (frame: CleaningSimFrame, dt: number, clock: number, heat: boolean) => {
    carriage.position.z = frame.carriage * SWEEP;
    for (const b of brushes) b.roller.rotation.y += dt * 7 * frame.brushSpin * b.dir;
    rollerPivot.rotation.x += dt * 9 * frame.brushSpin;

    const headY = lerp(lerp(HEAD_UP, HEAD_SEALED, frame.head), HEAD_REACH, frame.reach);
    const outside = 1 - frame.shoes;
    for (const st of stations) {
      st.toeClamp.position.z = lerp(0.545, SHOE_LENGTH / 2 + 0.013, frame.clamp);
      st.heelClamp.position.z = -lerp(0.545, SHOE_LENGTH / 2 + 0.013, frame.clamp);
      st.head.position.y = headY;
      st.cap.scale.y = lerp(1, 0.16, frame.reach);
      st.hood.rotation.x = -0.62 * frame.reach;
      for (const h of st.hoses) h.scale.y = HOSE_TOP - headY - 0.085;

      // Shoes slide in over the grate, then settle down onto it
      st.shoe.visible = frame.shoes > 0.01;
      const lift = Math.min(1, outside * 2.4);
      st.shoe.position.set(st.laneX, GRATE_Y + lift * lift * (3 - 2 * lift) * 0.2, Math.max(0, outside - 0.12) * 1.75);

      const mistAmount = Math.max(frame.mistS, frame.mistD);
      st.mist.material.color.setHex(frame.mistD > frame.mistS ? 0x34d399 : 0x38bdf8);
      st.mistLine.color.copy(st.mist.material.color);
      st.mistLine.opacity = mistAmount * 0.5;
      if (showPoints(st.mist, mistAmount)) runPaths(MIST_PATHS, st.mist, 150, clock, 0.5, 0.06);
      st.air.material.color.copy(heat ? colorWarm : colorCool);
      st.airLine.color.copy(st.air.material.color);
      st.airLine.opacity = frame.interiorAir * 0.5;
      if (showPoints(st.air, frame.interiorAir)) runPaths(AIR_PATHS, st.air, 130, clock, 0.42, 0.05);
    }

    matNzS.emissiveIntensity = 0.4 + frame.mistS * 2.2;
    matNzD.emissiveIntensity = 0.4 + frame.mistD * 2.2;
    matAo.emissiveIntensity = 0.3 + frame.interiorAir * 1.8;
    matHoseS.emissiveIntensity = frame.mistS * 0.9;
    matHoseD.emissiveIntensity = frame.mistD * 0.9;
    matBellows.emissiveIntensity = heat ? frame.interiorAir * 0.4 : 0;
    matWashTip.emissiveIntensity = 0.25 + frame.washSpray * 1.8;
    matAirTip.emissiveIntensity = 0.2 + frame.outerAir * 1.8;
    matMotorLed.emissiveIntensity = 0.25 + frame.brushSpin * 1.8;
    matSweepLed.emissiveIntensity = frame.actuators.sweep ? 2 : 0.25;

    if (showPoints(waterPts, frame.washSpray, 0.85)) {
      waterPts.material.color.copy(colorRinse).lerp(colorSoap, frame.soap * 0.85);
      runJets(waterJets, waterPts, JET_STEPS, clock, 0.12);
    }
    showFans(waterFans, frame.washSpray, waterPts.material.color, 0.3 + Math.sin(clock * 21) * 0.04);
    showFans(airFans, frame.outerAir, heat ? colorWarm : colorCool, 0.2);
    if (showPoints(airPts, frame.outerAir, 0.8)) {
      airPts.material.color.copy(heat ? colorWarm : colorCool);
      runJets(airJets, airPts, 16, clock * 0.8, 0.2);
    }
    if (showPoints(dripPts, frame.drain, 0.8)) {
      dripPts.material.color.copy(colorRinse).lerp(colorSoap, frame.soap * 0.5);
      const arr = dripPts.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < 90; i++) {
        const u = (i * 0.137 + clock * 1.3) % 1;
        arr[i * 3] = LANES[i % 2] + (hash(i * 3) - 0.5) * 0.34;
        arr[i * 3 + 1] = lerp(GRATE_Y - 0.02, 0.075, u * u);
        arr[i * 3 + 2] = (hash(i * 5) - 0.5) * 0.86;
      }
      dripPts.geometry.attributes.position.needsUpdate = true;
    }

    if (Math.abs(frame.foam - foamShown) > 0.004 || (frame.foam === 0 && foamShown !== 0)) {
      foamShown = frame.foam;
      for (const st of stations) {
        st.foam.visible = frame.foam > 0.01;
        st.foamSpots.forEach((spot: any, i: number) => {
          const size = Math.max(0.001, Math.min(1, frame.foam * 1.6 - hash(i * 3) * 0.6)) * (0.6 + hash(i * 11) * 0.8);
          foamMatrix.makeScale(size, size, size).setPosition(spot.x, spot.y, spot.z);
          st.foam.setMatrixAt(i, foamMatrix);
        });
        st.foam.instanceMatrix.needsUpdate = true;
      }
    }
  };

  return {
    toWorld,
    anchors,
    update,
    setShoeMode,
    updateCutaway,
    strainer,
    headerInlet: { x: -0.655, y: HEADER_Y, z: 0.5 },
    airInlet: { x: 0.66, y: 0.46, z: -0.625 },
    hoseManifold: { x: 0.05, y: HOSE_TOP + 0.03, z: BACK_Z },
    signalTargets: { brushMotors: anchors['sim-brush-motors'].object, sweepMotor: anchors['sim-sweep-drive'].object },
  };
}

export type WashBay = ReturnType<typeof buildWashBay>;
