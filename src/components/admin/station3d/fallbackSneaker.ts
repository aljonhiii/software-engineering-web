/**
 * Procedural sneaker, used only when /models/kixcleen-sneaker.glb cannot be loaded.
 */
import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import type { StationKit } from './stationKit';

export function createFallbackSneaker(kit: StationKit, isRightFoot = false) {
  const { trackTex, powderRough, matRubberGasket } = kit;

  /**
   * High-detail athletic sneaker outsole tread texture (rendered on the front-facing shoe bottom!).
   * Top of canvas = Heel, Bottom of canvas = Rounded Toe Cap.
   * Features crisp white perimeter cupsole border, charcoal rubber herringbone traction zones,
   * light-grey flex channels, KixCleen sky-blue midfoot torsion bridge, and forefoot pivot ring.
   */
  function makeOutsoleTreadTex(mirror = false) {
    const W_S = 256;
    const H_S = 512;
    const c = document.createElement('canvas');
    c.width = W_S;
    c.height = H_S;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, W_S, H_S);

    if (mirror) {
      ctx.translate(W_S, 0);
      ctx.scale(-1, 1);
    }

    // Anatomical footprint clip path (Heel at top y=24, Toe at bottom y=492)
    const traceSole = (inset: number) => {
      const m = inset;
      ctx.beginPath();
      ctx.moveTo(128, 16 + m); // top heel apex
      ctx.bezierCurveTo(188 - m, 18 + m, 206 - m, 74, 194 - m, 152); // right heel wall
      ctx.bezierCurveTo(182 - m, 204, 184 - m, 244, 208 - m, 298); // midfoot arch curve
      ctx.bezierCurveTo(234 - m, 360, 232 - m, 434, 186 - m, 476 - m); // forefoot lateral flare
      ctx.bezierCurveTo(156, 502 - m, 94, 500 - m, 64 + m, 472 - m); // rounded toe cap
      ctx.bezierCurveTo(26 + m, 430, 28 + m, 354, 48 + m, 294); // forefoot medial curve
      ctx.bezierCurveTo(64 + m, 240, 68 + m, 200, 56 + m, 150); // inner arch waist
      ctx.bezierCurveTo(44 + m, 76, 66 + m, 18 + m, 128, 16 + m);
      ctx.closePath();
    };

    // 1) Crisp sculpted white cupsole rim
    traceSole(0);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 2) Inner slate-grey midsole base plate
    ctx.save();
    traceSole(12);
    ctx.clip();
    ctx.fillStyle = '#d8e0e8';
    ctx.fillRect(0, 0, W_S, H_S);

    // 3) Dark charcoal high-traction heel pad (top) with chevron lugs
    ctx.fillStyle = '#243140';
    ctx.beginPath();
    ctx.roundRect(42, 26, 172, 138, 48);
    ctx.fill();

    ctx.strokeStyle = '#d8e0e8';
    ctx.lineWidth = 5;
    for (let y = 52; y <= 148; y += 22) {
      ctx.beginPath();
      ctx.moveTo(54, y + 10);
      ctx.lineTo(128, y - 6);
      ctx.lineTo(202, y + 10);
      ctx.stroke();
    }
    // Heel shock cutout window with cyan core
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(128, 86, 20, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10394f';
    ctx.beginPath();
    ctx.ellipse(128, 86, 11, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4) Midfoot Arch Torsion Shank Bridge (KixCleen Petrol Navy + Sky Cyan)
    ctx.fillStyle = '#152e45';
    ctx.beginPath();
    ctx.roundRect(74, 178, 108, 92, 24);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(96, 192);
    ctx.lineTo(128, 224);
    ctx.lineTo(160, 192);
    ctx.moveTo(96, 256);
    ctx.lineTo(128, 224);
    ctx.lineTo(160, 256);
    ctx.stroke();

    // 5) Dark charcoal forefoot traction rubber pad with flex grooves & concentric pivot ring!
    ctx.fillStyle = '#243140';
    ctx.beginPath();
    ctx.roundRect(26, 282, 204, 206, 62);
    ctx.fill();

    // Horizontal anatomical forefoot flex grooves
    ctx.strokeStyle = '#d8e0e8';
    ctx.lineWidth = 6;
    for (const fy of [318, 366, 414, 454]) {
      ctx.beginPath();
      ctx.moveTo(30, fy - 6);
      ctx.quadraticCurveTo(128, fy + 14, 226, fy - 6);
      ctx.stroke();
    }
    // Herringbone cross ribs in forefoot
    ctx.strokeStyle = '#38495c';
    ctx.lineWidth = 4;
    for (let x = 52; x <= 204; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 286);
      ctx.lineTo(x, 482);
      ctx.stroke();
    }
    // Concentric Pivot Circle (ball of foot)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(146, 366, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(146, 366, 15, 0, Math.PI * 2);
    ctx.stroke();

    // Toe-tip textured bumper cap at bottom
    ctx.fillStyle = '#18222e';
    ctx.beginPath();
    ctx.ellipse(126, 476, 56, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const outsoleTexLeft = makeOutsoleTreadTex(false);
  const outsoleTexRight = makeOutsoleTreadTex(true);

  /**
   * Builds a hyper-realistic athletic sneaker lying FLAT LENGTHWISE on the moving tray:
   *  - Outsole DOWN (-Y) resting directly on the slotted stainless drainage grate over the sole brush
   *  - Rounded Toe Cap pointing FORWARD (+Z toward front glass door)
   *  - Heel Counter toward the BACK (-Z)
   *  - Padded dark-navy ankle opening, tongue, and 6 crisscrossed white laces facing STRAIGHT UP (+Y)
   */
  function createFlatHorizontalSneaker(isRightFoot = false) {
    const g = new THREE.Group();

    const matUpperWhite = new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fb,
      roughness: 0.42,
      roughnessMap: powderRough,
      metalness: 0.02,
      clearcoat: 0.14,
    });
    const matGreySuede = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.84 });
    const matDarkNavy = new THREE.MeshStandardMaterial({ color: 0x132840, roughness: 0.62 });
    const matSkyAccent = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.34, metalness: 0.08 });
    const matChunkyMidsole = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.38, clearcoat: 0.1 });
    const matDarkOutsole = new THREE.MeshStandardMaterial({ color: 0x243140, roughness: 0.8 });
    const matLaceWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
    // Mirror flag inverted to compensate for the 180° Y rotation that faces the toe toward +Z
    const mirrorFoot = !isRightFoot;
    const matSoleFace = new THREE.MeshStandardMaterial({
      map: mirrorFoot ? outsoleTexRight : outsoleTexLeft,
      transparent: false,
      alphaTest: 0.45,
      roughness: 0.72,
      metalness: 0.04,
    });

    const sphereScaled = (r: number, sx: number, sy: number, sz: number) => {
      const sg = new THREE.SphereGeometry(r, 20, 14);
      sg.scale(sx, sy, sz);
      return sg;
    };

    const makeFootprintShape = (inset = 0, mirror = false) => {
      const s = new THREE.Shape();
      const mx = (v: number) => (mirror ? -v : v);
      const m = inset;
      s.moveTo(mx(0.0), 0.146 - m);
      s.bezierCurveTo(mx(0.038 - m), 0.145 - m, mx(0.048 - m), 0.112, mx(0.041 - m), 0.062);
      s.bezierCurveTo(mx(0.036 - m), 0.025, mx(0.038 - m), -0.006, mx(0.052 - m), -0.046);
      s.bezierCurveTo(mx(0.062 - m), -0.088, mx(0.058 - m), -0.132, mx(0.032 - m), -0.149 + m);
      s.bezierCurveTo(mx(0.012), -0.160 + m, mx(-0.020), -0.158 + m, mx(-0.038 + m), -0.142 + m);
      s.bezierCurveTo(mx(-0.058 + m), -0.120, mx(-0.056 + m), -0.074, mx(-0.044 + m), -0.038);
      s.bezierCurveTo(mx(-0.033 + m), -0.002, mx(-0.032 + m), 0.028, mx(-0.040 + m), 0.064);
      s.bezierCurveTo(mx(-0.048 + m), 0.110, mx(-0.036 + m), 0.145 - m, mx(0.0), 0.146 - m);
      return s;
    };

    const footprintGroup = new THREE.Group();

    const midsoleGeo = new THREE.ExtrudeGeometry(makeFootprintShape(0.0, mirrorFoot), {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.004,
      bevelSegments: 4,
    });
    midsoleGeo.translate(0, 0, -0.036);
    const midsoleMesh = new THREE.Mesh(midsoleGeo, matChunkyMidsole);
    midsoleMesh.castShadow = true;
    midsoleMesh.receiveShadow = true;
    footprintGroup.add(midsoleMesh);

    const outsoleRimGeo = new THREE.ExtrudeGeometry(makeFootprintShape(0.003, mirrorFoot), {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.002,
      bevelSegments: 3,
    });
    outsoleRimGeo.translate(0, 0, 0.001);
    footprintGroup.add(new THREE.Mesh(outsoleRimGeo, matDarkOutsole));

    const soleFacePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.122, 0.304), matSoleFace);
    soleFacePlane.position.set(0, -0.005, 0.0112);
    footprintGroup.add(soleFacePlane);

    const upperBodyGeo = new THREE.ExtrudeGeometry(makeFootprintShape(0.005, mirrorFoot), {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.006,
      bevelSegments: 4,
    });
    upperBodyGeo.translate(0, 0, -0.095);
    const upperBody = new THREE.Mesh(upperBodyGeo, matUpperWhite);
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    footprintGroup.add(upperBody);

    const toeVampDome = new THREE.Mesh(sphereScaled(0.048, 0.96, 1.24, 0.86), matUpperWhite);
    toeVampDome.position.set(0, -0.088, -0.072);
    footprintGroup.add(toeVampDome);

    const toeGuard = new THREE.Mesh(sphereScaled(0.046, 0.98, 0.85, 0.65), matGreySuede);
    toeGuard.position.set(0, -0.122, -0.048);
    footprintGroup.add(toeGuard);

    const heelCounter = new THREE.Mesh(sphereScaled(0.046, 0.96, 0.92, 0.82), matGreySuede);
    heelCounter.position.set(0, 0.105, -0.068);
    footprintGroup.add(heelCounter);

    for (const sx of [-0.052, 0.052]) {
      const s1 = new THREE.Mesh(new RoundedBoxGeometry(0.007, 0.105, 0.018, 2, 0.003), matDarkNavy);
      s1.position.set(sx, 0.008, -0.062);
      s1.rotation.x = 0.24;
      footprintGroup.add(s1);
      const s2 = new THREE.Mesh(new RoundedBoxGeometry(0.008, 0.082, 0.009, 2, 0.002), matSkyAccent);
      s2.position.set(sx * 1.015, 0.004, -0.048);
      s2.rotation.x = 0.24;
      footprintGroup.add(s2);
      const heelPod = new THREE.Mesh(new RoundedBoxGeometry(0.007, 0.058, 0.012, 2, 0.003), matSkyAccent);
      heelPod.position.set(sx * 1.03, 0.074, -0.018);
      footprintGroup.add(heelPod);
    }

    // Upward-facing (+Y after orientation transform) Padded Dark-Navy Ankle Opening, Tongue & 6 White Laces
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 10, 20), matDarkNavy);
    collarRing.scale.set(0.95, 1.18, 1.0);
    collarRing.position.set(0, 0.088, -0.105);
    footprintGroup.add(collarRing);

    const collarCavity = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.028, 0.042, 16).rotateX(Math.PI / 2), matRubberGasket);
    collarCavity.scale.set(0.92, 1.12, 1.0);
    collarCavity.position.set(0, 0.088, -0.095);
    footprintGroup.add(collarCavity);

    const tongue = new THREE.Mesh(new RoundedBoxGeometry(0.054, 0.098, 0.018, 2, 0.006), matDarkNavy);
    tongue.position.set(0, -0.012, -0.106);
    tongue.rotation.x = -0.32;
    footprintGroup.add(tongue);

    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const ly = 0.022 - t * 0.076;
      const lz = -0.114 + t * 0.024;
      for (const diag of [-1, 1]) {
        const lace = new THREE.Mesh(new RoundedBoxGeometry(0.064, 0.008, 0.006, 2, 0.002), matLaceWhite);
        lace.position.set(0, ly, lz - (diag > 0 ? 0.002 : 0));
        lace.rotation.z = diag * 0.25;
        footprintGroup.add(lace);
      }
    }

    // Rotate footprint flat: sole down (-Y), toe forward (+Z toward glass door), ankle opening straight UP (+Y)!
    footprintGroup.rotation.order = 'YXZ';
    footprintGroup.rotation.set(Math.PI / 2, Math.PI, 0);
    footprintGroup.position.set(0, 0.011, 0);
    g.add(footprintGroup);
    return g;
  }

  return createFlatHorizontalSneaker(isRightFoot);
}
