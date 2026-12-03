/**
 * Lower service bay: two isolated mist lanes at the back, the wash lanes and waste tank in front,
 * the drying fan and heater, and the separate electronics compartment.
 * The rows are staggered in height so every tank and pump is visible from the front.
 */
import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import type { CleaningSimFrame } from './cleaningSimulation';
import { createPoints, showPoints } from './particles';
import type { StationKit } from './stationKit';
import type { StationAnchor, WashBay } from './washBay';

type Vec = [number, number, number];
type Channel = 'S' | 'D' | 'W' | 'C' | 'X' | 'A';

interface Layout {
  bayBot: number;
  bayTop: number;
  depth: number;
}

export function buildServiceBay(kit: StationKit, machine: any, { bayBot, bayTop, depth }: Layout, wash: WashBay) {
  const { addMesh } = kit;
  const bayH = bayTop - bayBot;
  const anchors: Record<string, StationAnchor> = {};
  const setAnchor = (key: string, object: any, dir: Vec, span: number) => {
    anchors[key] = { object, dir, span };
  };

  // ─── Tanks ───
  function createTank(x: number, y: number, z: number, height: number, color: string, code: string, title: string) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    machine.add(g);
    const half = height / 2;
    const shell = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.3,
      roughness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      depthWrite: false,
    });
    const liquid = new THREE.MeshPhysicalMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.1,
      transparent: true,
      opacity: 0.86,
      roughness: 0.12,
      clearcoat: 0.6,
    });
    addMesh(g, new THREE.CylinderGeometry(0.056, 0.056, height * 0.76, 26), liquid, 0, -height * 0.09, 0, false, false);
    addMesh(g, new THREE.CylinderGeometry(0.062, 0.062, height, 28), shell, 0, 0, 0, false, true);
    addMesh(g, new THREE.TorusGeometry(0.064, 0.004, 8, 26).rotateX(Math.PI / 2), kit.matStainlessBright, 0, -half + 0.03, 0);
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0632, 0.0632, height * 0.64, 26, 1, true, -Math.PI * 0.45, Math.PI * 0.95),
      new THREE.MeshBasicMaterial({ map: kit.makeTankLabelTex(code, title, color), transparent: true, depthWrite: false })
    );
    g.add(label);
    addMesh(g, new THREE.CylinderGeometry(0.034, 0.036, 0.022, 20), kit.matFasciaPetrol, 0, half + 0.009, 0);
    addMesh(g, new THREE.CylinderGeometry(0.009, 0.009, 0.016, 12), kit.matBrass, 0, half + 0.026, 0);
    return { group: g, liquid };
  }

  const COL_1 = -0.486;
  const COL_2 = -0.326;
  const tankS = createTank(COL_1, 0.678, -0.17, 0.212, '#38bdf8', 'TANK S', 'DISINFECTANT');
  const tankD = createTank(COL_2, 0.678, -0.17, 0.212, '#34d399', 'TANK D', 'DEODORIZER');
  const tankW = createTank(COL_1, 0.342, 0.21, 0.2, '#7dd3fc', 'TANK W', 'CLEAN WATER');
  const tankC = createTank(COL_2, 0.342, 0.21, 0.2, '#c4a1f5', 'TANK C', 'SOAP');
  for (const [y, z] of [
    [0.565, -0.17],
    [0.235, 0.21],
  ]) {
    addMesh(machine, new RoundedBoxGeometry(0.33, 0.01, 0.14, 2, 0.003), kit.matPerforated, (COL_1 + COL_2) / 2, y, z);
    addMesh(machine, new RoundedBoxGeometry(0.33, 0.014, 0.01, 2, 0.003), kit.matAluminumFrame, (COL_1 + COL_2) / 2, y, z + 0.072);
  }

  // ─── Pumps ───
  function createPump(x: number, y: number, z: number, accent: number, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    machine.add(g);
    addMesh(g, new THREE.BoxGeometry(0.06, 0.008, 0.07), kit.matAluminumFrame, 0, -0.036, 0);
    addMesh(g, new THREE.CylinderGeometry(0.026, 0.026, 0.07, 22).rotateX(Math.PI / 2), kit.matMotorBody, 0, 0, -0.018);
    const headMat = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.12, roughness: 0.28, metalness: 0.26 });
    addMesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.032, 22).rotateX(Math.PI / 2), headMat, 0, 0, 0.028);
    addMesh(g, new THREE.CylinderGeometry(0.012, 0.012, 0.01, 14).rotateX(Math.PI / 2), kit.matStainlessBright, 0, 0, 0.046);
    for (const s of [-1, 1]) addMesh(g, new THREE.CylinderGeometry(0.005, 0.005, 0.02, 10), kit.matBrass, s * 0.017, 0.034, 0.028);
    return { group: g, headMat };
  }
  const pumpS = createPump(COL_1, 0.506, 0.02, 0x0284c7, 0.92);
  const pumpD = createPump(COL_2, 0.506, 0.02, 0x059669, 0.92);
  const pumpW = createPump(COL_1, 0.15, 0.25, 0x38bdf8, 1.12);
  const pumpC = createPump(COL_2, 0.146, 0.25, 0x9f7aea, 0.9);
  addMesh(machine, new RoundedBoxGeometry(0.33, 0.01, 0.1, 2, 0.003), kit.matAluminumFrame, (COL_1 + COL_2) / 2, 0.466, 0.02);

  // ─── Waste tank with float switch ───
  const waste = new THREE.Group();
  waste.position.set(-0.16, 0.192, 0.18);
  machine.add(waste);
  addMesh(waste, new RoundedBoxGeometry(0.146, 0.12, 0.196, 3, 0.01), new THREE.MeshPhysicalMaterial({ color: 0x8a7358, transparent: true, opacity: 0.75, roughness: 0.2 }), 0, -0.024, 0, false, false);
  addMesh(
    waste,
    new RoundedBoxGeometry(0.158, 0.18, 0.21, 3, 0.014),
    new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.32, roughness: 0.12, clearcoat: 1, depthWrite: false }),
    0,
    0,
    0,
    false,
    true
  );
  addMesh(waste, new RoundedBoxGeometry(0.162, 0.014, 0.214, 2, 0.005), kit.matPolymerSlate, 0, 0.092, 0);
  addMesh(waste, new THREE.CylinderGeometry(0.004, 0.004, 0.1, 8), kit.matStainlessBright, 0.04, 0.05, 0.05);
  const matFloat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.6, roughness: 0.35 });
  addMesh(waste, new RoundedBoxGeometry(0.03, 0.014, 0.03, 2, 0.004), matFloat, 0.04, 0.032, 0.05);
  addMesh(waste, new RoundedBoxGeometry(0.03, 0.026, 0.03, 2, 0.004), matFloat, 0.04, 0.11, 0.05);

  // ─── Drying fan, heater and warm-air duct ───
  const fan = new THREE.Group();
  fan.position.set(0.045, bayBot + 0.105, 0.19);
  machine.add(fan);
  addMesh(fan, new THREE.CylinderGeometry(0.084, 0.084, 0.07, 28, 1, true).rotateX(Math.PI / 2), kit.matRubberGasket, 0, 0, 0);
  addMesh(fan, new THREE.TorusGeometry(0.082, 0.007, 10, 30), kit.matAluminumFrame, 0, 0, 0.036);
  addMesh(fan, new THREE.CylinderGeometry(0.08, 0.08, 0.008, 24).rotateX(Math.PI / 2), kit.matChamberWall, 0, 0, -0.03);
  const impeller = new THREE.Group();
  fan.add(impeller);
  for (let i = 0; i < 9; i++) {
    const blade = new THREE.Group();
    blade.rotation.z = (i / 9) * Math.PI * 2;
    impeller.add(blade);
    addMesh(blade, new RoundedBoxGeometry(0.052, 0.018, 0.004, 1, 0.001), kit.matAluminumFrame, 0.047, 0, 0.012, false, false).rotation.x = 0.7;
  }
  addMesh(impeller, new THREE.CylinderGeometry(0.023, 0.023, 0.036, 18).rotateX(Math.PI / 2), kit.matStainlessBright, 0, 0, 0.016);

  const heater = new THREE.Group();
  heater.position.set(0.078, bayBot + 0.4, 0.05);
  machine.add(heater);
  addMesh(heater, new RoundedBoxGeometry(0.102, 0.44, 0.07, 2, 0.008), kit.matAluminumFrame, 0, 0.025, -0.02);
  addMesh(heater, new THREE.BoxGeometry(0.08, 0.21, 0.064), kit.matChamberWall, 0, 0, 0.006);
  const matCoil = new THREE.MeshStandardMaterial({ color: 0xb45309, emissive: 0xff7a1a, emissiveIntensity: 0.05, metalness: 0.7, roughness: 0.3 });
  for (let i = -4; i <= 4; i++) addMesh(heater, new THREE.BoxGeometry(0.068, 0.008, 0.05), matCoil, 0, i * 0.02, 0.018, false, false);
  const heaterGlow = new THREE.PointLight(0xff8a2b, 0, 0.5);
  heaterGlow.position.set(0, 0, 0.1);
  heater.add(heaterGlow);

  // ─── Tubing with moving flow beads ───
  const braidTex = kit.makeBraidTex();
  const flows: { path: any[]; pts: any; count: number; speed: number; channel: Channel }[] = [];
  function tube(pts: Vec[], color: number, radius: number, channel: Channel | null, o: { opacity?: number; braided?: boolean; beads?: number; bead?: number } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    const length = curve.getLength();
    let map: any = null;
    if (o.braided) {
      map = braidTex.clone();
      map.repeat.set(Math.round(length * 34), 2);
      map.needsUpdate = true;
      kit.createdTextures.push(map);
    }
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      map,
      transparent: true,
      opacity: o.opacity ?? 0.8,
      roughness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    });
    machine.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, Math.round(length * 70)), radius, 10, false), mat));
    if (channel) {
      const count = o.beads ?? Math.max(5, Math.round(length * 17));
      flows.push({ path: curve.getSpacedPoints(90), pts: createPoints(kit, machine, count, color, o.bead ?? radius * 4), count, speed: 0.34 / length, channel });
    }
  }

  // Disinfectant and deodorizer each keep their own tank, pump and rear delivery tube
  const manifold = wash.toWorld(wash.hoseManifold.x - 0.5, wash.hoseManifold.y, wash.hoseManifold.z);
  tube([[COL_1, 0.575, -0.17], [COL_1 - 0.012, 0.556, -0.04], [COL_1 - 0.016, 0.535, 0.045]], 0x38bdf8, 0.0055, 'S');
  tube([[COL_2, 0.575, -0.17], [COL_2 - 0.012, 0.556, -0.04], [COL_2 - 0.016, 0.535, 0.045]], 0x34d399, 0.0055, 'D');
  tube(
    [[COL_1 + 0.016, 0.535, 0.045], [-0.5, 0.552, 0.07], [-0.563, 0.58, 0], [-0.563, 0.72, -0.28], wash.toWorld(-0.695, 0.02, -0.63), wash.toWorld(-0.695, 1.7, -0.63), wash.toWorld(-0.66, 1.9, -0.63), manifold],
    0x38bdf8,
    0.0065,
    'S'
  );
  tube(
    [[COL_2 + 0.016, 0.535, 0.045], [-0.36, 0.552, 0.06], [-0.406, 0.58, -0.04], [-0.406, 0.74, -0.31], wash.toWorld(-0.64, 0.02, -0.635), wash.toWorld(-0.64, 1.68, -0.635), wash.toWorld(-0.6, 1.86, -0.63), manifold],
    0x34d399,
    0.0065,
    'D'
  );

  // Wash line: clean water, with soap joining it during Wash only
  const inlet = wash.toWorld(wash.headerInlet.x, wash.headerInlet.y, wash.headerInlet.z);
  tube([[COL_1, 0.246, 0.21], [COL_1 - 0.016, 0.21, 0.26], [COL_1 - 0.019, 0.186, 0.282]], 0x7dd3fc, 0.006, 'W');
  tube([[COL_2, 0.246, 0.21], [COL_2 - 0.014, 0.205, 0.255], [COL_2 - 0.015, 0.176, 0.276]], 0xb794f4, 0.005, 'C');
  tube(
    [[COL_1 + 0.019, 0.186, 0.282], [-0.5, 0.214, 0.325], [-0.563, 0.26, 0.325], [-0.563, 0.62, 0.32], [-0.552, 0.82, 0.3], inlet],
    0x7dd3fc,
    0.0085,
    'W',
    { braided: true, opacity: 0.94 }
  );
  tube([[COL_2 + 0.015, 0.176, 0.276], [-0.335, 0.21, 0.335], [-0.46, 0.222, 0.345], [-0.563, 0.3, 0.328]], 0xb794f4, 0.0055, 'C');

  // Dirty water: strainer corner down to the waste tank
  const drain = wash.toWorld(wash.strainer.x, wash.strainer.y - 0.04, wash.strainer.z);
  tube([drain, [drain[0], 0.82, drain[2]], [0.0, 0.7, -0.2], [-0.13, 0.52, -0.02], [-0.17, 0.38, 0.12], [-0.175, 0.3, 0.16]], 0x94a3b8, 0.0105, 'X', { opacity: 0.62, bead: 0.03 });

  // Warm air: fan, heater, rear duct, then the head outlets (and the side bars for the outer dry)
  const air = (y: number): Vec => wash.toWorld(wash.airInlet.x, y, -0.615);
  const ductTop = wash.toWorld(wash.hoseManifold.x + 0.5, wash.hoseManifold.y, wash.hoseManifold.z);
  tube([[0.06, bayBot + 0.15, 0.16], [0.076, bayBot + 0.2, 0.1], [0.078, bayBot + 0.24, 0.04]], 0x94a3b8, 0.026, null, { opacity: 0.9 });
  tube([[0.078, bayBot + 0.62, 0.03], [0.09, 0.79, -0.1], [0.135, 0.83, -0.25], air(0.02), air(0.5), air(1.7), air(1.88), ductTop], 0x9aa9ba, 0.019, 'A', {
    opacity: 0.55,
    bead: 0.036,
  });

  // ─── Electronics compartment ───
  const electronics = new THREE.Group();
  machine.add(electronics);
  const elecX = 0.4;
  const plateZ = -0.02;
  addMesh(machine, new THREE.BoxGeometry(0.016, bayH, depth - 0.08), kit.matAluminumFrame, 0.21, (bayBot + bayTop) / 2, 0);
  addMesh(electronics, new THREE.BoxGeometry(0.35, bayH - 0.05, 0.014), kit.matPerforated, elecX, (bayBot + bayTop) / 2, plateZ);
  for (const y of [0.5, 0.31]) addMesh(electronics, new THREE.BoxGeometry(0.32, 0.022, 0.012), kit.matStainlessBright, elecX, bayBot + y, plateZ + 0.012);
  addMesh(electronics, new THREE.BoxGeometry(0.028, bayH - 0.08, 0.036), kit.matAluminumFrame, 0.25, (bayBot + bayTop) / 2, plateZ + 0.018);

  const led = (parent: any, color: number, x: number, y: number, z: number, r = 0.005) =>
    addMesh(parent, new THREE.SphereGeometry(r, 8, 8), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 }), x, y, z, false, false);
  const matTerminal = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 });

  const esp = new THREE.Group();
  esp.position.set(elecX + 0.02, bayBot + 0.51, plateZ + 0.032);
  electronics.add(esp);
  addMesh(esp, new RoundedBoxGeometry(0.18, 0.125, 0.014, 2, 0.003), new THREE.MeshStandardMaterial({ color: 0x0f5132, roughness: 0.38, metalness: 0.15 }), 0, 0, 0);
  addMesh(esp, new THREE.BoxGeometry(0.102, 0.082, 0.012), kit.matRubberGasket, 0, 0.006, 0.012);
  addMesh(esp, new THREE.BoxGeometry(0.068, 0.056, 0.008), kit.matStainlessBright, 0, 0.014, 0.02);
  for (const x of [-0.072, 0.072]) addMesh(esp, new THREE.BoxGeometry(0.022, 0.102, 0.02), matTerminal, x, 0, 0.014);
  led(esp, 0x38bdf8, -0.034, -0.024, 0.02);
  const espLed = led(esp, 0x22c55e, 0.034, -0.024, 0.02);

  const relay = new THREE.Group();
  relay.position.set(elecX + 0.02, bayBot + 0.31, plateZ + 0.034);
  electronics.add(relay);
  addMesh(relay, new RoundedBoxGeometry(0.215, 0.115, 0.014, 2, 0.003), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.42 }), 0, 0, 0);
  const matRelay = new THREE.MeshPhysicalMaterial({ color: 0x2563eb, roughness: 0.25, clearcoat: 0.4 });
  const relayLeds: any[] = [];
  for (let i = 0; i < 4; i++) {
    const x = -0.069 + i * 0.046;
    addMesh(relay, new RoundedBoxGeometry(0.036, 0.056, 0.034, 2, 0.003), matRelay, x, 0.008, 0.02);
    relayLeds.push(led(relay, 0x22c55e, x, -0.036, 0.012, 0.0045));
  }
  addMesh(relay, new THREE.BoxGeometry(0.185, 0.018, 0.018), matTerminal, 0, 0.046, 0.014);

  const psu = new THREE.Group();
  psu.position.set(elecX + 0.01, bayBot + 0.095, 0.09);
  electronics.add(psu);
  addMesh(psu, new RoundedBoxGeometry(0.25, 0.095, 0.165, 2, 0.004), new THREE.MeshStandardMaterial({ map: kit.perfPsuTex, metalness: 0.8, roughness: 0.26 }), 0, 0, 0);
  addMesh(psu, new THREE.BoxGeometry(0.21, 0.034, 0.024), kit.matRubberGasket, 0, -0.018, 0.088);
  for (let i = 0; i < 7; i++) {
    addMesh(psu, new THREE.CylinderGeometry(0.006, 0.006, 0.008, 10).rotateX(Math.PI / 2), kit.matStainlessBright, -0.08 + i * 0.0265, -0.018, 0.102);
  }
  led(psu, 0x22c55e, 0.098, -0.014, 0.096, 0.0055);

  const cable = (pts: Vec[], color: number) =>
    electronics.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 28, 0.004, 8, false),
        new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
      )
    );
  const { x: px, y: py, z: pz } = psu.position;
  cable([[px - 0.075, py - 0.01, pz + 0.09], [0.27, bayBot + 0.18, 0.05], [relay.position.x - 0.075, relay.position.y + 0.05, relay.position.z + 0.01]], 0xef4444);
  cable([[px - 0.045, py - 0.01, pz + 0.09], [0.285, bayBot + 0.2, 0.04], [esp.position.x - 0.068, esp.position.y - 0.03, esp.position.z + 0.01]], 0x1e293b);
  cable([[esp.position.x + 0.068, esp.position.y - 0.02, esp.position.z + 0.01], [0.515, bayBot + 0.41, 0.03], [relay.position.x + 0.068, relay.position.y + 0.05, relay.position.z + 0.01]], 0xf59e0b);

  // ─── Control signals and DC power, drawn as pulses in the see-through views ───
  const SIGNAL = 0xe08a00;
  const POWER = 0xdc2626;
  const WIRE_POINTS = 26;
  const wires = (
    [
      [esp, relay, SIGNAL, (f) => f.signal],
      [psu, relay, POWER, () => 0.5],
      [psu, esp, POWER, () => 0.5],
      [relay, pumpS.group, SIGNAL, (f) => f.mistS],
      [relay, pumpD.group, SIGNAL, (f) => f.mistD],
      [relay, pumpW.group, SIGNAL, (f) => f.washSpray],
      [relay, pumpC.group, SIGNAL, (f) => f.soap],
      [relay, fan, SIGNAL, (f) => f.fan],
      [relay, heater, SIGNAL, (f) => f.heater],
      [relay, wash.signalTargets.brushMotors, SIGNAL, (f) => f.brushSpin],
      [relay, wash.signalTargets.sweepMotor, SIGNAL, (f) => (f.actuators.sweep ? 1 : 0)],
    ] as [any, any, number, (f: CleaningSimFrame) => number][]
  ).map(([from, to, color, amount], i) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WIRE_POINTS * 3), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }));
    line.frustumCulled = false;
    line.visible = false;
    machine.add(line);
    return { from, to, amount, line, pts: createPoints(kit, machine, 5, color, 0.022), z: -0.1 - i * 0.016 };
  });

  // ─── Camera anchors ───
  setAnchor('disinfectantReservoir', tankS.group, [0.12, 0.06, 1], 0.42);
  setAnchor('deodorizerReservoir', tankD.group, [-0.12, 0.06, 1], 0.42);
  setAnchor('disinfectantPump', pumpS.group, [-0.15, 0.16, 1], 0.3);
  setAnchor('deodorizerPump', pumpD.group, [-0.15, 0.16, 1], 0.3);
  setAnchor('dcFan', fan, [-0.25, 0.14, 1], 0.4);
  setAnchor('heatingElement', heater, [-0.25, 0.1, 1], 0.46);
  setAnchor('esp32', esp, [-0.12, 0.1, 1], 0.36);
  setAnchor('relayModule', relay, [-0.12, 0.1, 1], 0.36);
  setAnchor('powerSupply', psu, [-0.2, 0.24, 1], 0.42);
  setAnchor('sim-water-tank', tankW.group, [-0.2, 0.14, 1], 0.42);
  setAnchor('sim-soap-tank', tankC.group, [-0.2, 0.14, 1], 0.42);
  setAnchor('sim-wash-pump', pumpW.group, [-0.2, 0.14, 1], 0.3);
  setAnchor('sim-dosing-pump', pumpC.group, [-0.2, 0.14, 1], 0.3);
  setAnchor('sim-waste-tank', waste, [-0.25, 0.4, 1], 0.42);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const p = new THREE.Vector3();

  /** Wires run back from each part, across a hidden plane, and forward to the next part. */
  function wirePoint(u: number, z: number, out: any) {
    if (u < 0.2) return out.set(a.x, a.y, a.z + (z - a.z) * (u / 0.2));
    if (u > 0.8) return out.set(b.x, b.y, z + (b.z - z) * ((u - 0.8) / 0.2));
    const t = (u - 0.2) / 0.6;
    return t < 0.5 ? out.set(a.x + (b.x - a.x) * t * 2, a.y, z) : out.set(b.x, a.y + (b.y - a.y) * (t - 0.5) * 2, z);
  }

  const update = (frame: CleaningSimFrame, dt: number, clock: number, o: { signals: boolean; ambient: number }) => {
    const amounts: Record<Channel, number> = {
      S: frame.mistS,
      D: frame.mistD,
      W: frame.washSpray,
      C: frame.soap,
      X: frame.drain,
      A: frame.fan,
    };
    for (const f of flows) {
      if (!showPoints(f.pts, Math.max(amounts[f.channel], o.ambient), 1)) continue;
      const arr = f.pts.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < f.count; i++) {
        const at = ((i / f.count + clock * f.speed) % 1) * 90;
        const k = Math.min(89, Math.floor(at));
        p.copy(f.path[k]).lerp(f.path[k + 1], at - k);
        p.toArray(arr, i * 3);
      }
      f.pts.geometry.attributes.position.needsUpdate = true;
    }

    impeller.rotation.z -= dt * 26 * frame.fan;
    matCoil.emissiveIntensity = 0.05 + frame.heater * 2.4;
    heaterGlow.intensity = frame.heater * 0.9;
    pumpS.headMat.emissiveIntensity = 0.12 + frame.mistS * 1.3;
    pumpD.headMat.emissiveIntensity = 0.12 + frame.mistD * 1.3;
    pumpW.headMat.emissiveIntensity = 0.12 + frame.washSpray * 1.1;
    pumpC.headMat.emissiveIntensity = 0.12 + frame.soap * 1.3;
    tankS.liquid.emissiveIntensity = 0.1 + frame.mistS * 0.5;
    tankD.liquid.emissiveIntensity = 0.1 + frame.mistD * 0.5;
    tankW.liquid.emissiveIntensity = 0.1 + frame.washSpray * 0.4;
    tankC.liquid.emissiveIntensity = 0.1 + frame.soap * 0.4;
    espLed.material.emissiveIntensity = frame.active && Math.floor(clock * 3) % 2 ? 0.3 : 2.2;
    [Math.max(frame.mistS, frame.mistD), frame.washSpray, frame.brushSpin, frame.fan].forEach((v, i) => {
      relayLeds[i].material.emissiveIntensity = 0.2 + v * 2.6;
    });

    for (const w of wires) {
      w.line.visible = o.signals;
      const amount = o.signals ? Math.max(w.amount(frame), o.ambient * 0.8) : 0;
      const moving = showPoints(w.pts, amount, 1);
      if (!o.signals) continue;
      w.from.getWorldPosition(a);
      w.to.getWorldPosition(b);
      const arr = w.line.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < WIRE_POINTS; i++) wirePoint(i / (WIRE_POINTS - 1), w.z, p).toArray(arr, i * 3);
      w.line.geometry.attributes.position.needsUpdate = true;
      w.line.material.opacity = 0.22 + amount * 0.5;
      if (!moving) continue;
      const dots = w.pts.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < 5; i++) wirePoint((i / 5 + clock * 0.35) % 1, w.z, p).toArray(dots, i * 3);
      w.pts.geometry.attributes.position.needsUpdate = true;
    }
  };

  return { anchors, update, electronics, fanX: fan.position.x, fanY: fan.position.y };
}
