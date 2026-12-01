/**
 * Modular Real-Time Three.js PBR Studio Engine for KixCleen ShoeCareStation.
 *
 * Uses the vendored MIT Three.js r170 ES runtime in ./vendor/ (zero CDN dependency,
 * zero React 19 peer conflicts, <700KB total). Features:
 *  - Mechanical 304 stainless steel Diamond-Style Shoe Hanger (◇) bolted into the ceiling
 *    splash bulkhead, suspending both shoes securely upright in a clean vertical position
 *  - Correct Hanging Orientation: detailed sculpted rubber OUTSOLES face forward (+Z)
 *    toward the front glass door; ankle openings & laced uppers face inward (-Z) toward
 *    the overhead mist nozzles and rear warm-air plenum
 *  - No front horizontal brush — completely unobstructed front glass view
 *  - Repositioned Soft Brushes with zero hanger interference:
 *      • Left Outer Vertical Soft Brush (M1, top motor driven)
 *      • Center Medial Vertical Soft Brush (M2, bottom floor motor driven cleanly beneath
 *        the Diamond Hanger's lower apex between both hanging shoes)
 *      • Right Outer Vertical Soft Brush (M3, top motor driven)
 *      • 2× Lower Pedestal Toe Soft Brushes (M4, beneath the hanging toe tips)
 *  - Live 4-stage animated cleaning simulation, Exterior <-> Internal Cutaway toggling,
 *    and exact 3D-projected coordinates for all 13 live parts + simulated chamber modules.
 */

import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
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

  // Dynamic emissive LED ring materials for active motor feedback (M1..M4)
  const makeMotorLedMat = () =>
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      metalness: 0.3,
      roughness: 0.25,
    });
  const motorLedMats = {
    m1Left: makeMotorLedMat(),
    m2Center: makeMotorLedMat(),
    m3Right: makeMotorLedMat(),
    m4LowerToe: makeMotorLedMat(),
  };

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

  // ─── 3. CLEANING CHAMBER (STRAIGHT HORIZONTAL SHOE BAR + SOLE-FORWARD SHOES + 3 FULL-HEIGHT VERTICAL BRUSHES) ───
  const chLeft = -CW / 2 + postT; // -0.578
  const chRight = SPLIT_X - 0.019; // +0.191
  const chW = chRight - chLeft; // 0.769
  const chX = (chLeft + chRight) / 2; // -0.1935
  const chBot = SPLIT_Y + 0.018; // 0.878
  const chTop = Y0 + CH - postT; // 1.958
  const chH = chTop - chBot; // 1.080
  const chY = (chBot + chTop) / 2; // 1.418

  const motorDeckY = chTop - 0.196; // 1.762
  const wetFloorY = chBot + 0.016; // 0.894

  addMesh(machine, new THREE.BoxGeometry(chW + 0.02, chH, 0.022), matChamberWall, chX, chY, -CD / 2 + 0.055);
  addMesh(machine, new THREE.BoxGeometry(chW, 0.018, CD - 0.12), matChamberWall, chX, chTop - 0.01, -0.01);
  addMesh(machine, new THREE.BoxGeometry(0.018, chH, CD - 0.1), matChamberWall, chRight + 0.008, chY, -0.01);

  // Rear Warm-Air Drying Plenum Louver Grilles (blowing warm air straight into the inward-facing shoe openings!)
  for (const gx of [chX - 0.15, chX + 0.15]) {
    addMesh(machine, new RoundedBoxGeometry(0.135, 0.4, 0.012, 2, 0.003), matAluminumFrame, gx, 1.31, -CD / 2 + 0.072);
    addMesh(machine, new THREE.BoxGeometry(0.114, 0.37, 0.008), matRubberGasket, gx, 1.31, -CD / 2 + 0.076);
    for (let s = -6; s <= 6; s++) {
      const slat = addMesh(
        machine,
        new THREE.BoxGeometry(0.108, 0.008, 0.014),
        matStainlessBright,
        gx,
        1.31 + s * 0.025,
        -CD / 2 + 0.08,
        false,
        true
      );
      slat.rotation.x = -0.35;
    }
  }

  // Perforated Stainless Drainage Grate Floor + Splash Bulkhead Plate
  addMesh(machine, new THREE.BoxGeometry(chW - 0.016, 0.016, CD - 0.12), matPerforated, chX, wetFloorY, 0.0);
  addMesh(machine, new RoundedBoxGeometry(chW - 0.04, 0.014, 0.024, 2, 0.003), matStainlessBright, chX, wetFloorY - 0.004, CD / 2 - 0.068);
  addMesh(machine, new RoundedBoxGeometry(chW - 0.004, 0.018, CD - 0.11, 2, 0.003), matStainlessBright, chX, motorDeckY, -0.005);

  // Overhead Chamber LED Bar & Calibrated Studio Chamber Lights
  addMesh(
    machine,
    new THREE.BoxGeometry(chW - 0.08, 0.012, 0.026),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.85 }),
    chX,
    motorDeckY - 0.013,
    0.17,
    false,
    false
  );
  const chamberTopLight = new THREE.PointLight(0xeef6ff, 0.72, 1.6);
  chamberTopLight.position.set(chX - 0.14, motorDeckY - 0.08, 0.24);
  machine.add(chamberTopLight);

  const chamberSideFill = new THREE.PointLight(0xdbeafe, 0.26, 1.35);
  chamberSideFill.position.set(chX - 0.18, 1.28, 0.3);
  machine.add(chamberSideFill);

  const motorBayLight = new THREE.PointLight(0xf8fafc, 0.76, 0.95);
  motorBayLight.position.set(chX, motorDeckY + 0.12, 0.18);
  machine.add(motorBayLight);

  // 5 Horizontal Mechanical Lanes (Left Brush | Left Shoe + Rear-Upper Brush | Center Brush | Right Shoe + Rear-Upper Brush | Right Brush)
  const leftBrushX = chX - 0.292;
  const centerBrushX = chX;
  const rightBrushX = chX + 0.292;
  const shoeLanesX = [chX - 0.15, chX + 0.15];
  const sideBrushZ = 0.036;
  const frontUpperBrushZ = -0.106; // positioned cleanly BEHIND the sole-forward shoes to scrub their inward-facing front/lace upper!

  // Overhead Wire Raceway + Vertical Motor Power Conduit
  addMesh(machine, new RoundedBoxGeometry(chW - 0.03, 0.022, 0.032, 2, 0.004), matAluminumFrame, chX + 0.01, chTop - 0.036, -0.1);
  addMesh(machine, new THREE.CylinderGeometry(0.012, 0.012, 1.05, 14), matStainlessBright, chRight - 0.012, 1.38, -0.16);

  // ─── 3A. TOP SEALED MOTOR BAY (5 Top Brush Gear Motors: 3 Side/Medial M1-M3 + 2 Front-Face M4) ───
  function createBrushGearMotor(x: number, z: number, ledMat: any, scale = 1.0) {
    const mg = new THREE.Group();
    mg.position.set(x, motorDeckY + 0.009, z);
    mg.scale.set(scale, 1.0, scale);
    machine.add(mg);

    addMesh(mg, new RoundedBoxGeometry(0.104, 0.014, 0.104, 2, 0.003), matAluminumFrame, 0, 0.007, 0);
    for (const bx of [-0.038, 0.038]) {
      for (const bz of [-0.038, 0.038]) {
        addMesh(mg, new THREE.CylinderGeometry(0.006, 0.006, 0.009, 6), matStainlessBright, bx, 0.016, bz);
      }
    }
    addMesh(mg, new THREE.CylinderGeometry(0.036, 0.04, 0.034, 22), matStainlessBright, 0, 0.03, 0);
    addMesh(mg, new THREE.CylinderGeometry(0.043, 0.043, 0.088, 22), matMotorBody, 0, 0.088, 0);
    for (let f = 0; f < 5; f++) {
      addMesh(mg, new THREE.CylinderGeometry(0.048, 0.048, 0.0055, 22), matAluminumFrame, 0, 0.056 + f * 0.0145, 0);
    }
    addMesh(mg, new THREE.CylinderGeometry(0.0446, 0.0446, 0.011, 22), ledMat, 0, 0.125, 0, false, false);
    addMesh(mg, new THREE.CylinderGeometry(0.033, 0.041, 0.018, 20), matCopper, 0, 0.138, 0);
    addMesh(mg, new RoundedBoxGeometry(0.026, 0.03, 0.024, 2, 0.003), matRubberGasket, 0, 0.106, -0.046);
    return mg;
  }

  createBrushGearMotor(leftBrushX, sideBrushZ, motorLedMats.m1Left, 1.0);
  createBrushGearMotor(centerBrushX, sideBrushZ, motorLedMats.m2Center, 1.0);
  createBrushGearMotor(rightBrushX, sideBrushZ, motorLedMats.m3Right, 1.0);
  createBrushGearMotor(shoeLanesX[0], frontUpperBrushZ, motorLedMats.m4LowerToe, 0.88);
  createBrushGearMotor(shoeLanesX[1], frontUpperBrushZ, motorLedMats.m4LowerToe, 0.88);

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

  // ─── 3C. 5 EQUAL-HEIGHT FIXED-AXIS VERTICAL SOFT BRUSHES (3 Side/Medial M1-M3 + 2 Front-Face M4) ───
  interface VerticalBrushRig {
    spinGroup: any;
    spinDir: number;
    role: 'side' | 'center' | 'frontFace';
  }
  const verticalBrushRigs: VerticalBrushRig[] = [];

  const verticalBrushTopY = 1.652;
  const verticalBrushBotY = 1.004;
  const verticalBrushSpecs: Array<{
    x: number;
    z: number;
    spinDir: number;
    ledMat: any;
    role: 'side' | 'center' | 'frontFace';
    rCore: number;
    rOuter: number;
  }> = [
    { x: leftBrushX, z: sideBrushZ, spinDir: 1, ledMat: motorLedMats.m1Left, role: 'side', rCore: 0.031, rOuter: 0.055 },
    { x: centerBrushX, z: sideBrushZ, spinDir: -1, ledMat: motorLedMats.m2Center, role: 'center', rCore: 0.031, rOuter: 0.055 },
    { x: rightBrushX, z: sideBrushZ, spinDir: -1, ledMat: motorLedMats.m3Right, role: 'side', rCore: 0.031, rOuter: 0.055 },
    // 2 Full-Height Shoe-Front/Lace Brushes (same height as M1-M3, positioned behind the sole-forward shoes to clean the inward front/upper side!)
    { x: shoeLanesX[0], z: frontUpperBrushZ, spinDir: -1, ledMat: motorLedMats.m4LowerToe, role: 'frontFace', rCore: 0.026, rOuter: 0.045 },
    { x: shoeLanesX[1], z: frontUpperBrushZ, spinDir: 1, ledMat: motorLedMats.m4LowerToe, role: 'frontFace', rCore: 0.026, rOuter: 0.045 },
  ];

  for (const spec of verticalBrushSpecs) {
    const isFront = spec.role === 'frontFace';
    addMesh(machine, new THREE.CylinderGeometry(isFront ? 0.02 : 0.024, isFront ? 0.024 : 0.028, 0.014, 18), matRubberGasket, spec.x, motorDeckY - 0.015, spec.z);
    const bg = new THREE.Group();
    bg.position.set(spec.x, wetFloorY + 0.008, spec.z);
    machine.add(bg);
    addMesh(bg, new THREE.CylinderGeometry(isFront ? 0.03 : 0.036, isFront ? 0.034 : 0.04, 0.014, 20), matStainlessBright, 0, 0.007, 0);
    addMesh(bg, new THREE.CylinderGeometry(isFront ? 0.02 : 0.024, isFront ? 0.024 : 0.028, 0.032, 18), matAluminumFrame, 0, 0.028, 0);
    addMesh(bg, new THREE.CylinderGeometry(0.016, 0.016, 0.008, 18), matRubberGasket, 0, 0.046, 0);

    const spinGroup = new THREE.Group();
    spinGroup.position.set(spec.x, 0, spec.z);
    machine.add(spinGroup);

    // Flexible Jaw Coupling + Full-Length Stainless Shaft + Full-Height Plush Soft Roller (Fixed-Axis Rotary!)
    addMesh(spinGroup, new THREE.CylinderGeometry(0.024, 0.016, 0.01, 16), matStainlessBright, 0, motorDeckY - 0.026, 0);
    addMesh(spinGroup, new THREE.CylinderGeometry(0.016, 0.016, 0.022, 14), matAluminumFrame, 0, motorDeckY - 0.044, 0);
    addMesh(spinGroup, new THREE.CylinderGeometry(0.0175, 0.0175, 0.01, 8), spec.ledMat, 0, motorDeckY - 0.058, 0);
    addMesh(spinGroup, new THREE.CylinderGeometry(0.016, 0.016, 0.022, 14), matAluminumFrame, 0, motorDeckY - 0.072, 0);

    addMesh(spinGroup, new THREE.CylinderGeometry(0.0095, 0.0095, motorDeckY - wetFloorY - 0.01, 16), matStainlessBright, 0, (motorDeckY + wetFloorY) / 2, 0);
    const capR = isFront ? 0.024 : 0.032;
    addMesh(spinGroup, new THREE.CylinderGeometry(capR, capR, 0.02, 20), matPolymerSlate, 0, verticalBrushTopY + 0.01, 0);
    addMesh(spinGroup, new THREE.CylinderGeometry(capR, capR, 0.02, 20), matPolymerSlate, 0, verticalBrushBotY - 0.01, 0);

    const rollerMesh = buildPlushBrushCylinderGroup(verticalBrushTopY - verticalBrushBotY, spec.rCore, spec.rOuter, spec.spinDir, true);
    rollerMesh.position.y = (verticalBrushTopY + verticalBrushBotY) / 2;
    spinGroup.add(rollerMesh);

    verticalBrushRigs.push({
      spinGroup,
      spinDir: spec.spinDir,
      role: spec.role,
    });
  }

  // ─── 3D. OVERHEAD MIST MANIFOLD & 4 BRASS ATOMIZING NOZZLES (Spraying into Inward-Facing Shoe Openings!) ───
  const manifoldY = motorDeckY - 0.042;
  const manifoldZ = -0.18;
  addMesh(machine, new RoundedBoxGeometry(0.54, 0.028, 0.04, 2, 0.006), matStainlessBright, chX, manifoldY, manifoldZ);
  for (const mx of [chX - 0.2, chX + 0.2]) {
    addMesh(machine, new THREE.CylinderGeometry(0.01, 0.01, 0.042, 14), matStainlessBright, mx, motorDeckY - 0.02, manifoldZ);
  }

  const matPlume = new THREE.MeshBasicMaterial({
    map: mistPlumeTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistPlumeMeshes: any[] = [];

  for (const sx of shoeLanesX) {
    for (const ox of [-0.04, 0.04]) {
      const nx = sx + ox;
      const nozG = new THREE.Group();
      nozG.position.set(nx, manifoldY - 0.016, manifoldZ + 0.016);
      nozG.rotation.x = 0.26; // aims forward-down right into each shoe's inward-facing collar opening!
      machine.add(nozG);
      addMesh(nozG, new THREE.CylinderGeometry(0.011, 0.011, 0.022, 6), matBrass, 0, -0.01, 0);
      addMesh(nozG, new THREE.CylinderGeometry(0.007, 0.0045, 0.018, 14), matStainlessBright, 0, -0.026, 0);
      for (const rotY of [0, 0.72]) {
        const plume = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.25), matPlume);
        plume.position.set(0, -0.145, 0.0);
        plume.rotation.y = rotY;
        nozG.add(plume);
        mistPlumeMeshes.push(plume);
      }
    }
  }

  // ─── 3E. STRAIGHT HORIZONTAL 304 STAINLESS SHOE-INSERTION BAR + SOLE-FORWARD VERTICAL SHOES ───
  // Straight horizontal mounting bar positioned cleanly in the corridor between the 3 side/medial brushes (+0.036)
  // and the 2 full-height shoe-front/lace brushes (-0.106), so both shoes sit 100% visible in front while
  // the 2 full-height rear brushes scrub the inward-facing front/lace side of the shoes!
  const barY = 1.508;
  const barZ = -0.044;
  const horizontalBarGroup = new THREE.Group();
  horizontalBarGroup.position.set(chX, barY, barZ);
  machine.add(horizontalBarGroup);

  // Main Straight Horizontal 304 Brushed Stainless Steel Rail Bar spanning full chamber width
  const barSpanW = chW - 0.008;
  addMesh(horizontalBarGroup, new RoundedBoxGeometry(barSpanW, 0.03, 0.022, 2, 0.005), matStainlessBright, 0, 0, 0);
  // Crisp KixCleen Sky-Blue Anodized Horizontal Accent Inlay Strip along front face
  addMesh(
    horizontalBarGroup,
    new RoundedBoxGeometry(barSpanW - 0.044, 0.0065, 0.005, 1, 0.001),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.45, roughness: 0.28 }),
    0,
    0,
    0.0105
  );
  // Parallel Upper Brushed Stainless Stabilizer Rod directly atop the straight horizontal bar
  addMesh(
    horizontalBarGroup,
    new THREE.CylinderGeometry(0.006, 0.006, barSpanW - 0.028, 16).rotateZ(Math.PI / 2),
    matAluminumFrame,
    0,
    0.021,
    -0.002
  );

  // Machined Petrol-Anodized Left & Right Side Wall Mounting Flanges + Rear-Wall Cantilever Support Arms
  for (const endSign of [-1, 1]) {
    const endX = endSign * (barSpanW / 2 - 0.008);
    addMesh(horizontalBarGroup, new RoundedBoxGeometry(0.022, 0.068, 0.052, 2, 0.004), matHangerPetrol, endX, 0.004, 0);
    for (const by of [-0.022, 0.026]) {
      addMesh(horizontalBarGroup, new THREE.CylinderGeometry(0.005, 0.005, 0.058, 6).rotateX(Math.PI / 2), matStainlessBright, endX, by, 0);
    }
    // Rear cantilever support strut anchoring the horizontal bar solidly to the chamber rear wall
    const armX = endSign * (barSpanW / 2 - 0.045);
    const armLen = Math.abs(-CD / 2 + 0.066 - barZ);
    addMesh(horizontalBarGroup, new RoundedBoxGeometry(0.018, 0.022, armLen, 2, 0.003), matAluminumFrame, armX, 0, -armLen / 2);
    addMesh(horizontalBarGroup, new RoundedBoxGeometry(0.042, 0.056, 0.014, 2, 0.003), matHangerPetrol, armX, 0, -armLen + 0.007);
  }

  /**
   * Builds a hyper-realistic athletic sneaker hanging VERTICALLY:
   *  - Heel at TOP (+Y), Rounded Toe Cap pointing straight DOWN (-Y)
   *  - Sculpted Contoured Rubber OUTSOLE with detailed traction tread facing FORWARD (+Z toward glass door!)
   *  - Ankle opening, padded dark-navy tongue, and 6 crisscrossed laces facing INWARD (-Z into chamber!)
   */
  function createHangingSoleForwardSneaker(isRightFoot = false) {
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
    const matSoleFace = new THREE.MeshStandardMaterial({
      map: isRightFoot ? outsoleTexRight : outsoleTexLeft,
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

    // 1) Anatomical Contoured Footprint Midsole & Outsole (True Left/Right Curved Sole Silhouette!)
    // Built directly in hanging X-Y footprint space (x: -0.06..+0.06 width, y: -0.155 toe .. +0.150 heel),
    // extruded back along -Z (sole face sits at +Z facing the front glass door; upper sits behind at -Z!).
    const makeFootprintShape = (inset = 0, mirror = false) => {
      const s = new THREE.Shape();
      const mx = (v: number) => (mirror ? -v : v);
      const m = inset;
      // Start at top heel center (+Y = heel, -Y = toe)
      s.moveTo(mx(0.0), 0.146 - m);
      s.bezierCurveTo(mx(0.038 - m), 0.145 - m, mx(0.048 - m), 0.112, mx(0.041 - m), 0.062); // outer heel wall
      s.bezierCurveTo(mx(0.036 - m), 0.025, mx(0.038 - m), -0.006, mx(0.052 - m), -0.046); // outer arch curve
      s.bezierCurveTo(mx(0.062 - m), -0.088, mx(0.058 - m), -0.132, mx(0.032 - m), -0.149 + m); // lateral forefoot
      s.bezierCurveTo(mx(0.012), -0.160 + m, mx(-0.020), -0.158 + m, mx(-0.038 + m), -0.142 + m); // rounded toe cap
      s.bezierCurveTo(mx(-0.058 + m), -0.120, mx(-0.056 + m), -0.074, mx(-0.044 + m), -0.038); // medial forefoot
      s.bezierCurveTo(mx(-0.033 + m), -0.002, mx(-0.032 + m), 0.028, mx(-0.040 + m), 0.064); // sculpted inner arch waist!
      s.bezierCurveTo(mx(-0.048 + m), 0.110, mx(-0.036 + m), 0.145 - m, mx(0.0), 0.146 - m);
      return s;
    };

    const footprintGroup = new THREE.Group();

    // Sculpted White Chunky Cupsole / Midsole wrapping organically around the footprint!
    const midsoleGeo = new THREE.ExtrudeGeometry(makeFootprintShape(0.0, isRightFoot), {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.004,
      bevelSegments: 4,
    });
    midsoleGeo.translate(0, 0, -0.036); // front sole edge at z ~ +0.003, midsole extends back to -0.043
    const midsoleMesh = new THREE.Mesh(midsoleGeo, matChunkyMidsole);
    midsoleMesh.castShadow = true;
    midsoleMesh.receiveShadow = true;
    footprintGroup.add(midsoleMesh);

    // Sculpted Dark Rubber Outsole Rim right on the front-facing bottom (+Z!)
    const outsoleRimGeo = new THREE.ExtrudeGeometry(makeFootprintShape(0.003, isRightFoot), {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.002,
      bevelSegments: 3,
    });
    outsoleRimGeo.translate(0, 0, 0.001);
    const outsoleRimMesh = new THREE.Mesh(outsoleRimGeo, matDarkOutsole);
    footprintGroup.add(outsoleRimMesh);

    // High-Resolution Mapped Outsole Traction Tread Face cleanly aligned to the contoured sole!
    const soleFacePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.122, 0.304), matSoleFace);
    soleFacePlane.position.set(0, -0.005, 0.0112);
    footprintGroup.add(soleFacePlane);

    // Sculpted 3D Rubber Tread Relief Pods along heel, arch shank & forefoot flex zones
    const heelPadGeo = new THREE.ExtrudeGeometry(makeFootprintShape(0.012, isRightFoot), {
      depth: 0.002,
      bevelEnabled: false,
    });
    heelPadGeo.scale(0.85, 0.36, 1);
    const heelPad = new THREE.Mesh(heelPadGeo, matDarkOutsole);
    heelPad.position.set(0, 0.082, 0.0095);
    footprintGroup.add(heelPad);

    // 2) Full Anatomical Sneaker Upper tucked behind the contoured midsole (facing INWARD -Z into chamber!)
    const upperBodyGeo = new THREE.ExtrudeGeometry(makeFootprintShape(0.005, isRightFoot), {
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

    // Rounded Toe-Box Vamp Dome & Heel Counter behind the sole (visible on 3/4 side view!)
    const toeVampDome = new THREE.Mesh(sphereScaled(0.048, 0.96, 1.24, 0.86), matUpperWhite);
    toeVampDome.position.set(0, -0.088, -0.072);
    footprintGroup.add(toeVampDome);

    const toeGuard = new THREE.Mesh(sphereScaled(0.046, 0.98, 0.85, 0.65), matGreySuede);
    toeGuard.position.set(0, -0.122, -0.048);
    footprintGroup.add(toeGuard);

    const heelCounter = new THREE.Mesh(sphereScaled(0.046, 0.96, 0.92, 0.82), matGreySuede);
    heelCounter.position.set(0, 0.105, -0.068);
    footprintGroup.add(heelCounter);

    // Signature Petrol-Navy & Sky-Blue Athletic Side Stripes on BOTH Left & Right Sidewalls!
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

    // Inward-Facing (-Z) Padded Dark-Navy Ankle Opening, Tongue & 6 Crisscrossed White Laces!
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

    // Center pivot cleanly at the upper heel/collar suspension zone so the shoe hangs straight down (-Y)!
    footprintGroup.position.set(0, -0.148, 0.052);
    g.add(footprintGroup);
    return g;
  }

  const shoeAnimGroups: any[] = [];

  for (let sIdx = 0; sIdx < 2; sIdx++) {
    const sideSign = sIdx === 0 ? -1 : 1;
    const localX = sideSign * 0.15;

    // 1) Machined Horizontal Bar Shoe-Insertion Clamp + Internal Shoe-Tree Arm
    // Clamps directly onto the straight horizontal bar (local y=0, z=0) so each shoe inserts directly onto the bar!
    addMesh(horizontalBarGroup, new RoundedBoxGeometry(0.084, 0.042, 0.032, 2, 0.005), matHangerPetrol, localX, 0.002, 0.0);
    addMesh(horizontalBarGroup, new RoundedBoxGeometry(0.072, 0.012, 0.036, 2, 0.003), matStainlessBright, localX, 0.022, 0.002);
    for (const bx of [-0.028, 0.028]) {
      addMesh(horizontalBarGroup, new THREE.CylinderGeometry(0.0045, 0.0045, 0.038, 6).rotateX(Math.PI / 2), matStainlessBright, localX + bx, 0.002, 0.0);
    }

    // Forward-cantilevered stainless shoe-tree arm emerging directly from the horizontal bar into the shoe's ankle cavity
    const insertArmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(localX, 0.0, 0.0),
      new THREE.Vector3(localX, -0.028, 0.008),
      new THREE.Vector3(localX, -0.068, 0.014), // enters inward-facing ankle collar directly from horizontal bar!
      new THREE.Vector3(localX, -0.165, 0.026), // internal shoe-tree spine supporting vertical sneaker!
    ]);
    const insertArmTube = new THREE.Mesh(new THREE.TubeGeometry(insertArmCurve, 22, 0.009, 12, false), matStainlessBright);
    insertArmTube.castShadow = true;
    horizontalBarGroup.add(insertArmTube);

    // Cushioned Charcoal TPU Heel-Insertion Saddle gripping the top heel rim directly against the horizontal bar
    addMesh(horizontalBarGroup, new RoundedBoxGeometry(0.066, 0.024, 0.042, 2, 0.005), matRubberGasket, localX, -0.002, 0.026);
    addMesh(horizontalBarGroup, new RoundedBoxGeometry(0.072, 0.01, 0.038, 2, 0.003), matStainlessBright, localX, 0.011, 0.024);

    // 2) Insert the Vertically Hanging Sole-Forward Athletic Sneaker directly onto the Straight Horizontal Bar!
    const shoePivot = new THREE.Group();
    // World pivot = (sx, 1.504, +0.010) -> Sole face sits completely unobstructed at z=+0.077; inward front/laces at -0.056 engage M4!
    shoePivot.position.set(localX, -0.004, 0.054);
    const sneakerMesh = createHangingSoleForwardSneaker(sIdx === 1);
    sneakerMesh.scale.setScalar(1.06);
    shoePivot.add(sneakerMesh);
    horizontalBarGroup.add(shoePivot);
    shoeAnimGroups.push({ group: shoePivot, phase: sIdx * 1.5 });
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

  const motorBayTransomH = chTop - motorDeckY - stile * 0.5;
  const motorBayTransomY = motorDeckY + motorBayTransomH / 2;
  const motorBayCover = addMesh(
    machine,
    new RoundedBoxGeometry(doorFrameW - stile * 1.7, motorBayTransomH, 0.014, 2, 0.003),
    new THREE.MeshPhysicalMaterial({ color: 0x162534, transparent: true, opacity: 0.6, roughness: 0.14, metalness: 0.3, clearcoat: 0.65 }),
    chX,
    motorBayTransomY,
    doorZ - 0.002,
    false,
    false
  );
  addMesh(machine, new RoundedBoxGeometry(doorFrameW - stile * 1.4, 0.016, 0.02, 2, 0.003), matAluminumFrame, chX, motorDeckY, doorZ);
  exteriorPanels.push(motorBayCover);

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

  // ─── 6. LOWER ENGINEERING BAY INTERNALS (All 13 Live Hardware Parts Preserved!) ───
  const bayBot = Y0 + 0.042;
  const bayTop = SPLIT_Y - 0.015;
  const bayH = bayTop - bayBot;

  addMesh(machine, new THREE.BoxGeometry(0.016, bayH, CD - 0.08), matAluminumFrame, 0.21, (bayBot + bayTop) / 2, 0);

  function createSolutionTank(x: number, z: number, liquidColor: string, code: string, title: string) {
    const tg = new THREE.Group();
    tg.position.set(x, bayBot + 0.36, z);
    machine.add(tg);
    addMesh(tg, new THREE.TorusGeometry(0.092, 0.006, 8, 24).rotateX(Math.PI / 2), matStainlessBright, 0, -0.13, 0);
    const hdpeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.42,
      roughness: 0.22,
      transmission: 0.5,
      thickness: 0.04,
      depthWrite: false,
    });
    addMesh(tg, new THREE.CylinderGeometry(0.088, 0.088, 0.34, 24), hdpeMat, 0, 0, 0, false, true);
    const liqMat = new THREE.MeshPhysicalMaterial({ color: liquidColor, transparent: true, opacity: 0.84, roughness: 0.14 });
    addMesh(tg, new THREE.CylinderGeometry(0.081, 0.081, 0.265, 22), liqMat, 0, -0.032, 0, false, false);
    const lblMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0895, 0.0895, 0.22, 24, 1, true, -Math.PI * 0.45, Math.PI * 0.95),
      new THREE.MeshBasicMaterial({ map: makeTankLabelTex(code, title, liquidColor), transparent: true, depthWrite: false })
    );
    tg.add(lblMesh);
    addMesh(tg, new THREE.CylinderGeometry(0.048, 0.05, 0.036, 20), matFasciaPetrol, 0, 0.185, 0);
    addMesh(tg, new THREE.CylinderGeometry(0.012, 0.012, 0.026, 12), matBrass, 0, 0.212, 0);
    return tg;
  }

  const tankSPos = new THREE.Vector3(-0.4, bayBot + 0.38, 0.05);
  const tankDPos = new THREE.Vector3(-0.18, bayBot + 0.38, 0.03);
  createSolutionTank(tankSPos.x, tankSPos.z, '#38bdf8', 'TANK S', 'DISINFECTANT');
  createSolutionTank(tankDPos.x, tankDPos.z, '#34d399', 'TANK D', 'DEODORIZER');

  function createDcPump(x: number, y: number, z: number, accentHex: number) {
    const pg = new THREE.Group();
    pg.position.set(x, y, z);
    machine.add(pg);
    addMesh(pg, new THREE.BoxGeometry(0.078, 0.01, 0.085), matAluminumFrame, 0, -0.052, 0);
    addMesh(pg, new THREE.CylinderGeometry(0.034, 0.034, 0.085, 20).rotateX(Math.PI / 2), matRubberGasket, 0, 0, -0.025);
    addMesh(
      pg,
      new THREE.CylinderGeometry(0.038, 0.038, 0.038, 20).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.3, metalness: 0.28 }),
      0,
      0,
      0.032
    );
    addMesh(pg, new THREE.CylinderGeometry(0.016, 0.016, 0.012, 14).rotateX(Math.PI / 2), matStainlessBright, 0, 0, 0.053);
    addMesh(pg, new THREE.CylinderGeometry(0.007, 0.007, 0.024, 10), matBrass, -0.022, -0.042, 0.034);
    addMesh(pg, new THREE.CylinderGeometry(0.007, 0.007, 0.024, 10), matBrass, 0.022, 0.042, 0.034);
    return pg;
  }

  const pumpSPos = new THREE.Vector3(-0.44, bayBot + 0.085, 0.08);
  const pumpDPos = new THREE.Vector3(-0.22, bayBot + 0.085, 0.07);
  createDcPump(pumpSPos.x, pumpSPos.y, pumpSPos.z, 0x0284c7);
  createDcPump(pumpDPos.x, pumpDPos.y, pumpDPos.z, 0x059669);

  function addTube(pts: number[][], tintHex: number, radius = 0.0055, opacity = 0.72) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const mat = new THREE.MeshPhysicalMaterial({ color: tintHex, transparent: opacity < 1, opacity, roughness: 0.25 });
    machine.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 8, false), mat));
  }

  addTube([[tankSPos.x, tankSPos.y - 0.17, tankSPos.z], [pumpSPos.x - 0.02, pumpSPos.y + 0.05, pumpSPos.z + 0.03]], 0x7dd3fc);
  addTube([[pumpSPos.x + 0.02, pumpSPos.y + 0.05, pumpSPos.z + 0.02], [-0.46, 0.56, -0.3], [-0.46, 1.72, -0.3], [chX - 0.18, manifoldY + 0.01, manifoldZ]], 0x38bdf8);
  addTube([[tankDPos.x, tankDPos.y - 0.17, tankDPos.z], [pumpDPos.x - 0.02, pumpDPos.y + 0.05, pumpDPos.z + 0.03]], 0x6ee7b7);
  addTube([[pumpDPos.x + 0.02, pumpDPos.y + 0.05, pumpDPos.z + 0.02], [-0.24, 0.56, -0.3], [-0.24, 1.72, -0.3], [chX + 0.18, manifoldY + 0.01, manifoldZ]], 0x34d399);

  // Animated Centrifugal DC Blower Impeller
  const fanPos = new THREE.Vector3(0.03, bayBot + 0.105, 0.06);
  const fanGroup = new THREE.Group();
  fanGroup.position.copy(fanPos);
  machine.add(fanGroup);
  addMesh(fanGroup, new THREE.CylinderGeometry(0.09, 0.09, 0.078, 24).rotateX(Math.PI / 2), matRubberGasket, 0, 0, 0);
  addMesh(fanGroup, new THREE.CylinderGeometry(0.062, 0.062, 0.082, 20).rotateX(Math.PI / 2), matChamberWall, 0, 0, 0.004);
  const blowerImpellerGroup = new THREE.Group();
  fanGroup.add(blowerImpellerGroup);
  for (let bl = 0; bl < 10; bl++) {
    const a = (bl / 10) * Math.PI * 2;
    const blade = addMesh(blowerImpellerGroup, new THREE.BoxGeometry(0.034, 0.005, 0.042), matAluminumFrame, Math.cos(a) * 0.038, Math.sin(a) * 0.038, 0.026, false, false);
    blade.rotation.z = a + 0.45;
  }
  addMesh(blowerImpellerGroup, new THREE.CylinderGeometry(0.022, 0.022, 0.09, 14).rotateX(Math.PI / 2), matStainlessBright, 0, 0, 0.006);
  addMesh(fanGroup, new RoundedBoxGeometry(0.084, 0.1, 0.072, 2, 0.005), matRubberGasket, 0.04, 0.072, -0.01);

  // Dynamic PTC Heating Element Duct
  const heaterPos = new THREE.Vector3(0.08, bayBot + 0.4, 0.04);
  addMesh(machine, new RoundedBoxGeometry(0.108, 0.46, 0.086, 2, 0.008), matAluminumFrame, heaterPos.x, bayBot + 0.43, heaterPos.z - 0.015);
  addMesh(machine, new THREE.BoxGeometry(0.086, 0.22, 0.068), matChamberWall, heaterPos.x, heaterPos.y, heaterPos.z + 0.006);
  const matHeaterCoil = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    metalness: 0.7,
    roughness: 0.25,
  });
  for (let i = -4; i <= 4; i++) {
    addMesh(machine, new THREE.BoxGeometry(0.074, 0.008, 0.052), matHeaterCoil, heaterPos.x, heaterPos.y + i * 0.02, heaterPos.z + 0.014, false, false);
  }
  const heaterGlow = new THREE.PointLight(0xf59e0b, 0.45, 0.45);
  heaterGlow.position.set(heaterPos.x, heaterPos.y, heaterPos.z + 0.08);
  machine.add(heaterGlow);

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

  // ─── Real-Time Kinematics State (Pure Fixed-Axis Rotary Spin — No Moving Rotator / Carriage!) ───
  let pulseClock = 0;

  const applySimulation = (frame: CleaningSimFrame, dt: number) => {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    pulseClock += safeDt;

    // 1) Fixed-axis counter-rotation of all 5 equal-height vertical soft brushes (M1-M3 sidewalls + M4 twin front-face)
    for (const rig of verticalBrushRigs) {
      const rpm =
        rig.role === 'frontFace'
          ? frame.frontFaceBrushRpm
          : rig.role === 'center'
          ? frame.centerBrushRpm
          : frame.sideBrushRpm;
      rig.spinGroup.rotation.y += rpm * rig.spinDir * safeDt;
    }

    // 2) Subtle harmonic suspension micro-flex on the inserted shoes from soft-bristle contact
    for (const sh of shoeAnimGroups) {
      sh.group.rotation.z = Math.sin(pulseClock * 3.6 + sh.phase) * frame.shoeFlexRad;
    }

    // 3) Motor Activation LED Rings (standby cyan -> pulsing emerald when energized)
    const pulse = 0.78 + 0.22 * Math.sin(pulseClock * 8.5);
    const setMotorLed = (mat: any, isOn: boolean) => {
      if (isOn) {
        mat.color.setHex(0x34d399);
        mat.emissive.setHex(0x10b981);
        mat.emissiveIntensity = 1.9 * pulse;
      } else {
        mat.color.setHex(0x38bdf8);
        mat.emissive.setHex(0x0284c7);
        mat.emissiveIntensity = 0.28;
      }
    };
    setMotorLed(motorLedMats.m1Left, frame.motors.m1Left);
    setMotorLed(motorLedMats.m2Center, frame.motors.m2Center);
    setMotorLed(motorLedMats.m3Right, frame.motors.m3Right);
    setMotorLed(motorLedMats.m4LowerToe, frame.motors.m4FrontFace);

    // 4) Fine-Mist Plumes, Centrifugal Drying Blower & PTC Heater Glow
    matPlume.opacity = 0.12 + frame.mistIntensity * 0.78;
    for (let i = 0; i < mistPlumeMeshes.length; i++) {
      const s = 0.94 + Math.sin(pulseClock * 6.0 + i * 1.1) * 0.06 * frame.mistIntensity;
      mistPlumeMeshes[i].scale.set(s, 0.92 + frame.mistIntensity * 0.14, 1);
    }
    blowerImpellerGroup.rotation.z -= frame.blowerRpm * safeDt;
    matHeaterCoil.emissiveIntensity = 0.45 + frame.heaterIntensity * 1.65;
    heaterGlow.intensity = 0.18 + frame.heaterIntensity * 0.62;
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
      disinfectantReservoir: projectTarget(tankSPos),
      deodorizerReservoir: projectTarget(tankDPos),
      disinfectantPump: projectTarget(pumpSPos),
      deodorizerPump: projectTarget(pumpDPos),
      mistNozzles: projectTarget(new THREE.Vector3(chX, manifoldY - 0.025, manifoldZ + 0.02)),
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
      brushMotors: projectTarget(new THREE.Vector3(leftBrushX, motorDeckY + 0.088, sideBrushZ)),
      horizontalShoeBar: projectTarget(new THREE.Vector3(shoeLanesX[0], barY + 0.005, barZ)),
      softBrushes: projectTarget(new THREE.Vector3(centerBrushX, 1.32, sideBrushZ)),
      frontFaceBrushes: projectTarget(new THREE.Vector3(shoeLanesX[1], 1.09, frontUpperBrushZ)),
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
