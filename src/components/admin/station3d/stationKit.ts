/**
 * KixCleen studio kit: procedural textures, PBR materials and the signature plush soft brush.
 * The look of every surface lives here, so the mechanical layout can change without touching it.
 */
import * as THREE from './vendor/three.module.min.js';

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

export function createStationKit() {
  const rand = mulberry32(20261209);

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

  /** Fine diagonal weave for the braided wash hoses */
  function makeBraidTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 64, 64);
    ctx.lineWidth = 5;
    for (let i = -64; i < 128; i += 16) {
      ctx.strokeStyle = 'rgba(100,116,139,0.45)';
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 64, 64);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(148,163,184,0.4)';
      ctx.beginPath();
      ctx.moveTo(i + 64, 0);
      ctx.lineTo(i, 64);
      ctx.stroke();
    }
    const t = trackTex(new THREE.CanvasTexture(c));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /** Soft round sprite for every droplet, mist and air particle */
  function makeDotTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.28)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return trackTex(new THREE.CanvasTexture(c));
  }
  const particleDotTex = makeDotTex();

  // ─── PBR Materials ───
  const powderRough = makePowderCoatRoughTex();
  const brushedLightTex = makeBrushedMetalTex('#d6dde6', 'rgba(255,255,255,0.18)', 'rgba(15,23,42,0.08)');
  const brushedChamberTex = makeBrushedMetalTex('#172636', 'rgba(255,255,255,0.05)', 'rgba(7,14,24,0.20)', true);
  const brushedDarkTex = makeBrushedMetalTex('#1d3142', 'rgba(255,255,255,0.08)', 'rgba(7,14,24,0.18)');
  const perfSteelTex = makePerforatedTex('#94a3b8', '#1e293b', 28, 28);
  const perfPsuTex = makePerforatedTex('#cbd5e1', '#334155', 22, 14);
  const glassReflTex = makeGlassReflectionTex();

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

  return {
    rand,
    trackTex,
    createdTextures,
    addMesh,
    buildPlushBrushCylinderGroup,
    makeStatusLedMat,
    makeNameplateTex,
    makeTankLabelTex,
    makeSoftFloorShadowTex,
    makeBraidTex,
    particleDotTex,
    glassReflTex,
    perfPsuTex,
    powderRough,
    matPowderWhite,
    matAluminumFrame,
    matStainlessBright,
    matHangerPetrol,
    matMotorBody,
    matBrass,
    matCopper,
    matFasciaPetrol,
    matChamberWall,
    matRubberGasket,
    matPolymerSlate,
    matPerforated,
    matSeamDark,
  };
}

export type StationKit = ReturnType<typeof createStationKit>;
