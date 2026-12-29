import * as THREE from 'three';

function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let _cache = null;
let _foliageCache = null;

/**
 * High-detail 512x512 alpha-cutout botanical foliage textures for pine needles
 * and broadleaf oak clusters (used by InstancedMesh volumetric forest cards!).
 */
export function getFoliageTextures() {
  if (_foliageCache) return _foliageCache;
  const rng = makeRng(88421);
  const S = 512;

  // 1. Pine Bough Spray (sharp layered conifer needles)
  const pineC = makeCanvas(S);
  const pc = pineC.getContext('2d');
  pc.clearRect(0, 0, S, S);
  // Central dark woody branch spines
  for (let b = 0; b < 7; b++) {
    const ang = (b / 7) * Math.PI * 2 + rng() * 0.25;
    const cx = S / 2;
    const cy = S / 2;
    const len = 155 + rng() * 68;
    for (let s = 12; s < len; s += 5) {
      const bx = cx + Math.cos(ang) * s;
      const by = cy + Math.sin(ang) * s;
      const needleLen = (1 - s / len) * 52 + 16;
      for (const side of [-1, 1]) {
        const na = ang + side * (0.72 + (rng() - 0.5) * 0.25);
        const shade = Math.floor(42 + (s / len) * 44 + rng() * 24);
        pc.strokeStyle = `rgb(${Math.floor(shade * 0.56)},${shade + 22},${Math.floor(shade * 0.48)})`;
        pc.lineWidth = 4.2 + rng() * 2.2;
        pc.lineCap = 'round';
        pc.beginPath();
        pc.moveTo(bx, by);
        pc.lineTo(bx + Math.cos(na) * needleLen, by + Math.sin(na) * needleLen);
        pc.stroke();
      }
    }
  }
  // Dense inner crown core so cards never show holes near center
  for (let i = 0; i < 240; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * 145;
    const r = 10 + rng() * 18;
    const g = Math.floor(58 + (d / 145) * 42 + rng() * 20);
    pc.fillStyle = `rgb(${Math.floor(g * 0.48)},${g},${Math.floor(g * 0.42)})`;
    pc.beginPath();
    pc.ellipse(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, r, r * 0.45, a, 0, Math.PI * 2);
    pc.fill();
  }

  // 2. Oak Broadleaf Cluster (individual sunlit & shaded leaves)
  const oakC = makeCanvas(S);
  const oc = oakC.getContext('2d');
  oc.clearRect(0, 0, S, S);
  // Subtle twigs
  oc.strokeStyle = '#3b2919';
  oc.lineWidth = 6;
  for (let t = 0; t < 8; t++) {
    const a = (t / 8) * Math.PI * 2 + rng() * 0.3;
    oc.beginPath();
    oc.moveTo(S / 2, S / 2);
    oc.lineTo(S / 2 + Math.cos(a) * 160, S / 2 + Math.sin(a) * 160);
    oc.stroke();
  }
  // Overlapping individual broadleaf silhouettes
  for (let i = 0; i < 290; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.pow(rng(), 0.62) * 205;
    const lx = S / 2 + Math.cos(a) * d;
    const ly = S / 2 + Math.sin(a) * d;
    const rx = 20 + rng() * 20;
    const ry = 10 + rng() * 10;
    const rot = a + (rng() - 0.5) * 1.1;
    const outer = d / 205;
    const warm = rng() > 0.72 ? 22 : 0;
    const R = Math.floor(42 + outer * 44 + warm + rng() * 18);
    const G = Math.floor(78 + outer * 62 + rng() * 24);
    const B = Math.floor(28 + outer * 22 + rng() * 12);
    oc.save();
    oc.translate(lx, ly);
    oc.rotate(rot);
    oc.fillStyle = `rgb(${R},${G},${B})`;
    oc.beginPath();
    oc.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    oc.fill();
    oc.restore();
  }

  const pineTex = new THREE.CanvasTexture(pineC);
  pineTex.colorSpace = THREE.SRGBColorSpace;
  pineTex.anisotropy = 4;

  const oakTex = new THREE.CanvasTexture(oakC);
  oakTex.colorSpace = THREE.SRGBColorSpace;
  oakTex.anisotropy = 4;

  _foliageCache = { pineTex, oakTex };
  return _foliageCache;
}

export function getRTSTextureSet() {
  if (_cache) return _cache;

  // Ground Selection Ring texture (refined gold-green ring)
  const selC = makeCanvas(128);
  const sCtx = selC.getContext('2d');
  sCtx.clearRect(0, 0, 128, 128);
  sCtx.strokeStyle = 'rgba(0,0,0,0.45)';
  sCtx.lineWidth = 10;
  sCtx.beginPath();
  sCtx.arc(64, 64, 54, 0, Math.PI * 2);
  sCtx.stroke();
  sCtx.strokeStyle = '#86efac';
  sCtx.lineWidth = 5;
  sCtx.beginPath();
  sCtx.arc(64, 64, 54, 0, Math.PI * 2);
  sCtx.stroke();

  // Soft glow/smoke sprite texture
  const glowC = makeCanvas(64);
  const gCtx = glowC.getContext('2d');
  const grad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(235,235,235,0.55)');
  grad.addColorStop(1, 'rgba(200,200,200,0)');
  gCtx.fillStyle = grad;
  gCtx.fillRect(0, 0, 64, 64);

  // Soft radial contact shadow decal
  const aoC = makeCanvas(64);
  const aCtx = aoC.getContext('2d');
  const aGrad = aCtx.createRadialGradient(32, 32, 4, 32, 32, 31);
  aGrad.addColorStop(0, 'rgba(12,14,10,0.52)');
  aGrad.addColorStop(0.65, 'rgba(12,14,10,0.22)');
  aGrad.addColorStop(1, 'rgba(12,14,10,0)');
  aCtx.fillStyle = aGrad;
  aCtx.fillRect(0, 0, 64, 64);

  const selTex = new THREE.CanvasTexture(selC);
  selTex.colorSpace = THREE.SRGBColorSpace;
  const glowTex = new THREE.CanvasTexture(glowC);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const aoTex = new THREE.CanvasTexture(aoC);
  aoTex.colorSpace = THREE.SRGBColorSpace;

  _cache = {
    selectionTex: selTex,
    glowTex,
    aoTex
  };
  return _cache;
}
