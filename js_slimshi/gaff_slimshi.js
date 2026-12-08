/* Offshore big-game landing tools: Sea Gaff (船钩) & Luxury Ti-Gold 3K Carbon Trident Rig (钛金碳纤三叉戟 / 流金钛翼三叉起鱼杆).

   Regulatory & sporting basis (HANDOVER §6.2 / U.S. 50 CFR 635.19):
   Used exclusively on saltwater & trophy gamefish already hooked on rod & reel and played to boatside/bankside:
   - createSeaGaff(): for 8–45 kg offshore/reef fish (yellowtail, amberjack, grouper, mahi-mahi,
     skipjack). Anodised marine-blue/gunmetal tapered composite shaft, dual X-flock EVA grips,
     machined gimbal butt with wrist lanyard, branded ferrule collar, and a cold-forged 316
     stainless steel hook with variable bevelled section, needle taper and micro-barb.
   - createHarpoonRig(): Luxury Shimano/Saltiga-grade Ti-Gold & 3K Carbon Offshore Trident for
     trophy & pelagic giants secured alongside the hull or bankside. Tapered 3K cross-woven Toray
     carbon shaft, CNC diamond-knurled champagne-gold & deep ocean-sapphire locking collars,
     sculpted quick-release sapphire/316L trident manifold block, three cold-forged TiN champagne
     titanium-gold + mirror-316L fluted prongs with recessed micro-barbs, gold-cyan braided
     Spectra recovery tether, tail-cinch loop, and pre-warmed 3D strike/water-crown/cavitation VFX.

   Every static geometry and shared procedural texture carries `userData.shared = true` so
   shader warmup and scene disposal never reallocate or drop shared GPU assets. */

import * as THREE from 'three';
import { clamp, lerp, smooth } from './core_slimshi.js';
import {
  PACK_K_MAPS, applyCustomMap, applyOptionalCustomStem
} from './customtex_slimshi.js';
import { HULL } from './boat_slimshi.js';

const UP = new THREE.Vector3(0, 1, 0);
const V = Array.from({ length: 64 }, () => new THREE.Vector3());
const Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), Q4 = new THREE.Quaternion();
const M0 = new THREE.Matrix4(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4();
const S0 = new THREE.Vector3();
const E0 = new THREE.Euler();

/* C^2 quintic smoothstep (zero 1st & 2nd derivatives at endpoints) */
export function quintic(a, b, x) {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function slerpConsistent(qa, qb, refQ, hasRef, t, out) {
  let bx = qb.x, by = qb.y, bz = qb.z, bw = qb.w;
  const refDot = hasRef
    ? (refQ.x * bx + refQ.y * by + refQ.z * bz + refQ.w * bw)
    : (qa.x * bx + qa.y * by + qa.z * bz + qa.w * bw);
  if (refDot < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
  refQ.set(bx, by, bz, bw);
  const cosHalf = qa.x * bx + qa.y * by + qa.z * bz + qa.w * bw;
  if (Math.abs(cosHalf) >= 0.99995) {
    return out.set(
      qa.x + (bx - qa.x) * t,
      qa.y + (by - qa.y) * t,
      qa.z + (bz - qa.z) * t,
      qa.w + (bw - qa.w) * t
    ).normalize();
  }
  const halfTheta = Math.acos(clamp(cosHalf, -1, 1));
  const sinHalf = Math.sqrt(Math.max(1e-10, 1 - cosHalf * cosHalf));
  const ra = Math.sin((1 - t) * halfTheta) / sinHalf;
  const rb = Math.sin(t * halfTheta) / sinHalf;
  return out.set(qa.x * ra + bx * rb, qa.y * ra + by * rb, qa.z * ra + bz * rb, qa.w * ra + bw * rb);
}

/* Zero-GC 1D Clamped C^2 Cubic Spline solver (S'(u_0) = 0, S'(u_{n-1}) = 0) */
const _spH = new Float64Array(8);
const _spDiag = new Float64Array(8);
const _spUpper = new Float64Array(8);
const _spRhs = new Float64Array(8);
const _spM = new Float64Array(8);
const _spY = new Float64Array(8);

function evalClampedSpline1D(knots, vals, n, u, velOut, axisIdx) {
  for (let i = 0; i < n - 1; i++) _spH[i] = Math.max(1e-5, knots[i + 1] - knots[i]);
  _spDiag[0] = 2.0;
  _spUpper[0] = 1.0;
  _spRhs[0] = (6.0 * (vals[1] - vals[0])) / (_spH[0] * _spH[0]);
  for (let i = 1; i < n - 1; i++) {
    const hm = _spH[i - 1], hp = _spH[i];
    _spDiag[i] = 2.0 * (hm + hp);
    _spUpper[i] = hp;
    _spRhs[i] = 6.0 * ((vals[i + 1] - vals[i]) / hp - (vals[i] - vals[i - 1]) / hm);
  }
  const hLast = _spH[n - 2];
  _spDiag[n - 1] = 2.0;
  _spUpper[n - 1] = 0.0;
  _spRhs[n - 1] = (-6.0 * (vals[n - 1] - vals[n - 2])) / (hLast * hLast);

  // Forward elimination
  for (let i = 1; i < n; i++) {
    const sub = i === n - 1 ? 1.0 : _spH[i - 1];
    const w = sub / _spDiag[i - 1];
    _spDiag[i] -= w * _spUpper[i - 1];
    _spRhs[i] -= w * _spRhs[i - 1];
  }
  // Back substitution
  _spM[n - 1] = _spRhs[n - 1] / _spDiag[n - 1];
  for (let i = n - 2; i >= 0; i--) {
    _spM[i] = (_spRhs[i] - _spUpper[i] * _spM[i + 1]) / _spDiag[i];
  }

  const uc = clamp(u, knots[0], knots[n - 1]);
  let k = 0;
  while (k < n - 2 && uc > knots[k + 1]) k++;
  const h = _spH[k];
  const a = (knots[k + 1] - uc) / h;
  const b = (uc - knots[k]) / h;
  const val = a * vals[k] + b * vals[k + 1] + ((a * a * a - a) * _spM[k] + (b * b * b - b) * _spM[k + 1]) * (h * h / 6.0);
  if (velOut) {
    const dv = (vals[k + 1] - vals[k]) / h + ((1.0 - 3.0 * a * a) * _spM[k] + (3.0 * b * b - 1.0) * _spM[k + 1]) * (h / 6.0);
    if (axisIdx === 0) velOut.x = dv;
    else if (axisIdx === 1) velOut.y = dv;
    else velOut.z = dv;
  }
  return val;
}

export function evalClampedSpline3D(knots, pts, n, u, outPos, outVel = null) {
  for (let i = 0; i < n; i++) _spY[i] = pts[i].x;
  outPos.x = evalClampedSpline1D(knots, _spY, n, u, outVel, 0);
  for (let i = 0; i < n; i++) _spY[i] = pts[i].y;
  outPos.y = evalClampedSpline1D(knots, _spY, n, u, outVel, 1);
  for (let i = 0; i < n; i++) _spY[i] = pts[i].z;
  outPos.z = evalClampedSpline1D(knots, _spY, n, u, outVel, 2);
  return outPos;
}

function sharedGeo(g) {
  if (g) g.userData = { ...g.userData, shared: true };
  return g;
}

function sharedTex(t) {
  if (t) t.userData = { ...t.userData, shared: true };
  return t;
}

/* Exact centerline point of a fish at station s in [0..1] (0 = snout +0.5, 1 = tail -0.5)
   under shader curvature kap = 1.8 * bend, matching FISH_GLSL in fish_slimshi.js. */
function fishArcUnit(s, kap, out) {
  const SH = 0.03, d = s - SH, dp = Math.max(d, 0), th = kap * dp;
  const x = Math.abs(kap) < 1e-3 ? 0.5 * kap * dp * dp : (1 - Math.cos(th)) / kap;
  const z = (0.5 - SH) - (Math.abs(kap) < 1e-3 ? dp : Math.sin(th) / kap) - Math.min(d, 0);
  return out.set(x, 0, z);
}

/* ---------- cached procedural PBR textures (built once, shared across instances) ---------- */

const texCache = new Map();
function onceTex(key, build) {
  if (!texCache.has(key)) texCache.set(key, sharedTex(build()));
  return texCache.get(key);
}

function anodizedShaftTex() {
  return onceTex('gaff-shaft', () => {
    const W = 512, H = 128;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    // Gradient along shaft: gunmetal-slate near ferrule -> deep marine ocean-blue -> gunmetal butt
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0.0, '#232c36');
    gr.addColorStop(0.18, '#18324c');
    gr.addColorStop(0.62, '#1d3c5c');
    gr.addColorStop(0.92, '#202b38');
    gr.addColorStop(1.0, '#1a2028');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // Subtle composite weave + fine CNC brushed circumferential grain
    g.strokeStyle = 'rgba(255,255,255,0.045)'; g.lineWidth = 1;
    for (let x = -H; x < W + H; x += 8) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke();
      g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke();
    }
    for (let x = 0; x < W; x += 2) {
      g.fillStyle = `rgba(${x & 2 ? '210,230,255' : '0,8,18'},0.035)`;
      g.fillRect(x, 0, 1, H);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

function xFlockEvaMaps() {
  return onceTex('gaff-eva', () => {
    const SZ = 128;
    const c = document.createElement('canvas'); c.width = c.height = SZ;
    const g = c.getContext('2d');
    g.fillStyle = '#1b1d20'; g.fillRect(0, 0, SZ, SZ);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.07})`;
      g.fillRect(Math.random() * SZ, Math.random() * SZ, 1.6, 1.6);
    }
    // Heat-shrunk X-flock diamond grip channels
    g.strokeStyle = 'rgba(6,8,10,0.68)'; g.lineWidth = 2.6;
    for (let k = -SZ; k <= SZ * 2; k += 24) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + SZ, SZ); g.stroke();
      g.beginPath(); g.moveTo(k, SZ); g.lineTo(k + SZ, 0); g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 8);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
}

function gaffNameplateTex() {
  return onceTex('gaff-plate', () => {
    const W = 512, H = 128;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#121820'; g.fillRect(0, 0, W, H);
    // Gold-champagne double pinstripe bands
    g.fillStyle = '#c8a252';
    g.fillRect(0, 6, W, 5); g.fillRect(0, 15, W, 2);
    g.fillRect(0, H - 11, W, 5); g.fillRect(0, H - 17, W, 2);
    g.fillStyle = '#e6cf96';
    g.font = '700 34px Georgia, "Times New Roman", serif';
    g.textBaseline = 'middle';
    g.fillText('FIDA OFFSHORE', 28, H * 0.44);
    g.fillStyle = 'rgba(214,226,238,0.88)';
    g.font = '600 20px "Menlo", monospace';
    g.fillText('316 FORGED · MARINE GAFF', 30, H * 0.72);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

function tridentCarbonTex() {
  return onceTex('trident-carbon-pole', () => {
    const W = 512, H = 128;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0.0, '#131b26');   // sapphire-graphite nose reinforcement
    gr.addColorStop(0.14, '#18283c');
    gr.addColorStop(0.24, '#1a2029');  // 3K Toray cross-woven carbon blank
    gr.addColorStop(0.58, '#202733');
    gr.addColorStop(0.84, '#182230');
    gr.addColorStop(1.0, '#131820');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // Crisp 3K 2x2 twill & X-wrap helical carbon ribbon weave
    for (let y = 0; y < H; y += 8) {
      for (let x = 0; x < W; x += 8) {
        const alt = ((x >> 3) + (y >> 3)) & 1;
        g.fillStyle = alt ? 'rgba(210,228,255,0.065)' : 'rgba(6,10,16,0.24)';
        g.fillRect(x, y, 7, 3.5);
        g.fillStyle = alt ? 'rgba(8,12,18,0.22)' : 'rgba(186,212,246,0.055)';
        g.fillRect(x, y + 4, 7, 3.5);
      }
    }
    g.strokeStyle = 'rgba(116,174,242,0.09)'; g.lineWidth = 1.5;
    for (let x = -H; x < W + H; x += 18) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.stroke();
      g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke();
    }
    // Champagne-gold & ocean-sapphire accent pinstripes near nose & butt
    for (const xp of [W * 0.13, W * 0.87]) {
      g.fillStyle = 'rgba(34,106,196,0.55)'; g.fillRect(xp - 5, 0, 10, H);
      g.fillStyle = 'rgba(228,188,96,0.75)'; g.fillRect(xp - 1.5, 0, 3, H);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}
const harpoonWoodCarbonTex = tridentCarbonTex;

function tridentNameplateTex() {
  return onceTex('trident-plate', () => {
    const W = 512, H = 128;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0.0, '#0d1e36');
    gr.addColorStop(0.5, '#163864');
    gr.addColorStop(1.0, '#0b192d');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e2b857';
    g.fillRect(0, 5, W, 5); g.fillRect(0, 14, W, 2);
    g.fillRect(0, H - 10, W, 5); g.fillRect(0, H - 16, W, 2);
    g.fillStyle = '#f4d98c';
    g.font = '700 32px Georgia, "Times New Roman", serif';
    g.textBaseline = 'middle';
    g.fillText('FIDA · SALTIGA CUSTOM', 24, H * 0.43);
    g.fillStyle = 'rgba(182,228,255,0.92)';
    g.font = '600 19px "Menlo", monospace';
    g.fillText('TiN GOLD · 3K CARBON TRIDENT', 26, H * 0.73);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

function braidedRopeTex(kind = 'manila') {
  return onceTex(`rope-${kind}`, () => {
    const SZ = 128;
    const c = document.createElement('canvas'); c.width = c.height = SZ;
    const g = c.getContext('2d');
    if (kind === 'spectra') {
      // High-visibility champagne-gold & ice-cyan 8-carrier braided Spectra/Dyneema tether
      g.fillStyle = '#dfc068'; g.fillRect(0, 0, SZ, SZ);
      for (let k = -SZ; k < SZ * 2; k += 16) {
        g.strokeStyle = '#9c7828'; g.lineWidth = 4.6;
        g.beginPath(); g.moveTo(0, k); g.lineTo(SZ, k + 48); g.stroke();
        g.strokeStyle = '#fff0b8'; g.lineWidth = 3.2;
        g.beginPath(); g.moveTo(0, k + 5); g.lineTo(SZ, k + 53); g.stroke();
        g.strokeStyle = '#3cc8f8'; g.lineWidth = 3.0;
        g.beginPath(); g.moveTo(SZ, k + 2); g.lineTo(0, k + 50); g.stroke();
      }
      g.fillStyle = 'rgba(20,92,168,0.48)';
      for (let y = 0; y < SZ; y += 16) {
        for (let x = ((y / 16) & 1) * 16; x < SZ; x += 32) g.fillRect(x, y, 6, 5);
      }
    } else {
      const base = kind === 'kevlar' ? '#d8be64' : '#e6dcc6';
      const dark = kind === 'kevlar' ? '#685824' : '#968668';
      const hi = kind === 'kevlar' ? '#f5e8a4' : '#faf6ee';
      g.fillStyle = base; g.fillRect(0, 0, SZ, SZ);
      for (let k = -SZ; k < SZ * 2; k += 16) {
        g.strokeStyle = dark; g.lineWidth = 5;
        g.beginPath(); g.moveTo(0, k); g.lineTo(SZ, k + 48); g.stroke();
        g.strokeStyle = hi; g.lineWidth = 3.5;
        g.beginPath(); g.moveTo(0, k + 6); g.lineTo(SZ, k + 54); g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 18);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
}

function vfxThrustStreakTex() {
  return onceTex('vfx-trident-thrust', () => {
    const W = 256, H = 256;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    // V=0 front leading gold edge -> V=0.35 bright aqua-gold -> V=1 feathered tail
    const baseGr = g.createLinearGradient(0, H, 0, 0);
    baseGr.addColorStop(0.0, 'rgba(255,232,158,0.0)');
    baseGr.addColorStop(0.10, 'rgba(255,224,132,0.88)');
    baseGr.addColorStop(0.38, 'rgba(110,236,255,0.56)');
    baseGr.addColorStop(0.75, 'rgba(64,196,255,0.18)');
    baseGr.addColorStop(1.0, 'rgba(32,140,220,0.0)');
    g.fillStyle = baseGr;
    g.fillRect(0, 0, W, H);
    // Crisp longitudinal kinetic speed filaments around circumference U
    for (let i = 0; i < 28; i++) {
      const x = (i / 28) * W + ((i * 17) % 7);
      const w = 1.5 + (i % 3) * 1.4;
      const isGold = (i % 3) === 0;
      const stGr = g.createLinearGradient(0, H, 0, 0);
      stGr.addColorStop(0.0, 'rgba(255,255,255,0)');
      stGr.addColorStop(0.14, isGold ? 'rgba(255,236,164,0.95)' : 'rgba(180,248,255,0.90)');
      stGr.addColorStop(0.68, isGold ? 'rgba(242,196,92,0.34)' : 'rgba(72,212,255,0.30)');
      stGr.addColorStop(1.0, 'rgba(255,255,255,0)');
      g.fillStyle = stGr;
      g.fillRect(x % W, 0, w, H);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

function vfxWaterCrownTex() {
  return onceTex('vfx-trident-crown', () => {
    const W = 512, H = 256;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    const spikes = 14;
    // Draw translucent turquoise-white water sheet rising from bottom (y=H) to scalloped coronet tips
    for (let x = 0; x < W; x++) {
      const u = (x / W) * spikes * Math.PI * 2;
      const spike = Math.pow(0.5 + 0.5 * Math.cos(u), 1.8);
      const sub = Math.pow(0.5 + 0.5 * Math.cos(u * 2 + 0.9), 2.4) * 0.32;
      const crestH = (0.46 + 0.42 * spike + sub * 0.12) * H;
      const yTop = H - crestH;
      const colGr = g.createLinearGradient(0, H, 0, yTop);
      colGr.addColorStop(0.0, 'rgba(148,232,252,0.12)');
      colGr.addColorStop(0.26, 'rgba(208,246,255,0.68)');
      colGr.addColorStop(0.76, 'rgba(246,252,255,0.92)');
      colGr.addColorStop(0.94, 'rgba(255,246,214,0.96)');
      colGr.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      g.fillStyle = colGr;
      g.fillRect(x, yTop, 1.2, crestH);
    }
    // Detached crown rim droplets & lacy foam perforations
    for (let s = 0; s < spikes; s++) {
      const cx = ((s + 0.0) / spikes) * W;
      const bx = (((s + 0.5) / spikes) * W) % W;
      g.fillStyle = 'rgba(255,252,240,0.96)';
      g.beginPath(); g.arc(cx % W, H * 0.09, 4.4, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc((cx + 5) % W, H * 0.16, 2.8, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(228,250,255,0.86)';
      g.beginPath(); g.arc(bx, H * 0.30, 3.1, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 85; i++) {
      const hx = ((i * 73) % W);
      const hy = H * (0.36 + ((i * 41) % 52) / 100);
      const rx = 2.5 + (i % 5) * 1.8;
      const ry = rx * 1.45;
      g.fillStyle = `rgba(0,0,0,${0.22 + (i % 4) * 0.14})`;
      g.beginPath(); g.ellipse(hx, hy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

function vfxImpactHaloTex() {
  return onceTex('vfx-trident-halo', () => {
    const SZ = 256;
    const c = document.createElement('canvas'); c.width = c.height = SZ;
    const g = c.getContext('2d');
    const half = SZ * 0.5;
    const gr = g.createRadialGradient(half, half, 0, half, half, half);
    gr.addColorStop(0.0, 'rgba(255,246,204,0.96)');
    gr.addColorStop(0.22, 'rgba(248,208,108,0.72)');
    gr.addColorStop(0.48, 'rgba(72,232,245,0.48)');
    gr.addColorStop(0.76, 'rgba(38,168,224,0.18)');
    gr.addColorStop(1.0, 'rgba(18,96,164,0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, SZ, SZ);
    // Crisp concentric shockwave caustic ring
    g.strokeStyle = 'rgba(225,252,255,0.58)';
    g.lineWidth = 4.5;
    g.beginPath(); g.arc(half, half, half * 0.62, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,226,142,0.42)';
    g.lineWidth = 2.4;
    g.beginPath(); g.arc(half, half, half * 0.38, 0, Math.PI * 2); g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

function vfxShockFoamRingTex() {
  return onceTex('vfx-trident-foam-ring', () => {
    const SZ = 256;
    const c = document.createElement('canvas'); c.width = c.height = SZ;
    const g = c.getContext('2d');
    const half = SZ * 0.5;
    g.clearRect(0, 0, SZ, SZ);
    const gr = g.createRadialGradient(half, half, half * 0.34, half, half, half * 0.98);
    gr.addColorStop(0.0, 'rgba(120,228,250,0.0)');
    gr.addColorStop(0.32, 'rgba(162,240,255,0.34)');
    gr.addColorStop(0.68, 'rgba(244,252,255,0.92)');
    gr.addColorStop(0.86, 'rgba(255,244,208,0.78)');
    gr.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(half, half, half * 0.98, 0, Math.PI * 2); g.fill();
    // Organic seafoam lace filaments around azimuth
    for (let i = 0; i < 64; i++) {
      const a0 = (i / 64) * Math.PI * 2;
      const r0 = half * (0.56 + ((i * 19) % 28) / 100);
      const x = half + Math.cos(a0) * r0;
      const y = half + Math.sin(a0) * r0;
      g.fillStyle = (i % 5 === 0) ? 'rgba(255,240,192,0.82)' : 'rgba(255,255,255,0.85)';
      g.beginPath(); g.arc(x, y, 2.2 + (i % 3) * 1.5, 0, Math.PI * 2); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/* ---------- geometry builders ---------- */

/* Build a cold-forged 316 stainless gaff hook with variable bevelled cross-section, needle
   point taper and recessed micro-barb. Local frame: shank enters ferrule at (0,0,0) from -z,
   sweeps down (-y) through a 11.4 cm gape bend, and points back (+z) & slightly inward (+y). */
function buildForgedGaffHook(mat) {
  const grp = new THREE.Group();
  const pts = [
    new THREE.Vector3(0.0, 0.0, 0.016),
    new THREE.Vector3(0.0, 0.0, -0.048),
    new THREE.Vector3(0.0, -0.008, -0.108),
    new THREE.Vector3(0.0008, -0.036, -0.148),
    new THREE.Vector3(0.0020, -0.076, -0.156),
    new THREE.Vector3(0.0030, -0.108, -0.128),  // deep throat / seat
    new THREE.Vector3(0.0038, -0.114, -0.088),
    new THREE.Vector3(0.0042, -0.094, -0.058),
    new THREE.Vector3(0.0046, -0.066, -0.040)   // razor conical point
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const SEGS = 72, RAD = 16;
  const ringCount = SEGS + 1;
  const pos = new Float32Array(ringCount * (RAD + 1) * 3);
  const uv = new Float32Array(ringCount * (RAD + 1) * 2);
  const idx = [];
  for (let i = 0; i < SEGS; i++) {
    for (let j = 0; j < RAD; j++) {
      const a = i * (RAD + 1) + j, b = a + RAD + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  // Parallel-transport frame along the 3D hook curve (twist-free!)
  const pCur = new THREE.Vector3(), tan = new THREE.Vector3();
  const nrm = new THREE.Vector3(1, 0, 0), bin = new THREE.Vector3();
  const rotQ = new THREE.Quaternion(), prevTan = new THREE.Vector3();

  for (let i = 0; i <= SEGS; i++) {
    const u = i / SEGS;
    curve.getPointAt(u, pCur);
    curve.getTangentAt(u, tan).normalize();
    if (i === 0) {
      nrm.set(1, 0, 0);
      nrm.addScaledVector(tan, -nrm.dot(tan)).normalize();
    } else {
      rotQ.setFromUnitVectors(prevTan, tan);
      nrm.applyQuaternion(rotQ);
      nrm.addScaledVector(tan, -nrm.dot(tan)).normalize();
    }
    prevTan.copy(tan);
    bin.crossVectors(tan, nrm).normalize();

    // Base wire radius: 6.4 mm heavy shank, forged flat-oval thickening in bend, sharp cone over last 26%
    let rBase = 0.0064;
    if (u > 0.74) {
      const k = (u - 0.74) / 0.26;
      rBase *= Math.max(0.045, Math.pow(1 - k, 0.88));
    }
    const bendZone = Math.sin(clamp((u - 0.18) / 0.60, 0, 1) * Math.PI);
    const rLat = rBase * (1 - 0.16 * bendZone);    // flatter on sides (forged flat)
    const rBend = rBase * (1 + 0.20 * bendZone);   // deeper in the plane of pull for strength

    for (let j = 0; j <= RAD; j++) {
      const th = (j / RAD) * Math.PI * 2;
      // Subtle 4-lobe cold-forged bevel highlight along the bend
      const bevel = 1 - 0.045 * bendZone * Math.cos(th * 4);
      const lx = Math.cos(th) * rLat * bevel;
      const ly = Math.sin(th) * rBend * bevel;
      const k = (i * (RAD + 1) + j);
      pos[k * 3] = pCur.x + nrm.x * lx + bin.x * ly;
      pos[k * 3 + 1] = pCur.y + nrm.y * lx + bin.y * ly;
      pos[k * 3 + 2] = pCur.z + nrm.z * lx + bin.z * ly;
      uv[k * 2] = j / RAD;
      uv[k * 2 + 1] = u * 4;
    }
  }

  const geo = sharedGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const hookMesh = new THREE.Mesh(geo, mat);
  hookMesh.castShadow = true;
  grp.add(hookMesh);

  // Recessed offshore micro-barb just behind the conical point
  const barbPos = curve.getPointAt(0.89);
  const barbTan = curve.getTangentAt(0.89).normalize();
  const barbGeo = sharedGeo(new THREE.ConeGeometry(0.0019, 0.0085, 6));
  const barb = new THREE.Mesh(barbGeo, mat);
  const barbDir = barbTan.clone().negate().add(new THREE.Vector3(0, 0.28, -0.12)).normalize();
  barb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), barbDir);
  barb.position.copy(barbPos).addScaledVector(barbDir, 0.0022).add(new THREE.Vector3(0, 0.0014, 0.0006));
  barb.castShadow = true;
  grp.add(barb);

  const hookSeatLocal = curve.getPointAt(0.58);
  const hookTipLocal = curve.getPointAt(1.0);
  return { group: grp, hookSeatLocal, hookTipLocal };
}

/* Reusable dynamic rope tube (zero per-frame allocations) updated from a small control-point list */
function createDynamicRope(segs, radial, radius, mat) {
  const rings = segs + 1;
  const pos = new Float32Array(rings * (radial + 1) * 3);
  const nor = new Float32Array(rings * (radial + 1) * 3);
  const uv = new Float32Array(rings * (radial + 1) * 2);
  const idx = [];
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  for (let i = 0; i <= segs; i++) {
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      uv[k * 2] = j / radial;
      uv[k * 2 + 1] = (i / segs) * 14;
    }
  }
  const geo = sharedGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  const P = Array.from({ length: rings }, () => new THREE.Vector3());
  const Tng = new THREE.Vector3(), Nx = new THREE.Vector3(), Ny = new THREE.Vector3(), UpRef = new THREE.Vector3();

  /* Set rope between world/local endpoints A -> midControl -> B using a smooth quadratic Bezier */
  function setQuadratic(a, mid, b, rScale = 1) {
    const rr = radius * rScale;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, omt = 1 - t;
      P[i].set(
        omt * omt * a.x + 2 * omt * t * mid.x + t * t * b.x,
        omt * omt * a.y + 2 * omt * t * mid.y + t * t * b.y,
        omt * omt * a.z + 2 * omt * t * mid.z + t * t * b.z
      );
    }
    let k3 = 0;
    for (let i = 0; i <= segs; i++) {
      if (i === 0) Tng.subVectors(P[1], P[0]);
      else if (i === segs) Tng.subVectors(P[segs], P[segs - 1]);
      else Tng.subVectors(P[i + 1], P[i - 1]);
      if (Tng.lengthSq() < 1e-10) Tng.set(0, 1, 0); else Tng.normalize();
      UpRef.set(0, 1, 0);
      if (Math.abs(Tng.dot(UpRef)) > 0.94) UpRef.set(1, 0, 0);
      Nx.crossVectors(Tng, UpRef).normalize();
      Ny.crossVectors(Nx, Tng).normalize();
      for (let j = 0; j <= radial; j++) {
        const ang = (j / radial) * Math.PI * 2;
        const cx = Math.cos(ang), cy = Math.sin(ang);
        const ox = Nx.x * cx + Ny.x * cy;
        const oy = Nx.y * cx + Ny.y * cy;
        const oz = Nx.z * cx + Ny.z * cy;
        pos[k3] = P[i].x + ox * rr;
        pos[k3 + 1] = P[i].y + oy * rr;
        pos[k3 + 2] = P[i].z + oz * rr;
        nor[k3] = ox; nor[k3 + 1] = oy; nor[k3 + 2] = oz;
        k3 += 3;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
  }

  // Initialise non-degenerate geometry for shader pre-compilation
  setQuadratic(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.2, -0.5), new THREE.Vector3(0, 0, -1));
  return { mesh, setQuadratic };
}

/* ============================================================================
   1. SEA GAFF — createSeaGaff()  (8–45 kg offshore gamefish)
   ============================================================================ */

export function createSeaGaff({ shaftLen = 1.82, maxReach = 2.55 } = {}) {
  const root = new THREE.Group();
  root.visible = true;

  const mats = {
    steel316: new THREE.MeshPhysicalMaterial({
      color: 0xe6edf4, metalness: 0.94, roughness: 0.14, clearcoat: 0.4, clearcoatRoughness: 0.10
    }),
    shaft: new THREE.MeshPhysicalMaterial({
      map: anodizedShaftTex(), color: 0xd8e4f0, metalness: 0.78, roughness: 0.26,
      clearcoat: 0.68, clearcoatRoughness: 0.16
    }),
    gunmetal: (() => {
      const m = new THREE.MeshStandardMaterial({
        color: 0x2c343d, metalness: 0.88, roughness: 0.28,
        normalScale: new THREE.Vector2(0.72, 0.72)
      });
      applyCustomMap(m, 'normalMap', PACK_K_MAPS.tridentCollarKnurlNormal, {
        repeat: [2, 1],
        clampT: true,
        srgb: false
      });
      return m;
    })(),
    goldTrim: new THREE.MeshStandardMaterial({ color: 0xcba252, metalness: 0.95, roughness: 0.24 }),
    eva: new THREE.MeshStandardMaterial({
      map: xFlockEvaMaps(), bumpMap: xFlockEvaMaps(), bumpScale: 0.0022, roughness: 0.90, metalness: 0.02
    }),
    whipping: (() => {
      const m = new THREE.MeshPhysicalMaterial({ color: 0x26221e, roughness: 0.55, clearcoat: 0.45, clearcoatRoughness: 0.22 });
      applyCustomMap(m, 'map', 'harpoon_shaft_grip_cord_wrap_slimshi.jpg', {
        repeat: [2, 2], srgb: true,
        onApply: (mt) => { mt.color.setHex(0xc8bfb4); }
      });
      applyCustomMap(m, 'bumpMap', 'harpoon_shaft_grip_cord_wrap_slimshi.jpg', {
        repeat: [2, 2], srgb: false,
        onApply: (mt) => { mt.bumpScale = 0.0018; }
      });
      return m;
    })(),
    plate: new THREE.MeshPhysicalMaterial({ map: gaffNameplateTex(), roughness: 0.24, metalness: 0.35, clearcoat: 0.95 }),
    lanyard: new THREE.MeshStandardMaterial({ color: 0x1a2634, roughness: 0.85 })
  };
  applyOptionalCustomStem(mats.steel316, 'tool_gaff_brushed_316_steel', { repeat: [2.2, 6.2], srgb: true });

  // 1) Cold-forged 316 stainless steel big-game hook
  const hook = buildForgedGaffHook(mats.steel316);
  root.add(hook.group);

  // 2) Stepped stainless compression ferrule collar + epoxy cord whipping at nose (z = 0..0.13)
  {
    const fPts = [
      new THREE.Vector2(0.0072, -0.004),
      new THREE.Vector2(0.0128, 0.004),
      new THREE.Vector2(0.0138, 0.024),
      new THREE.Vector2(0.0148, 0.032),
      new THREE.Vector2(0.0148, 0.062),
      new THREE.Vector2(0.0132, 0.068)
    ];
    const fGeo = sharedGeo(new THREE.LatheGeometry(fPts, 24));
    fGeo.rotateX(Math.PI / 2);
    const ferrule = new THREE.Mesh(fGeo, mats.gunmetal);
    ferrule.castShadow = true;
    root.add(ferrule);

    // Stainless nose lock-nut ring where the 316 hook tang seats into the gunmetal ferrule
    const nutGeo = sharedGeo(new THREE.CylinderGeometry(0.0098, 0.0116, 0.012, 6));
    nutGeo.rotateX(Math.PI / 2);
    const lockNut = new THREE.Mesh(nutGeo, mats.steel316);
    lockNut.position.z = 0.002;
    lockNut.castShadow = true;
    root.add(lockNut);

    // Gloss epoxy marline whipping reinforcing the ferrule transition
    const wGeo = sharedGeo(new THREE.CylinderGeometry(0.0134, 0.0130, 0.065, 22));
    wGeo.rotateX(Math.PI / 2);
    const whip = new THREE.Mesh(wGeo, mats.whipping);
    whip.position.z = 0.10;
    whip.castShadow = true;
    root.add(whip);

    const trimRing = sharedGeo(new THREE.TorusGeometry(0.0135, 0.0014, 8, 24));
    for (const z of [0.068, 0.133]) {
      const r = new THREE.Mesh(trimRing, mats.goldTrim);
      r.position.z = z;
      root.add(r);
    }
  }

  // 3) Tapered anodised deep-sea blue / gunmetal aluminium-composite shaft along +z
  {
    const sPts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const z = 0.065 + t * (shaftLen - 0.095);
      const r = lerp(0.0122, 0.0156, Math.pow(t, 0.72));
      sPts.push(new THREE.Vector2(r, z));
    }
    const sGeo = sharedGeo(new THREE.LatheGeometry(sPts, 24));
    sGeo.rotateX(Math.PI / 2);
    // Align U along shaft length so brushed anodised gradient spans nose -> butt
    const uv = sGeo.attributes.uv, p = sGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), th = Math.atan2(p.getY(i), p.getX(i));
      uv.setXY(i, clamp(z / shaftLen, 0, 1), (th / Math.PI + 1) * 0.5);
    }
    const shaftMesh = new THREE.Mesh(sGeo, mats.shaft);
    shaftMesh.castShadow = true;
    root.add(shaftMesh);
  }

  // 4) Dual contoured non-slip X-flock EVA grips (foregrip for power hoist + rear grip) & winding checks
  const addEvaGrip = (z0, z1, rBase) => {
    const pts = [];
    const len = z1 - z0;
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      // Subtle ergonomic palm swell + finger grooves
      const endTaper = Math.sin(Math.min(1, Math.min(t, 1 - t) * 8) * Math.PI * 0.5);
      const fingerWave = Math.sin(t * Math.PI * 5) * 0.00055;
      const palmSwell = Math.sin(t * Math.PI) * 0.0018;
      const r = rBase + (0.0038 + palmSwell + fingerWave) * endTaper;
      pts.push(new THREE.Vector2(r, z0 + t * len));
    }
    const gGeo = sharedGeo(new THREE.LatheGeometry(pts, 24));
    gGeo.rotateX(Math.PI / 2);
    const gm = new THREE.Mesh(gGeo, mats.eva);
    gm.castShadow = true;
    root.add(gm);

    const checkGeo = sharedGeo(new THREE.TorusGeometry(rBase + 0.0022, 0.0019, 8, 24));
    for (const zc of [z0, z1]) {
      const ck = new THREE.Mesh(checkGeo, mats.goldTrim);
      ck.position.z = zc;
      root.add(ck);
    }
  };
  addEvaGrip(0.56, 0.90, 0.0140);                      // forward lift grip
  addEvaGrip(shaftLen - 0.40, shaftLen - 0.05, 0.0154); // rear butt grip

  // 5) Branded metallic nameplate collar sleeve between grips (z = 0.93..1.09)
  {
    const pGeo = sharedGeo(new THREE.CylinderGeometry(0.0152, 0.0148, 0.15, 24, 1, true));
    pGeo.rotateX(Math.PI / 2);
    const plate = new THREE.Mesh(pGeo, mats.plate);
    plate.position.z = 1.01;
    root.add(plate);

    const ferruleBandGeo = sharedGeo(new THREE.CylinderGeometry(0.0160, 0.0160, 0.012, 24));
    ferruleBandGeo.rotateX(Math.PI / 2);
    for (const zb of [0.932, 1.088]) {
      const band = new THREE.Mesh(ferruleBandGeo, mats.gunmetal);
      band.position.z = zb;
      band.castShadow = true;
      root.add(band);
    }
  }

  // 6) Machined gimbal butt cap + stainless swivel eye + braided wrist lanyard loop
  {
    const bGeo = sharedGeo(new THREE.CylinderGeometry(0.0185, 0.0172, 0.036, 22));
    bGeo.rotateX(Math.PI / 2);
    const buttCollar = new THREE.Mesh(bGeo, mats.gunmetal);
    buttCollar.position.z = shaftLen - 0.03;
    buttCollar.castShadow = true;

    const domeGeo = sharedGeo(new THREE.SphereGeometry(0.0184, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2));
    domeGeo.rotateX(Math.PI / 2);
    const buttDome = new THREE.Mesh(domeGeo, mats.gunmetal);
    buttDome.position.z = shaftLen - 0.012;

    const eyeGeo = sharedGeo(new THREE.TorusGeometry(0.0085, 0.0022, 8, 18));
    const buttEye = new THREE.Mesh(eyeGeo, mats.steel316);
    buttEye.position.set(0, -0.004, shaftLen + 0.010);
    buttEye.rotation.y = Math.PI / 2;

    // Braided wrist lanyard loop hanging from butt eye
    const lanCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.006, shaftLen + 0.014),
      new THREE.Vector3(0.014, -0.052, shaftLen + 0.036),
      new THREE.Vector3(0.006, -0.118, shaftLen + 0.048),
      new THREE.Vector3(-0.012, -0.106, shaftLen + 0.042),
      new THREE.Vector3(-0.010, -0.046, shaftLen + 0.028)
    ], true, 'centripetal');
    const lanGeo = sharedGeo(new THREE.TubeGeometry(lanCurve, 32, 0.0028, 7, true));
    const lanyard = new THREE.Mesh(lanGeo, mats.lanyard);
    lanyard.castShadow = true;
    root.add(buttCollar, buttDome, buttEye, lanyard);
  }

  // Persistent output state (zero allocations during poseStrike)
  const outState = {
    phase: 'aim',
    u: 0,
    strikeHit: false,
    struck: false,
    hoistClear: false,
    splashPos: new THREE.Vector3(),
    hookWorldPos: new THREE.Vector3(),
    handWorldPos: new THREE.Vector3(),
    fishPos: new THREE.Vector3(),
    fishQuat: new THREE.Quaternion(),
    bend: 0.2,
    struggle: 0.2
  };
  let prevU = -1;
  const entryRefGaffQ = new THREE.Quaternion();

  /* Place gaff from ferrule world point `headW`, shaft direction `shaftZ` (+z toward hands),
     and desired hook gape direction `gapeDir` (where local -y opens). */
  function placeGaff(headW, shaftZ, gapeDir) {
    const z = V[18].copy(shaftZ).normalize();
    // Local -y should align with component of gapeDir perpendicular to z => local +y = -gapePerp
    const y = V[19].copy(gapeDir).multiplyScalar(-1);
    y.addScaledVector(z, -y.dot(z));
    if (y.lengthSq() < 1e-6) y.set(0, 1, 0).addScaledVector(z, -z.y);
    y.normalize();
    const x = V[20].crossVectors(y, z).normalize();
    y.crossVectors(z, x).normalize();
    M0.makeBasis(x, y, z);
    root.quaternion.setFromRotationMatrix(M0);
    root.position.copy(headW);
    root.updateMatrixWorld(true);
  }

  const STRIKE_U = 0.40; // crisp hook-set inside the 0.32..0.48 strike window

  const gaff = {
    group: root,
    root,
    maxReach,
    shaftLen,
    hookSeatLocal: hook.hookSeatLocal.clone(),
    hookTipLocal: hook.hookTipLocal.clone(),
    hookAnchorLocal: new THREE.Vector3().lerpVectors(hook.hookSeatLocal, hook.hookTipLocal, 0.56),

    hookWorld(out = new THREE.Vector3()) {
      return root.localToWorld(out.copy(gaff.hookAnchorLocal));
    },

    /* Animate 3-stage sea gaff landing (u: 0 -> 1):
       0.00..0.32 ('aim')    : Reach outboard over gunwale, poised above & behind gill cover;
                               smoothly blends fish from opts.fishFromPos / opts.fishFromQuat over u = 0..0.18.
       0.32..0.48 ('strike') : Drop behind shoulder & snap-set 316 hook into upper dorsal flank
                               (strictly 0.36 * bodyHalfThickness penetration, never opposite side or belly!).
       0.48..1.00 ('hoist')  : Two-arm C^2 heave along gunwale/bank-clearing arc, enforcing
                               fishPos.y - 0.60 * fishLen >= gunwaleOrSolidTopY + 0.14. */
    poseStrike(gripPos, targetWorldPos, u, fishGroup = null, opts = {}) {
      u = clamp(Number(u) || 0, 0, 1);
      if (u < prevU - 1e-4) prevU = -1; // auto-reset one-shot trigger on new sequence

      const dirOut = V[0].set(targetWorldPos.x - gripPos.x, 0, targetWorldPos.z - gripPos.z);
      if (dirOut.lengthSq() < 1e-6) dirOut.set(0, 0, -1); else dirOut.normalize();
      const right = V[1].set(-dirOut.z, 0, dirOut.x);

      const len = clamp(
        (fishGroup && fishGroup.scale ? Math.abs(fishGroup.scale.x) : 0) || opts.fishLenM || 0.95,
        0.42, 1.95
      );
      const halfWUnit = clamp(Number(opts.halfWidthUnit) || 0.068, 0.045, 0.115);
      const halfHUnit = clamp(Number(opts.halfHeightUnit) || 0.125, 0.085, 0.21);
      const bodyHalfThickness = len * halfWUnit;
      const penDepth = 0.36 * bodyHalfThickness;
      // Strictly seat inside upper dorsal flank (1 - 0.36 = 0.64 of half-thickness from spine; never opposite side or belly!)
      const dorsalFlankXUnit = halfWUnit * 0.64;
      const dorsalShoulderYUnit = halfHUnit * 0.68;

      // 1) Floating fish orientation prior to gaff set (exhausted on its flank along the hull)
      const floatFwd = V[2].copy(right).multiplyScalar(0.84).addScaledVector(dirOut, -0.54).normalize();
      const floatUp = V[3].set(0, 0.26, 0).addScaledVector(dirOut, -0.96).normalize(); // rolled ~75 deg onto side
      floatUp.addScaledVector(floatFwd, -floatUp.dot(floatFwd)).normalize();
      const floatSide = V[4].crossVectors(floatUp, floatFwd).normalize();
      M1.makeBasis(floatSide, floatUp, floatFwd);
      Q0.setFromRotationMatrix(M1);

      const entryBlend = quintic(0.0, 0.18, u);
      const preStrikeSettle = 1 - quintic(0.26, STRIKE_U, u);
      const floatBob = Math.sin(u * Math.PI * 3.0) * 0.012 * entryBlend * preStrikeSettle;

      // Upper dorsal shoulder station in fish unit space (behind operculum/gill plate: s = 0.24 => z ≈ +0.26)
      const floatBend = 0.18 + Math.sin(u * Math.PI * 4.0) * 0.035 * preStrikeSettle;
      const shUnit0 = fishArcUnit(0.24, 1.8 * 0.18, V[5]);
      shUnit0.x += dorsalFlankXUnit;
      shUnit0.y += dorsalShoulderYUnit;
      const shWorld0 = V[6].copy(shUnit0).multiplyScalar(len).applyQuaternion(Q0).add(targetWorldPos);
      outState.penetrationDepth = penDepth;
      outState.bodyHalfThickness = bodyHalfThickness;

      // Hand & gaff-seat trajectories across the three phases (C^2 quintic transitions)
      const handRest = V[7].copy(gripPos).addScaledVector(right, 0.26).addScaledVector(UP, -0.24);
      const handAim = V[8].copy(gripPos).addScaledVector(dirOut, 0.34).addScaledVector(right, 0.14).addScaledVector(UP, -0.06);
      const handSet = V[9].copy(gripPos).addScaledVector(dirOut, 0.16).addScaledVector(right, 0.16).addScaledVector(UP, 0.06);
      const handInboard = V[10].copy(gripPos).addScaledVector(dirOut, -0.18).addScaledVector(right, 0.18).addScaledVector(UP, -0.04);

      const seatAbove = V[11].copy(shWorld0).addScaledVector(dirOut, 0.15).addScaledVector(UP, 0.30);
      const seatDrop = V[12].copy(shWorld0); // exact upper-dorsal shoulder contact at u = STRIKE_U
      const seatSet = V[13].copy(shWorld0).addScaledVector(dirOut, -0.11).addScaledVector(UP, 0.18);
      // Inboard deck-hovered finish: clear of camera lens & elevated so 0.60 * len tail clears gunwale/deck by >= 0.14m!
      const seatDeck = V[14].copy(gripPos).addScaledVector(dirOut, 0.88).addScaledVector(right, -0.06).addScaledVector(UP, 0.14 + len * 0.42);

      const handW = V[15];
      const desiredSeatW = V[16];
      const gapeDir = V[17];
      let phase = 'aim';

      if (u < 0.32) {
        phase = 'aim';
        const k = quintic(0, 0.32, u);
        handW.lerpVectors(handRest, handAim, k);
        desiredSeatW.lerpVectors(
          V[21].copy(gripPos).addScaledVector(dirOut, 0.68).addScaledVector(right, 0.32).addScaledVector(UP, -0.42),
          seatAbove,
          k
        );
        desiredSeatW.y += (1 - Math.cos(k * Math.PI * 2)) * 0.08 + Math.sin(u * 19) * 0.008 * k * (1 - k);
        gapeDir.copy(UP).multiplyScalar(-0.88).addScaledVector(dirOut, -0.47).normalize();
      } else if (u < 0.48) {
        phase = 'strike';
        if (u < STRIKE_U) {
          // Fast crisp drop behind gill cover to exact shoulder seat
          const kd = quintic(0.32, STRIKE_U, u);
          handW.copy(handAim).addScaledVector(UP, -0.04 * kd);
          desiredSeatW.lerpVectors(seatAbove, seatDrop, kd);
          gapeDir.copy(UP).multiplyScalar(lerp(-0.88, -0.92, kd)).addScaledVector(dirOut, lerp(-0.47, -0.39, kd)).normalize();
        } else {
          // Crisp upward/inboard draw-set + metallic flesh thud impulse
          const ks = quintic(STRIKE_U, 0.48, u);
          const shock = (1 - Math.cos(ks * Math.PI * 2)) * 0.011 * (1 - ks);
          handW.lerpVectors(V[21].copy(handAim).addScaledVector(UP, -0.04), handSet, ks);
          desiredSeatW.lerpVectors(seatDrop, seatSet, ks);
          desiredSeatW.y += shock;
          gapeDir.copy(UP).multiplyScalar(lerp(-0.92, -0.96, ks)).addScaledVector(dirOut, lerp(-0.39, 0.0, ks)).normalize();
        }
      } else {
        phase = 'hoist';
        const kh = quintic(0.48, 1.0, u);
        handW.lerpVectors(handSet, handInboard, kh);
        handW.y += Math.sin(kh * Math.PI) * 0.10;
        desiredSeatW.lerpVectors(seatSet, seatDeck, kh);
        // Gunwale-clearing hoist arc: kh has zero 1st & 2nd derivative at endpoints so sin(kh*PI) is C^2!
        const railLift = Math.sin(kh * Math.PI) * (0.62 + len * 0.38);
        desiredSeatW.y += railLift;
        // Keep big fish at a comfortable heroic framing distance outside camera near-plane
        const dx = desiredSeatW.x - gripPos.x, dz = desiredSeatW.z - gripPos.z;
        const dh = Math.hypot(dx, dz);
        const minH = 0.80;
        if (dh < minH) {
          const s = dh > 1e-4 ? minH / dh : 1;
          desiredSeatW.x = gripPos.x + (dh > 1e-4 ? dx * s : dirOut.x * minH);
          desiredSeatW.z = gripPos.z + (dh > 1e-4 ? dz * s : dirOut.z * minH);
        }
        gapeDir.copy(UP).multiplyScalar(lerp(-0.96, -1.0, kh)).normalize();
      }

      // Keep hand-to-hook span realistic for the 1.66 m gaff shaft (hands sit on the EVA grips!)
      const spanVec = V[21].subVectors(handW, desiredSeatW);
      const spanD = spanVec.length() || 1;
      const clampedSpan = clamp(spanD, 0.92, Math.min(maxReach - 0.15, shaftLen - 0.14));
      handW.copy(desiredSeatW).addScaledVector(spanVec, clampedSpan / spanD);

      // Solve ferrule position iteratively (3 steps) so hookSeatLocal lands identically on desiredSeatW
      const headGuess = V[22].copy(desiredSeatW);
      for (let it = 0; it < 3; it++) {
        const zAx = V[23].subVectors(handW, headGuess).normalize();
        placeGaff(headGuess, zAx, gapeDir);
        gaff.hookWorld(outState.hookWorldPos);
        headGuess.add(V[23].subVectors(desiredSeatW, outState.hookWorldPos));
      }
      placeGaff(headGuess, V[23].subVectors(handW, headGuess).normalize(), gapeDir);
      gaff.hookWorld(outState.hookWorldPos);
      outState.handWorldPos.copy(handW);

      // Event flags
      const isReset = prevU < 0;
      const struck = u >= STRIKE_U;
      const strikeHit = prevU < STRIKE_U && u >= STRIKE_U;
      prevU = u;
      outState.phase = phase;
      outState.u = u;
      outState.struck = struck;
      outState.strikeHit = strikeHit;
      outState.hoistClear = u >= 0.72;
      outState.splashPos.copy(shWorld0);

      // 2) Fish world pose: C^2 blend from opts.fishFromPos / opts.fishFromQuat over u = 0..0.18,
      //    then seamlessly locked to hookSeatLocal at & after STRIKE_U with 0.0 mm / 0.0 rad jump!
      if (!struck) {
        const baseFloatPos = V[29].copy(targetWorldPos);
        baseFloatPos.y += floatBob;
        if (opts.fishFromPos && opts.fishFromPos.isVector3) {
          outState.fishPos.lerpVectors(opts.fishFromPos, baseFloatPos, entryBlend);
        } else {
          outState.fishPos.copy(baseFloatPos);
        }
        if (opts.fishFromQuat && opts.fishFromQuat.isQuaternion) {
          slerpConsistent(opts.fishFromQuat, Q0, entryRefGaffQ, !isReset, entryBlend, outState.fishQuat);
        } else {
          outState.fishQuat.copy(Q0);
        }
        outState.bend = floatBend;
        outState.struggle = 0.22;
      } else {
        const hangFrac = quintic(STRIKE_U, 0.76, u);
        const kh = quintic(0.48, 1.0, u);
        const postEnv = quintic(STRIKE_U, STRIKE_U + 0.08, u) * (1 - kh * 0.65);
        const pend = Math.sin((u - STRIKE_U) * 10.5) * 0.13 * postEnv;

        // Gravity-hung orientation: snout (+z) ~74 deg nose-up, heavy body & tail hanging down (-y)
        const hangFwd = V[21].set(0, 0.955, 0)
          .addScaledVector(dirOut, -0.22 + pend * 0.5)
          .addScaledVector(right, 0.18 + pend)
          .normalize();
        // Flank faces mostly toward the angler so the full silver/gold profile gleams in view
        const hangUp = V[22].copy(right).multiplyScalar(0.86).addScaledVector(dirOut, -0.50);
        hangUp.addScaledVector(hangFwd, -hangUp.dot(hangFwd)).normalize();
        const hangSide = V[23].crossVectors(hangUp, hangFwd).normalize();
        M1.makeBasis(hangSide, hangUp, hangFwd);
        Q1.setFromRotationMatrix(M1);

        outState.fishQuat.copy(Q0).slerp(Q1, hangFrac);
        outState.bend = lerp(0.18, 0.30, hangFrac)
          + Math.sin((u - STRIKE_U) * 18) * 0.18 * postEnv;
        outState.struggle = lerp(0.85, 0.22, kh);

        // Pin deformed upper-dorsal shoulder point directly onto the steel hook anchor (0.0 mm gap!)
        const shUnit = fishArcUnit(0.24, 1.8 * outState.bend, V[21]);
        shUnit.x += dorsalFlankXUnit;
        shUnit.y += dorsalShoulderYUnit;
        const shOff = V[28].copy(shUnit).multiplyScalar(len).applyQuaternion(outState.fishQuat);
        outState.fishPos.copy(outState.hookWorldPos).sub(shOff);

        // Enforce boat gunwale / bank / dock hoist clearance: fishPos.y - 0.60 * len >= gunwaleOrSolidTopY + 0.14
        if (u >= 0.48) {
          const solidFn = typeof opts.solidTopAt === 'function' ? opts.solidTopAt : null;
          const wyRef = Number.isFinite(opts.waterY) ? opts.waterY : targetWorldPos.y;
          let gunwaleOrSolidTopY = opts.onBoat ? (wyRef + 0.56) : -1e9;
          if (opts.hull && opts.hull.position) {
            const hz = opts.hull.position.z, hy = opts.hull.position.y;
            const uH = HULL.uAt(outState.fishPos.z - hz);
            gunwaleOrSolidTopY = Math.max(gunwaleOrSolidTopY, hy + HULL.sheerAt(clamp(uH, 0, 1)) + 0.015);
          }
          if (solidFn) {
            for (const sSample of [0.0, 0.25, 0.5, 0.75, 1.0]) {
              const sx = lerp(outState.fishPos.x, seatSet.x, sSample * (1 - kh));
              const sz = lerp(outState.fishPos.z, seatSet.z, sSample * (1 - kh));
              const stY = solidFn(sx, sz);
              if (Number.isFinite(stY) && stY > wyRef - 0.12) {
                gunwaleOrSolidTopY = Math.max(gunwaleOrSolidTopY, stY);
              }
            }
          }
          if (gunwaleOrSolidTopY > -1e8) {
            const hoistClearW = quintic(0.48, 0.68, u);
            const reqFishY = gunwaleOrSolidTopY + 0.60 * len + 0.14;
            const minFishY = lerp(outState.fishPos.y, Math.max(outState.fishPos.y, reqFishY), hoistClearW);
            if (outState.fishPos.y < minFishY) {
              const liftY = minFishY - outState.fishPos.y;
              desiredSeatW.y += liftY;
              handW.y += liftY * 0.55;
              const headG2 = V[22].copy(desiredSeatW);
              for (let it = 0; it < 3; it++) {
                const zAx = V[23].subVectors(handW, headG2).normalize();
                placeGaff(headG2, zAx, gapeDir);
                gaff.hookWorld(outState.hookWorldPos);
                headG2.add(V[23].subVectors(desiredSeatW, outState.hookWorldPos));
              }
              placeGaff(headG2, V[23].subVectors(handW, headG2).normalize(), gapeDir);
              gaff.hookWorld(outState.hookWorldPos);
              outState.handWorldPos.copy(handW);
              outState.fishPos.copy(outState.hookWorldPos).sub(shOff);
            }
          }
        }
      }

      if (fishGroup && fishGroup.isObject3D && opts.syncFish !== false && struck) {
        fishGroup.position.copy(outState.fishPos);
        fishGroup.quaternion.copy(outState.fishQuat);
        fishGroup.updateMatrixWorld(true);
      }

      return outState;
    }
  };

  return gaff;
}

/* ============================================================================
   2. LUXURY Ti-GOLD & 3K CARBON OFFSHORE TRIDENT RIG — createHarpoonRig()
   ============================================================================ */

export function createHarpoonRig({ poleLen = 2.05, shankLen = 0.54, maxReach = 3.55 } = {}) {
  const root = new THREE.Group();
  root.visible = false;

  const mats = {
    pole: new THREE.MeshPhysicalMaterial({
      map: harpoonWoodCarbonTex(), color: 0xdce6f2, roughness: 0.26, metalness: 0.22,
      clearcoat: 0.86, clearcoatRoughness: 0.14
    }),
    tiGold: (() => {
      const m = new THREE.MeshPhysicalMaterial({
        color: 0xe6be60, metalness: 0.95, roughness: 0.15, clearcoat: 0.46, clearcoatRoughness: 0.10,
        normalScale: new THREE.Vector2(0.58, 0.58)
      });
      applyCustomMap(m, 'normalMap', PACK_K_MAPS.tridentCollarKnurlNormal, {
        repeat: [2, 1],
        clampT: true,
        srgb: false
      });
      return m;
    })(),
    sapphire: (() => {
      const m = new THREE.MeshPhysicalMaterial({
        color: 0x164482, metalness: 0.88, roughness: 0.22, clearcoat: 0.65, clearcoatRoughness: 0.14,
        normalScale: new THREE.Vector2(0.86, 0.86)
      });
      applyCustomMap(m, 'normalMap', PACK_K_MAPS.tridentCollarKnurlNormal, {
        repeat: [2, 1],
        clampT: true,
        srgb: false
      });
      return m;
    })(),
    prong: (() => {
      const m = new THREE.MeshPhysicalMaterial({
        color: 0xe8c878, metalness: 0.95, roughness: 0.15, clearcoat: 0.46, clearcoatRoughness: 0.10
      });
      applyCustomMap(m, 'map', PACK_K_MAPS.tridentProngMetal, {
        repeat: [1, 1],
        clampS: true,
        srgb: true,
        onApply: (mt) => { mt.color.setHex(0xf8f0dc); }
      });
      applyCustomMap(m, 'bumpMap', PACK_K_MAPS.tridentProngMetal, {
        repeat: [1, 1],
        clampS: true,
        srgb: false,
        onApply: (mt) => { mt.bumpScale = 0.0009; }
      });
      return m;
    })(),
    stainless: new THREE.MeshPhysicalMaterial({
      color: 0xe6eef6, metalness: 0.95, roughness: 0.14, clearcoat: 0.40
    }),
    plate: new THREE.MeshPhysicalMaterial({
      map: tridentNameplateTex(), roughness: 0.22, metalness: 0.36, clearcoat: 0.94
    }),
    spectraLine: new THREE.MeshStandardMaterial({
      map: braidedRopeTex('spectra'), bumpMap: braidedRopeTex('spectra'), bumpScale: 0.0018, roughness: 0.68, metalness: 0.08
    }),
    tailHawser: (() => {
      const m = new THREE.MeshStandardMaterial({
        map: braidedRopeTex('spectra'), bumpMap: braidedRopeTex('spectra'), bumpScale: 0.0024, roughness: 0.72
      });
      applyOptionalCustomStem(m, 'map', 'marine_braided_gold_mooring_line', {
        repeat: [2.4, 6.0], srgb: true,
        onApply: (mt) => { mt.color.setHex(0xf0ddb0); }
      });
      applyOptionalCustomStem(m, 'bumpMap', 'marine_braided_gold_mooring_line', {
        repeat: [2.4, 6.0], srgb: false,
        onApply: (mt) => { mt.bumpScale = 0.0028; }
      });
      return m;
    })(),
    cordGrip: (() => {
      const m = new THREE.MeshStandardMaterial({
        map: xFlockEvaMaps(), bumpMap: xFlockEvaMaps(), bumpScale: 0.0022, color: 0x20252c, roughness: 0.88, metalness: 0.03
      });
      applyCustomMap(m, 'map', 'harpoon_shaft_grip_cord_wrap_slimshi.jpg', {
        repeat: [2, 4], srgb: true,
        onApply: (mt) => { mt.color.setHex(0xcfd6de); }
      });
      applyCustomMap(m, 'bumpMap', 'harpoon_shaft_grip_cord_wrap_slimshi.jpg', {
        repeat: [2, 4], srgb: false,
        onApply: (mt) => { mt.bumpScale = 0.0024; }
      });
      return m;
    })()
  };

  /* --- A. Tapered 3K Cross-Woven Carbon Pole + Quick-Release Ti-Gold Spigot (`poleGroup`) ---
     Local frame of poleGroup: origin (0,0,0) at the bare tip of the quick-release spigot!
     +z runs back up the Ti-gold/316L fore-shank (0 .. shankLen) and along the 3K carbon shaft
     (shankLen .. shankLen + poleLen) toward the angler's hands. */
  const poleGroup = new THREE.Group();
  root.add(poleGroup);

  {
    // Quick-release TiN champagne-gold spigot & ocean-sapphire locking nose collar
    const shPts = [
      new THREE.Vector2(0.0030, 0.0),
      new THREE.Vector2(0.0046, 0.056),
      new THREE.Vector2(0.0062, 0.068),  // precision shoulder stop where trident manifold seats
      new THREE.Vector2(0.0074, shankLen - 0.045),
      new THREE.Vector2(0.0156, shankLen - 0.014),
      new THREE.Vector2(0.0170, shankLen + 0.064),
      new THREE.Vector2(0.0154, shankLen + 0.076)
    ];
    const shGeo = sharedGeo(new THREE.LatheGeometry(shPts, 24));
    shGeo.rotateX(Math.PI / 2);
    const shank = new THREE.Mesh(shGeo, mats.tiGold);
    shank.castShadow = true;
    poleGroup.add(shank);

    const sapCollarGeo = sharedGeo(new THREE.CylinderGeometry(0.0175, 0.0172, 0.044, 24));
    sapCollarGeo.rotateX(Math.PI / 2);
    const sapCollar = new THREE.Mesh(sapCollarGeo, mats.sapphire);
    sapCollar.position.z = shankLen + 0.032;
    sapCollar.castShadow = true;
    poleGroup.add(sapCollar);

    // 3K Toray cross-woven carbon main shaft
    const pPts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const z = shankLen + 0.07 + t * (poleLen - 0.09);
      const r = 0.0152 + Math.sin(t * Math.PI * 0.85) * 0.0034 - t * 0.0012;
      pPts.push(new THREE.Vector2(r, z));
    }
    const pGeo = sharedGeo(new THREE.LatheGeometry(pPts, 24));
    pGeo.rotateX(Math.PI / 2);
    const uv = pGeo.attributes.uv, pp = pGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const z = pp.getZ(i), th = Math.atan2(pp.getY(i), pp.getX(i));
      uv.setXY(i, clamp((z - shankLen) / poleLen, 0, 1), (th / Math.PI + 1) * 0.5);
    }
    const poleMesh = new THREE.Mesh(pGeo, mats.pole);
    poleMesh.castShadow = true;
    poleGroup.add(poleMesh);

    // Dual non-slip X-wrap grips + CNC Ti-gold & sapphire locking collars + Saltiga Custom nameplate
    const poleRadiusAt = (zVal) => {
      const t = clamp((zVal - (shankLen + 0.07)) / (poleLen - 0.09), 0, 1);
      return 0.0152 + Math.sin(t * Math.PI * 0.85) * 0.0034 - t * 0.0012;
    };
    for (const [gz0, gz1] of [[shankLen + 0.52, shankLen + 0.86], [shankLen + 1.46, shankLen + 1.84]]) {
      const gPts = [];
      for (let i = 0; i <= 10; i++) {
        const u = i / 10;
        const zz = gz0 + u * (gz1 - gz0);
        const endRamp = Math.sin(Math.min(1, Math.min(u, 1 - u) * 9) * Math.PI * 0.5);
        gPts.push(new THREE.Vector2(poleRadiusAt(zz) + 0.0018 * endRamp, zz));
      }
      const cgGeo = sharedGeo(new THREE.LatheGeometry(gPts, 24));
      cgGeo.rotateX(Math.PI / 2);
      const cgMesh = new THREE.Mesh(cgGeo, mats.cordGrip);
      cgMesh.castShadow = true;
      poleGroup.add(cgMesh);
    }

    const plateSleeveGeo = sharedGeo(new THREE.CylinderGeometry(0.0188, 0.0188, 0.16, 24, 1, true));
    plateSleeveGeo.rotateX(Math.PI / 2);
    const plateSleeve = new THREE.Mesh(plateSleeveGeo, mats.plate);
    plateSleeve.position.z = shankLen + 1.15;
    poleGroup.add(plateSleeve);

    const trimTorusGeo = sharedGeo(new THREE.TorusGeometry(0.0188, 0.0022, 10, 24));
    for (const zg of [shankLen + 0.52, shankLen + 0.86, shankLen + 1.07, shankLen + 1.23, shankLen + 1.46, shankLen + 1.84]) {
      const tk = new THREE.Mesh(trimTorusGeo, mats.tiGold);
      tk.position.z = zg;
      tk.castShadow = true;
      poleGroup.add(tk);
    }
    const ferruleGeo = sharedGeo(new THREE.CylinderGeometry(0.0194, 0.0190, 0.012, 24));
    ferruleGeo.rotateX(Math.PI / 2);
    for (const zf of [shankLen + 0.512, shankLen + 0.868, shankLen + 1.452, shankLen + 1.848]) {
      const ferrule = new THREE.Mesh(ferruleGeo, mats.sapphire);
      ferrule.position.z = zf;
      ferrule.castShadow = true;
      poleGroup.add(ferrule);
    }
    const buttGeo = sharedGeo(new THREE.CylinderGeometry(0.0182, 0.0170, 0.046, 22));
    buttGeo.rotateX(Math.PI / 2);
    const butt = new THREE.Mesh(buttGeo, mats.tiGold);
    butt.position.z = shankLen + poleLen;
    poleGroup.add(butt);
  }

  /* --- B. Detachable 3-Prong TiN Champagne-Gold & Mirror-316L Trident Head (`dartGroup`) ---
     Local frame: 3 razor diamond-ground fluted prongs pointing along -z (center tip at z = -0.106,
     outer tips at x = ±0.038, z = -0.098), sculpted CNC sapphire & Ti-gold crossbar manifold at
     z = 0.004..0.026, quick-release rear spigot socket at z = 0.018..0.068, Spectra shackle eye at dartEyeLocal. */
  const dartGroup = new THREE.Group();
  root.add(dartGroup);

  const dartEyeLocal = new THREE.Vector3(0, 0.014, 0.016);
  {
    const buildTridentProngTipGeo = (tipLen = 0.052, halfW = 0.0105, barbW = 0.0155) => {
      const T_TIP = [0, 0, -tipLen];
      const T_MID_TOP = [0, 0.0046, -tipLen * 0.34];
      const T_MID_BOT = [0, -0.0046, -tipLen * 0.34];
      const T_EDGE_R = [halfW, 0, -tipLen * 0.36];
      const T_EDGE_L = [-halfW, 0, -tipLen * 0.36];
      const T_BARB_R = [barbW, 0, tipLen * 0.24];
      const T_BARB_L = [-barbW, 0, tipLen * 0.24];
      const T_NOTCH_R = [0.0044, 0, tipLen * 0.06];
      const T_NOTCH_L = [-0.0044, 0, tipLen * 0.06];
      const T_AFT_TOP = [0, 0.0038, tipLen * 0.16];
      const T_AFT_BOT = [0, -0.0038, tipLen * 0.16];
      const tris = [];
      const uvs = [];
      const pushVertUV = (v) => {
        const u = clamp((v[2] + tipLen) / Math.max(1e-5, tipLen * 1.24), 0, 1) * 0.48;
        const th = Math.atan2(v[1], v[0]) / (Math.PI * 2) + 0.5;
        uvs.push(u, th);
      };
      const pushTri = (a, b, c) => {
        tris.push(...a, ...b, ...c);
        pushVertUV(a); pushVertUV(b); pushVertUV(c);
      };
      pushTri(T_TIP, T_MID_TOP, T_EDGE_R);
      pushTri(T_TIP, T_EDGE_L, T_MID_TOP);
      pushTri(T_MID_TOP, T_BARB_R, T_EDGE_R);
      pushTri(T_MID_TOP, T_NOTCH_R, T_BARB_R);
      pushTri(T_MID_TOP, T_AFT_TOP, T_NOTCH_R);
      pushTri(T_MID_TOP, T_NOTCH_L, T_AFT_TOP);
      pushTri(T_MID_TOP, T_BARB_L, T_NOTCH_L);
      pushTri(T_MID_TOP, T_EDGE_L, T_BARB_L);
      pushTri(T_TIP, T_EDGE_R, T_MID_BOT);
      pushTri(T_TIP, T_MID_BOT, T_EDGE_L);
      pushTri(T_MID_BOT, T_EDGE_R, T_BARB_R);
      pushTri(T_MID_BOT, T_BARB_R, T_NOTCH_R);
      pushTri(T_MID_BOT, T_NOTCH_R, T_AFT_BOT);
      pushTri(T_MID_BOT, T_AFT_BOT, T_NOTCH_L);
      pushTri(T_MID_BOT, T_NOTCH_L, T_BARB_L);
      pushTri(T_MID_BOT, T_BARB_L, T_EDGE_L);
      pushTri(T_AFT_TOP, T_AFT_BOT, T_NOTCH_R);
      pushTri(T_AFT_TOP, T_NOTCH_L, T_AFT_BOT);
      const g = sharedGeo(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
      g.computeVertexNormals();
      return g;
    };

    const orientProngCylUV = (cylGeo, hLen, u0, u1) => {
      const p = cylGeo.attributes.position, uv = cylGeo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i);
        const u = lerp(u0, u1, clamp((z + hLen * 0.5) / Math.max(1e-5, hLen), 0, 1));
        uv.setXY(i, u, uv.getX(i));
      }
      uv.needsUpdate = true;
      return cylGeo;
    };

    const centerTipGeo = buildTridentProngTipGeo(0.056, 0.0112, 0.0168);
    const outerTipGeo = buildTridentProngTipGeo(0.048, 0.0096, 0.0144);
    const tineCenterGeo = sharedGeo(new THREE.CylinderGeometry(0.0028, 0.0042, 0.072, 14));
    tineCenterGeo.rotateX(Math.PI / 2);
    orientProngCylUV(tineCenterGeo, 0.072, 0.36, 0.98);
    const tineOuterGeo = sharedGeo(new THREE.CylinderGeometry(0.0025, 0.0038, 0.066, 14));
    tineOuterGeo.rotateX(Math.PI / 2);
    orientProngCylUV(tineOuterGeo, 0.066, 0.38, 0.98);
    const fluteCollarGeo = sharedGeo(new THREE.CylinderGeometry(0.0048, 0.0052, 0.014, 14));
    fluteCollarGeo.rotateX(Math.PI / 2);
    orientProngCylUV(fluteCollarGeo, 0.014, 0.66, 0.80);

    // Center & twin outer TiN-gold + mirror-316L fluted prongs (`trident_tigold_fluted_prong_metal_uv_slimshi.jpg`)
    for (const [px, isCenter] of [[0, true], [-0.038, false], [0.038, false]]) {
      const tine = new THREE.Mesh(isCenter ? tineCenterGeo : tineOuterGeo, mats.prong);
      tine.position.set(px, 0, isCenter ? -0.026 : -0.022);
      tine.castShadow = true;

      const tip = new THREE.Mesh(isCenter ? centerTipGeo : outerTipGeo, mats.prong);
      tip.position.set(px, 0, isCenter ? -0.052 : -0.048);
      tip.castShadow = true;

      const baseFlute = new THREE.Mesh(fluteCollarGeo, mats.prong);
      baseFlute.position.set(px, 0, 0.006);
      baseFlute.castShadow = true;

      dartGroup.add(tine, tip, baseFlute);
    }

    // Sculpted CNC ocean-sapphire & Ti-gold crossbar trident manifold block
    const crossBarGeo = sharedGeo(new THREE.CylinderGeometry(0.0076, 0.0076, 0.088, 16));
    crossBarGeo.rotateZ(Math.PI / 2);
    const crossBar = new THREE.Mesh(crossBarGeo, mats.sapphire);
    crossBar.position.set(0, 0, 0.012);
    crossBar.scale.set(1, 0.82, 1.35);
    crossBar.castShadow = true;

    const crownCapGeo = sharedGeo(new THREE.SphereGeometry(0.0078, 12, 10));
    for (const sx of [-0.043, 0.043]) {
      const cap = new THREE.Mesh(crownCapGeo, mats.tiGold);
      cap.position.set(sx, 0, 0.012);
      cap.scale.set(0.85, 0.82, 1.25);
      dartGroup.add(cap);
    }

    const centerHubGeo = sharedGeo(new THREE.CylinderGeometry(0.0102, 0.0110, 0.024, 18));
    centerHubGeo.rotateX(Math.PI / 2);
    const centerHub = new THREE.Mesh(centerHubGeo, mats.tiGold);
    centerHub.position.set(0, 0, 0.015);
    centerHub.castShadow = true;

    // Quick-release rear spigot socket + flared sapphire bell collar
    const sockPts = [
      new THREE.Vector2(0.0052, 0.012),
      new THREE.Vector2(0.0082, 0.028),
      new THREE.Vector2(0.0088, 0.056),
      new THREE.Vector2(0.0102, 0.064),
      new THREE.Vector2(0.0080, 0.069)
    ];
    const sockGeo = sharedGeo(new THREE.LatheGeometry(sockPts, 18));
    sockGeo.rotateX(Math.PI / 2);
    const sock = new THREE.Mesh(sockGeo, mats.sapphire);
    sock.castShadow = true;

    // Dorsal Spectra recovery tether shackle eye
    const eyeGeo = sharedGeo(new THREE.TorusGeometry(0.0074, 0.0022, 8, 18));
    const eye = new THREE.Mesh(eyeGeo, mats.tiGold);
    eye.position.copy(dartEyeLocal);
    eye.rotation.y = Math.PI / 2;

    dartGroup.add(crossBar, centerHub, sock, eye);
  }

  /* --- C. Gunwale 316 Stainless Horn Cleat + Figure-Eight Spectra Wraps (`cleatGroup`) --- */
  const cleatGroup = new THREE.Group();
  root.add(cleatGroup);
  const cleatFwdHornLocal = new THREE.Vector3(0, 0.030, 0.048);
  const cleatAftHornLocal = new THREE.Vector3(0, 0.030, -0.048);
  let cleatWrapsMesh = null;
  {
    const baseGeo = sharedGeo(new THREE.CylinderGeometry(0.024, 0.030, 0.008, 18));
    baseGeo.scale(0.65, 1, 2.3);
    const base = new THREE.Mesh(baseGeo, mats.stainless);
    base.position.y = 0.004;
    base.castShadow = true;
    cleatGroup.add(base);

    const legGeo = sharedGeo(new THREE.CylinderGeometry(0.0085, 0.0105, 0.028, 12));
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, mats.stainless);
      leg.position.set(0, 0.016, sz * 0.026);
      leg.rotation.x = sz * 0.16;
      leg.castShadow = true;
      cleatGroup.add(leg);
    }

    const hornPts = [
      new THREE.Vector3(0, 0.033, -0.105),
      new THREE.Vector3(0, 0.030, -0.045),
      new THREE.Vector3(0, 0.031, 0.0),
      new THREE.Vector3(0, 0.030, 0.045),
      new THREE.Vector3(0, 0.033, 0.105)
    ];
    const hornGeo = sharedGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hornPts), 28, 0.0092, 10, false));
    const horns = new THREE.Mesh(hornGeo, mats.stainless);
    horns.castShadow = true;
    cleatGroup.add(horns);

    const tipGeo = sharedGeo(new THREE.SphereGeometry(0.0095, 10, 8));
    for (const sz of [-1, 1]) {
      const cap = new THREE.Mesh(tipGeo, mats.stainless);
      cap.position.set(0, 0.033, sz * 0.105);
      cleatGroup.add(cap);
    }

    const wrapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.015, 0.024, 0.055),
      new THREE.Vector3(-0.016, 0.034, 0.042),
      new THREE.Vector3(0.016, 0.036, -0.042),
      new THREE.Vector3(-0.016, 0.024, -0.055),
      new THREE.Vector3(0.016, 0.026, -0.036),
      new THREE.Vector3(-0.015, 0.038, 0.038)
    ], true, 'centripetal');
    const wrapGeo = sharedGeo(new THREE.TubeGeometry(wrapCurve, 48, 0.0056, 8, true));
    cleatWrapsMesh = new THREE.Mesh(wrapGeo, mats.spectraLine);
    cleatWrapsMesh.castShadow = true;
    cleatWrapsMesh.visible = false;
    cleatGroup.add(cleatWrapsMesh);
  }

  /* --- D. Gold-Cyan Braided Spectra Recovery Tether (`dartLine`) ---
     (`tailNoose` & `tailRope` are retained as hidden compatibility stubs so zero floating loop ever appears) */
  const tailNoose = new THREE.Group();
  tailNoose.visible = false;
  root.add(tailNoose);

  const dartLine = createDynamicRope(24, 6, 0.0030, mats.spectraLine);
  const tailRope = createDynamicRope(8, 5, 0.0045, mats.tailHawser);
  tailRope.mesh.visible = false;
  root.add(dartLine.mesh, tailRope.mesh);

  const outState = {
    phase: 'aim',
    u: 0,
    onBoat: true,
    isGiant: true,
    dartHit: false,
    darted: false,
    nooseCinch: false,
    secured: false,
    hitWorldPos: new THREE.Vector3(),
    dartTipWorldPos: new THREE.Vector3(),
    tailWorldPos: new THREE.Vector3(),
    cleatWorldPos: new THREE.Vector3(),
    handWorldPos: new THREE.Vector3(),
    fishPos: new THREE.Vector3(),
    fishQuat: new THREE.Quaternion(),
    bend: 0.16,
    struggle: 0.2
  };
  let prevU = -1;

  const DART_U = 0.32;
  const SECURE_U = 0.68;

  const harpoon = {
    group: root,
    poleGroup,
    dartGroup,
    cleatGroup,
    tailNoose,
    dartLine: dartLine.mesh,
    tailRope: tailRope.mesh,
    maxReach,

    /* Animate Ti-Gold 3K Carbon Trident landing (u: 0 -> 1):
       0.00..0.24 ('aim')           : 3K carbon pole & 3-prong TiN-gold trident head enter cleanly
                                      from first-person right side, blending fish smoothly from
                                      opts.fishFromPos / opts.fishFromQuat over u = 0..0.18.
       0.24..0.54 ('dart')          : Decisive downward thrust embeds the 3 Ti-gold prongs squarely
                                      into dorsal shoulder muscle at u = 0.32.
       0.54..1.00 ('tether_secure' / 'trident_lift'):
                                      - Giants (L >= 1.15m): quick-release carbon shaft retracts smoothly
                                        while the 3-prong trident head stays embedded and the gold-cyan
                                        Spectra tether draws from slack catenary to razor-taut (sag -> 0)
                                        alongside the rail/bank.
                                      - Trophies (L < 1.15m): quick-release stays locked for a smooth
                                        two-hand levered 3K carbon trident draw-and-lift! */
    poseSecure(railPos, waterY, targetWorldPos, u, fishLenM = 2.1, opts = {}) {
      u = clamp(Number(u) || 0, 0, 1);
      if (u < prevU - 1e-4) prevU = -1;
      const isReset = prevU < 0;

      const onBoat = opts.onBoat !== undefined ? !!opts.onBoat : true;
      const fg = opts.fishGroup && opts.fishGroup.isObject3D ? opts.fishGroup : null;
      const L = clamp((fg && fg.scale ? Math.abs(fg.scale.x) : 0) || Number(fishLenM) || 1.35, 0.50, 4.2);
      const weightKg = Number(opts.weightKg) || 0;
      const isGiant = L >= 1.15 || weightKg > 25;
      const halfWUnit = clamp(Number(opts.halfWidthUnit) || 0.068, 0.048, 0.12);
      const halfHUnit = clamp(Number(opts.halfHeightUnit) || 0.125, 0.085, 0.22);
      const bodyHalfThickness = L * halfWUnit;
      const penDepth = clamp(0.36 * bodyHalfThickness, 0.012, 0.072);
      const PRONG_TIP_LEN = 0.108;
      const embedStandOff = Math.max(0.036, PRONG_TIP_LEN - penDepth);
      outState.penetrationDepth = penDepth;
      outState.bodyHalfThickness = bodyHalfThickness;

      // Guarantee fake floating tail noose & secondary hawser remain 100% hidden
      tailNoose.visible = false;
      tailRope.mesh.visible = false;

      // root sits at world origin so child sub-assemblies place directly in world coordinates
      root.position.set(0, 0, 0);
      root.quaternion.identity();

      const eyeW = opts.eyePos
        ? V[24].copy(opts.eyePos)
        : V[24].copy(railPos).addScaledVector(UP, 0.78);

      const refOrigin = onBoat ? railPos : eyeW;
      const dirOut = V[0].set(targetWorldPos.x - refOrigin.x, 0, targetWorldPos.z - refOrigin.z);
      if (dirOut.lengthSq() < 1e-6) dirOut.set(0, 0, -1); else dirOut.normalize();
      const alongHull = V[1].set(-dirOut.z, 0, dirOut.x);

      // 1) Boat gunwale horn cleat (giants on boat) vs angler hand/waist tether anchor
      const anchorDartW = V[25];
      const showCleat = onBoat && isGiant;
      if (showCleat) {
        cleatGroup.visible = true;
        M0.makeBasis(dirOut, UP, alongHull);
        cleatGroup.quaternion.setFromRotationMatrix(M0);
        cleatGroup.position.copy(railPos);
        cleatGroup.updateMatrixWorld(true);
        cleatGroup.localToWorld(anchorDartW.copy(cleatFwdHornLocal));
        cleatGroup.localToWorld(V[26].copy(cleatAftHornLocal));
        outState.cleatWorldPos.copy(railPos);
      } else {
        cleatGroup.visible = false;
        cleatWrapsMesh.visible = false;
        anchorDartW.copy(eyeW)
          .addScaledVector(dirOut, 0.30)
          .addScaledVector(alongHull, 0.28)
          .addScaledVector(UP, -0.50);
        outState.cleatWorldPos.copy(anchorDartW);
      }

      // 2) Smooth C^2 fish trajectory + 0..0.18 blend from opts.fishFromPos / opts.fishFromQuat
      const entryBlend = quintic(0.0, 0.18, u);
      const swell = Math.sin(u * Math.PI * 4) * (onBoat ? 0.026 : 0.014) * entryBlend;
      const startPos = V[2].copy(targetWorldPos);
      startPos.y = waterY - 0.046 * L + swell;

      const berthPos = V[3];
      const pullIn = quintic(0.34, 0.92, u);
      if (isGiant) {
        const heaveLift = quintic(0.46, 0.94, u) * clamp(0.22 - L * 0.02, 0.12, 0.22);
        if (onBoat) {
          // Keep giant marlin/tuna (>25kg) secured cleanly outside the hull (>= hullEdge + 0.38 * fishLen) above waterline!
          let minOutFromRail = Math.max(0.74, 0.38 * L + 0.18);
          if (opts.hull && opts.hull.position) {
            const uHull = HULL.uAt(railPos.z - opts.hull.position.z);
            const hullBeam = HULL.beamAt(clamp(uHull, 0, 1));
            const railOutFromCenter = Math.abs((railPos.x - opts.hull.position.x) * dirOut.x + (railPos.z - opts.hull.position.z) * dirOut.z);
            const hullExcess = Math.max(0, hullBeam - railOutFromCenter);
            minOutFromRail = Math.max(minOutFromRail, hullExcess + 0.38 * L + 0.06);
          }
          berthPos.copy(railPos)
            .addScaledVector(dirOut, minOutFromRail)
            .addScaledVector(alongHull, 0.08 * L);
          berthPos.y = waterY + 0.06 + heaveLift * 0.65 + swell * 0.35;
        } else {
          const horizDist = Math.hypot(targetWorldPos.x - eyeW.x, targetWorldPos.z - eyeW.z);
          const pullDist = Math.max(1.58 + 0.38 * L, horizDist - Math.min(0.32, horizDist * 0.14));
          berthPos.copy(eyeW)
            .addScaledVector(dirOut, pullDist)
            .addScaledVector(alongHull, 0.06 * L);
          berthPos.y = waterY + 0.04 + heaveLift + swell * 0.35;
        }
      } else {
        // Trophy (< 1.15m & <= 25kg): smooth two-hand levered trident draw-and-lift clear above gunwale/bank!
        const liftH = quintic(0.42, 0.96, u) * (0.48 + 0.60 * L);
        if (onBoat) {
          const berthDist = Math.max(0.84, 0.38 * L + 0.34);
          berthPos.copy(railPos)
            .addScaledVector(dirOut, berthDist)
            .addScaledVector(alongHull, 0.06 * L);
          berthPos.y = waterY + liftH + swell * 0.30;
        } else {
          const horizDist = Math.hypot(targetWorldPos.x - eyeW.x, targetWorldPos.z - eyeW.z);
          const pullDist = clamp(horizDist * 0.78, 1.24, 1.56);
          berthPos.copy(eyeW)
            .addScaledVector(dirOut, pullDist)
            .addScaledVector(alongHull, 0.05 * L);
          berthPos.y = waterY + liftH + swell * 0.30;
        }
      }

      const trajPos = V[29].lerpVectors(startPos, berthPos, pullIn);

      // C^2-enveloped strike flinch shudder right after 3-prong trident penetrates at DART_U
      const shockEnv = quintic(DART_U, DART_U + 0.04, u) * (1 - quintic(DART_U + 0.04, 0.54, u));
      const dartShock = u >= DART_U && u < 0.54
        ? Math.sin(((u - DART_U) / 0.22) * Math.PI) * shockEnv
        : 0;
      trajPos.addScaledVector(alongHull, dartShock * (0.065 + 0.03 * Math.min(L, 2.2)));
      trajPos.y -= dartShock * 0.052;

      if (opts.fishFromPos && opts.fishFromPos.isVector3) {
        outState.fishPos.lerpVectors(opts.fishFromPos, trajPos, entryBlend);
      } else {
        outState.fishPos.copy(trajPos);
      }

      // Orientation: exhausted silver-flank roll -> controlled alongside berth (giants) or levered nose-up trophy display (< 1.15m)
      const nosePitch = isGiant
        ? quintic(0.46, 0.92, u) * 0.12
        : quintic(0.40, 0.94, u) * 0.34;
      const fishFwd = V[4].copy(alongHull)
        .addScaledVector(dirOut, lerp(-0.28, -0.06, pullIn))
        .addScaledVector(UP, nosePitch)
        .normalize();
      const targetRoll = isGiant ? 0.38 : 0.26;
      const rollAng = lerp(0.86, targetRoll, pullIn) + Math.sin(u * Math.PI * 4) * 0.038 * entryBlend;
      const fishUp = V[5].set(0, Math.cos(rollAng), 0)
        .addScaledVector(dirOut, -Math.sin(rollAng))
        .normalize();
      fishUp.addScaledVector(fishFwd, -fishUp.dot(fishFwd)).normalize();
      const fishSide = V[6].crossVectors(fishUp, fishFwd).normalize();
      M1.makeBasis(fishSide, fishUp, fishFwd);
      Q4.setFromRotationMatrix(M1);

      if (opts.fishFromQuat && opts.fishFromQuat.isQuaternion) {
        const refQ = harpoon._entryRefQ || (harpoon._entryRefQ = new THREE.Quaternion());
        slerpConsistent(opts.fishFromQuat, Q4, refQ, !isReset, entryBlend, outState.fishQuat);
      } else {
        outState.fishQuat.copy(Q4);
      }

      outState.bend = (isGiant ? 0.15 : lerp(0.15, 0.24, pullIn))
        + dartShock * 0.30
        + Math.sin(u * Math.PI * 6) * 0.04 * entryBlend * (1 - pullIn * 0.65);
      outState.struggle = dartShock > 0.04 ? 0.80 : lerp(0.26, 0.08, pullIn);

      // Enforce bank/dock/gunwale solid clearance on hoisted catches (or keep shore giants clear of shallow shelves)
      if (typeof opts.solidTopAt === 'function' && u >= 0.44) {
        const hoistW = quintic(0.44, 0.78, u);
        let maxTopY = -1e9;
        for (const off of [-0.36 * L, 0, 0.36 * L]) {
          const sx = outState.fishPos.x + alongHull.x * off;
          const sz = outState.fishPos.z + alongHull.z * off;
          const sy = opts.solidTopAt(sx, sz);
          if (Number.isFinite(sy) && sy > waterY - 0.10) maxTopY = Math.max(maxTopY, sy);
        }
        if (maxTopY > -1e8) {
          if (!isGiant) {
            const reqY = maxTopY + 0.60 * L + 0.14;
            outState.fishPos.y = Math.max(outState.fishPos.y, lerp(outState.fishPos.y, reqY, hoistW));
          } else if (!onBoat) {
            // Push shore giant outward into open water if near an emergent bank/dock lip
            outState.fishPos.addScaledVector(dirOut, 0.38 * L * hoistW);
            const syAfter = opts.solidTopAt(outState.fishPos.x, outState.fishPos.z);
            if (Number.isFinite(syAfter) && syAfter > waterY - 0.08) {
              outState.fishPos.y = Math.max(outState.fishPos.y, syAfter + 0.22 * L + 0.14);
            }
          }
        }
      }
      if (isGiant && onBoat && opts.hull && opts.hull.position) {
        const hx = opts.hull.position.x, hz = opts.hull.position.z;
        const uHull = HULL.uAt(outState.fishPos.z - hz);
        const minHullClearX = HULL.beamAt(clamp(uHull, 0, 1)) + 0.38 * L;
        const lx = outState.fishPos.x - hx;
        const sideSign = lx >= 0 ? (dirOut.x >= 0 ? 1 : Math.sign(lx) || 1) : -1;
        if (Math.abs(lx) < minHullClearX) {
          outState.fishPos.x = hx + sideSign * minHullClearX;
        }
        if (u >= 0.72) {
          outState.fishPos.y = Math.max(outState.fishPos.y, waterY + 0.04 * quintic(0.72, 0.94, u));
        }
      }

      // Exact upper dorsal-shoulder skin surface (s = 0.26) & caudal peduncle (s = 0.84) in world space
      const kap = 1.8 * outState.bend;
      const shLocal = fishArcUnit(0.26, kap, V[7]);
      shLocal.x += 0.78 * halfWUnit;
      shLocal.y += 0.66 * halfHUnit;
      const shoulderW = V[8].copy(shLocal).multiplyScalar(L).applyQuaternion(outState.fishQuat).add(outState.fishPos);
      outState.hitWorldPos.copy(shoulderW);

      const pedLocal = fishArcUnit(0.84, kap, V[9]);
      const pedWorld = V[10].copy(pedLocal).multiplyScalar(L).applyQuaternion(outState.fishQuat).add(outState.fishPos);
      outState.tailWorldPos.copy(pedWorld);

      // 3) First-Person Right-Side Trident Entry, 3-Prong Strike, Quick-Release vs Two-Hand Lever Lift
      const darted = u >= DART_U;
      const dartHit = prevU < DART_U && u >= DART_U;
      const secured = u >= SECURE_U;
      prevU = u;

      const throwOrigin = V[27].copy(eyeW)
        .addScaledVector(alongHull, 0.38)
        .addScaledVector(UP, -0.15)
        .addScaledVector(dirOut, -0.10);
      const aimDir = V[13].subVectors(shoulderW, throwOrigin).normalize();
      const poleBack = V[14].copy(aimDir).negate();
      let poleSide = V[15].crossVectors(UP, poleBack);
      if (poleSide.lengthSq() < 1e-6) poleSide.set(1, 0, 0); else poleSide.normalize();
      const poleUp = V[16].crossVectors(poleBack, poleSide).normalize();
      M0.makeBasis(poleSide, poleUp, poleBack);
      Q2.setFromRotationMatrix(M0);

      let phase = 'aim';
      const tetherEndW = V[30].copy(anchorDartW);

      if (u < 0.24) {
        // Stage 1 (0.00..0.24): Right-side FP entry into poised aim + high-tension cock-back
        phase = 'aim';
        const kIn = quintic(0, 0.14, u);
        const kCock = quintic(0.14, 0.24, u);
        const tremor = Math.sin(u * 42) * 0.0025 * kCock * (1 - kCock);
        const distFromShoulder = lerp(0.76, 0.50, kIn) + kCock * 0.26;
        const entryRightOff = (1 - kIn) * 0.16;
        const entryDownOff = (1 - kIn) * -0.18;

        poleGroup.visible = true;
        poleGroup.quaternion.copy(Q2);
        poleGroup.position.copy(shoulderW)
          .addScaledVector(poleBack, distFromShoulder)
          .addScaledVector(alongHull, entryRightOff)
          .addScaledVector(UP, entryDownOff + tremor);
        poleGroup.updateMatrixWorld(true);

        dartGroup.quaternion.copy(Q2);
        dartGroup.position.copy(poleGroup.position).addScaledVector(poleBack, 0.012);
        dartGroup.updateMatrixWorld(true);
        outState.handWorldPos.copy(poleGroup.position).addScaledVector(poleBack, shankLen + 0.72);
        if (!isGiant) {
          tetherEndW.copy(poleGroup.position).addScaledVector(poleBack, shankLen + poleLen * 0.88).addScaledVector(UP, -0.03);
        }
      } else if (!darted) {
        // Stage 2A (0.24..0.32): Decisive downward thrust into dorsal shoulder
        phase = 'dart';
        const kt = clamp((u - 0.24) / (DART_U - 0.24), 0, 1);
        const kThrust = kt * kt * (2.2 - 1.2 * kt);
        const distFromShoulder = lerp(0.76, embedStandOff - 0.012, kThrust);
        poleGroup.visible = true;
        poleGroup.quaternion.copy(Q2);
        poleGroup.position.copy(shoulderW).addScaledVector(poleBack, distFromShoulder);
        poleGroup.updateMatrixWorld(true);

        dartGroup.quaternion.copy(Q2);
        dartGroup.position.copy(poleGroup.position).addScaledVector(poleBack, 0.012);
        dartGroup.updateMatrixWorld(true);
        outState.handWorldPos.copy(poleGroup.position).addScaledVector(poleBack, shankLen + 0.72);
        if (!isGiant) {
          tetherEndW.copy(poleGroup.position).addScaledVector(poleBack, shankLen + poleLen * 0.88).addScaledVector(UP, -0.03);
        }
      } else if (isGiant) {
        // Stage 2B & 3A (u >= 0.32, Giant):
        // 3-prong Ti-gold trident head remains embedded strictly 0.36 * bodyHalfThickness in upper dorsal shoulder!
        phase = u < 0.54 ? 'dart' : 'tether_secure';

        const kToggle = quintic(DART_U, 0.50, u);
        const toCleatDir = V[17].subVectors(anchorDartW, shoulderW).normalize();
        const dartBack = V[18].copy(toCleatDir).multiplyScalar(0.56)
          .addScaledVector(fishUp, 0.52)
          .addScaledVector(fishSide, 0.40)
          .normalize();
        let dartSide = V[19].crossVectors(UP, dartBack);
        if (dartSide.lengthSq() < 1e-6) dartSide.set(1, 0, 0); else dartSide.normalize();
        const dartUp = V[20].crossVectors(dartBack, dartSide).normalize();
        M0.makeBasis(dartSide, dartUp, dartBack);
        Q3.setFromRotationMatrix(M0);

        dartGroup.quaternion.copy(Q2).slerp(Q3, kToggle);
        const curBack = V[28].set(0, 0, 1).applyQuaternion(dartGroup.quaternion);
        dartGroup.position.copy(shoulderW).addScaledVector(curBack, embedStandOff);
        dartGroup.updateMatrixWorld(true);

        // Unified C^2 carbon shaft retraction & stow (u = 0.32..0.76, zero kink at 0.54!)
        const kr = quintic(DART_U, 0.76, u);
        const kStowRot = quintic(0.48, 0.76, u);
        if (kr < 0.998) {
          poleGroup.visible = true;
          const startShaft = V[21].copy(shoulderW).addScaledVector(poleBack, embedStandOff - 0.012);
          const stowShaft = V[22].copy(eyeW)
            .addScaledVector(alongHull, 0.74)
            .addScaledVector(dirOut, -0.46)
            .addScaledVector(UP, -0.44);
          const midShaft = V[23].copy(shoulderW)
            .addScaledVector(poleBack, 1.15)
            .addScaledVector(alongHull, 0.22)
            .addScaledVector(UP, -0.14);
          const omt = 1 - kr;
          poleGroup.position.copy(startShaft).multiplyScalar(omt * omt)
            .addScaledVector(midShaft, 2 * omt * kr)
            .addScaledVector(stowShaft, kr * kr);
          M0.makeBasis(dirOut, UP, alongHull);
          Q1.setFromRotationMatrix(M0);
          poleGroup.quaternion.copy(Q2).slerp(Q1, kStowRot);
          poleGroup.updateMatrixWorld(true);
        } else {
          poleGroup.visible = false;
        }
        outState.handWorldPos.lerpVectors(
          V[21].copy(poleGroup.position).addScaledVector(poleBack, shankLen + 0.72),
          anchorDartW,
          quintic(DART_U, 0.58, u)
        );
      } else {
        // Stage 2B & 3B (u >= 0.32, Trophy < 1.15m):
        // Quick-release stays locked! Smooth two-hand levered 3K carbon trident draw-and-lift!
        phase = u < 0.54 ? 'dart' : 'trident_lift';
        const kLever = quintic(DART_U, 0.90, u);
        const leverGripOrigin = V[17].copy(eyeW)
          .addScaledVector(alongHull, 0.36)
          .addScaledVector(UP, -0.44)
          .addScaledVector(dirOut, 0.16);
        const leverBack = V[18].subVectors(leverGripOrigin, shoulderW)
          .addScaledVector(fishUp, 0.28)
          .addScaledVector(fishSide, 0.22)
          .normalize();
        let lSide = V[19].crossVectors(UP, leverBack);
        if (lSide.lengthSq() < 1e-6) lSide.set(1, 0, 0); else lSide.normalize();
        const lUp = V[20].crossVectors(leverBack, lSide).normalize();
        M0.makeBasis(lSide, lUp, leverBack);
        Q3.setFromRotationMatrix(M0);

        dartGroup.quaternion.copy(Q2).slerp(Q3, kLever);
        const curBack = V[28].set(0, 0, 1).applyQuaternion(dartGroup.quaternion);
        dartGroup.position.copy(shoulderW).addScaledVector(curBack, embedStandOff);
        dartGroup.updateMatrixWorld(true);

        poleGroup.visible = true;
        poleGroup.quaternion.copy(dartGroup.quaternion);
        poleGroup.position.copy(dartGroup.position).addScaledVector(curBack, -0.012);
        poleGroup.updateMatrixWorld(true);

        outState.handWorldPos.copy(poleGroup.position).addScaledVector(curBack, shankLen + 0.68);
        tetherEndW.copy(poleGroup.position).addScaledVector(curBack, shankLen + poleLen * 0.88).addScaledVector(UP, -0.03);
      }

      dartGroup.localToWorld(outState.dartTipWorldPos.set(0, 0, -0.102));

      // 4) Gold-Cyan Braided Spectra Recovery Tether: slack catenary -> razor-taut (sag -> 0)!
      const dartEyeW = dartGroup.localToWorld(V[17].copy(dartEyeLocal));
      const lineMid = V[19].addVectors(dartEyeW, tetherEndW).multiplyScalar(0.5);
      if (!darted) {
        const preTight = quintic(0.24, DART_U, u);
        lineMid.y -= lerp(0.20, 0.14, preTight);
        lineMid.addScaledVector(alongHull, lerp(0.08, 0.04, preTight));
      } else {
        const tautK = quintic(DART_U, isGiant ? 0.78 : 0.64, u);
        const vibEnv = quintic(DART_U, DART_U + 0.03, u) * (1 - quintic(DART_U + 0.03, 0.56, u));
        const vibY = vibEnv * Math.sin((u - DART_U) * 165) * 0.018;
        const vibX = vibEnv * Math.cos((u - DART_U) * 130) * 0.010;
        const sag = lerp(0.14, 0.0, tautK);
        lineMid.y -= sag - vibY;
        lineMid.addScaledVector(alongHull, lerp(0.04, 0.0, tautK) + vibX);
      }
      dartLine.setQuadratic(dartEyeW, lineMid, tetherEndW, 1);

      // Boat gunwale horn cleat figure-eight wraps engage once Spectra tether draws giant alongside
      cleatWrapsMesh.visible = showCleat && u >= (SECURE_U - 0.02);

      root.updateMatrixWorld(true);

      outState.phase = phase;
      outState.u = u;
      outState.onBoat = onBoat;
      outState.isGiant = isGiant;
      outState.dartHit = dartHit;
      outState.darted = darted;
      outState.nooseCinch = false;
      outState.secured = secured;

      if (fg && opts.syncFish) {
        fg.position.copy(outState.fishPos);
        fg.quaternion.copy(outState.fishQuat);
        fg.updateMatrixWorld(true);
      }

      return outState;
    }
  };

  return harpoon;
}
