/**
 * Modular Real-Time Three.js PBR Studio Engine for KixCleen ShoeCareStation.
 *
 * Uses the vendored MIT Three.js r170 ES runtime in ./vendor/ (zero CDN dependency,
 * zero React 19 peer conflicts, <700KB total). Features the UPDATED ShoeCareStation
 * hardware architecture while strictly preserving KixCleen's signature soft-brush design
 * and industrial studio visual identity:
 *  - Moving Tray + Slotted Stainless Drainage Grate driven front-to-back by a rear rack motor
 *  - 2 Photorealistic 3D Athletic Sneakers (/models/kixcleen-sneaker.glb) lying flat lengthwise
 *    (sole down, toe toward front glass door, ankle opening & laces facing UP), held by 4 padded
 *    end clamps and 2 hinged retractable collar hoods
 *  - Preserved KixCleen Plush Soft Brushes (exact unchanged warm-cream & sky-blue helical
 *    microfiber design): 3 upright brushes mounted on a fixed overhead stainless cross-beam
 *    at preserved X-lanes (no brush beneath the shoes — unobstructed grate drainage into drip tray)
 *  - Low Side-Wall Wash Nozzle Rows (5 per side = 10 flat-fan nozzles, clean & rinse cycles)
 *  - Rear-Post Lowering Sanitize, Deodorize & Warm-Air Head descending into upward shoe openings
 *  - Under-Grate Drip Tray -> Drain Line -> Inline Mesh Strainer -> Waste Tank + Float Switch
 *  - Lower Engineering Bay: 3 Separate Reservoirs (TANK S/D, TANK C, TANK W) with Level Switches,
 *    4 DC Pumps (P-S, P-D, P-C, P-W), DC Drying Fan + PTC Heater + Rear Vertical Air Duct,
 *    and Separated Electronics Bay (ESP32, Relay/MOSFET Module, 12V Power Supply)
 *  - Upgraded 4-stage cleaning simulation with animated fluid-tube flow beads, side-wall spray
 *    droplets, open-grate runoff droplets, swirling fine-mist clouds & warm-air drying streams.
 */

import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import type { StageView } from '../hardware';
import type { CleaningSimFrame } from './cleaningSimulation';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StationSceneController {
  setView: (view: StageView) => void;
  applySimulation: (frame: CleaningSimFrame, dt: number) => void;
  renderOnce: () => void;
  resize: (width: number, height: number) => void;
  getProjectedTargets: () => {
    targets: Record<string, { xPct: number; yPct: number }>;
    simulated: Record<string, { xPct: number; yPct: number }>;
  };
  dispose: () => void;
}

export async function createStationScene(
  canvas: HTMLCanvasElement,
  initialView: StageView = 'exterior',
  preserveDrawingBuffer = false
): Promise<StationSceneController> {
  const rand = mulberry32(20261209);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ECEEEF');

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.74;
  roomEnv.dispose();

  // Exact 1400/1640 aspect ratio studio camera — matches static PNGs 1:1
  const camera = new THREE.PerspectiveCamera(26.0, 1400 / 1640, 0.1, 50);
  camera.position.set(-1.38, 1.24, 5.48);
  camera.lookAt(0.01, 1.01, 0.0);
  camera.updateMatrixWorld();

  // ─── Studio 4-Point Product Lighting ───
  scene.add(new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.56));

  const keyLight = new THREE.DirectionalLight(0xfffdf8, 1.95);
  keyLight.position.set(2.6, 5.0, 4.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 16;
  keyLight.shadow.camera.left = -2.3;
  keyLight.shadow.camera.right = 2.3;
  keyLight.shadow.camera.top = 2.9;
  keyLight.shadow.camera.bottom = -0.5;
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.014;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.96);
  rimLight.position.set(-3.8, 3.0, -2.0);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xf1f5f9, 0.66);
  fillLight.position.set(-2.6, 1.4, 3.5);
  scene.add(fillLight);

  // ─── Procedural Studio Canvas Textures ───
  const createdTextures: any[] = [];
  const trackTex = (t: any) => {
    createdTextures.push(t);
    return t;
  };

  function makeBrushedMetalTex(
    bg = '#cbd5e1',
    streak = 'rgba(255,255,255,0.16)',
    dark = 'rgba(15,23,42,0.09)',
    vertical = false
  ) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1100; i++) {
      ctx.fillStyle = i % 2 === 0 ? streak : dark;
      if (vertical) ctx.fillRect(rand() * 256, 0, rand() * 1.2 + 0.4, 256);
      else ctx.fillRect(0, rand() * 256, 256, rand() * 1.2 + 0.4);
    }
    const t = trackTex(new THREE.CanvasTexture(c));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makePowderCoatRoughTex() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#787878';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2500; i++) {
      const v = 102 + Math.floor(rand() * 42);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * 128, rand() * 128, 2, 2);
    }
    const t = trackTex(new THREE.CanvasTexture(c));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 4);
    return t;
  }

  function makePerforatedTex(bgHex = '#94a3b8', holeHex = '#1e293b', cols = 28, rows = 28) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = holeHex;
    const dx = 256 / cols;
    const dy = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const ox = (r % 2) * (dx * 0.5);
        ctx.beginPath();
        ctx.arc((col + 0.5) * dx + ox, (r + 0.5) * dy, dx * 0.27, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const t = trackTex(new THREE.CanvasTexture(c));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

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

  /** Multi-layer fur-shell texture for plush, natural horsehair & KixCleen microfiber rollers */
  function makePlushFurShellTex(layerNorm: number) {
    const W_T = 256;
    const H_T = 512;
    const c = document.createElement('canvas');
    c.width = W_T;
    c.height = H_T;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, W_T, H_T);

    // Natural root-to-tip ambient occlusion so cylindrical brushes have crisp 3D depth & never wash out
    const ao = 0.62 + 0.36 * layerNorm;
    const isCore = layerNorm < 0.05;
    const isInner = layerNorm < 0.25;
    if (isCore) {
      ctx.fillStyle = '#8b7f70';
      ctx.fillRect(0, 0, W_T, H_T);
    } else if (isInner) {
      ctx.fillStyle = 'rgba(168,157,143,0.88)';
      ctx.fillRect(0, 0, W_T, H_T);
    }

    const tuftRows = 46;
    const tuftCols = 26;
    const rowH = H_T / tuftRows;
    const colW = W_T / tuftCols;

    for (let r = 0; r < tuftRows; r++) {
      const yCenter = (r + 0.5) * rowH;
      for (let col = 0; col < tuftCols; col++) {
        const xCenter = ((col + (r % 2) * 0.5) * colW) % W_T;
        const helixPhase = (((xCenter / W_T) * 2.0 + (yCenter / H_T) * 3.5) % 1.0 + 1.0) % 1.0;
        const isBlueZone = helixPhase > 0.68 && helixPhase < 0.94;

        const grooveFade = Math.abs(((r + col * 0.25) % 2) - 1);
        const tuftAlpha = isCore
          ? 0.98
          : isInner
          ? 0.92
          : Math.max(0.24, (1.0 - layerNorm * 0.52) * (0.78 + 0.22 * grooveFade));
        const strands = isCore ? 12 : Math.max(6, Math.round(12 - layerNorm * 5));

        for (let s = 0; s < strands; s++) {
          const sx = xCenter + (rand() - 0.5) * colW * (1.1 + layerNorm * 0.45);
          const sy = yCenter + (rand() - 0.5) * rowH * (0.85 + layerNorm * 0.38);
          const len = (6.5 + rand() * 9) * (0.85 + layerNorm * 0.3);
          const slant = (rand() - 0.5) * 3.0;

          let cr: number;
          let cg: number;
          let cb: number;
          const tone = 0.86 + rand() * 0.2;
          if (isBlueZone) {
            cr = Math.min(232, Math.round(86 * ao * tone));
            cg = Math.min(242, Math.round(172 * ao * tone));
            cb = Math.min(252, Math.round(226 * ao * tone));
          } else {
            cr = Math.min(244, Math.round(220 * ao * tone));
            cg = Math.min(238, Math.round(207 * ao * tone));
            cb = Math.min(226, Math.round(189 * ao * tone));
          }

          ctx.strokeStyle = `rgba(${cr},${cg},${cb},${tuftAlpha.toFixed(3)})`;
          ctx.lineWidth = isCore ? 2.0 : Math.max(0.95, 1.85 - layerNorm * 0.72);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx - len * 0.5, sy - slant * 0.5);
          ctx.lineTo(sx + len * 0.5, sy + slant * 0.5);
          ctx.stroke();
        }
      }
    }

    const t = trackTex(new THREE.CanvasTexture(c));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const FUR_LAYERS = 6;
  const furShellMaterials: any[] = [];
  for (let i = 0; i < FUR_LAYERS; i++) {
    const ln = i / (FUR_LAYERS - 1);
    furShellMaterials.push(
      new THREE.MeshPhysicalMaterial({
        map: makePlushFurShellTex(ln),
        transparent: i > 1,
        alphaTest: i <= 1 ? 0 : 0.08,
        roughness: 0.88,
        metalness: 0.0,
        sheen: 0.78,
        sheenColor: new THREE.Color(0xf8fafc),
        sheenRoughness: 0.62,
        depthWrite: i <= 2,
        side: i <= 1 ? THREE.FrontSide : THREE.DoubleSide,
      })
    );
  }

  function makeGlassReflectionTex() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 384;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 384);
    ctx.save();
    ctx.translate(128, 192);
    ctx.rotate(-0.46);
    const g1 = ctx.createLinearGradient(-160, 0, 160, 0);
    g1.addColorStop(0.0, 'rgba(255,255,255,0)');
    g1.addColorStop(0.16, 'rgba(255,255,255,0.12)');
    g1.addColorStop(0.26, 'rgba(255,255,255,0.03)');
    g1.addColorStop(0.55, 'rgba(255,255,255,0)');
    g1.addColorStop(0.65, 'rgba(255,255,255,0.07)');
    g1.addColorStop(0.71, 'rgba(255,255,255,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(-230, -300, 460, 600);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(2, 2, 252, 380);
    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeMistPlumeTex() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 128, 256);
    for (let y = 4; y < 240; y += 3) {
      const t = y / 240;
      const halfW = 6 + t * 44;
      const alpha = (1 - t) * (1 - t * 0.65) * 0.14;
      const rg = ctx.createRadialGradient(64, y, 1, 64, y, halfW);
      rg.addColorStop(0, `rgba(224,242,254,${alpha})`);
      rg.addColorStop(0.55, `rgba(186,230,253,${alpha * 0.55})`);
      rg.addColorStop(1, 'rgba(186,230,253,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(64 - halfW, y - 8, halfW * 2, 16);
    }
    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeTouchscreenTex() {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 510;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 510);
    g.addColorStop(0, '#0c1d2c');
    g.addColorStop(1, '#07111b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 384, 510);

    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, 384, 8);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('KIXCLEEN', 26, 40);

    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(296, 34, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('LOCKED', 358, 39);

    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(26, 56);
    ctx.lineTo(358, 56);
    ctx.stroke();

    const cx = 192;
    const cy = 196;
    const rad = 82;
    ctx.strokeStyle = 'rgba(56,189,248,0.16)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.72);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('93s', cx, cy + 10);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '600 14px sans-serif';
    ctx.fillText('REMAINING', cx, cy + 34);

    ctx.fillStyle = 'rgba(14,165,233,0.18)';
    ctx.beginPath();
    ctx.roundRect(42, 314, 300, 42, 21);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('SOFT-BRUSH + MIST CARE', cx, 340);

    const drawPill = (x: number, y: number, w: number, label: string, val: string, col: string) => {
      ctx.fillStyle = 'rgba(30,41,59,0.85)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, 56, 10);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10px sans-serif';
      ctx.fillText(label, x + w / 2, y + 20);
      ctx.fillStyle = col;
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(val, x + w / 2, y + 42);
    };
    drawPill(26, 384, 158, 'MIST NOZZLES', 'ACTIVE · 4X', '#38bdf8');
    drawPill(200, 384, 158, 'NEXT STAGE', 'WARM DRYER', '#34d399');

    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeNameplateTex() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#152536';
    ctx.beginPath();
    ctx.roundRect(0, 0, 512, 128, 18);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(4, 4, 504, 120, 15);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 italic 46px sans-serif';
    ctx.fillText('Kix', 34, 72);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('Cleen', 112, 72);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('SHOE CARE STATION · SOFT-BRUSH II', 34, 104);
    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeTankLabelTex(code: string, title: string, colorHex: string) {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 192;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 384, 192);
    ctx.fillStyle = 'rgba(15,23,42,0.58)';
    ctx.font = 'bold 14px monospace';
    ['5.0L', '4.0L', '3.0L', '2.0L', '1.0L'].forEach((lbl, idx) => {
      const y = 20 + idx * 36;
      ctx.fillRect(28, y, 20, 2.5);
      ctx.fillText(lbl, 54, y + 5);
    });
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.roundRect(112, 50, 166, 84, 9);
    ctx.fill();
    ctx.fillStyle = colorHex;
    ctx.fillRect(112, 50, 166, 14);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(code, 126, 90);
    ctx.fillStyle = '#475569';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(title, 126, 112);
    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeSoftFloorShadowTex() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);
    const gCast = ctx.createRadialGradient(215, 248, 32, 215, 248, 232);
    gCast.addColorStop(0.0, 'rgba(15,23,42,0.23)');
    gCast.addColorStop(0.45, 'rgba(15,23,42,0.11)');
    gCast.addColorStop(0.8, 'rgba(15,23,42,0.03)');
    gCast.addColorStop(1.0, 'rgba(15,23,42,0)');
    ctx.fillStyle = gCast;
    ctx.fillRect(0, 0, 512, 512);

    const gTight = ctx.createRadialGradient(268, 260, 25, 268, 260, 160);
    gTight.addColorStop(0.0, 'rgba(15,23,42,0.30)');
    gTight.addColorStop(0.65, 'rgba(15,23,42,0.11)');
    gTight.addColorStop(1.0, 'rgba(15,23,42,0)');
    ctx.fillStyle = gTight;
    ctx.fillRect(0, 0, 512, 512);
    return trackTex(new THREE.CanvasTexture(c));
  }

  // ─── PBR Materials ───
  const powderRough = makePowderCoatRoughTex();
  const brushedLightTex = makeBrushedMetalTex('#d6dde6', 'rgba(255,255,255,0.18)', 'rgba(15,23,42,0.08)');
  const brushedChamberTex = makeBrushedMetalTex('#172636', 'rgba(255,255,255,0.05)', 'rgba(7,14,24,0.20)', true);
  const brushedDarkTex = makeBrushedMetalTex('#1d3142', 'rgba(255,255,255,0.08)', 'rgba(7,14,24,0.18)');
  const perfSteelTex = makePerforatedTex('#94a3b8', '#1e293b', 28, 28);
  const perfPsuTex = makePerforatedTex('#cbd5e1', '#334155', 22, 14);
  const glassReflTex = makeGlassReflectionTex();
  const mistPlumeTex = makeMistPlumeTex();

  const matPowderWhite = new THREE.MeshPhysicalMaterial({
    color: 0xf4f6f9,
    roughness: 0.36,
    roughnessMap: powderRough,
    metalness: 0.1,
    clearcoat: 0.14,
    clearcoatRoughness: 0.32,
  });
  const matCutawayGhost = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.08,
    roughness: 0.12,
    metalness: 0.05,
    depthWrite: false,
  });
  const matAluminumFrame = new THREE.MeshStandardMaterial({
    map: brushedLightTex,
    color: 0xd5dde6,
    metalness: 0.8,
    roughness: 0.25,
  });
  const matStainlessBright = new THREE.MeshStandardMaterial({
    map: brushedLightTex,
    color: 0xf1f5f9,
    metalness: 0.92,
    roughness: 0.16,
  });
  const matHangerPetrol = new THREE.MeshPhysicalMaterial({
    color: 0x1e3a52,
    metalness: 0.62,
    roughness: 0.28,
    clearcoat: 0.22,
  });
  const matMotorBody = new THREE.MeshStandardMaterial({
    map: brushedDarkTex,
    color: 0x26384a,
    metalness: 0.74,
    roughness: 0.28,
  });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.88, roughness: 0.22 });
  const matCopper = new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 0.86, roughness: 0.26 });
  const matFasciaPetrol = new THREE.MeshPhysicalMaterial({
    map: brushedDarkTex,
    color: 0x1b3042,
    metalness: 0.48,
    roughness: 0.34,
    clearcoat: 0.18,
  });
  const matChamberWall = new THREE.MeshStandardMaterial({
    map: brushedChamberTex,
    color: 0x18293a,
    metalness: 0.4,
    roughness: 0.44,
  });
  const matRubberGasket = new THREE.MeshStandardMaterial({ color: 0x181c22, metalness: 0.06, roughness: 0.84 });
  const matPolymerSlate = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.14, roughness: 0.46 });
  const matPerforated = new THREE.MeshStandardMaterial({ map: perfSteelTex, metalness: 0.74, roughness: 0.32 });
  const matSeamDark = new THREE.MeshBasicMaterial({ color: 0x334155 });

  // Dynamic emissive indicator materials for actuator/pump feedback during visual simulation
  const makeStatusLedMat = (baseHex: number, emissiveHex: number) =>
    new THREE.MeshStandardMaterial({
      color: baseHex,
      emissive: emissiveHex,
      emissiveIntensity: 0.25,
      metalness: 0.3,
      roughness: 0.28,
    });
  const trayMotorLedMat = makeStatusLedMat(0x38bdf8, 0x0284c7);
  const headActuatorLedMat = makeStatusLedMat(0x38bdf8, 0x0284c7);

  // Floor Contact Shadow
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 2.2),
    new THREE.MeshBasicMaterial({ map: makeSoftFloorShadowTex(), transparent: true, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(-0.08, 0.002, -0.02);
  scene.add(contactShadow);

  // ─── Root Machine Assembly ───
  const machine = new THREE.Group();
  scene.add(machine);

  const CW = 1.24;
  const CH = 1.94;
  const CD = 0.68;
  const Y0 = 0.06;
  const SPLIT_Y = 0.86;
  const SPLIT_X = 0.21;
  const postT = 0.042;

  const exteriorPanels: any[] = [];
  const addMesh = (
    parent: any,
    geo: any,
    mat: any,
    x: number,
    y: number,
    z: number,
    cast = true,
    recv = true
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    parent.add(m);
    return m;
  };

  // 1. Leveling Feet
  for (const fx of [-0.51, 0.51]) {
    for (const fz of [-0.25, 0.25]) {
      addMesh(machine, new THREE.CylinderGeometry(0.045, 0.05, 0.032, 20), matRubberGasket, fx, 0.016, fz, false, true);
      addMesh(machine, new THREE.CylinderGeometry(0.018, 0.018, 0.036, 14), matStainlessBright, fx, 0.044, fz, false, true);
    }
  }

  // 2. Structural Brushed Aluminum Frame Skeleton
  for (const px of [-CW / 2 + postT / 2, CW / 2 - postT / 2]) {
    for (const pz of [-CD / 2 + postT / 2, CD / 2 - postT / 2]) {
      addMesh(machine, new RoundedBoxGeometry(postT, CH, postT, 2, 0.006), matAluminumFrame, px, Y0 + CH / 2, pz);
    }
  }
  for (const by of [Y0 + postT / 2, SPLIT_Y, Y0 + CH - postT / 2]) {
    for (const bz of [-CD / 2 + postT / 2, CD / 2 - postT / 2]) {
      addMesh(machine, new RoundedBoxGeometry(CW, postT, postT, 2, 0.005), matAluminumFrame, 0, by, bz);
    }
  }
  for (const bx of [-CW / 2 + postT / 2, CW / 2 - postT / 2]) {
    for (const by of [Y0 + postT / 2, SPLIT_Y, Y0 + CH - postT / 2]) {
      addMesh(machine, new RoundedBoxGeometry(postT, postT, CD - postT * 1.5, 2, 0.005), matAluminumFrame, bx, by, 0);
    }
  }

  const upperH = Y0 + CH - postT - (SPLIT_Y + postT / 2);
  const upperCenterY = SPLIT_Y + postT / 2 + upperH / 2;
  addMesh(machine, new RoundedBoxGeometry(0.038, upperH + 0.02, postT, 2, 0.005), matAluminumFrame, SPLIT_X, upperCenterY, CD / 2 - postT / 2);

  addMesh(machine, new THREE.BoxGeometry(CW - 0.05, 0.022, CD - 0.05), matAluminumFrame, 0, SPLIT_Y, 0);
  addMesh(machine, new THREE.BoxGeometry(CW - 0.05, 0.024, CD - 0.05), matAluminumFrame, 0, Y0 + 0.028, 0);
  addMesh(machine, new RoundedBoxGeometry(CW - 0.01, 0.024, CD - 0.01, 2, 0.006), matPowderWhite, 0, Y0 + CH + 0.008, 0);

  // ─── 3. CLEANING CHAMBER (NEW ARCHITECTURE: MOVING TRAY + FLAT SHOES + PRESERVED SOFT BRUSHES + LOWERING HEAD) ───
  const chLeft = -CW / 2 + postT; // -0.578
  const chRight = SPLIT_X - 0.019; // +0.191
  const chW = chRight - chLeft; // 0.769
  const chX = (chLeft + chRight) / 2; // -0.1935
  const chBot = SPLIT_Y + 0.018; // 0.878
  const chTop = Y0 + CH - postT; // 1.958
  const chH = chTop - chBot; // 1.080
  const chY = (chBot + chTop) / 2; // 1.418

  // Chamber enclosure walls (back, ceiling, right partition)
  addMesh(machine, new THREE.BoxGeometry(chW + 0.02, chH, 0.022), matChamberWall, chX, chY, -CD / 2 + 0.055);
  addMesh(machine, new THREE.BoxGeometry(chW, 0.018, CD - 0.12), matChamberWall, chX, chTop - 0.01, -0.01);
  addMesh(machine, new THREE.BoxGeometry(0.018, chH, CD - 0.1), matChamberWall, chRight + 0.008, chY, -0.01);

  // Overhead Twin Chamber LED Bars (front + rear ceiling edges, full unobstructed glass height)
  const chamberLedMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.75,
  });
  for (const lz of [-0.18, 0.18]) {
    addMesh(machine, new THREE.BoxGeometry(chW - 0.08, 0.012, 0.022), chamberLedMat, chX, chTop - 0.024, lz, false, false);
  }
  const chamberTopLight = new THREE.PointLight(0xeef6ff, 0.85, 1.85);
  chamberTopLight.position.set(chX - 0.12, chTop - 0.14, 0.24);
  machine.add(chamberTopLight);

  const chamberSideFill = new THREE.PointLight(0xdbeafe, 0.46, 1.55);
  chamberSideFill.position.set(chX - 0.16, 1.24, 0.34);
  machine.add(chamberSideFill);

  // Preserved 3 vertical soft-brush X-lanes + symmetric flat shoe channel centers
  const leftBrushX = chX - 0.292;
  const centerBrushX = chX;
  const rightBrushX = chX + 0.292;
  const shoeLanesX = [chX - 0.146, chX + 0.146];

  const dripTrayY = chBot + 0.022; // 0.900
  const trayDeckY = 0.976; // Clean open drainage air gap above stainless drip tray (no brush below shoes)
  const trayBaseZ = 0.025;
  const brushBeamY = 1.448;
  const brushBeamZ = 0.068;
  const washNozY = 1.045;
  const headZ = -0.056;
  const headParkedY = 1.775;
  const headLoweredY = 1.242;
  const rearPostZ = -0.228;

  // ─── 3A. UNDER-GRATE STAINLESS DRIP TRAY & LINEAR SLIDE RAILS ───
  // Sloped stainless runoff basin catching water draining through the moving tray grate
  addMesh(machine, new RoundedBoxGeometry(chW - 0.04, 0.024, 0.50, 2, 0.004), matPolymerSlate, chX, dripTrayY, 0.005);
  addMesh(machine, new RoundedBoxGeometry(chW - 0.064, 0.012, 0.46, 2, 0.003), matStainlessBright, chX, dripTrayY + 0.011, 0.005);
  // Front & rear splash lips on drip tray + central drain sump fitting
  addMesh(machine, new RoundedBoxGeometry(chW - 0.04, 0.026, 0.014, 2, 0.003), matAluminumFrame, chX, dripTrayY + 0.018, 0.252);
  addMesh(machine, new RoundedBoxGeometry(chW - 0.04, 0.026, 0.014, 2, 0.003), matAluminumFrame, chX, dripTrayY + 0.018, -0.242);
  addMesh(machine, new THREE.CylinderGeometry(0.022, 0.016, 0.03, 16), matStainlessBright, chX + 0.02, dripTrayY - 0.014, -0.06);

  // Left & Right Precision Linear Slide Rails mounted inside the chamber walls for the moving tray
  for (const rx of [chLeft + 0.032, chRight - 0.032]) {
    addMesh(machine, new RoundedBoxGeometry(0.018, 0.02, 0.52, 2, 0.003), matAluminumFrame, rx, trayDeckY - 0.004, 0.01);
    addMesh(machine, new THREE.CylinderGeometry(0.0055, 0.0055, 0.51, 12).rotateX(Math.PI / 2), matStainlessBright, rx, trayDeckY + 0.009, 0.01);
  }

  // Rear Rack-Drive Tray Motor mounted behind the tray at the chamber rear wall
  const trayMotorPos = new THREE.Vector3(chX, trayDeckY - 0.002, -0.228);
  const trayMotorGroup = new THREE.Group();
  trayMotorGroup.position.copy(trayMotorPos);
  machine.add(trayMotorGroup);
  addMesh(trayMotorGroup, new RoundedBoxGeometry(0.11, 0.064, 0.072, 2, 0.005), matHangerPetrol, 0, 0, -0.008);
  addMesh(trayMotorGroup, new THREE.CylinderGeometry(0.032, 0.032, 0.088, 20).rotateX(Math.PI / 2), matMotorBody, 0, 0.004, 0.006);
  addMesh(trayMotorGroup, new THREE.CylinderGeometry(0.0335, 0.0335, 0.01, 20).rotateX(Math.PI / 2), trayMotorLedMat, 0, 0.004, 0.034, false, false);
  // Fixed rack housing guide channel extending forward under the tray
  addMesh(machine, new RoundedBoxGeometry(0.036, 0.014, 0.24, 2, 0.003), matStainlessBright, chX, trayDeckY - 0.012, -0.105);

  // ─── 3B. REUSABLE PLUSH SOFT-BRISTLE ROLLER BUILDER ───
  const fineStrandGeo = new THREE.CylinderGeometry(0.0014, 0.0005, 0.028, 4, 1, false);
  fineStrandGeo.rotateZ(Math.PI / 2);

  const matStrandCream = new THREE.MeshPhysicalMaterial({
    color: 0xdccfb9,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.72,
    sheenColor: new THREE.Color(0xfffbeb),
    sheenRoughness: 0.65,
  });
  const matStrandSky = new THREE.MeshPhysicalMaterial({
    color: 0x6cb8e2,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.75,
    sheenColor: new THREE.Color(0xe0f2fe),
    sheenRoughness: 0.6,
  });

  function buildPlushBrushCylinderGroup(len: number, rCore: number, rOuter: number, spinDir = 1, taperEnds = true) {
    const grp = new THREE.Group();
    const dummy = new THREE.Object3D();
    const cMats: any[] = [];
    const sMats: any[] = [];

    for (let l = 0; l < FUR_LAYERS; l++) {
      const frac = l / (FUR_LAYERS - 1);
      const r = rCore + frac * (rOuter - rCore);
      const h = len * (1.0 - frac * 0.02);
      const geo = new THREE.CylinderGeometry(taperEnds ? r * 0.95 : r, taperEnds ? r * 0.95 : r, h, 28, 12, l > 0);
      const pos = geo.attributes.position;
      for (let vi = 0; vi < pos.count; vi++) {
        const vx = pos.getX(vi);
        const vy = pos.getY(vi);
        const vz = pos.getZ(vi);
        const ny = (vy + h / 2) / h;
        const ang = Math.atan2(vz, vx);
        const helixWave = Math.sin(ang * 2.0 + ny * Math.PI * 9.0) * 0.002 * (0.3 + frac);
        const endCurve = taperEnds
          ? 0.86 + 0.14 * Math.sin(Math.min(1, ny * 6) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - ny) * 6) * (Math.PI / 2))
          : 1.0;
        const mult = (1.0 + helixWave / Math.max(0.01, r)) * endCurve;
        pos.setX(vi, vx * mult);
        pos.setZ(vi, vz * mult);
      }
      geo.computeVertexNormals();
      const shell = new THREE.Mesh(geo, furShellMaterials[l]);
      shell.rotation.y = l * 0.14 * spinDir;
      shell.castShadow = l <= 1;
      shell.receiveShadow = true;
      grp.add(shell);
    }

    const rows = Math.max(10, Math.round(len * 48));
    const perRow = 18;
    for (let row = 0; row < rows; row++) {
      const t = row / (rows - 1);
      const y = -len / 2 + 0.01 + t * (len - 0.02);
      const endTaper = taperEnds
        ? 0.85 + 0.15 * Math.sin(Math.min(1, t * 6) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - t) * 6) * (Math.PI / 2))
        : 1.0;
      const rSurf = (rOuter - 0.009) * endTaper;
      for (let k = 0; k < perRow; k++) {
        const angle = (k / perRow) * Math.PI * 2 + row * 0.21 + (rand() - 0.5) * 0.14;
        const helixPhase = (((angle / (Math.PI * 2)) * 2.0 + t * 3.5) % 1.0 + 1.0) % 1.0;
        const isBlue = helixPhase > 0.7 && helixPhase < 0.95;

        dummy.position.set(Math.cos(angle) * rSurf, y + (rand() - 0.5) * 0.007, Math.sin(angle) * rSurf);
        dummy.rotation.set((rand() - 0.5) * 0.28, -angle + spinDir * (0.64 + rand() * 0.2), (rand() - 0.5) * 0.4);
        const sLen = (0.72 + rand() * 0.4) * endTaper;
        const sThick = 0.8 + rand() * 0.4;
        dummy.scale.set(sLen, sThick, sThick);
        dummy.updateMatrix();
        if (isBlue) sMats.push(dummy.matrix.clone());
        else cMats.push(dummy.matrix.clone());
      }
    }

    if (cMats.length > 0) {
      const inst = new THREE.InstancedMesh(fineStrandGeo, matStrandCream, cMats.length);
      cMats.forEach((m, i) => inst.setMatrixAt(i, m));
      grp.add(inst);
    }
    if (sMats.length > 0) {
      const inst = new THREE.InstancedMesh(fineStrandGeo, matStrandSky, sMats.length);
      sMats.forEach((m, i) => inst.setMatrixAt(i, m));
      grp.add(inst);
    }

    return grp;
  }

  // ─── 3C. FIXED OVERHEAD BRUSH CROSS-BEAM + 3 PRESERVED VERTICAL PLUSH SOFT BRUSHES ───
  // STRICTLY PRESERVES KixCleen's exact soft-brush design (buildPlushBrushCylinderGroup, warm cream + sky-blue
  // helical microfiber bristles, polymer end caps, stainless shafts) & preserves the 3 vertical brush X-lanes!
  // No brush beneath the shoes — open slotted grate drains runoff water directly into the under-grate drip tray.
  interface StaticBrushVisual {
    rollerGroup: any;
    baseRot: number;
    dir: number;
  }
  const brushVisualRigs: StaticBrushVisual[] = [];

  // Fixed Horizontal Stainless Brush Cross-Beam spanning left-to-right above the flat shoes
  const brushBeamSpanW = chW - 0.012;
  addMesh(machine, new RoundedBoxGeometry(brushBeamSpanW, 0.032, 0.042, 2, 0.005), matStainlessBright, chX, brushBeamY, brushBeamZ);
  addMesh(
    machine,
    new RoundedBoxGeometry(brushBeamSpanW - 0.04, 0.007, 0.005, 1, 0.001),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.45, roughness: 0.28 }),
    chX,
    brushBeamY,
    brushBeamZ + 0.021
  );
  // Left & Right Petrol-Anodized Wall Mounting Flanges for the Fixed Brush Cross-Beam
  for (const endSign of [-1, 1]) {
    const endX = chX + endSign * (brushBeamSpanW / 2 - 0.008);
    addMesh(machine, new RoundedBoxGeometry(0.022, 0.064, 0.056, 2, 0.004), matHangerPetrol, endX, brushBeamY, brushBeamZ);
    for (const by of [-0.018, 0.018]) {
      addMesh(machine, new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 6).rotateX(Math.PI / 2), matStainlessBright, endX, brushBeamY + by, brushBeamZ);
    }
  }

  // 3 Preserved Upright Soft Brushes (Left, Center, Right) hanging from the Fixed Overhead Cross-Beam
  const vBrushTopY = 1.338;
  const vBrushBotY = 1.008;
  const vBrushLen = vBrushTopY - vBrushBotY; // 0.330
  const verticalBrushSpecs: Array<{ x: number; spinDir: number }> = [
    { x: leftBrushX, spinDir: 1 },
    { x: centerBrushX, spinDir: -1 },
    { x: rightBrushX, spinDir: -1 },
  ];

  for (const spec of verticalBrushSpecs) {
    // Dark anodized mounting block clamping onto the fixed overhead cross-beam
    addMesh(machine, new RoundedBoxGeometry(0.048, 0.058, 0.052, 2, 0.005), matMotorBody, spec.x, brushBeamY - 0.014, brushBeamZ);
    addMesh(machine, new THREE.CylinderGeometry(0.02, 0.022, 0.014, 18), matStainlessBright, spec.x, brushBeamY - 0.048, brushBeamZ);

    const brushHolder = new THREE.Group();
    brushHolder.position.set(spec.x, 0, brushBeamZ);
    machine.add(brushHolder);

    // Stainless steel shaft descending from fixed mounting block through preserved plush brush core
    addMesh(
      brushHolder,
      new THREE.CylinderGeometry(0.0095, 0.0095, brushBeamY - vBrushBotY - 0.015, 16),
      matStainlessBright,
      0,
      (brushBeamY + vBrushBotY - 0.015) / 2,
      0
    );
    // Exact preserved dark slate polymer end caps (capR = 0.032)
    addMesh(brushHolder, new THREE.CylinderGeometry(0.032, 0.032, 0.018, 20), matPolymerSlate, 0, vBrushTopY + 0.009, 0);
    addMesh(brushHolder, new THREE.CylinderGeometry(0.032, 0.032, 0.018, 20), matPolymerSlate, 0, vBrushBotY - 0.009, 0);

    // Exact preserved KixCleen plush soft-brush cylinder (rCore = 0.031, rOuter = 0.055)
    const rollerMesh = buildPlushBrushCylinderGroup(vBrushLen, 0.031, 0.055, spec.spinDir, true);
    rollerMesh.position.y = (vBrushTopY + vBrushBotY) / 2;
    brushHolder.add(rollerMesh);

    brushVisualRigs.push({
      rollerGroup: rollerMesh,
      baseRot: 0,
      dir: spec.spinDir,
    });
  }

  // ─── 3D. LOW SIDE-WALL WASH NOZZLE ROWS (5 Per Side = 10 Flat-Fan Nozzles Aimed Horizontally Inward) ───
  const washNozLedMat = makeStatusLedMat(0x38bdf8, 0x0ea5e9);
  const washPlumeMat = new THREE.MeshBasicMaterial({
    map: mistPlumeTex,
    color: 0xe0b25a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const washPlumeMeshes: any[] = [];
  const washNozzleOrigins: Array<{ x: number; y: number; z: number; dirX: number }> = [];

  for (const sideSign of [-1, 1]) {
    const railX = sideSign < 0 ? chLeft + 0.018 : chRight - 0.018;
    // Low horizontal stainless wash manifold rail along chamber inner sidewall
    addMesh(machine, new RoundedBoxGeometry(0.016, 0.022, 0.34, 2, 0.003), matStainlessBright, railX, washNozY, 0.02);
    for (let i = 0; i < 5; i++) {
      const nz = -0.11 + i * 0.065;
      const nozG = new THREE.Group();
      nozG.position.set(railX - sideSign * 0.012, washNozY, nz);
      machine.add(nozG);
      // Machined brass hex collar + stainless flat-fan nozzle aimed horizontally inward
      addMesh(nozG, new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 6).rotateZ(Math.PI / 2), matBrass, 0, 0, 0);
      addMesh(nozG, new THREE.CylinderGeometry(0.0055, 0.004, 0.014, 12).rotateZ(Math.PI / 2), matStainlessBright, -sideSign * 0.012, 0, 0);
      addMesh(nozG, new THREE.CylinderGeometry(0.0065, 0.0065, 0.004, 12).rotateZ(Math.PI / 2), washNozLedMat, -sideSign * 0.004, 0, 0, false, false);
      washNozzleOrigins.push({
        x: railX - sideSign * 0.028,
        y: washNozY,
        z: nz,
        dirX: -sideSign,
      });

      // Horizontal flat-fan spray plumes (crossed planes so jets read clearly from 3/4 view)
      for (const rotX of [0, Math.PI / 2]) {
        const plume = new THREE.Mesh(new THREE.PlaneGeometry(0.088, 0.22), washPlumeMat);
        plume.rotation.order = 'XYZ';
        plume.rotation.set(rotX, 0, sideSign < 0 ? Math.PI / 2 : -Math.PI / 2);
        plume.position.set(-sideSign * 0.12, -0.004, 0);
        nozG.add(plume);
        washPlumeMeshes.push(plume);
      }
    }
  }

  // ─── 3E. MOVING TRAY, SLOTTED GRATE, 2 FLAT HORIZONTAL SHOES, 4 END CLAMPS & 2 RETRACTABLE COLLAR HOODS ───
  const trayGroup = new THREE.Group();
  trayGroup.position.set(chX, trayDeckY, trayBaseZ);
  machine.add(trayGroup);

  // Open-center stainless rectangular tray perimeter frame (allows water drainage & under-grate sole brush contact)
  const trayFrameW = 0.67;
  const trayFrameD = 0.39;
  addMesh(trayGroup, new RoundedBoxGeometry(0.022, 0.02, trayFrameD, 2, 0.004), matAluminumFrame, -trayFrameW / 2 + 0.011, 0, 0);
  addMesh(trayGroup, new RoundedBoxGeometry(0.022, 0.02, trayFrameD, 2, 0.004), matAluminumFrame, trayFrameW / 2 - 0.011, 0, 0);
  addMesh(trayGroup, new RoundedBoxGeometry(trayFrameW, 0.02, 0.022, 2, 0.004), matStainlessBright, 0, 0, trayFrameD / 2 - 0.011);
  addMesh(trayGroup, new RoundedBoxGeometry(trayFrameW, 0.02, 0.022, 2, 0.004), matStainlessBright, 0, 0, -trayFrameD / 2 + 0.011);
  // Subtle sky-blue anodized front trim bar on the sliding tray
  addMesh(
    trayGroup,
    new RoundedBoxGeometry(trayFrameW - 0.06, 0.0055, 0.004, 1, 0.001),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.45, roughness: 0.28 }),
    0,
    0,
    trayFrameD / 2 + 0.001
  );
  // Linear rack drive push-bar coupled from rear tray member back into the rear rack motor
  addMesh(trayGroup, new RoundedBoxGeometry(0.024, 0.012, 0.14, 2, 0.002), matStainlessBright, 0, -0.004, -trayFrameD / 2 - 0.055);

  // Slotted Stainless Drainage Grate Bars spanning front-to-back across the tray
  for (let i = -6; i <= 6; i++) {
    const gx = i * 0.049;
    addMesh(trayGroup, new RoundedBoxGeometry(0.0085, 0.01, trayFrameD - 0.032, 1, 0.002), matStainlessBright, gx, 0.004, 0);
  }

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

  const matHoodPoly = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0x0284c7,
    emissiveIntensity: 0.14,
    transparent: true,
    opacity: 0.56,
    roughness: 0.18,
    metalness: 0.06,
    clearcoat: 0.65,
  });

  // Load photorealistic Khronos 3D Athletic Sneaker GLB (/models/kixcleen-sneaker.glb) with graceful procedural fallback
  let loadedSneakerTemplate: any = null;
  try {
    const gltfLoader = new GLTFLoader();
    const gltf = await gltfLoader.loadAsync('/models/kixcleen-sneaker.glb');
    loadedSneakerTemplate = gltf.scene;
    loadedSneakerTemplate.traverse((obj: any) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.material.envMapIntensity = 1.25;
          obj.material.needsUpdate = true;
        }
      }
    });
  } catch (err) {
    console.warn('KixCleen 3D sneaker GLB unavailable; falling back to procedural sneaker:', err);
  }

  function buildRealisticTraySneaker(isRightFoot: boolean) {
    if (!loadedSneakerTemplate) {
      const fb = createFlatHorizontalSneaker(isRightFoot);
      fb.scale.setScalar(0.94);
      return fb;
    }
    const outer = new THREE.Group();
    const clone = loadedSneakerTemplate.clone(true);
    // Rotate so +X (toe) points straight forward (+Z toward glass door), -X (heel) points back (-Z), sole down (-Y), opening up (+Y)
    const oriented = new THREE.Group();
    oriented.rotation.y = -Math.PI / 2;
    oriented.add(clone);
    oriented.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(oriented);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Scale to exact realistic length (0.292) fitting cleanly between front/rear clamps & 3 preserved upright soft brushes
    const targetLen = 0.292;
    const s = size.z > 0.001 ? targetLen / size.z : 1.0;

    oriented.position.set(-center.x * s, -box.min.y * s, -center.z * s);
    oriented.scale.setScalar(s);

    const pairWrap = new THREE.Group();
    pairWrap.add(oriented);
    if (isRightFoot) {
      // Mirror cleanly along X for a true anatomical Left + Right sneaker pair
      pairWrap.scale.x = -1;
    }
    outer.add(pairWrap);
    return outer;
  }

  const endClampRigs: Array<{ front: any; rear: any }> = [];
  const collarHoodGroups: any[] = [];

  for (let sIdx = 0; sIdx < 2; sIdx++) {
    const localX = sIdx === 0 ? -0.146 : 0.146;

    // Photorealistic flat sneaker resting flush on the open-slot stainless grate
    const shoeHolder = new THREE.Group();
    shoeHolder.position.set(localX, 0.009, 0.0);
    shoeHolder.add(buildRealisticTraySneaker(sIdx === 1));
    trayGroup.add(shoeHolder);

    // Front Toe Clamp (clampF) & Rear Heel Clamp (clampB) riding on the moving tray
    const buildEndClamp = (isFront: boolean) => {
      const cg = new THREE.Group();
      cg.position.set(localX, 0.042, isFront ? 0.175 : -0.168);
      trayGroup.add(cg);
      // Petrol-anodized actuator bracket + dark charcoal rubber padded jaw cup
      addMesh(cg, new RoundedBoxGeometry(0.084, 0.046, 0.024, 2, 0.004), matHangerPetrol, 0, 0, 0);
      addMesh(cg, new RoundedBoxGeometry(0.074, 0.036, 0.012, 2, 0.003), matRubberGasket, 0, 0, isFront ? -0.014 : 0.014);
      addMesh(cg, new RoundedBoxGeometry(0.022, 0.028, 0.014, 1, 0.002), matStainlessBright, 0, -0.024, 0);
      return cg;
    };
    const frontClamp = buildEndClamp(true);
    const rearClamp = buildEndClamp(false);
    endClampRigs.push({ front: frontClamp, rear: rearClamp });

    // Hinged Retractable Shoe-Opening Splash Hood anchored via twin stainless pivot arms to the rear tray rail
    // Engages forward cleanly over the sneaker collar & laces during wash/shuttle (rotX=0); flips cleanly back behind heel for lowering head!
    const hoodPivot = new THREE.Group();
    hoodPivot.position.set(localX, 0.02, -0.172);
    trayGroup.add(hoodPivot);
    // Rear tray hinge clevis block
    addMesh(trayGroup, new RoundedBoxGeometry(0.092, 0.016, 0.018, 2, 0.003), matHangerPetrol, localX, 0.018, -0.176);
    // Twin slim stainless pivot arms rising cleanly above the realistic sneaker's 0.150 collar height
    for (const ax of [-0.044, 0.044]) {
      addMesh(hoodPivot, new THREE.CylinderGeometry(0.0035, 0.0035, 0.148, 10), matStainlessBright, ax, 0.074, 0.0);
      addMesh(hoodPivot, new THREE.CylinderGeometry(0.0035, 0.0035, 0.118, 10).rotateX(Math.PI / 2), matStainlessBright, ax, 0.148, 0.058);
    }
    // Protective smoked-sky polycarbonate splash dome seated on top of the twin pivot arms
    addMesh(hoodPivot, new RoundedBoxGeometry(0.094, 0.014, 0.116, 2, 0.005), matHoodPoly, 0, 0.154, 0.114, false, false);
    addMesh(hoodPivot, new RoundedBoxGeometry(0.098, 0.006, 0.122, 2, 0.003), matStainlessBright, 0, 0.147, 0.114);
    collarHoodGroups.push(hoodPivot);
  }

  // ─── 3F. REAR-POST LOWERING SANITIZE, DEODORIZE & WARM-AIR HEAD ───
  // Vertical brushed stainless rear guide post + lead screw + stationary top fluid/air distribution manifold block
  addMesh(machine, new THREE.CylinderGeometry(0.013, 0.013, 0.96, 18), matStainlessBright, chX, 1.44, rearPostZ);
  addMesh(machine, new THREE.CylinderGeometry(0.007, 0.007, 0.92, 12), matAluminumFrame, chX + 0.026, 1.44, rearPostZ);
  // Telescoping blue/green fluid feed channels running internally alongside the rear guide post (never disconnect when head lowers!)
  addMesh(machine, new THREE.CylinderGeometry(0.0045, 0.0045, 0.9, 10), new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.25 }), chX - 0.022, 1.46, rearPostZ - 0.004);
  addMesh(machine, new THREE.CylinderGeometry(0.0045, 0.0045, 0.9, 10), new THREE.MeshPhysicalMaterial({ color: 0x34d399, roughness: 0.25 }), chX - 0.033, 1.46, rearPostZ - 0.004);
  addMesh(machine, new THREE.CylinderGeometry(0.016, 0.016, 0.92, 14), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.3 }), chX + 0.044, 1.46, rearPostZ - 0.006);
  const topHeadManifoldY = chTop - 0.052;
  addMesh(machine, new RoundedBoxGeometry(0.132, 0.052, 0.062, 2, 0.005), matHangerPetrol, chX + 0.008, topHeadManifoldY, rearPostZ);
  addMesh(machine, new RoundedBoxGeometry(0.094, 0.032, 0.054, 2, 0.004), matHangerPetrol, chX + 0.008, 0.96, rearPostZ);

  // Lowering Head Carriage Group (slides smoothly down along Y into the upward-facing shoe openings!)
  const loweringHeadGroup = new THREE.Group();
  loweringHeadGroup.position.set(chX, headParkedY, 0);
  machine.add(loweringHeadGroup);

  // Rear guide sleeve + machined cantilevered arm extending forward to headZ (-0.059) directly over both shoe openings
  addMesh(loweringHeadGroup, new RoundedBoxGeometry(0.074, 0.068, 0.052, 2, 0.005), matHangerPetrol, 0.008, 0, rearPostZ);
  addMesh(loweringHeadGroup, new RoundedBoxGeometry(0.044, 0.01, 0.056, 2, 0.002), headActuatorLedMat, 0.008, 0.024, rearPostZ, false, false);
  const armLen = Math.abs(headZ - rearPostZ);
  addMesh(loweringHeadGroup, new RoundedBoxGeometry(0.052, 0.036, armLen, 2, 0.005), matAluminumFrame, 0, 0, (headZ + rearPostZ) / 2);
  // Horizontal stainless manifold bar carrying per-shoe Sanitize nozzle (nzS), Deodorize nozzle (nzD), and Warm-Air outlet (aO)
  addMesh(loweringHeadGroup, new RoundedBoxGeometry(0.42, 0.042, 0.076, 2, 0.006), matStainlessBright, 0, 0, headZ);
  addMesh(loweringHeadGroup, new RoundedBoxGeometry(0.39, 0.012, 0.08, 2, 0.003), matHangerPetrol, 0, 0.012, headZ);

  const matMistPlumeS = new THREE.MeshBasicMaterial({
    map: mistPlumeTex,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const matMistPlumeD = new THREE.MeshBasicMaterial({
    map: mistPlumeTex,
    color: 0x34d399,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const matAirPlume = new THREE.MeshBasicMaterial({
    map: mistPlumeTex,
    color: 0xf59e0b,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistPlumeMeshes: any[] = [];
  const airPlumeMeshes: any[] = [];
  const headAirOutletMat = makeStatusLedMat(0xf59e0b, 0xf59e0b);

  for (const laneOff of [-0.146, 0.146]) {
    // 1) Sanitizing fine-mist nozzle (nzS, sky-blue accent)
    const nozS = new THREE.Group();
    nozS.position.set(laneOff - 0.028, -0.022, headZ + 0.01);
    loweringHeadGroup.add(nozS);
    addMesh(nozS, new THREE.CylinderGeometry(0.01, 0.01, 0.022, 6), matBrass, 0, -0.01, 0);
    addMesh(nozS, new THREE.CylinderGeometry(0.011, 0.011, 0.006, 12), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 }), 0, -0.004, 0, false, false);
    addMesh(nozS, new THREE.CylinderGeometry(0.0065, 0.0042, 0.018, 14), matStainlessBright, 0, -0.026, 0);
    for (const rotY of [0, 0.78]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.19), matMistPlumeS);
      p.position.set(0, -0.115, 0);
      p.rotation.y = rotY;
      nozS.add(p);
      mistPlumeMeshes.push(p);
    }

    // 2) Deodorizing fine-mist nozzle (nzD, emerald-mint accent)
    const nozD = new THREE.Group();
    nozD.position.set(laneOff + 0.028, -0.022, headZ + 0.01);
    loweringHeadGroup.add(nozD);
    addMesh(nozD, new THREE.CylinderGeometry(0.01, 0.01, 0.022, 6), matBrass, 0, -0.01, 0);
    addMesh(nozD, new THREE.CylinderGeometry(0.011, 0.011, 0.006, 12), new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.6 }), 0, -0.004, 0, false, false);
    addMesh(nozD, new THREE.CylinderGeometry(0.0065, 0.0042, 0.018, 14), matStainlessBright, 0, -0.026, 0);
    for (const rotY of [0, 0.78]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.19), matMistPlumeD);
      p.position.set(0, -0.115, 0);
      p.rotation.y = rotY;
      nozD.add(p);
      mistPlumeMeshes.push(p);
    }

    // 3) Warm-air drying diffuser outlet (aO, amber accent)
    const airOut = new THREE.Group();
    airOut.position.set(laneOff, -0.022, headZ - 0.022);
    loweringHeadGroup.add(airOut);
    addMesh(airOut, new RoundedBoxGeometry(0.044, 0.028, 0.026, 2, 0.004), matAluminumFrame, 0, -0.012, 0);
    addMesh(airOut, new THREE.BoxGeometry(0.032, 0.008, 0.018), headAirOutletMat, 0, -0.025, 0, false, false);
    for (const rotY of [0, 0.78]) {
      const ap = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.21), matAirPlume);
      ap.position.set(0, -0.125, 0);
      ap.rotation.y = rotY;
      airOut.add(ap);
      airPlumeMeshes.push(ap);
    }
  }

  // ─── 4. TEMPERED GLASS CHAMBER DOOR, EPDM GASKET, HINGES, HANDLE & SOLENOID LATCH ───
  const doorFrameW = chW + 0.016;
  const doorFrameH = chH + 0.016;
  const doorZ = CD / 2 - 0.012;
  const stile = 0.03;

  addMesh(machine, new RoundedBoxGeometry(doorFrameW, stile, 0.022, 2, 0.004), matAluminumFrame, chX, chTop - stile / 2 + 0.004, doorZ);
  addMesh(machine, new RoundedBoxGeometry(doorFrameW, stile, 0.022, 2, 0.004), matAluminumFrame, chX, chBot + stile / 2 - 0.004, doorZ);
  addMesh(machine, new RoundedBoxGeometry(stile, doorFrameH, 0.022, 2, 0.004), matAluminumFrame, chLeft + stile / 2 - 0.006, chY, doorZ);
  addMesh(machine, new RoundedBoxGeometry(stile, doorFrameH, 0.022, 2, 0.004), matAluminumFrame, chRight - stile / 2 + 0.006, chY, doorZ);

  const gW = doorFrameW - stile * 1.7;
  const gH = doorFrameH - stile * 1.7;
  addMesh(machine, new THREE.BoxGeometry(gW, 0.008, 0.016), matRubberGasket, chX, chY + gH / 2, doorZ - 0.002);
  addMesh(machine, new THREE.BoxGeometry(gW, 0.008, 0.016), matRubberGasket, chX, chY - gH / 2, doorZ - 0.002);
  addMesh(machine, new THREE.BoxGeometry(0.008, gH, 0.016), matRubberGasket, chX - gW / 2, chY, doorZ - 0.002);
  addMesh(machine, new THREE.BoxGeometry(0.008, gH, 0.016), matRubberGasket, chX + gW / 2, chY, doorZ - 0.002);

  const glassPane = addMesh(
    machine,
    new THREE.PlaneGeometry(gW - 0.006, gH - 0.006),
    new THREE.MeshBasicMaterial({ map: glassReflTex, transparent: true, depthWrite: false }),
    chX,
    chY,
    doorZ + 0.008,
    false,
    false
  );

  for (const hy of [chBot + 0.14, chY, chTop - 0.14]) {
    addMesh(machine, new THREE.CylinderGeometry(0.011, 0.011, 0.068, 14), matStainlessBright, chLeft - 0.008, hy, doorZ + 0.01);
    addMesh(machine, new THREE.BoxGeometry(0.022, 0.056, 0.008), matStainlessBright, chLeft + 0.006, hy, doorZ + 0.012);
  }

  const handleX = chRight - 0.018;
  const handleY = chY - 0.02;
  addMesh(machine, new THREE.CylinderGeometry(0.007, 0.007, 0.028, 12).rotateX(Math.PI / 2), matStainlessBright, handleX, handleY + 0.09, doorZ + 0.022);
  addMesh(machine, new THREE.CylinderGeometry(0.007, 0.007, 0.028, 12).rotateX(Math.PI / 2), matStainlessBright, handleX, handleY - 0.09, doorZ + 0.022);
  addMesh(machine, new THREE.CylinderGeometry(0.01, 0.01, 0.22, 16), matStainlessBright, handleX, handleY, doorZ + 0.036);

  const doorLockPos = new THREE.Vector3(chRight - 0.036, chY - 0.12, doorZ - 0.044);
  const doorLockGroup = new THREE.Group();
  doorLockGroup.position.copy(doorLockPos);
  machine.add(doorLockGroup);
  addMesh(doorLockGroup, new RoundedBoxGeometry(0.046, 0.102, 0.042, 2, 0.005), matAluminumFrame, 0, 0, 0);
  addMesh(doorLockGroup, new THREE.BoxGeometry(0.018, 0.032, 0.018), matStainlessBright, 0.016, 0.008, 0.015);
  addMesh(
    doorLockGroup,
    new THREE.SphereGeometry(0.0065, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 2.2 }),
    0,
    0.033,
    0.022,
    false,
    false
  );

  // ─── 5. UPPER-RIGHT CONTROL & PAYMENT FASCIA ───
  const fasLeft = SPLIT_X + 0.019;
  const fasRight = CW / 2 - postT;
  const fasW = fasRight - fasLeft;
  const fasX = (fasLeft + fasRight) / 2;
  const fasZ = CD / 2 - 0.018;

  addMesh(machine, new RoundedBoxGeometry(fasW + 0.006, chH + 0.006, 0.024, 2, 0.004), matFasciaPetrol, fasX, chY, fasZ);

  const scrY = chTop - 0.245;
  addMesh(machine, new RoundedBoxGeometry(0.285, 0.365, 0.022, 2, 0.006), matRubberGasket, fasX, scrY, fasZ + 0.012);
  addMesh(machine, new RoundedBoxGeometry(0.273, 0.353, 0.008, 2, 0.004), matAluminumFrame, fasX, scrY, fasZ + 0.02);
  addMesh(
    machine,
    new THREE.PlaneGeometry(0.252, 0.332),
    new THREE.MeshBasicMaterial({ map: makeTouchscreenTex() }),
    fasX,
    scrY,
    fasZ + 0.025,
    false,
    false
  );

  const qrPos = new THREE.Vector3(fasX, chY - 0.065, fasZ + 0.014);
  const qrGroup = new THREE.Group();
  qrGroup.position.copy(qrPos);
  machine.add(qrGroup);
  addMesh(qrGroup, new RoundedBoxGeometry(0.185, 0.115, 0.024, 2, 0.006), matAluminumFrame, 0, 0, 0);
  addMesh(qrGroup, new RoundedBoxGeometry(0.155, 0.085, 0.016, 2, 0.004), matRubberGasket, 0, 0, 0.006);
  addMesh(
    qrGroup,
    new THREE.PlaneGeometry(0.132, 0.064),
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.72, roughness: 0.1 }),
    -0.006,
    0,
    0.015,
    false,
    false
  );
  addMesh(
    qrGroup,
    new THREE.SphereGeometry(0.007, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 2.0 }),
    0.068,
    0,
    0.016,
    false,
    false
  );

  const coinPos = new THREE.Vector3(fasX, chBot + 0.175, fasZ + 0.014);
  const coinGroup = new THREE.Group();
  coinGroup.position.copy(coinPos);
  machine.add(coinGroup);
  addMesh(coinGroup, new RoundedBoxGeometry(0.185, 0.225, 0.024, 2, 0.006), matStainlessBright, 0, 0, 0);
  addMesh(coinGroup, new RoundedBoxGeometry(0.158, 0.198, 0.008, 2, 0.003), matFasciaPetrol, 0, 0, 0.01);
  addMesh(
    coinGroup,
    new THREE.PlaneGeometry(0.052, 0.022),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 }),
    -0.036,
    0.066,
    0.015,
    false,
    false
  );
  addMesh(coinGroup, new RoundedBoxGeometry(0.024, 0.058, 0.014, 2, 0.003), matStainlessBright, 0.032, 0.055, 0.016);
  addMesh(coinGroup, new THREE.BoxGeometry(0.005, 0.038, 0.016), matRubberGasket, 0.032, 0.055, 0.018);
  addMesh(coinGroup, new THREE.CylinderGeometry(0.013, 0.013, 0.016, 16).rotateX(Math.PI / 2), matStainlessBright, -0.032, 0.012, 0.018);
  addMesh(coinGroup, new RoundedBoxGeometry(0.095, 0.062, 0.018, 2, 0.004), matRubberGasket, 0, -0.056, 0.012);
  addMesh(coinGroup, new THREE.BoxGeometry(0.078, 0.036, 0.006), matStainlessBright, 0, -0.048, 0.018);

  // ─── 6. LOWER ENGINEERING BAY INTERNALS (3 Reservoirs + Level Switches + 4 DC Pumps + Strainer/Waste + Air System + Electronics) ───
  const bayBot = Y0 + 0.042;
  const bayTop = SPLIT_Y - 0.015;
  const bayH = bayTop - bayBot;

  addMesh(machine, new THREE.BoxGeometry(0.016, bayH, CD - 0.08), matAluminumFrame, 0.21, (bayBot + bayTop) / 2, 0);

  function createSolutionTank(x: number, z: number, liquidColor: string, code: string, title: string) {
    const tg = new THREE.Group();
    tg.position.set(x, bayBot + 0.365, z);
    machine.add(tg);
    addMesh(tg, new THREE.TorusGeometry(0.068, 0.005, 8, 22).rotateX(Math.PI / 2), matStainlessBright, 0, -0.118, 0);
    const hdpeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.42,
      roughness: 0.22,
      transmission: 0.5,
      thickness: 0.035,
      depthWrite: false,
    });
    addMesh(tg, new THREE.CylinderGeometry(0.064, 0.064, 0.30, 24), hdpeMat, 0, 0, 0, false, true);
    const liqMat = new THREE.MeshPhysicalMaterial({ color: liquidColor, transparent: true, opacity: 0.85, roughness: 0.14 });
    addMesh(tg, new THREE.CylinderGeometry(0.058, 0.058, 0.23, 22), liqMat, 0, -0.028, 0, false, false);
    const lblMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0655, 0.0655, 0.19, 24, 1, true, -Math.PI * 0.45, Math.PI * 0.95),
      new THREE.MeshBasicMaterial({ map: makeTankLabelTex(code, title, liquidColor), transparent: true, depthWrite: false })
    );
    tg.add(lblMesh);
    addMesh(tg, new THREE.CylinderGeometry(0.036, 0.038, 0.03, 18), matFasciaPetrol, 0, 0.162, 0);
    addMesh(tg, new THREE.CylinderGeometry(0.01, 0.01, 0.022, 12), matBrass, 0, 0.186, 0);
    // Side-mounted Reservoir Level Switch sensor probe + status LED
    addMesh(tg, new RoundedBoxGeometry(0.016, 0.028, 0.016, 2, 0.003), matHangerPetrol, 0.068, -0.03, 0.018);
    addMesh(
      tg,
      new THREE.SphereGeometry(0.0045, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 1.8 }),
      0.075,
      -0.025,
      0.022,
      false,
      false
    );
    return tg;
  }

  // 3 Separate Color-Coded Solution Reservoirs (TANK S/D shared by P-S & P-D, TANK C cleaning, TANK W rinse water)
  const tankSDPos = new THREE.Vector3(-0.495, bayBot + 0.365, -0.035);
  const tankCPos = new THREE.Vector3(-0.34, bayBot + 0.365, -0.035);
  const tankWPos = new THREE.Vector3(-0.185, bayBot + 0.365, -0.035);
  createSolutionTank(tankSDPos.x, tankSDPos.z, '#38bdf8', 'TANK S/D', 'SANITIZE+DEO');
  createSolutionTank(tankCPos.x, tankCPos.z, '#e0b25a', 'TANK C', 'CLEANING SOL');
  createSolutionTank(tankWPos.x, tankWPos.z, '#7dd3fc', 'TANK W', 'RINSE WATER');

  function createDcPump(x: number, y: number, z: number, accentHex: number) {
    const pg = new THREE.Group();
    pg.position.set(x, y, z);
    machine.add(pg);
    addMesh(pg, new THREE.BoxGeometry(0.064, 0.009, 0.076), matAluminumFrame, 0, -0.044, 0);
    addMesh(pg, new THREE.CylinderGeometry(0.027, 0.027, 0.074, 20).rotateX(Math.PI / 2), matRubberGasket, 0, 0, -0.02);
    const headMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.12,
      roughness: 0.28,
      metalness: 0.26,
    });
    addMesh(pg, new THREE.CylinderGeometry(0.031, 0.031, 0.034, 20).rotateX(Math.PI / 2), headMat, 0, 0, 0.028);
    addMesh(pg, new THREE.CylinderGeometry(0.013, 0.013, 0.01, 14).rotateX(Math.PI / 2), matStainlessBright, 0, 0, 0.046);
    addMesh(pg, new THREE.CylinderGeometry(0.006, 0.006, 0.02, 10), matBrass, -0.018, -0.034, 0.028);
    addMesh(pg, new THREE.CylinderGeometry(0.006, 0.006, 0.02, 10), matBrass, 0.018, 0.034, 0.028);
    return { group: pg, headMat };
  }

  // 4 Independent DC Pumps: P-S (Sanitize), P-D (Deodorize), P-C (Cleaning), P-W (Rinse Water)
  const pumpSPos = new THREE.Vector3(-0.518, bayBot + 0.078, 0.12);
  const pumpDPos = new THREE.Vector3(-0.415, bayBot + 0.078, 0.12);
  const pumpCPos = new THREE.Vector3(-0.305, bayBot + 0.078, 0.12);
  const pumpWPos = new THREE.Vector3(-0.195, bayBot + 0.078, 0.12);
  const pumpSRig = createDcPump(pumpSPos.x, pumpSPos.y, pumpSPos.z, 0x0284c7);
  const pumpDRig = createDcPump(pumpDPos.x, pumpDPos.y, pumpDPos.z, 0x059669);
  const pumpCRig = createDcPump(pumpCPos.x, pumpCPos.y, pumpCPos.z, 0xd97706);
  const pumpWRig = createDcPump(pumpWPos.x, pumpWPos.y, pumpWPos.z, 0x38bdf8);

  function addTube(pts: number[][], tintHex: number, radius = 0.005, opacity = 0.78) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const mat = new THREE.MeshPhysicalMaterial({ color: tintHex, transparent: opacity < 1, opacity, roughness: 0.25 });
    machine.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 28, radius, 8, false), mat));
    return curve;
  }

  // Soft radial glow dot sprite texture for real-time 3D fluid flow, spray, mist & airflow particle streams
  const particleDotTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.28)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return trackTex(new THREE.CanvasTexture(c));
  })();

  function createParticlePoints(count: number, colorHex: number, size: number, additive = false) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size,
      map: particleDotTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    machine.add(pts);
    return pts;
  }

  type FlowChannel = 'S' | 'D' | 'C' | 'W' | 'X' | 'A';
  const tubeFlows: Array<{ curve: any; pts: any; count: number; speed: number; channel: FlowChannel }> = [];
  const registerTubeFlow = (curve: any, colorHex: number, count: number, speed: number, channel: FlowChannel, size = 0.024) => {
    tubeFlows.push({ curve, pts: createParticlePoints(count, colorHex, size, false), count, speed, channel });
  };

  // TANK S/D feeds BOTH P-S (Sanitize) & P-D (Deodorize) neatly inside the rear wall up to the stationary Top Rear Post Manifold
  const curveS1 = addTube([[tankSDPos.x - 0.02, tankSDPos.y - 0.145, tankSDPos.z], [pumpSPos.x - 0.014, pumpSPos.y + 0.04, pumpSPos.z + 0.02]], 0x7dd3fc);
  const curveD1 = addTube([[tankSDPos.x + 0.02, tankSDPos.y - 0.145, tankSDPos.z], [pumpDPos.x - 0.014, pumpDPos.y + 0.04, pumpDPos.z + 0.02]], 0x6ee7b7);
  const curveS2 = addTube(
    [
      [pumpSPos.x + 0.016, pumpSPos.y + 0.04, pumpSPos.z + 0.015],
      [-0.495, 0.50, -0.252],
      [-0.495, 1.88, -0.252],
      [chX - 0.04, topHeadManifoldY, rearPostZ],
    ],
    0x38bdf8
  );
  const curveD2 = addTube(
    [
      [pumpDPos.x + 0.016, pumpDPos.y + 0.04, pumpDPos.z + 0.015],
      [-0.415, 0.50, -0.256],
      [-0.415, 1.855, -0.256],
      [chX - 0.02, topHeadManifoldY, rearPostZ],
    ],
    0x34d399
  );
  registerTubeFlow(curveS1, 0x38bdf8, 6, 0.9, 'S', 0.022);
  registerTubeFlow(curveS2, 0x0ea5e9, 24, 0.42, 'S', 0.024);
  registerTubeFlow(curveD1, 0x34d399, 6, 0.9, 'D', 0.022);
  registerTubeFlow(curveD2, 0x10b981, 24, 0.42, 'D', 0.024);

  // TANK C -> P-C (Cleaning) & TANK W -> P-W (Rinse Water) routed to low side-wall wash nozzle rows
  const curveC1 = addTube([[tankCPos.x, tankCPos.y - 0.145, tankCPos.z], [pumpCPos.x - 0.014, pumpCPos.y + 0.04, pumpCPos.z + 0.02]], 0xfbbf24);
  const curveC2 = addTube(
    [
      [pumpCPos.x + 0.016, pumpCPos.y + 0.04, pumpCPos.z + 0.015],
      [-0.31, 0.56, -0.23],
      [-0.46, 0.94, -0.23],
      [chLeft + 0.02, washNozY, -0.14],
    ],
    0xe0b25a
  );
  const curveW1 = addTube([[tankWPos.x, tankWPos.y - 0.145, tankWPos.z], [pumpWPos.x - 0.014, pumpWPos.y + 0.04, pumpWPos.z + 0.02]], 0x7dd3fc);
  const curveW2 = addTube(
    [
      [pumpWPos.x + 0.016, pumpWPos.y + 0.04, pumpWPos.z + 0.015],
      [-0.19, 0.56, -0.215],
      [-0.14, 0.94, -0.215],
      [chRight - 0.02, washNozY, -0.14],
    ],
    0x7dd3fc
  );
  registerTubeFlow(curveC1, 0xf59e0b, 6, 0.9, 'C', 0.022);
  registerTubeFlow(curveC2, 0xfbbf24, 18, 0.5, 'C', 0.024);
  registerTubeFlow(curveW1, 0x38bdf8, 6, 0.9, 'W', 0.022);
  registerTubeFlow(curveW2, 0x38bdf8, 18, 0.5, 'W', 0.024);

  // Drain Line -> Inline Mesh Strainer -> Waste Water Tank + Waste Float Switch (clean screen column between TANK W and Heater/Fan)
  const wastePos = new THREE.Vector3(-0.025, bayBot + 0.185, -0.195);
  const strainerPos = new THREE.Vector3(-0.025, bayBot + 0.425, -0.195);
  // Inline Mesh Strainer catching lint and dirt before waste tank
  addMesh(machine, new RoundedBoxGeometry(0.068, 0.062, 0.068, 2, 0.005), matAluminumFrame, strainerPos.x, strainerPos.y, strainerPos.z);
  addMesh(machine, new THREE.BoxGeometry(0.048, 0.042, 0.071), matPerforated, strainerPos.x, strainerPos.y, strainerPos.z);
  addMesh(machine, new THREE.CylinderGeometry(0.014, 0.014, 0.024, 14), matStainlessBright, strainerPos.x, strainerPos.y + 0.042, strainerPos.z);
  // Translucent Waste Water Collection Tank
  const wasteMat = new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    transparent: true,
    opacity: 0.44,
    roughness: 0.25,
    depthWrite: false,
  });
  addMesh(machine, new THREE.CylinderGeometry(0.056, 0.056, 0.32, 22), wasteMat, wastePos.x, wastePos.y, wastePos.z, false, true);
  addMesh(
    machine,
    new THREE.CylinderGeometry(0.05, 0.05, 0.17, 20),
    new THREE.MeshPhysicalMaterial({ color: 0x6b7a62, transparent: true, opacity: 0.72, roughness: 0.22 }),
    wastePos.x,
    wastePos.y - 0.055,
    wastePos.z,
    false,
    false
  );
  addMesh(machine, new THREE.CylinderGeometry(0.036, 0.038, 0.026, 18), matPolymerSlate, wastePos.x, wastePos.y + 0.172, wastePos.z);
  // Waste Tank Float Switch with safety fault LED
  addMesh(machine, new RoundedBoxGeometry(0.024, 0.036, 0.024, 2, 0.003), matHangerPetrol, wastePos.x + 0.042, wastePos.y + 0.165, wastePos.z + 0.036);
  addMesh(
    machine,
    new THREE.SphereGeometry(0.005, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 2.0 }),
    wastePos.x + 0.042,
    wastePos.y + 0.174,
    wastePos.z + 0.049,
    false,
    false
  );
  // Drain Line Tube running from under-grate drip tray sump -> Strainer -> Waste Tank
  const curveDrain = addTube(
    [
      [chX + 0.02, dripTrayY - 0.02, -0.06],
      [-0.12, 0.76, -0.14],
      [strainerPos.x, strainerPos.y + 0.05, strainerPos.z],
      [wastePos.x, wastePos.y + 0.18, wastePos.z],
    ],
    0x94a3b8,
    0.0085,
    0.84
  );
  registerTubeFlow(curveDrain, 0x38bdf8, 16, 0.55, 'X', 0.024);

  // Animated Centrifugal DC Blower Impeller (draws room air via lower front intake louvers)
  const fanPos = new THREE.Vector3(0.045, bayBot + 0.105, 0.095);
  const fanGroup = new THREE.Group();
  fanGroup.position.copy(fanPos);
  machine.add(fanGroup);
  addMesh(fanGroup, new THREE.CylinderGeometry(0.088, 0.088, 0.076, 24).rotateX(Math.PI / 2), matRubberGasket, 0, 0, 0);
  addMesh(fanGroup, new THREE.CylinderGeometry(0.06, 0.06, 0.08, 20).rotateX(Math.PI / 2), matChamberWall, 0, 0, 0.004);
  const blowerImpellerGroup = new THREE.Group();
  fanGroup.add(blowerImpellerGroup);
  for (let bl = 0; bl < 10; bl++) {
    const a = (bl / 10) * Math.PI * 2;
    const blade = addMesh(blowerImpellerGroup, new THREE.BoxGeometry(0.032, 0.005, 0.04), matAluminumFrame, Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0.024, false, false);
    blade.rotation.z = a + 0.45;
  }
  addMesh(blowerImpellerGroup, new THREE.CylinderGeometry(0.021, 0.021, 0.088, 14).rotateX(Math.PI / 2), matStainlessBright, 0, 0, 0.006);
  addMesh(fanGroup, new RoundedBoxGeometry(0.082, 0.096, 0.068, 2, 0.005), matRubberGasket, 0.032, 0.072, -0.012);

  // Dynamic PTC Heating Element Duct + Rear Vertical Air Duct routing warm air up into the Lowering Head!
  const heaterPos = new THREE.Vector3(0.078, bayBot + 0.4, 0.065);
  addMesh(machine, new RoundedBoxGeometry(0.102, 0.44, 0.082, 2, 0.008), matAluminumFrame, heaterPos.x, bayBot + 0.425, heaterPos.z - 0.012);
  addMesh(machine, new THREE.BoxGeometry(0.08, 0.21, 0.064), matChamberWall, heaterPos.x, heaterPos.y, heaterPos.z + 0.006);
  const matHeaterCoil = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    metalness: 0.7,
    roughness: 0.25,
  });
  for (let i = -4; i <= 4; i++) {
    addMesh(machine, new THREE.BoxGeometry(0.068, 0.008, 0.05), matHeaterCoil, heaterPos.x, heaterPos.y + i * 0.02, heaterPos.z + 0.014, false, false);
  }
  const heaterGlow = new THREE.PointLight(0xf59e0b, 0.45, 0.45);
  heaterGlow.position.set(heaterPos.x, heaterPos.y, heaterPos.z + 0.08);
  machine.add(heaterGlow);

  // Rear Vertical Warm-Air Duct routing from PTC heater discharge up the chamber rear wall into the stationary Top Rear Post Manifold
  const airDuctCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(heaterPos.x, bayBot + 0.64, heaterPos.z - 0.01),
    new THREE.Vector3(heaterPos.x, 0.82, -0.18),
    new THREE.Vector3(0.095, 0.96, -0.246),
    new THREE.Vector3(0.095, 1.86, -0.246),
    new THREE.Vector3(chX + 0.044, topHeadManifoldY, rearPostZ - 0.006),
  ]);
  const airDuctMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.72,
    roughness: 0.3,
    transparent: true,
    opacity: 0.72,
  });
  machine.add(new THREE.Mesh(new THREE.TubeGeometry(airDuctCurve, 44, 0.024, 14, false), airDuctMat));
  registerTubeFlow(airDuctCurve, 0xf59e0b, 28, 0.58, 'A', 0.032);

  // Chamber Active 3D Particle Clouds (Side-Wall Wash Droplets, Open-Grate Runoff, Lowering Head Mist & Warm Air!)
  const washSprayPts = createParticlePoints(150, 0xfbbf24, 0.022, false);
  const grateDripPts = createParticlePoints(75, 0x7dd3fc, 0.019, false);
  const mistPtsS = createParticlePoints(96, 0x38bdf8, 0.028, false);
  const mistPtsD = createParticlePoints(96, 0x34d399, 0.028, false);
  const airDryPts = createParticlePoints(110, 0xf59e0b, 0.03, false);
  const tmpCurvePt = new THREE.Vector3();

  // Electronics DIN Bay (ESP32, 4-Ch Relay Module, 12V PSU)
  const elecX = 0.4;
  const backplateZ = -0.08;
  addMesh(machine, new THREE.BoxGeometry(0.35, bayH - 0.05, 0.014), matPerforated, elecX, (bayBot + bayTop) / 2, backplateZ);
  addMesh(machine, new THREE.BoxGeometry(0.32, 0.022, 0.012), matStainlessBright, elecX, bayBot + 0.5, backplateZ + 0.012);
  addMesh(machine, new THREE.BoxGeometry(0.32, 0.022, 0.012), matStainlessBright, elecX, bayBot + 0.31, backplateZ + 0.012);
  addMesh(machine, new THREE.BoxGeometry(0.028, bayH - 0.08, 0.036), matAluminumFrame, 0.25, (bayBot + bayTop) / 2, backplateZ + 0.018);

  const espPos = new THREE.Vector3(elecX + 0.02, bayBot + 0.51, backplateZ + 0.032);
  const espGroup = new THREE.Group();
  espGroup.position.copy(espPos);
  machine.add(espGroup);
  addMesh(espGroup, new RoundedBoxGeometry(0.18, 0.125, 0.014, 2, 0.003), new THREE.MeshStandardMaterial({ color: 0x0f5132, roughness: 0.38, metalness: 0.15 }), 0, 0, 0);
  addMesh(espGroup, new THREE.BoxGeometry(0.102, 0.082, 0.012), matRubberGasket, 0, 0.006, 0.012);
  addMesh(espGroup, new THREE.BoxGeometry(0.068, 0.056, 0.008), matStainlessBright, 0, 0.014, 0.02);
  const matTermGreen = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 });
  addMesh(espGroup, new THREE.BoxGeometry(0.022, 0.102, 0.02), matTermGreen, -0.072, 0, 0.014);
  addMesh(espGroup, new THREE.BoxGeometry(0.022, 0.102, 0.02), matTermGreen, 0.072, 0, 0.014);
  addMesh(espGroup, new THREE.SphereGeometry(0.005, 8, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 2.5 }), -0.034, -0.024, 0.02, false, false);
  addMesh(espGroup, new THREE.SphereGeometry(0.005, 8, 8), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.5 }), 0.034, -0.024, 0.02, false, false);

  const relayPos = new THREE.Vector3(elecX + 0.02, bayBot + 0.31, backplateZ + 0.034);
  const relayGroup = new THREE.Group();
  relayGroup.position.copy(relayPos);
  machine.add(relayGroup);
  addMesh(relayGroup, new RoundedBoxGeometry(0.215, 0.115, 0.014, 2, 0.003), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.42 }), 0, 0, 0);
  const matRelayBlue = new THREE.MeshPhysicalMaterial({ color: 0x2563eb, roughness: 0.25, clearcoat: 0.4 });
  for (let i = 0; i < 4; i++) {
    const rx = -0.069 + i * 0.046;
    addMesh(relayGroup, new RoundedBoxGeometry(0.036, 0.056, 0.034, 2, 0.003), matRelayBlue, rx, 0.008, 0.02);
    addMesh(relayGroup, new THREE.SphereGeometry(0.004, 8, 8), new THREE.MeshStandardMaterial({ color: i < 2 ? 0xef4444 : 0x22c55e, emissive: i < 2 ? 0xef4444 : 0x22c55e, emissiveIntensity: 2.0 }), rx, -0.036, 0.012, false, false);
  }
  addMesh(relayGroup, new THREE.BoxGeometry(0.185, 0.018, 0.018), matTermGreen, 0, 0.046, 0.014);

  const psuPos = new THREE.Vector3(elecX + 0.01, bayBot + 0.095, 0.04);
  const psuGroup = new THREE.Group();
  psuGroup.position.copy(psuPos);
  machine.add(psuGroup);
  const matPsuPerf = new THREE.MeshStandardMaterial({ map: perfPsuTex, metalness: 0.8, roughness: 0.26 });
  addMesh(psuGroup, new RoundedBoxGeometry(0.25, 0.095, 0.165, 2, 0.004), matPsuPerf, 0, 0, 0);
  addMesh(psuGroup, new THREE.BoxGeometry(0.21, 0.034, 0.024), matRubberGasket, 0, -0.018, 0.088);
  for (let s = 0; s < 7; s++) {
    addMesh(psuGroup, new THREE.CylinderGeometry(0.006, 0.006, 0.008, 10).rotateX(Math.PI / 2), matStainlessBright, -0.08 + s * 0.0265, -0.018, 0.102);
  }
  addMesh(psuGroup, new THREE.SphereGeometry(0.0055, 8, 8), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.6 }), 0.098, -0.014, 0.096, false, false);

  addTube([[psuPos.x - 0.075, psuPos.y - 0.01, psuPos.z + 0.09], [0.26, bayBot + 0.18, -0.04], [relayPos.x - 0.075, relayPos.y + 0.05, relayPos.z + 0.01]], 0xef4444, 0.004, 1.0);
  addTube([[psuPos.x - 0.045, psuPos.y - 0.01, psuPos.z + 0.09], [0.27, bayBot + 0.19, -0.05], [espPos.x - 0.068, espPos.y - 0.03, espPos.z + 0.01]], 0x1e293b, 0.004, 1.0);
  addTube([[espPos.x + 0.068, espPos.y - 0.02, espPos.z + 0.01], [0.51, bayBot + 0.41, -0.04], [relayPos.x + 0.068, relayPos.y + 0.05, relayPos.z + 0.01]], 0xf59e0b, 0.0038, 1.0);

  // ─── 7. EXTERIOR SHEET-METAL SKIN PANELS ───
  const lowerPanelH = SPLIT_Y - postT / 2 - (Y0 + postT);
  const lowerPanelY = Y0 + postT + lowerPanelH / 2;

  const frontServiceDoor = addMesh(
    machine,
    new RoundedBoxGeometry(CW - postT * 2 - 0.006, lowerPanelH - 0.006, 0.02, 2, 0.004),
    matPowderWhite,
    0,
    lowerPanelY,
    CD / 2 - 0.018
  );
  exteriorPanels.push(frontServiceDoor);

  const doorSeamTop = addMesh(machine, new THREE.BoxGeometry(CW - postT * 2, 0.004, 0.022), matSeamDark, 0, SPLIT_Y - postT / 2 - 0.002, CD / 2 - 0.018, false, false);
  exteriorPanels.push(doorSeamTop);

  const nameplate = addMesh(
    machine,
    new THREE.PlaneGeometry(0.28, 0.07),
    new THREE.MeshBasicMaterial({ map: makeNameplateTex() }),
    -0.37,
    SPLIT_Y - 0.115,
    CD / 2 - 0.006,
    false,
    false
  );
  const accentLedStrip = addMesh(
    machine,
    new RoundedBoxGeometry(0.28, 0.008, 0.008, 2, 0.003),
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 1.6 }),
    -0.37,
    SPLIT_Y - 0.165,
    CD / 2 - 0.006,
    false,
    false
  );
  exteriorPanels.push(nameplate, accentLedStrip);

  const camLockOuter = addMesh(machine, new THREE.CylinderGeometry(0.016, 0.016, 0.012, 16).rotateX(Math.PI / 2), matStainlessBright, 0.5, lowerPanelY + 0.04, CD / 2 - 0.006);
  const camLockCore = addMesh(machine, new THREE.CylinderGeometry(0.008, 0.008, 0.015, 14).rotateX(Math.PI / 2), matRubberGasket, 0.5, lowerPanelY + 0.04, CD / 2 - 0.005);
  exteriorPanels.push(camLockOuter, camLockCore);

  const louverGroup = new THREE.Group();
  louverGroup.position.set(0.03, bayBot + 0.105, CD / 2 - 0.012);
  machine.add(louverGroup);
  addMesh(louverGroup, new RoundedBoxGeometry(0.185, 0.165, 0.012, 2, 0.003), matAluminumFrame, 0, 0, 0);
  addMesh(louverGroup, new THREE.BoxGeometry(0.162, 0.142, 0.014), matRubberGasket, 0, 0, 0.002);
  for (let l = -3; l <= 3; l++) {
    const slat = addMesh(louverGroup, new THREE.BoxGeometry(0.156, 0.011, 0.016), matStainlessBright, 0, l * 0.02, 0.009);
    slat.rotation.x = 0.42;
  }

  const rightSideUpper = addMesh(machine, new RoundedBoxGeometry(0.018, upperH, CD - postT * 2, 2, 0.003), matPowderWhite, CW / 2 - 0.016, upperCenterY, 0);
  const rightSideLower = addMesh(machine, new RoundedBoxGeometry(0.018, lowerPanelH, CD - postT * 2, 2, 0.003), matPowderWhite, CW / 2 - 0.016, lowerPanelY, 0);
  const leftSideLower = addMesh(machine, new RoundedBoxGeometry(0.018, lowerPanelH, CD - postT * 2, 2, 0.003), matPowderWhite, -CW / 2 + 0.016, lowerPanelY, 0);
  const leftSideUpper = addMesh(machine, new RoundedBoxGeometry(0.018, upperH, CD - postT * 2, 2, 0.003), matPowderWhite, -CW / 2 + 0.016, upperCenterY, 0);
  addMesh(machine, new THREE.BoxGeometry(CW - postT * 2, lowerPanelH, 0.016), matPowderWhite, 0, lowerPanelY, -CD / 2 + 0.02);
  exteriorPanels.push(rightSideUpper, rightSideLower, leftSideLower, leftSideUpper);

  // ─── View Mode Switching (Exterior vs Internal Cutaway) ───
  const setView = (view: StageView) => {
    const isExt = view === 'exterior';
    exteriorPanels.forEach((p) => {
      p.visible = isExt;
    });
    louverGroup.visible = isExt;
    glassPane.visible = isExt;
    if (!isExt) {
      rightSideLower.material = matCutawayGhost;
      rightSideLower.visible = true;
      rightSideUpper.material = matCutawayGhost;
      rightSideUpper.visible = true;
    } else {
      rightSideLower.material = matPowderWhite;
      rightSideUpper.material = matPowderWhite;
    }
  };
  setView(initialView);

  // ─── Real-Time Kinematics & 3D Particle Simulation Engine ───
  let pulseClock = 0;

  const applySimulation = (frame: CleaningSimFrame, dt: number) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    pulseClock += safeDt;

    // 1) Front-to-back moving tray shuttle driven by rear rack motor
    trayGroup.position.z = trayBaseZ + frame.trayOffsetZ;

    // 2) End clamps (front toe + rear heel) grip/release photorealistic sneakers on the moving tray
    const frontZ = 0.182 - frame.clampClose * 0.026;
    const rearZ = -0.174 + frame.clampClose * 0.024;
    for (const c of endClampRigs) {
      c.front.position.z = frontZ;
      c.rear.position.z = rearZ;
    }

    // 3) Hinged retractable collar hoods swing forward over sneaker openings (rotX=0) and flip cleanly back behind heel (rotX=-0.88)
    for (const h of collarHoodGroups) {
      h.rotation.x = -(1 - frame.hoodEngage) * 0.88;
    }

    // 4) Rear-post Sanitize, Deodorize & Warm-Air Head lowers smoothly into upward-facing sneaker openings
    const headY = headParkedY - frame.headLower * (headParkedY - headLoweredY);
    loweringHeadGroup.position.y = headY;

    // 5) Tactile rotary soft-bristle sweep on the 3 preserved upright plush brushes as sneakers shuttle past
    for (const br of brushVisualRigs) {
      if (frame.brushContactPulse > 0.01) {
        br.rollerGroup.rotation.y += safeDt * 3.2 * frame.brushContactPulse * br.dir;
      } else {
        br.rollerGroup.rotation.y += (br.baseRot - br.rollerGroup.rotation.y) * Math.min(1, safeDt * 4.0);
      }
    }

    // 6) Low Side-Wall Wash Nozzle Spray Plumes + 3D Horizontal Droplet Streams (golden clean vs sky-cyan rinse)
    const isRinse = frame.washSprayKind === 'rinse';
    washPlumeMat.color.setHex(isRinse ? 0x38bdf8 : 0xfbbf24);
    washPlumeMat.opacity = frame.washSprayIntensity * 0.88;
    washNozLedMat.color.setHex(isRinse ? 0x7dd3fc : 0xfbbf24);
    washNozLedMat.emissive.setHex(isRinse ? 0x0ea5e9 : 0xd97706);
    washNozLedMat.emissiveIntensity = frame.washSprayIntensity > 0.05 ? 1.65 : 0.22;
    for (let i = 0; i < washPlumeMeshes.length; i++) {
      const s = 0.94 + Math.sin(pulseClock * 9.5 + i * 0.9) * 0.08 * frame.washSprayIntensity;
      washPlumeMeshes[i].scale.set(s, 0.88 + frame.washSprayIntensity * 0.24, 1);
    }

    // 3D Wash Droplet Streams firing horizontally inward from all 10 low side-wall nozzles onto the sneaker sidewalls
    washSprayPts.material.color.setHex(isRinse ? 0x7dd3fc : 0xfcd34d);
    washSprayPts.material.opacity = frame.washSprayIntensity * 0.92;
    if (frame.washSprayIntensity > 0.01) {
      const arr = washSprayPts.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < 150; i++) {
        const orig = washNozzleOrigins[i % washNozzleOrigins.length];
        const u = ((i * 0.071) + pulseClock * 2.15) % 1.0;
        const spreadZ = Math.sin(i * 12.7) * 0.026 * u;
        const spreadY = Math.cos(i * 9.3) * 0.014 * u - u * u * 0.042;
        arr[i * 3] = orig.x + orig.dirX * u * 0.25;
        arr[i * 3 + 1] = orig.y + spreadY;
        arr[i * 3 + 2] = orig.z + spreadZ;
      }
      washSprayPts.geometry.attributes.position.needsUpdate = true;
    }

    // 3D Runoff Droplets falling freely through the open slotted grate into the stainless drip tray
    grateDripPts.material.color.setHex(isRinse ? 0x7dd3fc : 0xbae6fd);
    grateDripPts.material.opacity = frame.drainFlowIntensity * 0.85;
    if (frame.drainFlowIntensity > 0.01) {
      const arr = grateDripPts.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < 75; i++) {
        const u = ((i * 0.137) + pulseClock * 1.45) % 1.0;
        const laneX = i % 2 === 0 ? shoeLanesX[0] : shoeLanesX[1];
        arr[i * 3] = laneX + Math.sin(i * 7.3) * 0.085;
        arr[i * 3 + 1] = trayDeckY - 0.005 - u * (trayDeckY - dripTrayY - 0.015);
        arr[i * 3 + 2] = trayBaseZ + frame.trayOffsetZ * 0.6 + Math.cos(i * 5.9) * 0.12;
      }
      grateDripPts.geometry.attributes.position.needsUpdate = true;
    }

    // 7) Lowering Head Fine-Mist Plumes + Swirling 3D Sanitize (Blue) & Deodorize (Emerald) Mist Clouds
    matMistPlumeS.opacity = frame.active ? frame.mistIntensity * 0.9 : 0.16;
    matMistPlumeD.opacity = frame.active ? frame.mistIntensity * 0.9 : 0.16;
    for (let i = 0; i < mistPlumeMeshes.length; i++) {
      const s = 0.94 + Math.sin(pulseClock * 6.8 + i * 1.1) * 0.07 * frame.mistIntensity;
      mistPlumeMeshes[i].scale.set(s, 0.9 + frame.mistIntensity * 0.2, 1);
    }

    const updateHeadMistPts = (pts: any, count: number, xOff: number, activeAmt: number) => {
      pts.material.opacity = frame.active ? activeAmt * 0.92 : 0;
      if (!frame.active || activeAmt <= 0.01) return;
      const arr = pts.geometry.attributes.position.array as Float32Array;
      const tipY = headY - 0.055;
      for (let i = 0; i < count; i++) {
        const u = ((i / count) + pulseClock * 0.95) % 1.0;
        const laneX = i % 2 === 0 ? shoeLanesX[0] : shoeLanesX[1];
        const ang = i * 2.399 + u * 5.2 + pulseClock * 2.4;
        const rad = 0.004 + u * 0.036 * (0.65 + 0.35 * ((i * 0.618) % 1));
        arr[i * 3] = laneX + xOff + Math.cos(ang) * rad;
        arr[i * 3 + 1] = tipY - u * 0.135;
        arr[i * 3 + 2] = headZ + 0.01 + Math.sin(ang) * rad;
      }
      pts.geometry.attributes.position.needsUpdate = true;
    };
    updateHeadMistPts(mistPtsS, 96, -0.028, frame.mistIntensity);
    updateHeadMistPts(mistPtsD, 96, 0.028, frame.mistIntensity);

    // Warm-Air Interior Drying Plumes + Swirling 3D Warm-Air Streams (strictly interlocked — zero liquid!)
    matAirPlume.opacity = frame.airDryIntensity * 0.82;
    for (let i = 0; i < airPlumeMeshes.length; i++) {
      const s = 0.92 + Math.sin(pulseClock * 11.0 + i * 1.3) * 0.09 * frame.airDryIntensity;
      airPlumeMeshes[i].scale.set(s, 0.88 + frame.airDryIntensity * 0.24, 1);
    }
    headAirOutletMat.emissiveIntensity = 0.25 + frame.airDryIntensity * 2.1;

    airDryPts.material.opacity = frame.airDryIntensity * 0.92;
    if (frame.airDryIntensity > 0.01) {
      const arr = airDryPts.geometry.attributes.position.array as Float32Array;
      const tipY = headY - 0.048;
      for (let i = 0; i < 110; i++) {
        const u = ((i / 110) + pulseClock * 0.85) % 1.0;
        const laneX = i % 2 === 0 ? shoeLanesX[0] : shoeLanesX[1];
        const ang = i * 2.399 + u * 8.0 + pulseClock * 3.5;
        // Downward jet into shoe opening (u < 0.55) curling warmly back out around collar (u >= 0.55)
        const downPhase = u < 0.55 ? u / 0.55 : (1.0 - u) / 0.45;
        const rad = u < 0.55 ? 0.008 + downPhase * 0.02 : 0.032 + (1.0 - downPhase) * 0.028;
        arr[i * 3] = laneX + Math.cos(ang) * rad;
        arr[i * 3 + 1] = tipY - downPhase * 0.135;
        arr[i * 3 + 2] = headZ - 0.015 + Math.sin(ang) * rad;
      }
      airDryPts.geometry.attributes.position.needsUpdate = true;
    }

    // 8) Animated Fluid & Warm-Air Flow Beads inside all lower-bay & rear-wall tubes
    const channelAmt: Record<FlowChannel, number> = {
      S: frame.motors.headMistPumps ? frame.mistIntensity : 0,
      D: frame.motors.headMistPumps ? frame.mistIntensity : 0,
      C: frame.motors.washRinsePumps && !isRinse ? frame.washSprayIntensity : 0,
      W: frame.motors.washRinsePumps && isRinse ? frame.washSprayIntensity : 0,
      X: frame.drainFlowIntensity,
      A: frame.airDryIntensity,
    };
    for (const fl of tubeFlows) {
      const amt = channelAmt[fl.channel];
      fl.pts.material.opacity = amt > 0.02 ? 0.4 + amt * 0.6 : 0;
      if (amt > 0.02) {
        const arr = fl.pts.geometry.attributes.position.array as Float32Array;
        for (let i = 0; i < fl.count; i++) {
          const u = ((i / fl.count) + pulseClock * fl.speed) % 1.0;
          fl.curve.getPoint(u, tmpCurvePt);
          arr[i * 3] = tmpCurvePt.x;
          arr[i * 3 + 1] = tmpCurvePt.y;
          arr[i * 3 + 2] = tmpCurvePt.z;
        }
        fl.pts.geometry.attributes.position.needsUpdate = true;
      }
    }

    // 9) Subtle Stage-Synced Chamber Mood Accent Lighting + Actuator/Pump/Blower/Heater Feedback
    if (!frame.active) {
      chamberTopLight.color.setHex(0xeef6ff);
      chamberTopLight.intensity = 0.85;
      chamberLedMat.emissive.setHex(0x38bdf8);
    } else if (frame.airDryIntensity > 0.15) {
      chamberTopLight.color.setHex(0xfff1d6);
      chamberTopLight.intensity = 0.98;
      chamberLedMat.emissive.setHex(0xf59e0b);
    } else if (frame.mistIntensity > 0.1) {
      chamberTopLight.color.setHex(0xdcfce7);
      chamberTopLight.intensity = 0.95;
      chamberLedMat.emissive.setHex(0x34d399);
    } else if (frame.washSprayIntensity > 0.1) {
      chamberTopLight.color.setHex(isRinse ? 0xe0f2fe : 0xfef3c7);
      chamberTopLight.intensity = 0.94;
      chamberLedMat.emissive.setHex(isRinse ? 0x38bdf8 : 0xf59e0b);
    } else {
      chamberTopLight.color.setHex(0xeef6ff);
      chamberTopLight.intensity = 0.88;
      chamberLedMat.emissive.setHex(0x38bdf8);
    }

    const pulse = 0.78 + 0.22 * Math.sin(pulseClock * 8.5);
    const setLed = (mat: any, isOn: boolean, onColor = 0x34d399, onEmissive = 0x10b981) => {
      if (isOn) {
        mat.color.setHex(onColor);
        mat.emissive.setHex(onEmissive);
        mat.emissiveIntensity = 1.85 * pulse;
      } else {
        mat.color.setHex(0x38bdf8);
        mat.emissive.setHex(0x0284c7);
        mat.emissiveIntensity = 0.24;
      }
    };
    setLed(trayMotorLedMat, frame.motors.trayDrive);
    setLed(headActuatorLedMat, frame.headLower > 0.08, 0x38bdf8, 0x0ea5e9);

    pumpSRig.headMat.emissiveIntensity = frame.motors.headMistPumps ? 1.55 * pulse : 0.12;
    pumpDRig.headMat.emissiveIntensity = frame.motors.headMistPumps ? 1.55 * pulse : 0.12;
    pumpCRig.headMat.emissiveIntensity = frame.motors.washRinsePumps && !isRinse ? 1.55 * pulse : 0.12;
    pumpWRig.headMat.emissiveIntensity = frame.motors.washRinsePumps && isRinse ? 1.55 * pulse : 0.12;

    blowerImpellerGroup.rotation.z -= frame.blowerRpm * safeDt;
    matHeaterCoil.emissiveIntensity = 0.4 + frame.heaterIntensity * 1.85;
    heaterGlow.intensity = 0.16 + frame.heaterIntensity * 0.75;
  };

  // ─── 3D Camera Projection Utility ───
  const projectTarget = (worldVec: any) => {
    const v = worldVec.clone().project(camera);
    return {
      xPct: Number(((v.x * 0.5 + 0.5) * 100).toFixed(1)),
      yPct: Number(((-v.y * 0.5 + 0.5) * 100).toFixed(1)),
    };
  };

  const getProjectedTargets = () => ({
    targets: {
      disinfectantReservoir: projectTarget(tankSDPos),
      deodorizerReservoir: projectTarget(tankCPos),
      disinfectantPump: projectTarget(pumpSPos),
      deodorizerPump: projectTarget(pumpDPos),
      mistNozzles: projectTarget(new THREE.Vector3(chX, headParkedY - 0.03, headZ)),
      dcFan: projectTarget(fanPos),
      heatingElement: projectTarget(heaterPos),
      esp32: projectTarget(espPos),
      relayModule: projectTarget(relayPos),
      powerSupply: projectTarget(psuPos),
      doorLock: projectTarget(doorLockPos),
      coinAcceptor: projectTarget(coinPos),
      qrScanner: projectTarget(qrPos),
    },
    simulated: {
      softBrushes: projectTarget(new THREE.Vector3(centerBrushX, (vBrushTopY + vBrushBotY) / 2 + 0.04, brushBeamZ)),
      movingTray: projectTarget(new THREE.Vector3(shoeLanesX[1], trayDeckY + 0.075, trayBaseZ + 0.06)),
      washNozzles: projectTarget(new THREE.Vector3(chLeft + 0.03, washNozY + 0.015, 0.05)),
      drainWaste: projectTarget(new THREE.Vector3(strainerPos.x, (strainerPos.y + wastePos.y) / 2, wastePos.z)),
    },
  });

  const resize = (width: number, height: number) => {
    if (width <= 0 || height <= 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  const renderOnce = () => {
    renderer.render(scene, camera);
  };

  const dispose = () => {
    envRT.dispose();
    pmrem.dispose();
    createdTextures.forEach((t) => t.dispose?.());
    scene.traverse((obj: any) => {
      if (obj.geometry) obj.geometry.dispose?.();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m: any) => m.dispose?.());
        else obj.material.dispose?.();
      }
    });
    renderer.dispose();
  };

  return {
    setView,
    applySimulation,
    renderOnce,
    resize,
    getProjectedTargets,
    dispose,
  };
}
