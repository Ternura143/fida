/* Rods built the way they are made.

   A rod is a tapered carbon blank along a curve that keeps its length when it bends, plus the
   hardware round it: grips turned from cork or EVA, a reel seat with hoods and lock nuts,
   guides (a frame, a ceramic insert ring, stand-off legs, feet and epoxied thread wraps), a
   tip-top, a hook keeper and a small printed band. Spinning and fly rods carry their guides
   under the blank; baitcasting and conventional rods carry them on top, in line with the reel.
   The line is drawn from the reel through every guide to the tip.

   Bending: a damped spring toward the static bend. The static bend is the line pull across
   the blank divided by the rod's power (the pull in kg that puts it in a full working curve).

   Layout along the axis (s = 0 at `base`, positive toward the tip):
     reel rods  rear grip [-handle, 0], reel seat [0, seatLen], foregrip after it
     fly        fighting butt [-0.045, 0], reel seat [0, 0.085] (reel at the butt), cork above
     pole       grip section [-handle, 0], then the telescopic blank */

import * as THREE from 'three';
import { clamp, lerp, V } from './core_slimshi.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyCustomMap, applyOptionalCustomStem, customNormalTex } from './customtex_slimshi.js';

const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tC = new THREE.Vector3(), tD = new THREE.Vector3(), tE = new THREE.Vector3();
const tQ = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
const THEME_COLOR_A = new THREE.Color();
const THEME_COLOR_B = new THREE.Color();
const THEME_COLOR_C = new THREE.Color();
const THEME_COLOR_D = new THREE.Color();

export const ROD_VISUAL_THEMES = Object.freeze({
  UL: Object.freeze({ id: 'UL', blankBase: 0x48c7a6, blankGradient: [0xcff8ea, 0x2e7569], blankAccent: 0x9ef3de, wrapColor: 0x4e8f74, trimColor: 0xe7edf5, hoodColor: 0xd9e5ef, frameColor: 0xb7c7d7, rearGripMat: 'cork', seatGripMat: 'cork', foreGripMat: 'cork', corkTint: 0xf5e0bb, seatBodyColor: 0xced7df, seatCarbonColor: 0xecf1f5, blankButtMul: 0.92, blankTipMul: 0.78, guideScale: 0.92, finishStem: 'rod_finish_emerald_bamboo_chameleon', finishRepeat: [1.35, 14], decalBg: '#1b3e3a', badgeCurve: 'parabolic', badgeColor: '#8de8c2', badgeGlow: '#e8fff6' }),
  L: Object.freeze({ id: 'L', blankBase: 0xb57a42, blankGradient: [0xf0cd96, 0x7d4924], blankAccent: 0xe8b765, wrapColor: 0x7e4f2b, trimColor: 0xb48353, hoodColor: 0xd6c0a3, frameColor: 0x8f8e90, rearGripMat: 'cork', seatGripMat: 'cork', foreGripMat: 'cork', corkTint: 0xf1d3a6, seatBodyColor: 0x302722, seatCarbonColor: 0xcbb49a, blankButtMul: 0.95, blankTipMul: 0.84, guideScale: 0.95, decalBg: '#4d3021', badgeCurve: 'round', badgeColor: '#efc77d', badgeGlow: '#fff2d6' }),
  ML: Object.freeze({ id: 'ML', blankBase: 0x17538f, blankGradient: [0x6cc9ff, 0x0d315e], blankAccent: 0x2d9fe8, wrapColor: 0x123f77, trimColor: 0xe0b758, hoodColor: 0xc7d4e5, frameColor: 0x9ab5d4, rearGripMat: 'cork', seatGripMat: 'cork', foreGripMat: 'cork', corkTint: 0xe9d4b0, seatBodyColor: 0x203144, seatCarbonColor: 0x8bb8d7, blankButtMul: 0.98, blankTipMul: 0.9, guideScale: 0.98, finishStem: 'rod_finish_sapphire_cobalt_weave', finishRepeat: [1.55, 16], decalBg: '#142f57', badgeCurve: 'supple', badgeColor: '#76c7ff', badgeGlow: '#edf7ff' }),
  M: Object.freeze({ id: 'M', blankBase: 0x242424, blankGradient: [0x4a4a4a, 0x090909], blankAccent: 0xcda34d, wrapColor: 0x1a1a1a, trimColor: 0xd7b15b, hoodColor: 0xcfb168, frameColor: 0xb1a488, rearGripMat: 'eva', seatGripMat: 'cork', foreGripMat: 'cork', corkTint: 0xf0dab3, evaColor: 0x1f2022, evaTextureTint: 0x66707a, seatBodyColor: 0x181818, seatCarbonColor: 0xa2a08e, blankButtMul: 1.02, blankTipMul: 0.96, guideScale: 1.0, decalBg: '#19160f', badgeCurve: 'progressive', badgeColor: '#f0d07a', badgeGlow: '#fff5dd' }),
  MH: Object.freeze({ id: 'MH', blankBase: 0x68141d, blankGradient: [0xdb5766, 0x29070b], blankAccent: 0xc58a44, wrapColor: 0x60111a, trimColor: 0xcf4f42, hoodColor: 0xced0d5, frameColor: 0x7a8089, rearGripMat: 'eva', seatGripMat: 'eva', foreGripMat: 'eva', evaColor: 0x1a1c20, evaTextureTint: 0x646a71, seatBodyColor: 0x1d1d1f, seatCarbonColor: 0x8f969f, blankButtMul: 1.08, blankTipMul: 1.02, guideScale: 1.06, finishStem: 'rod_finish_crimson_gold_urushi', finishRepeat: [1.45, 15], decalBg: '#2a0a11', badgeCurve: 'fast', badgeColor: '#ff8b76', badgeGlow: '#ffe6df' }),
  H: Object.freeze({ id: 'H', blankBase: 0x101214, blankGradient: [0x52565c, 0x050607], blankAccent: 0xb89139, wrapColor: 0x141415, trimColor: 0xb89139, hoodColor: 0xcdba7c, frameColor: 0x9ba2ab, rearGripMat: 'eva', seatGripMat: 'eva', foreGripMat: 'eva', evaColor: 0x121418, evaTextureTint: 0x545e68, seatBodyColor: 0x101113, seatCarbonColor: 0x7f858d, blankButtMul: 1.2, blankTipMul: 1.08, guideScale: 1.14, forceDoubleFoot: true, decalBg: '#12110d', badgeCurve: 'extra-fast', badgeColor: '#e1be67', badgeGlow: '#fff3d4' }),
  TAI_SHORT: Object.freeze({ id: 'TAI_SHORT', blankBase: 0x9d6130, blankGradient: [0xf4d1a2, 0x5e2e18], blankAccent: 0xd6a36a, wrapColor: 0x61311a, trimColor: 0xc29d69, hoodColor: 0xdcc4a4, frameColor: 0xa99782, blankButtMul: 0.98, blankTipMul: 0.92, guideScale: 0.98, decalBg: '#5e3421', badgeCurve: 'tanago', badgeColor: '#f1d0a2', badgeGlow: '#fff2df' }),
  TAI_MID: Object.freeze({ id: 'TAI_MID', blankBase: 0x34564f, blankGradient: [0x9fd2bf, 0x1a2f2c], blankAccent: 0xcab25f, wrapColor: 0x213f3a, trimColor: 0xbfa25b, hoodColor: 0xd5d9c8, frameColor: 0x97aaa2, blankButtMul: 1.03, blankTipMul: 0.96, guideScale: 1.0, finishStem: 'rod_finish_emerald_bamboo_chameleon', finishRepeat: [1.15, 11], decalBg: '#213b36', badgeCurve: 'progressive', badgeColor: '#9fd4c2', badgeGlow: '#ecfff6' }),
  TAI_LONG: Object.freeze({ id: 'TAI_LONG', blankBase: 0x181818, blankGradient: [0x5f1f17, 0x050505], blankAccent: 0xe0b160, wrapColor: 0x2b0909, trimColor: 0xd9b063, hoodColor: 0xcaa25b, frameColor: 0x8f8f94, blankButtMul: 1.1, blankTipMul: 1.0, guideScale: 1.04, finishStem: 'rod_finish_crimson_gold_urushi', finishRepeat: [1.2, 12], forceDoubleFoot: true, decalBg: '#22110e', badgeCurve: 'cannon', badgeColor: '#f0bb68', badgeGlow: '#fff1db' })
});

function poleThemeIdForLength(length = 4.5) {
  if (length <= 4.5) return 'TAI_SHORT';
  if (length <= 6.3) return 'TAI_MID';
  return 'TAI_LONG';
}

function actionIdFromStiffness(stiffness = 1) {
  if (stiffness <= 0.72) return 'UL';
  if (stiffness <= 0.9) return 'L';
  if (stiffness <= 1.08) return 'ML';
  if (stiffness <= 1.3) return 'M';
  if (stiffness <= 1.58) return 'MH';
  return 'H';
}

export function resolveRodVisualProfile(spec = {}) {
  const rawId = (spec.actionId || spec.visualThemeId || '').toUpperCase();
  if (rawId && ROD_VISUAL_THEMES[rawId]) return ROD_VISUAL_THEMES[rawId];
  if (spec.kind === 'pole') return ROD_VISUAL_THEMES[poleThemeIdForLength(spec.length || 4.5)];
  if (spec.kind === 'inline') return ROD_VISUAL_THEMES.UL;
  if (spec.kind === 'fly') return ROD_VISUAL_THEMES.L;
  if (spec.kind === 'conv') return ROD_VISUAL_THEMES.H;
  return ROD_VISUAL_THEMES[actionIdFromStiffness(spec.stiffness || 1)];
}

/* Blank action / taper exponent (`taperExp`) + Euler-Bernoulli EI(s) family:
   - Extra-Fast UL/L (`极先调` sensitive tip): most curvature in the top 28% before the mid-blank loads
   - Parabolic Fly / Tai (`胴调`): bow smoothly down into the middle 65% of the blank
   - Fast M/MH / Extra-Fast H/XH: progressive then tip-stiff stand-up */
export function resolveRodFlexKind(spec = {}, visual = null, kind = 'spin', stiffness = 1, length = 2.1) {
  if (kind === 'fly') return 'parabolic';
  if (kind === 'pole' && length <= 6.45) return 'parabolic';
  const act = String(spec.actionId || (visual && visual.id) || actionIdFromStiffness(stiffness)).toUpperCase();
  if (act === 'UL' || act === 'L' || act === 'TAI_LONG' || act === 'H' || act === 'XH' || kind === 'conv') return 'extraFast';
  if (act === 'TAI_SHORT' || act === 'TAI_MID') return 'parabolic';
  return 'progressive';
}

export function resolveRodTaperExp(spec = {}, visual = null, kind = 'spin', stiffness = 1, length = 2.1) {
  if (Number.isFinite(spec.taperExp)) return clamp(spec.taperExp, 0.75, 3.2);
  const rawAct = String(spec.actionId || '').toUpperCase();
  if (kind === 'fly') return 0.98;
  if (kind === 'inline') return 2.05;
  if (kind === 'conv') return 2.55;
  if (kind === 'pole') {
    if (length <= 3.65) return 0.98;
    if (length <= 4.65) return 1.12;
    if (length <= 6.45) return 1.18;
    return 2.55;
  }
  const act = rawAct || (visual && visual.id) || actionIdFromStiffness(stiffness);
  if (act === 'UL' || act === 'L') return 2.55;
  if (act === 'ML') return 1.42;
  if (act === 'M' || act === 'MH') return 2.05;
  if (act === 'H' || act === 'XH') return 2.55;
  if (kind === 'fly') return 0.98;
  if (stiffness <= 0.78) return 2.55;
  if (stiffness <= 1.18) return 1.42;
  if (stiffness <= 1.85) return 2.05;
  return 2.55;
}

/* Relative flexural rigidity EI(s) along the live blank (s = 0 at grip end, 1 at tip). */
function blankEI(s, flexKind) {
  const u = clamp(s, 0, 1);
  if (flexKind === 'extraFast') {
    if (u < 0.72) return 1.0 - 0.16 * (u / 0.72);
    const t = (u - 0.72) / 0.28;
    return Math.max(0.032, 0.84 * Math.pow(1 - t, 2.55) + 0.032);
  }
  if (flexKind === 'parabolic') {
    if (u < 0.35) return 1.0 - 0.22 * (u / 0.35);
    const t = (u - 0.35) / 0.65;
    return Math.max(0.055, 0.78 * Math.pow(1 - t, 1.08) + 0.055);
  }
  if (u < 0.5) return 1.0 - 0.18 * (u / 0.5);
  const t = (u - 0.5) / 0.5;
  return Math.max(0.045, 0.82 * Math.pow(1 - t, 1.65) + 0.045);
}

function cssHex(color, fallback = '#d7b15b') {
  try { return `#${new THREE.Color(color).getHexString()}`; } catch (_) {}
  return fallback;
}

/* ---------- procedural surface maps ---------- */
const mapCache = new Map();
function canvasTex(key, w, h, draw, { srgb = true, repeat = [1, 1] } = {}) {
  const k = key + repeat.join(',');
  if (mapCache.has(k)) return mapCache.get(k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true }), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 8;
  t.userData.shared = true;
  mapCache.set(k, t);
  return t;
}
/* a height field drawn as a normal map (from a grey canvas) */
function heightToNormal(key, w, h, drawHeight, strength = 2, repeat = [1, 1]) {
  return canvasTex(key, w, h, (g) => {
    const hc = document.createElement('canvas'); hc.width = w; hc.height = h;
    const hg = hc.getContext('2d', { willReadFrequently: true }); drawHeight(hg, w, h);
    const src = hg.getImageData(0, 0, w, h).data;
    const out = g.createImageData(w, h); const d = out.data;
    const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const n = new THREE.Vector3(-dx, -dy, 1).normalize();
      const i = (y * w + x) * 4;
      d[i] = (n.x * 0.5 + 0.5) * 255; d[i + 1] = (n.y * 0.5 + 0.5) * 255; d[i + 2] = (n.z * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  }, { srgb: false, repeat });
}
// carbon twill weave, under a clear coat
const weaveNormal = () => heightToNormal('weave', 128, 128, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
    const over = ((x + y) / 8) % 2 === 0;
    const gr = over ? g.createLinearGradient(x, y, x + 8, y) : g.createLinearGradient(x, y, x, y + 8);
    gr.addColorStop(0, '#5a5a5a'); gr.addColorStop(0.5, '#b0b0b0'); gr.addColorStop(1, '#5a5a5a');
    g.fillStyle = gr; g.fillRect(x, y, 8, 8);
  }
}, 0.6, [6, 40]);
// EVA foam: fine pores
const evaNormal = () => heightToNormal('eva', 256, 256, (g, w, h) => {
  g.fillStyle = '#909090'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${0.25 + Math.random() * 0.4})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 1.4, 0, 7); g.fill(); }
}, 3, [3, 6]);
// cork: rings 13 mm long, each a slightly different tone, pitted with dark pores and filler
function corkMaps(lenM) {
  const rings = Math.max(4, Math.round(lenM / 0.0127));
  const map = canvasTex('cork' + rings, 256, 512, (g, w, h) => {
    for (let i = 0; i < rings; i++) {
      const y0 = (i / rings) * h, y1 = ((i + 1) / rings) * h;
      const t = 0.85 + Math.random() * 0.25;
      g.fillStyle = `rgb(${Math.round(196 * t)},${Math.round(160 * t)},${Math.round(112 * t)})`; g.fillRect(0, y0, w, y1 - y0);
      g.fillStyle = 'rgba(80,50,25,0.35)'; g.fillRect(0, y1 - 1, w, 1.5);
    }
    for (let i = 0; i < 1400; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 0.6 + Math.random() * 2.6;
      g.fillStyle = Math.random() < 0.15 ? 'rgba(190,150,100,0.9)' : `rgba(70,45,20,${0.35 + Math.random() * 0.4})`;
      g.beginPath(); g.ellipse(x, y, r * 1.6, r, 0, 0, 7); g.fill();
    }
  });
  const nor = heightToNormal('corkN' + rings, 256, 512, (g, w, h) => {
    g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + Math.random() * 0.5})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 0.7 + Math.random() * 1.6, 0, 0, 7); g.fill(); }
    for (let i = 0; i < rings; i++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, (i + 1) / rings * h - 1, w, 1.5); }
  }, 2.5);
  return { map, nor };
}
// knurled grip on a pole butt: a fine diamond pattern
const knurlNormal = () => heightToNormal('knurl', 128, 128, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#404040'; g.lineWidth = 1.5;
  for (let i = -h; i < w + h; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); }
}, 2.5, [8, 30]);
// thread on a reel seat
const threadNormal = () => heightToNormal('thread', 64, 64, (g, w, h) => {
  for (let y = 0; y < h; y++) { const v = 128 + 100 * Math.sin((y / h) * Math.PI * 2 * 6); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, w, 1); }
}, 3, [4, 1]);

// fine silk whipping under clear epoxy on guide feet
const wrapSilkNormal = () => heightToNormal('wrapsilk', 64, 128, (g, w, h) => {
  for (let y = 0; y < h; y++) {
    const v = 128 + 52 * Math.sin((y / h) * Math.PI * 2 * 28);
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, w, 1);
  }
}, 0.9, [1, 1]);

/* High-visibility orange-white solid sensitive tip paint (高敏橙白竿梢涂装):
   v = 0 at carbon-to-solid-tip junction (gold collar), v = 1 at the very tip. */
function tipSightMaps(kind) {
  const key = kind === 'pole' ? 'pole' : kind === 'fly' ? 'fly' : 'solid';
  const map = canvasTex('tipsight_' + key, 64, 512, (g, w, h) => {
    // Base: crisp optic pearl white
    g.fillStyle = '#f7f9fc'; g.fillRect(0, 0, w, h);
    // Note: in Canvas 2D y=0 is top (v=1 at tip in Three.js), y=h is bottom (v=0 at junction)
    const band = (v0, v1, col) => {
      const y0 = Math.round((1 - v1) * h), y1 = Math.round((1 - v0) * h);
      g.fillStyle = col; g.fillRect(0, y0, w, Math.max(1, y1 - y0));
    };
    if (key === 'pole') {
      // Classic high-vis pole tip: gold junction ring, alternating signal-orange, optic-white & black sight marks
      band(0.00, 0.035, '#15181c');
      band(0.035, 0.075, '#dda83c');
      band(0.075, 0.095, '#15181c');
      band(0.095, 0.28, '#f8fafc');
      band(0.28, 0.30, '#16181c');
      band(0.30, 0.50, '#ff4810');
      band(0.50, 0.52, '#16181c');
      band(0.52, 0.70, '#f8fafc');
      band(0.70, 0.72, '#16181c');
      band(0.72, 1.00, '#ff3b0a');
    } else if (key === 'fly') {
      // Subtle high-vis sight wrap near tip-top for stream indicator reading
      band(0.00, 0.08, '#dda83c');
      band(0.08, 0.48, '#f6f5ee');
      band(0.48, 0.54, '#1c201c');
      band(0.54, 1.00, '#ff5218');
    } else {
      // Taftec / Megatop solid sensitive tip: gold transition collar -> optic white -> orange/white strike gauges -> signal orange apex
      band(0.00, 0.025, '#121519');
      band(0.025, 0.065, '#dfa93a');
      band(0.065, 0.085, '#121519');
      band(0.085, 0.40, '#f8fafc');
      band(0.23, 0.265, '#ff4810');
      band(0.40, 0.42, '#14161a');
      band(0.42, 0.58, '#ff4810');
      band(0.58, 0.60, '#14161a');
      band(0.60, 0.73, '#f8fafc');
      band(0.73, 0.75, '#14161a');
      band(0.75, 1.00, '#ff3e0d');
    }
  });
  return map;
}

/* ---------- materials ---------- */
export const ROD_MAT = {
  blank: (color = 0x15191c) => {
    const tint = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.44);
    const m = new THREE.MeshPhysicalMaterial({
      color, roughness: 0.30, metalness: 0.12,
      clearcoat: 0.94, clearcoatRoughness: 0.09, specularIntensity: 0.92,
      normalMap: customNormalTex('rod_blank_1k_spiral_x_carbon_normal_map', { repeat: [2, 22] })
    });
    m.normalScale.set(0.44, 0.44);
    applyCustomMap(m, 'map', 'rod_blank_xwrap_toray_carbon_slimshi.jpg', {
      repeat: [2, 22], srgb: true,
      onApply: (mat) => { mat.color.copy(tint); }
    });
    return m;
  },
  tipSight: (kind, y0, spanY) => {
    const base = tipSightMaps(kind);
    const t = base.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(1, 1 / Math.max(0.02, spanY));
    t.offset.set(0, -y0 / Math.max(0.02, spanY));
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return new THREE.MeshPhysicalMaterial({
      map: t,
      emissive: 0xffffff,
      emissiveMap: t,
      emissiveIntensity: 0.16,
      roughness: 0.20,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    });
  },
  eva: (len = 0.18, opts = {}) => {
    const m = new THREE.MeshStandardMaterial({ color: opts.color || 0x22262b, roughness: 0.91, normalMap: evaNormal() });
    m.normalScale.set(0.7, 0.7);
    applyOptionalCustomStem(m, 'rod_eva_camo_highdensity', {
      repeat: [1.15, Math.max(1, Math.round(Math.max(0.08, len) / 0.075))],
      srgb: true,
      onApply: (mat) => { mat.color.setHex(opts.textureTint || opts.color || 0x889098); }
    });
    return m;
  },
  cork: (len, opts = {}) => {
    const c = corkMaps(len);
    const m = new THREE.MeshStandardMaterial({
      color: opts.color || 0xffffff,
      map: c.map,
      normalMap: customNormalTex('rod_cork_pits_normal_map', { repeat: [1, Math.max(1, Math.round((len || 0.2) / 0.14))] }),
      roughness: 0.82
    });
    m.normalScale.set(0.58, 0.58);
    const ry = Math.max(1, Math.round((len || 0.2) / 0.14));
    applyCustomMap(m, 'map', 'rod_cork_grip_aaaa_pitted_slimshi.jpg', { repeat: [1, ry], srgb: true });
    return m;
  },
  knurl: () => {
    const m = new THREE.MeshPhysicalMaterial({
      color: 0x1a1d20,
      roughness: 0.6,
      clearcoat: 0.3,
      normalMap: customNormalTex('reel_diamond_knurl_normal_map', { repeat: [6, 24] })
    });
    m.normalScale.set(0.78, 0.78);
    return m;
  },
  graphite: (color = 0x171a1d) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.58, metalness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.10 }),
  seat: (color = 0x1e2124) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0.28, clearcoat: 0.55, normalMap: threadNormal() }),
  seatCarbon: (color = 0x242930) => {
    const m = new THREE.MeshPhysicalMaterial({
      color, roughness: 0.26, metalness: 0.28,
      clearcoat: 0.92, clearcoatRoughness: 0.08, normalMap: weaveNormal()
    });
    m.normalScale.set(0.24, 0.24);
    applyCustomMap(m, 'map', 'rod_reelseat_fuji_woven_hood_slimshi.jpg', {
      repeat: [2, 1], clampT: true, srgb: true,
      onApply: (mat) => { mat.color.setHex(color); }
    });
    return m;
  },
  champagne: (color = 0xd8ac57) => {
    const m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.95, roughness: 0.16, clearcoat: 0.78, clearcoatRoughness: 0.06 });
    applyCustomMap(m, 'map', 'rod_butt_anodized_winding_check_slimshi.jpg', {
      repeat: [2, 1], clampT: true, srgb: true,
      onApply: (mat) => { mat.color.setHex(color); }
    });
    applyCustomMap(m, 'bumpMap', 'rod_butt_anodized_winding_check_slimshi.jpg', {
      repeat: [2, 1], clampT: true, srgb: false,
      onApply: (mat) => { mat.bumpScale = 0.00035; }
    });
    return m;
  },
  hood: (color = 0x9aa0a6) => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, metalness: 0.98, clearcoat: 0.55, clearcoatRoughness: 0.08 });
    applyOptionalCustomStem(m, 'map', 'reel_cnc_brushed_metal_aniso', {
      repeat: [2, 1], srgb: true,
      onApply: (mat) => { mat.color.setHex(color); }
    });
    applyOptionalCustomStem(m, 'bumpMap', 'reel_cnc_brushed_metal_aniso', {
      repeat: [2, 1], srgb: false,
      onApply: (mat) => { mat.bumpScale = 0.00032; }
    });
    return m;
  },
  frame: (color = 0x5c636c) => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.17, metalness: 0.97, clearcoat: 0.48, clearcoatRoughness: 0.09 });
    applyOptionalCustomStem(m, 'map', 'reel_cnc_brushed_metal_aniso', {
      repeat: [2, 2], srgb: true,
      onApply: (mat) => { mat.color.setHex(color); }
    });
    applyOptionalCustomStem(m, 'bumpMap', 'reel_cnc_brushed_metal_aniso', {
      repeat: [2, 2], srgb: false,
      onApply: (mat) => { mat.bumpScale = 0.00028; }
    });
    return m;
  },
  // Deep gunmetal-obsidian mirror-polished Fuji SiC ceramic insert ring with subtle rainbow heat sheen
  insert: () => {
    const m = new THREE.MeshPhysicalMaterial({
      color: 0x161d26, roughness: 0.032, metalness: 0.78,
      clearcoat: 1.0, clearcoatRoughness: 0.012,
      iridescence: 0.48, iridescenceIOR: 1.82, iridescenceThicknessRange: [180, 520],
      reflectivity: 1.0, specularIntensity: 1.0,
      normalMap: customNormalTex('rod_guide_whipping_epoxy_normal_map', { repeat: [2, 0.16], offset: [0, 0.69], clampT: true })
    });
    m.normalScale.set(0.26, 0.26);
    applyOptionalCustomStem(m, 'map', 'rod_guide_whipping_epoxy_sic_atlas', {
      repeat: [2, 0.16], offset: [0, 0.69], clampT: true, srgb: true,
      onApply: (mat) => { mat.color.setHex(0xb8c4d2); }
    });
    return m;
  },
  // High-build UV-cured glossy epoxy silk thread wrap with double 24K gold/platinum border inlays
  wrap: (color) => {
    const tint = new THREE.Color(color || 0x7a1c28).lerp(new THREE.Color(0xffffff), 0.84);
    const m = new THREE.MeshPhysicalMaterial({
      color: color || 0x4e1018, roughness: 0.11, metalness: 0.10,
      clearcoat: 1.0, clearcoatRoughness: 0.022, specularIntensity: 1.0,
      normalMap: customNormalTex('rod_guide_whipping_epoxy_normal_map', { repeat: [1, 0.66], offset: [0, 0.01], clampT: true })
    });
    m.normalScale.set(0.42, 0.42);
    applyOptionalCustomStem(m, 'map', 'rod_guide_whipping_epoxy_sic_atlas', {
      repeat: [1, 0.66], offset: [0, 0.01], srgb: true, clampT: true,
      onApply: (mat) => { mat.color.copy(tint); }
    });
    return m;
  },
  // Telescopic Herabuna / Tai-pole mouth reinforcement (1K carbon + crimson-gold Tamakuchi urushi + CNC anti-lock ring)
  poleJoint: (accent = 0xd9b063) => {
    const tint = new THREE.Color(accent).lerp(new THREE.Color(0xffffff), 0.86);
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xd8c8b8, roughness: 0.16, metalness: 0.44,
      clearcoat: 1.0, clearcoatRoughness: 0.03, specularIntensity: 1.0
    });
    applyOptionalCustomStem(m, 'map', 'rod_pole_joint_antilock_tamakuchi_uv', {
      repeat: [1, 1], clampT: true, srgb: true,
      onApply: (mat) => { mat.color.copy(tint); }
    });
    applyOptionalCustomStem(m, 'bumpMap', 'rod_pole_joint_antilock_tamakuchi_uv', {
      repeat: [1, 1], clampT: true, srgb: false,
      onApply: (mat) => { mat.bumpScale = 0.00048; }
    });
    return m;
  },
  // Metallic 24K gold trim band (金色细装饰箍圈)
  goldTrim: (color = 0xdfa93a) => new THREE.MeshPhysicalMaterial({ color, metalness: 1.0, roughness: 0.15, clearcoat: 0.72, clearcoatRoughness: 0.08 }),
  rubber: (color = 0x141414) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
  wood: (color = 0x6a3a1e) => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.04 });
    applyCustomMap(m, 'map', 'rod_fly_burled_walnut_reelseat_uv_slimshi.jpg', {
      repeat: [1.2, 1],
      clampT: true,
      srgb: true,
      onApply: (mat) => { mat.color.setHex(0xf4e4d4); }
    });
    applyCustomMap(m, 'bumpMap', 'rod_fly_burled_walnut_reelseat_uv_slimshi.jpg', {
      repeat: [1.2, 1],
      clampT: true,
      srgb: false,
      onApply: (mat) => { mat.bumpScale = 0.00095; }
    });
    return m;
  }
};

/* Shared geometry cache for repeated unit collars, torus rings & pole nodes (NewProg = 0, zero redundant allocations) */
const sharedGeoCache = new Map();
function cachedGeo(key, build) {
  if (sharedGeoCache.has(key)) return sharedGeoCache.get(key);
  const g = build();
  g.userData.shared = true;
  sharedGeoCache.set(key, g);
  return g;
}

/* a turned part along +y: profile [[r, y], ...] */
function turned(profile, mat, seg = 28) {
  const pts = profile.map(([r, y]) => [r, y]);
  if (pts.length > 1 && pts[0][1] > pts[pts.length - 1][1]) pts.reverse();
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);
  m.castShadow = true;
  return m;
}

/* bake a group of small static parts into one mesh per material */
function mergeByMaterial(g) {
  g.updateMatrixWorld(true);
  const by = new Map();
  g.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.clone() : o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    const list = by.get(o.material) || []; list.push(geo.index ? geo : geo); by.set(o.material, list);
  });
  const out = new THREE.Group();
  for (const [mat, list] of by) {
    const ok = list.every((x) => !!x.index) || list.every((x) => !x.index);
    const merged = ok ? mergeGeometries(list.map((x) => x.index ? x : x)) : mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)));
    const m = new THREE.Mesh(merged, mat); m.castShadow = true; out.add(m);
  }
  return out;
}

/* a flat bar from y=0 to y=len, tapering from w0 x t0 to w1 x t1 (width across the rod, thickness along it) */
function taperBar(len, w0, w1, t0, t1) {
  const g = new THREE.BoxGeometry(w1, len, t1, 1, 1, 1);
  g.translate(0, len / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = clamp(p.getY(i) / len, 0, 1);
    p.setX(i, p.getX(i) * (1 + (w0 / w1 - 1) * (1 - k)));
    p.setZ(i, p.getZ(i) * (1 + (t0 / t1 - 1) * (1 - k)));
  }
  p.needsUpdate = true; g.computeVertexNormals();
  return g;
}
/* a tapered bar laid between two points */
function strut(a, b, w0, w1, t0, t1, mat) {
  const len = Math.max(1e-4, a.distanceTo(b));
  const m = new THREE.Mesh(taperBar(len, w0, w1, t0, t1), mat);
  m.position.copy(a);
  m.quaternion.setFromUnitVectors(Y, tA.subVectors(b, a).normalize());
  return m;
}

/* one guide: a single ring in a frame, tapering legs, a flat foot seated on the blank, a
   domed glossy UV-epoxy thread wrap over each foot and fine 24K gold trim bands. Built in the
   rod's frame at +y = stand-off from the blank, +z = along the blank toward the tip. */
function guide({ ring, height, blankR, rAt, wrapMat, goldTrimMat, frameMat, insertMat, single = false, snake = false, leanFwd = 0 }) {
  const g = new THREE.Group();
  const R = ring;                                     // outer radius of the frame
  const ft = Math.max(0.00028, R * 0.078);            // frame wire
  const it = Math.max(0.00030, R * 0.105);            // deep obsidian Fuji SiC ceramic insert ring
  const footLen = Math.max(0.0095, Math.min(0.023, height * 0.65));
  const fz = footLen * (single ? 0.58 : 0.60);
  const feet = single ? [fz] : [fz, -fz];
  const zRing = leanFwd * height;
  if (snake) {
    // Classic English double-foot chrome wire snake guide: crisp 2-turn teardrop helix leading smoothly to whipped feet
    const N = 40, pts = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, a = -Math.PI / 2 + u * Math.PI * 4;
      const arch = 0.88 + 0.14 * Math.sin(u * Math.PI);
      pts.push(new THREE.Vector3(Math.cos(a) * R * 0.96, height * arch + Math.sin(a) * R, -fz * 0.48 + u * fz * 0.96));
    }
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 52, Math.max(0.00032, R * 0.135), 7, false), frameMat));
    const w = Math.max(0.00042, R * 0.165);
    g.add(strut(pts[0], new THREE.Vector3(0, rAt(-fz * 0.48) + 0.00022, -fz * 0.48), w, w * 1.65, w * 0.72, w * 1.12, frameMat));
    g.add(strut(pts[N], new THREE.Vector3(0, rAt(fz * 0.48) + 0.00022, fz * 0.48), w, w * 1.65, w * 0.72, w * 1.12, frameMat));
  } else {
    // Frame ring + bevelled inner seat flange + recessed deep obsidian mirror-gloss Fuji SiC ceramic insert
    const qR = Math.round(R * 20000);
    const frGeo = cachedGeo(`gfr_${qR}`, () => new THREE.TorusGeometry(R - ft, ft, 10, 30));
    const bzGeo = cachedGeo(`gbz_${qR}`, () => new THREE.TorusGeometry(R - 1.55 * ft, ft * 0.52, 8, 28));
    const inGeo = cachedGeo(`gin_${qR}`, () => new THREE.TorusGeometry(R - 1.92 * ft - it, it * 1.08, 12, 32));
    const fr = new THREE.Mesh(frGeo, frameMat);
    const frBezel = new THREE.Mesh(bzGeo, frameMat);
    const ins = new THREE.Mesh(inGeo, insertMat);
    fr.position.set(0, height, zRing);
    frBezel.position.set(0, height, zRing);
    ins.position.set(0, height, zRing);
    fr.rotation.x = frBezel.rotation.x = ins.rotation.x = -leanFwd * 0.65;
    g.add(fr, frBezel, ins);
    // legs from the lower rim of the frame down onto the feet
    const wTop = Math.max(0.00058, R * 0.27), wBot = Math.max(0.00088, R * 0.52);
    const tTop = Math.max(0.00042, R * 0.15), tBot = Math.max(0.00054, R * 0.22);
    for (const z of feet) {
      const a = new THREE.Vector3(Math.sign(z) * R * 0.08, height - R * 0.86, zRing + z * 0.12);
      const b = new THREE.Vector3(0, rAt(z) + 0.00055, z);
      g.add(strut(a, b, wTop, wBot, tTop, tBot, frameMat));
    }
    // Anti-tangle side brace on tall KL-H stripper / reduction guides
    if (!single && height > 0.018) {
      for (const sd of [-1, 1]) {
        const aSide = new THREE.Vector3(sd * (R - ft * 0.6), height - R * 0.28, zRing);
        const bSide = new THREE.Vector3(sd * R * 0.16, rAt(-fz * 0.55) + 0.0007, -fz * 0.55);
        g.add(strut(aSide, bSide, wTop * 0.68, wBot * 0.65, tTop * 0.75, tBot * 0.75, frameMat));
      }
    }
  }
  // the feet: a flat pad on the blank, domed epoxy silk wrap over it, and fine 24K gold trim bands
  for (const z of feet) {
    const fl = single ? footLen * 1.08 : footLen * 0.72;
    const w = Math.max(0.0016, R * 0.74);
    const r0 = rAt(z - fl / 2), r1 = rAt(z + fl / 2);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.00046, fl * 0.82), frameMat);
    pad.position.set(0, (r0 + r1) / 2 + 0.00022, z);
    pad.rotation.x = -Math.atan2(r1 - r0, fl);
    g.add(pad);
    // Domed UV-epoxy thread wrap: longer feathered meniscus hugging the foot pad, plump crown over the wrap window
    const coatH = Math.max(0.00056, Math.min(0.00092, R * 0.078 + 0.00040));
    const prof = [];
    const NS = 16;
    for (let k = 0; k <= NS; k++) {
      const u = k / NS;
      const zz = -fl * 0.62 + u * fl * 1.24;
      const rb = rAt(z + zz);
      const ramp = u < 0.18
        ? Math.pow(u / 0.18, 1.85) * 0.48
        : u > 0.82
          ? Math.pow((1 - u) / 0.18, 1.85) * 0.48
          : 0.48 + 0.52 * Math.pow(Math.sin(Math.PI * (u - 0.18) / 0.64), 0.42);
      const crown = ramp * coatH;
      prof.push(new THREE.Vector2(rb + 0.00008 + crown, zz));
    }
    const wrapGeo = new THREE.LatheGeometry(prof, 26);
    wrapGeo.rotateX(Math.PI / 2);
    const wrap = new THREE.Mesh(wrapGeo, wrapMat);
    wrap.position.set(0, 0, z);
    g.add(wrap);
    // Fine metallic 24K gold trim collars (金色细装饰箍圈) inlaid at both borders of the epoxy wrap
    if (goldTrimMat) {
      const trimW = Math.max(0.0011, fl * 0.115);
      for (const side of [-1, 1]) {
        const tz = z + side * (fl * 0.39);
        const rt = rAt(tz) + coatH * 0.84;
        const trim = new THREE.Mesh(new THREE.CylinderGeometry(rt, rt, trimW, 20, 1, true), goldTrimMat);
        trim.rotation.x = Math.PI / 2;
        trim.position.set(0, 0, tz);
        g.add(trim);
      }
    }
  }
  return { group: mergeByMaterial(g), ringCenter: new THREE.Vector3(0, height, zRing), hole: Math.max(0.0008, R - 2 * ft - 2 * it) };
}

export function createRod(spec) {
  const {
    length = 5.4, butt = 0.013, tip = 0.0012, segs = 48, radial = 16, guides = 0, reel = null, handle = 0.45,
    stiffness = 1, tipColor = 0xd23c2c, joints = 5, kind = reel ? (reel.kind || 'spin') : 'pole'
  } = spec;
  const visual = spec.visualTheme || resolveRodVisualProfile({ ...spec, kind, stiffness, length });
  const buttR = butt * (visual.blankButtMul || 1);
  const tipR = tip * (visual.blankTipMul || 1);
  const trimColor = spec.trimColor || visual.trimColor || 0xdfa93a;
  const frameColor = spec.frameColor || visual.frameColor || 0x5c636c;
  const hoodColor = spec.hoodColor || visual.hoodColor || 0x9aa0a6;
  const seatBodyColor = spec.seatBodyColor || visual.seatBodyColor || 0x1e2124;
  const seatCarbonColor = spec.seatCarbonColor || visual.seatCarbonColor || 0x7a828c;
  const corkTint = spec.corkTint || visual.corkTint || 0xffffff;
  const evaColor = spec.evaColor || visual.evaColor || 0x22262b;
  const evaTextureTint = spec.evaTextureTint || visual.evaTextureTint || evaColor;
  const guidesUp = kind === 'bait' || kind === 'conv';
  // power: the pull (kg) that puts the rod in its full working curve. Real ratings: an
  // ultralight spinning rod 1–2 kg, medium 2–3, a heavy baitcaster 3–4, a jigging rod 8–12
  const power = (spec.power || { pole: 0.8, spin: 1.8, inline: 0.45, bait: 2.6, conv: 8, fly: 0.9 }[kind] || 2) * Math.sqrt(stiffness);
  const material = spec.material || (() => {
    const blank = ROD_MAT.blank(spec.blankColor != null ? spec.blankColor : (visual.blankBase || 0x15191c));
    const finishStem = visual.finishStem || (kind === 'pole' ? 'rod_pole_bamboo_lacquer_urushi' : null);
    const finishRepeat = visual.finishRepeat || (kind === 'pole' ? [1.4, 11] : [2, 22]);
    if (finishStem) {
      applyCustomMap(blank, 'map', `${finishStem}_slimshi.jpg`, {
        repeat: finishRepeat,
        srgb: true,
        onApply: (mat) => { mat.color.setHex(0xffffff); }
      });
      applyCustomMap(blank, 'bumpMap', `${finishStem}_slimshi.jpg`, {
        repeat: finishRepeat,
        srgb: false,
        onApply: (mat) => { mat.bumpScale = kind === 'pole' ? 0.00085 : 0.00075; }
      });
    }
    if (kind === 'fly') {
      applyCustomMap(blank, 'map', 'rod_fly_emerald_graphite_silk_wrap_uv_slimshi.jpg', {
        repeat: [1.3, 14],
        srgb: true,
        onApply: (mat) => { mat.color.setHex(0xffffff); }
      });
      applyCustomMap(blank, 'bumpMap', 'rod_fly_emerald_graphite_silk_wrap_uv_slimshi.jpg', {
        repeat: [1.3, 14],
        srgb: false,
        onApply: (mat) => { mat.bumpScale = 0.00072; }
      });
    }
    return blank;
  })();
  material.vertexColors = true;
  const group = new THREE.Group();

  /* ---- the blank ---- */
  const ringCount = segs + 1;
  const pos = new Float32Array(ringCount * (radial + 1) * 3), nor = new Float32Array(ringCount * (radial + 1) * 3), uv = new Float32Array(ringCount * (radial + 1) * 2);
  const idx = [];
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  // High-visibility orange-white solid sensitive tip section (高敏橙白涂装)
  const tipSightLen = kind === 'pole' ? Math.min(0.30, length * 0.09)
    : kind === 'inline' ? Math.min(0.16, length * 0.19)
    : kind === 'fly' ? 0.09
    : Math.min(0.24, length * 0.12);
  const tipRingStart = Math.max(1, Math.min(segs - 2, Math.round((1 - tipSightLen / length) * segs)));
  const sTip0 = tipRingStart / segs;
  const col = new Float32Array(ringCount * (radial + 1) * 3);
  THEME_COLOR_A.setHex(visual.blankGradient ? visual.blankGradient[0] : (spec.blankColor != null ? spec.blankColor : (visual.blankBase || 0x15191c)));
  THEME_COLOR_B.setHex(visual.blankGradient ? visual.blankGradient[1] : (spec.blankColor != null ? spec.blankColor : (visual.blankBase || 0x15191c)));
  THEME_COLOR_C.setHex(visual.blankAccent || THEME_COLOR_B.getHex());
  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    const tint = THEME_COLOR_D.copy(THEME_COLOR_A).lerp(THEME_COLOR_B, Math.pow(s, kind === 'pole' ? 0.92 : 0.74));
    if (visual.blankAccent != null) {
      const bandA = Math.exp(-Math.pow((s - 0.16) / 0.08, 2)) * (kind === 'pole' ? 0.18 : 0.25);
      const bandB = Math.exp(-Math.pow((s - 0.34) / 0.11, 2)) * (kind === 'pole' ? 0.08 : 0.14);
      tint.lerp(THEME_COLOR_C, Math.min(0.32, bandA + bandB));
    }
    for (let j = 0; j <= radial; j++) {
      const k = (i * (radial + 1) + j) * 3;
      col[k] = tint.r; col[k + 1] = tint.g; col[k + 2] = tint.b;
      uv[(i * (radial + 1) + j) * 2] = j / radial; uv[(i * (radial + 1) + j) * 2 + 1] = s * length;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const splitIdx = tipRingStart * radial * 6;
  geo.clearGroups();
  geo.addGroup(0, splitIdx, 0);
  geo.addGroup(splitIdx, idx.length - splitIdx, 1);
  const tipMat = ROD_MAT.tipSight(kind, sTip0 * length, Math.max(0.02, (1 - sTip0) * length));
  const mesh = new THREE.Mesh(geo, [material, tipMat]);
  mesh.castShadow = true; mesh.frustumCulled = false;
  group.add(mesh);
  // a telescopic pole steps down a little at each joint, where the next section comes out
  const jointAt = kind === 'pole' ? Array.from({ length: joints }, (_, i) => (i + 1) / (joints + 1)) : [];
  const radiusAt = (s) => {
    let r = lerp(buttR, tipR, Math.pow(s, 0.85));
    for (const j of jointAt) if (s > j) r *= 0.985;
    return r;
  };

  const frameMat = ROD_MAT.frame(frameColor), insertMat = ROD_MAT.insert();
  const wrapMat = ROD_MAT.wrap(spec.wrapColor || visual.wrapColor || (kind === 'fly' ? 0x263822 : kind === 'conv' ? 0x2b1014 : 0x161c28));
  if (kind === 'fly') {
    applyCustomMap(wrapMat, 'map', 'rod_fly_emerald_graphite_silk_wrap_uv_slimshi.jpg', {
      repeat: [1, 0.42],
      offset: [0, 0.22],
      srgb: true,
      onApply: (mat) => { mat.color.setHex(0xffffff); }
    });
  }
  const goldTrimMat = ROD_MAT.goldTrim(trimColor);
  const shapesExtra = [];
  /* a hook keeper: a wire loop / vintage spool-ring on a short leg whose foot is whipped to the blank
     with silk thread and twin 24K gold trim collars; stands cleanly clear of the blank */
  function keeperAt(parent, ky, sd, rk) {
    const wr = T_([[rk * 1.0 + 0.0002, ky - 0.0052], [rk + 0.00052, ky - 0.0044], [rk + 0.00052, ky + 0.0032], [rk + 0.0002, ky + 0.0040]], wrapMat, 18);
    const kt1 = T_([[rk + 0.00055, ky - 0.0046], [rk + 0.00062, ky - 0.0042], [rk + 0.00062, ky - 0.0032], [rk + 0.00055, ky - 0.0028]], goldTrimMat, 18);
    const kt2 = T_([[rk + 0.00055, ky + 0.0020], [rk + 0.00062, ky + 0.0024], [rk + 0.00062, ky + 0.0034], [rk + 0.00055, ky + 0.0038]], goldTrimMat, 18);
    parent.add(wr, kt1, kt2);
    const foot = new THREE.Mesh(cachedGeo('kp_foot', () => new THREE.BoxGeometry(0.0015, 0.0068, 0.00048)), frameMat);
    foot.position.set(0, ky - 0.0008, sd * (rk + 0.00048)); parent.add(foot);
    const RL = kind === 'fly' ? 0.0029 : 0.0026, wire = 0.00058;
    const c = new THREE.Vector3(0, ky + 0.0040, sd * (rk + 0.0018 + RL));
    parent.add(strut(new THREE.Vector3(0, ky + 0.0010, sd * (rk + 0.0006)), new THREE.Vector3(0, c.y - RL * 0.55, sd * (rk + 0.0017 + RL * 0.25)), 0.0012, 0.00095, 0.00065, 0.00052, frameMat));
    if (kind === 'fly') {
      // Classic English spool-collared ring hook keeper on fly rods
      const collar = new THREE.Mesh(cachedGeo('kp_fly_col', () => new THREE.CylinderGeometry(0.0011, 0.0011, 0.0018, 12)), goldTrimMat);
      collar.position.set(0, ky + 0.0012, sd * (rk + 0.0012));
      parent.add(collar);
    }
    const loop = new THREE.Mesh(cachedGeo(`kp_loop_${Math.round(RL * 10000)}`, () => new THREE.TorusGeometry(RL, wire, 7, 20)), kind === 'fly' ? goldTrimMat : frameMat);
    loop.rotation.y = Math.PI / 2; loop.position.copy(c); parent.add(loop);
  }
  /* ---- fixed hardware near the butt (rigid, along the unbent axis) ---- */
  const hw = new THREE.Group(); group.add(hw);         // oriented +y along the rod, origin at base
  // every turned part's profile is kept: the hands close on these surfaces (surfaceR below)
  const prof = [];
  const T_ = (p, mat, seg) => { prof.push(p); return turned(p, mat, seg); };
  const R = buttR;
  let reelS = 0.05, foreEnd = 0.1, seatSurf = R * 1.02;
  if (kind === 'pole') {
    const poleRingMat = ROD_MAT.champagne(trimColor);
    const grip = T_([[R * 0.9, -handle], [R * 1.28, -handle + 0.004], [R * 1.32, -handle * 0.54], [R * 1.24, -handle * 0.18], [R * 1.18, -0.01], [R * 1.05, 0]], ROD_MAT.knurl(), 26);
    const cap = T_([[0, -handle - 0.024], [R * 0.92, -handle - 0.024], [R * 1.35, -handle - 0.014], [R * 1.34, -handle + 0.004], [R * 1.2, -handle + 0.006]], ROD_MAT.rubber(0x17181a), 24);
    const buttPlug = T_([[0, -handle - 0.0265], [R * 0.86, -handle - 0.0262], [R * 0.94, -handle - 0.0235]], poleRingMat, 22);
    const buttTrim = T_([[R * 1.24, -handle + 0.0015], [R * 1.35, -handle + 0.0032], [R * 1.35, -handle + 0.0092], [R * 1.26, -handle + 0.011]], poleRingMat, 24);
    const midAccent = T_([[R * 1.25, -handle * 0.22 - 0.003], [R * 1.29, -handle * 0.22 - 0.0015], [R * 1.29, -handle * 0.22 + 0.0025], [R * 1.24, -handle * 0.22 + 0.004]], goldTrimMat, 24);
    const frontCheck = T_([[R * 1.20, -0.008], [R * 1.24, -0.0045], [R * 1.15, 0.0005], [R * 1.08, 0.0045]], poleRingMat, 24);
    const band = T_([[R * 1.07, 0.0045], [R * 1.11, 0.007], [R * 1.11, 0.060], [R * 1.07, 0.0625]], ROD_MAT.poleJoint(trimColor), 24);
    const bandGoldA = T_([[R * 1.09, 0.0065], [R * 1.12, 0.0075], [R * 1.12, 0.0102], [R * 1.09, 0.011]], goldTrimMat, 24);
    const bandGoldB = T_([[R * 1.08, 0.058], [R * 1.12, 0.0592], [R * 1.12, 0.0628], [R * 1.06, 0.0642]], goldTrimMat, 24);
    hw.add(grip, cap, buttPlug, buttTrim, midAccent, frontCheck, band, bandGoldA, bandGoldB);
    foreEnd = 0.064;
  } else if (kind === 'fly') {
    const flyChampagne = ROD_MAT.champagne(0xdab464);
    const fb = T_([[0, -0.044], [R * 1.56, -0.043], [R * 1.74, -0.028], [R * 1.48, -0.006], [R * 1.28, -0.001]], ROD_MAT.cork(0.045, { color: corkTint }), 24);
    const fbCap = T_([[0, -0.0475], [R * 1.22, -0.0472], [R * 1.58, -0.0435], [R * 1.50, -0.0415]], flyChampagne, 24);
    // Classic uplocking burled-walnut + champagne-ring reel seat:
    // champagne butt hood + twin knurled uplocking lock-nuts + French-polished walnut burl spacer + sliding uplocking hood
    const footHalf = (reel && reel.footHalf) || 0.026, footTop = (reel && reel.footTop) || 0.0045;
    const seatR = R * 1.30, Rh = seatR + footTop + 0.0012;
    seatSurf = seatR;
    reelS = 0.045;
    const rRear = reelS - footHalf;
    const rFront = reelS + footHalf;
    const lockNutA = T_([[R * 1.26, -0.001], [Rh + 0.0012, 0.0015], [Rh + 0.0012, 0.0068], [seatR + 0.0010, 0.0080]], flyChampagne, 28);
    const lockKnurlA = T_([[Rh + 0.0008, 0.0022], [Rh + 0.0018, 0.0030], [Rh + 0.0018, 0.0058], [Rh + 0.0008, 0.0065]], ROD_MAT.knurl(), 28);
    const lockNutB = T_([[seatR + 0.0010, 0.0082], [Rh + 0.0014, 0.0095], [Rh + 0.0014, 0.0148], [Rh + 0.0004, rRear + 0.0055], [seatR + 0.0005, rRear + 0.0085]], flyChampagne, 28);
    // Contoured burled-walnut spacer insert (胡桃树瘤衬木)
    const insert = T_([
      [seatR, rRear + 0.0055],
      [seatR * 1.06, reelS - 0.009],
      [seatR * 1.03, reelS],
      [seatR * 1.06, reelS + 0.009],
      [seatR, rFront - 0.0055]
    ], ROD_MAT.wood(0x6a3a1e), 30);
    // Fixed upper champagne hood recessed cleanly into cork mortise
    const ring = T_([
      [seatR + 0.0005, rFront - 0.0085],
      [Rh + 0.0006, rFront - 0.0050],
      [Rh + 0.0014, rFront + 0.0035],
      [Rh + 0.0006, 0.0825],
      [R * 1.44, 0.085]
    ], flyChampagne, 28);
    const seatTrimBand = T_([[Rh + 0.0008, 0.0785], [Rh + 0.0018, 0.0795], [Rh + 0.0018, 0.0822], [Rh + 0.0006, 0.0830]], goldTrimMat, 26);
    // Full-wells AAAA cork: swells under the palm, flares at both ends, finished with stepped champagne winding check
    const L = handle, y0 = 0.085;
    const cprof = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const r = R * (1.35 + 0.55 * Math.sin(u * Math.PI) * (u < 0.3 ? 1.1 : 1) + (u > 0.9 ? (u - 0.9) * 4 : 0) - (u < 0.08 ? (0.08 - u) * 3 : 0));
      cprof.push([Math.max(r, u < 0.05 ? R * 1.44 : 0), y0 + u * L]);
    }
    cprof.push([R * 1.12, y0 + L + 0.003]);
    const cork = T_(cprof, ROD_MAT.cork(L, { color: corkTint }), 28);
    const rcFly = radiusAt((y0 + L) / length);
    const flyCheck = T_([[rcFly * 1.68, y0 + L + 0.0015], [rcFly * 1.56, y0 + L + 0.0042], [rcFly * 1.28, y0 + L + 0.0068], [rcFly * 1.06, y0 + L + 0.0088]], flyChampagne, 24);
    const flyWrap = T_([[rcFly * 1.02, y0 + L + 0.0088], [rcFly * 1.08, y0 + L + 0.0108], [rcFly * 1.08, y0 + L + 0.0225], [rcFly * 1.02, y0 + L + 0.0245]], wrapMat, 22);
    const flyGt1 = T_([[rcFly * 1.085, y0 + L + 0.0102], [rcFly * 1.095, y0 + L + 0.0110], [rcFly * 1.095, y0 + L + 0.0128], [rcFly * 1.085, y0 + L + 0.0135]], goldTrimMat, 22);
    const flyGt2 = T_([[rcFly * 1.085, y0 + L + 0.0205], [rcFly * 1.095, y0 + L + 0.0212], [rcFly * 1.095, y0 + L + 0.0230], [rcFly * 1.085, y0 + L + 0.0238]], goldTrimMat, 22);
    hw.add(fb, fbCap, lockNutA, lockKnurlA, lockNutB, insert, ring, seatTrimBand, cork, flyCheck, flyWrap, flyGt1, flyGt2);
    keeperAt(hw, y0 + L + 0.032, -1, radiusAt((y0 + L + 0.032) / length));
    foreEnd = y0 + L;
  } else {
    // rear grip, reel seat, foregrip; cork on the rods that are sold with it, EVA on the rest
    const gripEva = ROD_MAT.eva(Math.max(0.12, handle * 0.48), { color: evaColor, textureTint: evaTextureTint });
    const gripCork = ROD_MAT.cork(Math.max(0.07, handle * 0.22), { color: corkTint });
    const rearGripMat = visual.rearGripMat === 'cork' ? gripCork : gripEva;
    const seatGripMat = visual.seatGripMat === 'cork' ? gripCork : gripEva;
    const foreGripMat = visual.foreGripMat === 'cork' ? gripCork : gripEva;
    const ringMat = ROD_MAT.champagne(trimColor);
    const rearSplitEnd = -Math.max(0.15, handle * 0.36);
    const rearSeatGripStart = -0.072;
    const splitAccentY = rearSplitEnd + (rearSeatGripStart - rearSplitEnd) * 0.5;
    const rear = T_([
      [R * 0.98, -handle],
      [R * 1.24, -handle + 0.010],
      [R * 1.42, -handle * 0.82],
      [R * 1.44, rearSplitEnd + 0.024],
      [R * 1.16, rearSplitEnd]
    ], rearGripMat, 28);
    const rearGrip = T_([
      [R * 1.00, rearSeatGripStart],
      [R * 1.22, rearSeatGripStart + 0.010],
      [R * 1.34, -0.026],
      [R * 1.28, -0.008],
      [R * 1.08, -0.001]
    ], seatGripMat, 24);
    const capMat = kind === 'conv' ? ROD_MAT.hood(hoodColor) : ROD_MAT.rubber();
    const cap = T_([[0, -handle - 0.02], [R * 1.05, -handle - 0.02], [R * 1.3, -handle - 0.012], [R * 1.32, -handle + 0.002], [R * 1.1, -handle + 0.004]], capMat, 22);
    const buttCapCheck = T_([[R * 1.18, -handle + 0.001], [R * 1.31, -handle + 0.003], [R * 1.31, -handle + 0.0075], [R * 1.20, -handle + 0.0095]], ringMat, 22);
    const buttRing = T_([[R * 1.04, rearSplitEnd - 0.005], [R * 1.22, rearSplitEnd - 0.0025], [R * 1.22, rearSplitEnd + 0.0035], [R * 1.06, rearSplitEnd + 0.008]], ringMat, 22);
    const seatRingRear = T_([[R * 1.02, rearSeatGripStart - 0.005], [R * 1.19, rearSeatGripStart - 0.002], [R * 1.19, rearSeatGripStart + 0.004], [R * 1.04, rearSeatGripStart + 0.008]], ringMat, 22);
    const splitAccent = T_([[R * 1.02, splitAccentY - 0.004], [R * 1.14, splitAccentY - 0.0018], [R * 1.14, splitAccentY + 0.0018], [R * 1.03, splitAccentY + 0.0042]], goldTrimMat, 22);
    const preSeatCheck = T_([[R * 1.05, -0.0045], [R * 1.18, -0.0025], [R * 1.18, 0.0005], [R * 1.08, 0.002]], ringMat, 22);
    hw.add(rear, rearGrip, cap, buttCapCheck, buttRing, seatRingRear, splitAccent, preSeatCheck);
    if (kind === 'conv') {
      // a gimbal butt: a knurled metal boss with a cross slot that drops into a fighting belt
      const gm = T_([[0, -handle - 0.034], [R * 0.9, -handle - 0.034], [R * 1.15, -handle - 0.03], [R * 1.2, -handle - 0.02], [R * 1.05, -handle - 0.016]], ROD_MAT.hood(hoodColor), 20);
      hw.add(gm);
      for (const rot of [0, Math.PI / 2]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(R * 2.5, 0.012, 0.0022), ROD_MAT.rubber());
        slot.position.y = -handle - 0.032; slot.rotation.y = rot; hw.add(slot);
      }
    }
    // the seat: a threaded barrel the foot lies on, a fixed hood cupping the foot's rear tip, a
    // sliding hood over its front tip and the lock nut that drives it; finesse cork rods carry a
    // French-polished walnut burl spacer insert (胡桃树瘤轮座衬木), while power rods carry woven carbon
    const footHalf = (reel && reel.footHalf) || 0.027, footTop = (reel && reel.footTop) || 0.0047;
    const seatLen = Math.max(kind === 'conv' ? 0.12 : kind === 'inline' ? 0.07 : 0.105, footHalf * 2 + 0.03);
    const buttBlankMat = ROD_MAT.blank(spec.blankColor != null ? spec.blankColor : (visual.blankBase || 0x15191c));
    buttBlankMat.vertexColors = false;
    const buttBlank = T_([[R * 1.005, -handle - 0.004], [R * 1.005, seatLen + 0.015]], buttBlankMat, 28);
    reelS = seatLen * 0.5;
    const seatR = R * 1.02, Rh = seatR + footTop + 0.0013;
    seatSurf = seatR;
    const useBurlSpacer = visual.rearGripMat === 'cork' && kind !== 'conv';
    const seatBodyMat = useBurlSpacer ? ROD_MAT.wood(0x6a3a1e) : kind === 'bait' ? ROD_MAT.graphite(seatBodyColor) : ROD_MAT.seat(seatBodyColor);
    const seat = T_([
      [R * 1.08, 0],
      [R * 1.18, 0.006],
      [seatR * 1.22, seatLen * 0.16],
      [seatR * 1.10, seatLen * 0.34],
      [seatR * 1.26, seatLen * 0.56],
      [seatR * 1.10, seatLen * 0.80],
      [R * 1.12, seatLen]
    ], seatBodyMat, 34);
    const r0 = reelS - footHalf, r1 = reelS + footHalf;
    const hoodR = T_([[R * 1.1, r0 - 0.012], [Rh, r0 - 0.010], [Rh + 0.0009, r0 - 0.002], [Rh + 0.0003, r0 + 0.006], [seatR + 0.0004, r0 + 0.0102]], ROD_MAT.hood(hoodColor), 28);
    const hoodCollarR = T_([[Rh - 0.0004, r0 - 0.0115], [Rh + 0.0012, r0 - 0.0102], [Rh + 0.0012, r0 - 0.0078], [Rh - 0.0002, r0 - 0.0068]], ringMat, 24);
    const hoodF = T_([[seatR + 0.0004, r1 - 0.0102], [Rh + 0.0003, r1 - 0.006], [Rh + 0.0010, r1 + 0.002], [Rh, r1 + 0.006], [R * 1.12, r1 + 0.009]], ROD_MAT.hood(hoodColor), 28);
    const nutMat = useBurlSpacer ? ROD_MAT.wood(0x744022) : ROD_MAT.seatCarbon(seatCarbonColor);
    const nut = T_([[R * 1.10, r1 + 0.008], [Rh + 0.0018, r1 + 0.010], [Rh + 0.0027, r1 + 0.026], [Rh + 0.0010, r1 + 0.033], [R * 1.08, r1 + 0.035]], nutMat, 28);
    const nutKnurl = T_([[Rh + 0.0020, r1 + 0.0145], [Rh + 0.0030, r1 + 0.0158], [Rh + 0.0030, r1 + 0.0215], [Rh + 0.0020, r1 + 0.0228]], ROD_MAT.knurl(), 28);
    const nutRingA = T_([[R * 1.08, r1 + 0.009], [Rh + 0.0028, r1 + 0.0105], [Rh + 0.0028, r1 + 0.0140], [R * 1.08, r1 + 0.0152]], ringMat, 24);
    const nutRingB = T_([[R * 1.08, r1 + 0.028], [Rh + 0.0022, r1 + 0.0292], [Rh + 0.0022, r1 + 0.0326], [R * 1.08, r1 + 0.0338]], ringMat, 24);
    hw.add(buttBlank, seat, hoodR, hoodCollarR, hoodF, nut, nutKnurl, nutRingA, nutRingB);
    if (kind !== 'conv' && kind !== 'inline') {
      const seatShell = new THREE.Group();
      const palm = new THREE.Mesh(new RoundedBoxGeometry(0.017, seatLen * 0.54, 0.0066, 3, 0.0030), ROD_MAT.graphite(seatBodyColor));
      palm.position.set(0, seatLen * 0.50, seatR * 0.78);
      seatShell.add(palm);
      for (const sd of [-1, 1]) {
        const window = new THREE.Mesh(new RoundedBoxGeometry(0.0044, seatLen * 0.36, 0.017, 2, 0.0014), ROD_MAT.seatCarbon(seatCarbonColor));
        window.position.set(sd * (seatR * 0.82), seatLen * 0.52, seatR * 0.18);
        seatShell.add(window);
        const trim = new THREE.Mesh(new RoundedBoxGeometry(0.0022, seatLen * 0.33, 0.019, 2, 0.0008), ringMat);
        trim.position.set(sd * (seatR * 0.90), seatLen * 0.52, seatR * 0.22);
        seatShell.add(trim);
      }
      hw.add(seatShell);
    }
    if (kind === 'bait') {
      // Fuji ACS/ECS ergonomic palming trigger grip: blank-through underside saddle + sculpted hooked trigger blade
      const tp = [];
      for (let i = 0; i <= 12; i++) {
        const u = i / 12, a = u * Math.PI * 0.72;
        tp.push(new THREE.Vector3(0, seatLen * 0.38 - Math.sin(a) * 0.0074 - u * 0.0056, -(R * 1.02 + (1 - Math.cos(a)) * 0.0056 + u * 0.0158)));
      }
      const trig = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tp), 18, 0.0031, 10, false), ROD_MAT.graphite(seatBodyColor));
      trig.scale.x = 2.05;
      const trigBase = new THREE.Mesh(new RoundedBoxGeometry(0.0156, 0.028, 0.0096, 3, 0.0032), ROD_MAT.graphite(seatBodyColor));
      trigBase.position.set(0, seatLen * 0.34, -(R * 0.95));
      const trigCheck = T_([[Rh + 0.0012, r0 - 0.0145], [Rh + 0.0024, r0 - 0.0132], [Rh + 0.0024, r0 - 0.0112], [R * 1.12, r0 - 0.0102]], ringMat, 24);
      hw.add(trig, trigBase, trigCheck);
      shapesExtra.push({ t: 'cap', n: 'trigger', a: tp[0].clone(), b: tp[12].clone(), r: 0.0034, hw: true });
    }
    const foreLen = kind === 'conv' ? 0.2 : kind === 'inline' ? 0 : 0.085;
    if (foreLen > 0) {
      const sl = r1 + 0.028;
      const fore = T_([[R * 1.02, sl], [R * 1.22, sl + 0.006], [R * 1.24, sl + foreLen * 0.36], [R * 1.15, sl + foreLen * 0.76], [R * 1.03, sl + foreLen]], foreGripMat, 26);
      const foreRingA = T_([[R * 1.02, sl - 0.0035], [R * 1.18, sl - 0.0018], [R * 1.18, sl + 0.0022], [R * 1.02, sl + 0.0040]], ringMat, 22);
      const foreRingB = T_([[R * 1.02, sl + foreLen - 0.0048], [R * 1.16, sl + foreLen - 0.0032], [R * 1.16, sl + foreLen - 0.0006], [R * 1.02, sl + foreLen + 0.001]], ringMat, 22);
      hw.add(fore, foreRingA, foreRingB);
      if (kind === 'conv') {
        const seaMidCheck = T_([[R * 1.22, sl + foreLen * 0.50 - 0.003], [R * 1.26, sl + foreLen * 0.50 - 0.0012], [R * 1.26, sl + foreLen * 0.50 + 0.0018], [R * 1.21, sl + foreLen * 0.50 + 0.0032]], goldTrimMat, 24);
        hw.add(seaMidCheck);
      }
      foreEnd = sl + foreLen;
    } else foreEnd = Math.max(seatLen, r1 + 0.028);
    // a stepped anodized metallic winding check where the foregrip meets the blank + glossy epoxy wrap & double gold trim rings
    {
      const rc = radiusAt(foreEnd / length);
      const chk = T_([[rc * 1.92, foreEnd - 0.004], [rc * 1.82, foreEnd + 0.0008], [rc * 1.48, foreEnd + 0.0038], [rc * 1.24, foreEnd + 0.0068], [rc * 1.06, foreEnd + 0.0095]], ringMat, 24);
      hw.add(chk);
      const tw = T_([[rc * 1.02, foreEnd + 0.0095], [rc * 1.085, foreEnd + 0.0118], [rc * 1.085, foreEnd + 0.026], [rc * 1.02, foreEnd + 0.0285]], wrapMat, 22);
      const gt1 = T_([[rc * 1.09, foreEnd + 0.0108], [rc * 1.10, foreEnd + 0.0118], [rc * 1.10, foreEnd + 0.0140], [rc * 1.09, foreEnd + 0.0148]], goldTrimMat, 22);
      const gt2 = T_([[rc * 1.09, foreEnd + 0.0228], [rc * 1.10, foreEnd + 0.0238], [rc * 1.10, foreEnd + 0.0260], [rc * 1.09, foreEnd + 0.0268]], goldTrimMat, 22);
      hw.add(tw, gt1, gt2);
    }
    keeperAt(hw, foreEnd + 0.045, guidesUp ? 1 : -1, radiusAt((foreEnd + 0.045) / length));
  }
  {
    const merged = mergeByMaterial(hw);
    while (hw.children.length) hw.remove(hw.children[0]);
    while (merged.children.length) hw.add(merged.children[0]);
  }

  /* ---- the band: a narrow printed ring a hand above the grip, small type ---- */
  const decalC = document.createElement('canvas'); decalC.width = 512; decalC.height = 64;
  {
    // the band repeats its print four times round the blank, each on its own panel, so the
    // maker's name and the model line read from any side the angler turns the rod to
    const x = decalC.getContext('2d', { willReadFrequently: true });
    x.fillStyle = spec.decalBg || visual.decalBg || '#1b2126'; x.fillRect(0, 0, 512, 64);
    const fit = (txt, max, px, weight) => {
      let f = px;
      x.font = `${weight} ${f}px Georgia, serif`;
      while (f > 8 && x.measureText(txt).width > max) { f -= 1; x.font = `${weight} ${f}px Georgia, serif`; }
      return f;
    };
    for (let k = 0; k < 4; k++) {
      const x0 = k * 128 + 5, w = 118;
      x.fillStyle = '#2b3339'; x.fillRect(x0, 4, w, 56);
      x.fillStyle = cssHex(trimColor); x.fillRect(x0 + 4, 8, w - 8, 2.5); x.fillRect(x0 + 4, 54, w - 8, 2.5);
      x.textBaseline = 'middle';
      fit(spec.decal || '', w - 14, 30, 600);
      x.fillStyle = cssHex(trimColor, '#e2c684');
      x.fillText(spec.decal || '', x0 + 7, 27);
      if (spec.decalSub) {
        fit(spec.decalSub, w - 14, 18, 400);
        x.fillStyle = cssHex(trimColor, '#e2c684');
        x.globalAlpha = 0.92;
        x.fillText(spec.decalSub, x0 + 7, 44);
        x.globalAlpha = 1;
      }
    }
  }
  const decalT = new THREE.CanvasTexture(decalC); decalT.colorSpace = THREE.SRGBColorSpace; decalT.anisotropy = 8;
  const decal = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), new THREE.MeshStandardMaterial({ map: decalT, roughness: 0.62, metalness: 0, envMapIntensity: 0.35 }));
  decal.scale.set(1e-4, 1e-4, 1e-4);
  group.add(decal);
  const decalS = foreEnd + 0.1, decalLen = Math.min(0.07, spec.decalLen || 0.05);

  /* ---- guides or pole joints ---- */
  const tipRingR = kind === 'pole' ? 0 : Math.max(0.0022, tip * 1.42);
  const tipStand = tipRingR * 1.48;                     // the ring's centre, off the blank
  const tipFwd = kind === 'pole' ? 0 : tipRingR * 0.34; // slight forward anti-tangle offset at apex
  const parts = [], jointParts = [];
  const nG = guides;
  if (nG) {
    const s0 = clamp((foreEnd + (kind === 'fly' ? 0.35 : kind === 'conv' ? 0.18 : kind === 'inline' ? 0.18 : 0.40)) / length, 0.16, 0.68);
    // Keep final running guide ~8.5–12 cm back from tip-top so line enters tip-top parallel to blank
    const sEnd = clamp(1 - 0.088 / Math.max(0.75, length), Math.min(0.92, s0 + 0.18), 0.952);
    const hTipEnd = Math.max(0.0036, tipStand * 1.16);
    for (let i = 0; i < nG; i++) {
      const u = i / Math.max(1, nG - 1);
      const s = Math.min(sEnd, s0 + (sEnd - s0) * (1 - Math.pow(1 - u, 1.32)));
      // ring and height fall off smoothly from stripper guide down to match tipStand at the tip
      let ring, height, leanFwd = 0;
      if (kind === 'spin') {
        ring = lerp(0.0124, Math.max(0.0025, tipRingR * 1.12), Math.pow(u, 0.58)) * (visual.guideScale || 1);
        height = lerp(0.036, hTipEnd, Math.pow(u, 0.56)) * lerp(1.05, 1, u) * (visual.guideScale || 1);
        leanFwd = lerp(0.20, 0.08, u);          // Fuji KL-H -> KT forward anti-tangle lean
      } else if (kind === 'fly') {
        ring = (i === 0 ? 0.0058 : lerp(0.0032, Math.max(0.0021, tipRingR * 1.05), u)) * (visual.guideScale || 1);
        height = (i === 0 ? 0.0165 : lerp(0.0062, hTipEnd, u)) * (visual.guideScale || 1);
      } else if (kind === 'inline') {
        ring = lerp(0.0046, Math.max(0.0023, tipRingR * 1.08), u) * (visual.guideScale || 1);
        height = lerp(0.012, hTipEnd, u) * (visual.guideScale || 1);
      } else if (kind === 'bait') {
        // Baitcasting low-profile micro-guide train (微物低趴导环): compact 2-guide KW reduction -> tight Fuji KT micro-runners
        const microR = Math.max(0.00205, tipRingR * 0.96);
        const microH = Math.max(0.0032, tipStand * 0.98);
        ring = (i === 0 ? 0.0049 : i === 1 ? 0.0036 : lerp(0.0028, microR, clamp((u - 0.22) / 0.78, 0, 1))) * (visual.guideScale || 1);
        height = (i === 0 ? 0.0106 : i === 1 ? 0.0074 : lerp(0.0052, microH, clamp((u - 0.22) / 0.78, 0, 1))) * (visual.guideScale || 1);
        leanFwd = lerp(0.22, 0.10, u);
      } else {
        // Heavy conventional offshore stand-up double-foot roller/SiC guides
        ring = lerp(0.0068, Math.max(0.0028, tipRingR * 1.16), u) * (visual.guideScale || 1);
        height = lerp(0.0155, hTipEnd * 1.06, u) * (visual.guideScale || 1);
        leanFwd = lerp(0.15, 0.08, u);
      }
      const br = radiusAt(s);
      const gd = guide({
        ring, height, blankR: br,
        rAt: (dz) => radiusAt(clamp(s + dz / length, 0, 1)) * 1.002,
        wrapMat, goldTrimMat, frameMat, insertMat,
        single: kind === 'bait' ? i >= 2 : (visual.forceDoubleFoot ? false : u > 0.45),
        snake: kind === 'fly' && i > 0,
        leanFwd
      });
      gd.s = s; group.add(gd.group); parts.push(gd);
    }
  } else if (kind === 'pole') {
    // Telescopic section mouths & bamboo/carbon nodes: 1K carbon reinforcement + Tamakuchi urushi + stepped CNC metallic anti-lock winding checks (玉口防爆金属环)
    const poleJointMat = ROD_MAT.poleJoint(trimColor);
    const poleCheckMat = ROD_MAT.champagne(trimColor);
    const unitCollarGeo = cachedGeo('pole_joint_collar', () => {
      const g = new THREE.LatheGeometry([
        new THREE.Vector2(1.005, -0.0210),
        new THREE.Vector2(1.055, -0.0185),
        new THREE.Vector2(1.068, -0.0062),
        new THREE.Vector2(1.094, -0.0048),
        new THREE.Vector2(1.094, -0.0012),
        new THREE.Vector2(1.040, 0.0002)
      ], 24);
      g.rotateX(Math.PI / 2);
      return g;
    });
    const unitCheckGeo = cachedGeo('pole_joint_check', () => {
      const g = new THREE.LatheGeometry([
        new THREE.Vector2(1.096, -0.0052),
        new THREE.Vector2(1.118, -0.0038),
        new THREE.Vector2(1.118, -0.0008),
        new THREE.Vector2(1.028, 0.0010)
      ], 24);
      g.rotateX(Math.PI / 2);
      return g;
    });
    const unitGoldGeo = cachedGeo('pole_joint_gold', () => {
      const g = new THREE.CylinderGeometry(1.074, 1.074, 0.0016, 24, 1, true);
      g.rotateX(Math.PI / 2);
      return g;
    });
    for (const js of jointAt) {
      const jr = radiusAt(js) * 1.015;
      const jg = new THREE.Group();
      const ew = new THREE.Mesh(unitCollarGeo, poleJointMat);
      ew.scale.set(jr, jr, 1);
      const chk = new THREE.Mesh(unitCheckGeo, poleCheckMat);
      chk.scale.set(jr, jr, 1);
      const gtRear = new THREE.Mesh(unitGoldGeo, goldTrimMat);
      gtRear.scale.set(jr, jr, 1);
      gtRear.position.z = -0.0172;
      const gtFront = new THREE.Mesh(unitGoldGeo, goldTrimMat);
      gtFront.scale.set(jr * 1.025, jr * 1.025, 1);
      gtFront.position.z = -0.0058;
      jg.add(ew, chk, gtRear, gtFront);
      const gd = { group: mergeByMaterial(jg), s: js };
      group.add(gd.group);
      jointParts.push(gd);
    }
  }
  // the tip-top: a tube epoxied over the tip with gold trim collar, anti-tangle struts and Fuji SiC ring.
  // Built in the guide's frame: +y stands off the blank, +z runs along it toward the tip.
  const tipTop = new THREE.Group();
  const tipRingL = new THREE.Vector3();
  const tipRingHole = kind === 'pole' ? 0 : Math.max(0.0009, tipRingR * 0.495);
  if (kind !== 'pole') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(tip * 1.18, tip * 1.36, 0.0078, 16, 1, true), frameMat);
    tube.rotation.x = Math.PI / 2; tube.position.z = -0.0036; tipTop.add(tube);
    // Epoxy tie-in & fine gold trim band behind the tip-top sleeve
    const epox = new THREE.Mesh(new THREE.CylinderGeometry(tip * 1.38, tip * 1.12, 0.0065, 16, 1, true), wrapMat);
    epox.rotation.x = Math.PI / 2; epox.position.z = -0.0102; tipTop.add(epox);
    const gTrim = new THREE.Mesh(new THREE.CylinderGeometry(tip * 1.40, tip * 1.38, 0.0018, 16, 1, true), goldTrimMat);
    gTrim.rotation.x = Math.PI / 2; gTrim.position.z = -0.0078; tipTop.add(gTrim);
    const col = new THREE.Mesh(new THREE.TorusGeometry(tip * 1.22, tip * 0.2, 8, 16), frameMat);
    col.position.z = 0.0004; tipTop.add(col);
    tipTop.add(strut(new THREE.Vector3(0, 0.0004, 0.0002), new THREE.Vector3(0, tipStand - tipRingR * 0.24, tipFwd), tip * 1.5, tipRingR * 0.46, tip * 1.1, tipRingR * 0.3, frameMat));
    for (const sd of [-1, 1]) {
      tipTop.add(strut(new THREE.Vector3(sd * tipRingR * 0.72, tipStand, tipFwd), new THREE.Vector3(sd * tip * 0.9, 0.0003, -0.0042), tipRingR * 0.28, tip * 0.55, tipRingR * 0.22, tip * 0.45, frameMat));
    }
    const fr = new THREE.Mesh(new THREE.TorusGeometry(tipRingR * 0.88, tipRingR * 0.19, 10, 24), frameMat);
    const ins = new THREE.Mesh(new THREE.TorusGeometry(tipRingR * 0.64, tipRingR * 0.145, 12, 26), insertMat);
    fr.position.set(0, tipStand, tipFwd); ins.position.set(0, tipStand, tipFwd);
    fr.rotation.x = ins.rotation.x = -0.18;
    tipTop.add(fr, ins);
    tipRingL.set(0, tipStand, tipFwd);
  } else {
    // a pole ends in a 360° brass/chrome rolling swivel & braided crimson lillian cord (红金编织穗先绳)
    const gTrim = new THREE.Mesh(new THREE.CylinderGeometry(tip * 1.28, tip * 1.28, 0.0024, 14), goldTrimMat);
    gTrim.rotation.x = Math.PI / 2; gTrim.position.z = -0.0022; tipTop.add(gTrim);
    const con = new THREE.Mesh(new THREE.CylinderGeometry(tip * 1.15, tip * 1.32, 0.0046, 14), ROD_MAT.hood(hoodColor));
    con.rotation.x = Math.PI / 2; con.position.z = 0.0012; tipTop.add(con);
    const lillian = new THREE.Mesh(new THREE.CylinderGeometry(tip * 0.52, tip * 0.72, 0.0085, 10), ROD_MAT.wrap(0xb8181c));
    lillian.rotation.x = Math.PI / 2; lillian.position.z = 0.0074; tipTop.add(lillian);
  }
  group.add(tipTop);
  // the line along the rod: reel → (the line hand, when one holds it) → guides → tip-top
  const lineN = nG + 3;
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lineN * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const lineMat = new THREE.LineBasicMaterial({ color: spec.lineColor || 0xe8efe8, transparent: true, opacity: 0.8 });
  const guideLine = new THREE.Line(lineGeo, lineMat);
  guideLine.frustumCulled = false;
  guideLine.visible = !!reel;
  group.add(guideLine);

  const P = Array.from({ length: ringCount }, () => new THREE.Vector3());
  const T = Array.from({ length: ringCount }, () => new THREE.Vector3());
  const NB = Array.from({ length: ringCount }, () => new THREE.Vector3());
  // Precompute Euler-Bernoulli curvature weights κ(s) ∝ M(s)/EI(s) so the live blank
  // follows the action taper (extra-fast tip vs parabolic mid-blank) with unit-sum dθ.
  const taperExp = resolveRodTaperExp(spec, visual, kind, stiffness, length);
  const flexKind = resolveRodFlexKind(spec, visual, kind, stiffness, length);
  const rawActionId = String(spec.actionId || (visual && visual.id) || actionIdFromStiffness(stiffness)).toUpperCase();
  const sStiff = clamp(foreEnd / length, 0, 0.85);
  const kappaW = new Float32Array(segs + 1);
  let kappaSum = 0;
  let tipAnglePerUnit = 0;
  let tipNodAngleGain = 0;
  for (let i = 1; i <= segs; i++) {
    const s = i / segs;
    const sv = Math.max(0, (s - sStiff) / Math.max(1e-4, 1 - sStiff));
    const M = Math.max(0.018, 1 - sv);
    const ei = blankEI(sv, flexKind);
    kappaW[i] = sv <= 1e-6 ? 0 : M / ei;
    kappaSum += kappaW[i];
    tipAnglePerUnit += 2.0 * Math.pow(sv, taperExp) / segs;
    tipNodAngleGain += Math.pow(sv, 3.1) / segs;
  }
  if (kappaSum > 1e-8) {
    for (let i = 1; i <= segs; i++) kappaW[i] /= kappaSum;
  } else {
    kappaW[segs] = 1;
  }
  tipAnglePerUnit = Math.max(0.2, tipAnglePerUnit);
  tipNodAngleGain = Math.max(0.045, tipNodAngleGain);

  // 2nd-mode localized rod-tip nodding parameters scaled by blank stiffness & power:
  //   - Soft UL / L / fly (~4.2 Hz): deep, supple, large-excursion tip nodding cushion
  //   - Medium-Fast M / MH (~6.8 Hz): crisp punchy top-28% tip nods tracking every tail stroke
  //   - Heavy H / XH / conv (~10.2 Hz): stout butt + taut high-frequency tip judder & sharp lunge dip
  let tipFreqHz;
  let zetaTip;
  let tipAmpScale;
  if (kind === 'conv' || rawActionId === 'H' || rawActionId === 'XH' || stiffness >= 2.2) {
    tipFreqHz = lerp(9.9, 10.6, clamp((stiffness - 2.2) / 1.5, 0, 1));
    zetaTip = 0.095;
    tipAmpScale = lerp(0.46, 0.32, clamp((stiffness - 2.2) / 1.5, 0, 1));
  } else if (rawActionId === 'M' || rawActionId === 'MH' || (kind === 'pole' && length > 3.65 && length <= 6.45) || (stiffness > 1.32 && stiffness < 2.2)) {
    tipFreqHz = lerp(6.55, 7.20, clamp((stiffness - 1.32) / 0.82, 0, 1));
    zetaTip = 0.115;
    tipAmpScale = lerp(0.90, 0.70, clamp((stiffness - 1.32) / 0.82, 0, 1));
  } else if (rawActionId === 'ML' || (stiffness > 1.02 && stiffness <= 1.32)) {
    tipFreqHz = lerp(5.30, 5.85, clamp((stiffness - 1.02) / 0.30, 0, 1));
    zetaTip = 0.13;
    tipAmpScale = 1.06;
  } else {
    tipFreqHz = lerp(4.10, 4.50, clamp((stiffness - 0.52) / 0.50, 0, 1));
    zetaTip = 0.145;
    tipAmpScale = lerp(1.48, 1.24, clamp((stiffness - 0.52) / 0.50, 0, 1));
  }
  const omegaTip = Math.PI * 2 * tipFreqHz;
  const kTip = omegaTip * omegaTip;
  const cTip = 2 * omegaTip * zetaTip;
  const powerCompliance = clamp(Math.pow(1.8 / Math.max(0.35, power), 0.18), 0.68, 1.24);
  const tipGain = clamp(tipAmpScale * powerCompliance, 0.22, 1.68);

  const rod = {
    group, mesh, length, P, T, kind, power, stiffness, actionId: rawActionId, taperExp, flexKind,
    guidesUp, guideLine, tipAnglePerUnit, tipFreqHz, kTip, cTip, tipGain,
    base: new THREE.Vector3(), axis: new THREE.Vector3(0, 0.3, -1).normalize(),
    bendDir: new THREE.Vector3(0, -1, 0),
    bend: 0, bendVel: 0, target: 0, sideBend: 0,
    tipNod: 0, tipNodVel: 0, tipNodShow: 0, fightPulse: 0,
    _prevLoadN: null, _curLoadN: 0, _isFreeLoad: false,
    _maxBendConstraint: 2.0, _thetaMax: null,
    tipPos: new THREE.Vector3(), tipVel: new THREE.Vector3(),
    reelMount: new THREE.Vector3(), reel, foreEnd, reelS,
    guidePoints: parts.map(() => new THREE.Vector3()),
    guideHoles: parts.map((gd) => gd.hole),
    tipRingHole,
    pose(base, axis) { rod.base.copy(base); rod.axis.copy(axis).normalize(); },
    /* Excite the 2nd-mode localized rod-tip oscillator with a signed impulse (positive = downward
       nod toward the line, negative = elastic upward recoil) and optional harmonic hint (Hz). */
    exciteTip(impulse = 0, freqHint = 0) {
      const imp = clamp(Number.isFinite(impulse) ? impulse : 0, -2.6, 2.6);
      if (Math.abs(imp) < 1e-4) return;
      const vCap = omegaTip * 0.52;
      rod.tipNodVel = clamp(rod.tipNodVel + imp * omegaTip * 0.155 * tipGain, -vCap, vCap);
      if (Number.isFinite(freqHint) && freqHint > 0.5) {
        rod._tipHintHz = clamp(freqHint, 1.2, 16.0);
        rod._tipHintT = 0.24;
      }
    },
    /* force: world vector pulling on the tip (newtons; the modes pass tension × 9.8).
       Euler-Bernoulli Elastica asymptote: under line tension, tip tangent deflection thetaTip
       asymptotically approaches but NEVER exceeds thetaMax = acos(dot(rod.axis, fDir)). */
    load(force, extra = 0, opts = null) {
      const freeImpulse = !!(opts && opts.freeImpulse);
      const F = force.length();
      rod._curLoadN = Number.isFinite(F) ? F : 0;
      rod._isFreeLoad = freeImpulse;
      tA.copy(force);
      if (!freeImpulse && F > 0.08) tA.y -= 0.15;
      const along = tA.dot(rod.axis);
      tA.addScaledVector(rod.axis, -along);
      const mag = tA.length();
      if (mag > 1e-4) {
        tA.multiplyScalar(1 / mag);
        rod.bendDir.lerp(tA, freeImpulse ? 0.35 : 0.45);
        if (rod.bendDir.lengthSq() < 1e-6) rod.bendDir.copy(tA);
        else rod.bendDir.normalize();
      }
      const thetaGrav = 0.022 * Math.sqrt(Math.max(0, 1 - rod.axis.y * rod.axis.y));
      if (!freeImpulse && F > 0.08) {
        const fDir = tE.copy(force).multiplyScalar(1 / F);
        const kg = F / 9.8;
        const thetaMax = Math.acos(clamp(rod.axis.dot(fDir), -0.95, 1.0));
        // Leave elastic headroom below thetaMax so localized 2nd-mode tip nods oscillate freely without clipping
        const asymCap = Math.min(1.50, thetaMax * 0.885);
        const loadFrac = 1 - Math.exp(-1.55 * kg / Math.max(0.15, power));
        const thetaTarget = clamp(
          thetaGrav + asymCap * loadFrac + extra * Math.min(0.35, asymCap * 0.45),
          0,
          Math.max(thetaGrav + 0.03, thetaMax * 0.91)
        );
        rod.target = thetaTarget / tipAnglePerUnit;
        rod._maxBendConstraint = Math.max(thetaGrav + 0.04, thetaMax * 0.94) / tipAnglePerUnit;
        rod._thetaMax = thetaMax;
      } else if (!freeImpulse) {
        const thetaTarget = thetaGrav + extra * 0.28;
        rod.target = clamp(thetaTarget / tipAnglePerUnit, 0, 1.9);
        rod._maxBendConstraint = Math.max(thetaGrav + 0.06 + extra * 0.35, 0.12) / tipAnglePerUnit;
        rod._thetaMax = null;
      } else {
        const alongRaw = force.dot(rod.axis);
        const transMag = tE.copy(force).addScaledVector(rod.axis, -alongRaw).length();
        const kg = transMag / 9.8 + Math.max(0, alongRaw / 9.8) * 0.08;
        rod.target = clamp(1.6 * kg / power, 0, 1.9) + extra + 0.03;
        rod._maxBendConstraint = 2.0;
        rod._thetaMax = null;
      }
    },
    update(dt) {
      // damped spring toward the static bend; transient overshoot strictly bounded by line asymptote
      const k = 140 * Math.min(2.5, Math.sqrt(stiffness)), c = 2 * Math.sqrt(k) * 0.32;
      rod.bendVel += (k * (rod.target - rod.bend) - c * rod.bendVel) * dt;
      rod.bend += rod.bendVel * dt;
      const maxB = rod._maxBendConstraint != null ? Math.min(2.0, rod._maxBendConstraint) : 2.0;
      if (rod.bend > maxB) {
        rod.bend = maxB;
        if (rod.bendVel > 0) rod.bendVel = 0;
      }
      rod.bend = clamp(rod.bend, -0.6, maxB);
      rod.t = (rod.t || 0) + dt;

      // 2nd-mode localized rod-tip nodding oscillator (unconditionally L-stable implicit sub-stepping)
      if (dt > 1e-5) {
        const dtSafe = Math.min(dt, 0.08);
        let dFdt = 0;
        if (!rod._isFreeLoad && rod._prevLoadN != null) {
          dFdt = clamp((rod._curLoadN - rod._prevLoadN) / Math.max(dtSafe, 0.004), -380, 380);
        }
        rod._prevLoadN = rod._isFreeLoad ? null : rod._curLoadN;
        const normRate = dFdt / Math.max(10, power * 9.8);
        const fp = Number.isFinite(rod.fightPulse) ? clamp(rod.fightPulse, -1.8, 1.8) : 0;
        const trem = clamp((rod.tremble || 0) - 0.32, 0, 0.95);
        const loadActive = clamp(rod._curLoadN / Math.max(2.5, power * 3.2), 0, 1.2);
        const modalAmp = (trem * 0.036 + Math.abs(fp) * 0.052 * (0.45 + 0.55 * loadActive)) * tipGain;
        const hintT = Math.max(0, (rod._tipHintT || 0) - dtSafe);
        rod._tipHintT = hintT;
        const subSteps = Math.min(8, Math.max(1, Math.ceil(dtSafe / 0.005)));
        const h = dtSafe / subSteps;
        const vCap = omegaTip * 0.55;
        for (let s = 0; s < subSteps; s++) {
          const ts = rod.t - dtSafe + (s + 1) * h;
          const modalWave = modalAmp > 1e-4 ? Math.sin(ts * omegaTip) * modalAmp : 0;
          const hintWave = hintT > 0 && rod._tipHintHz ? Math.sin(ts * Math.PI * 2 * rod._tipHintHz) * 0.028 * tipGain * (hintT / 0.24) : 0;
          const targetNod = (fp * 0.115 + normRate * 0.042) * tipGain + modalWave + hintWave;
          const denom = 1 + h * cTip + h * h * kTip;
          rod.tipNodVel = clamp((rod.tipNodVel + h * kTip * (targetNod - rod.tipNod)) / denom, -vCap, vCap);
          rod.tipNod += h * rod.tipNodVel;
        }
        rod.tipNod = clamp(rod.tipNod, -0.40, 0.44);
        rod.fightPulse = fp * Math.exp(-8.5 * dtSafe);
      }

      const quiver = (rod.tremble || 0) > 0.52 ? Math.sin(rod.t * omegaTip * 0.92) * 0.0035 * (rod.tremble - 0.52) * Math.min(1.2, tipGain) : 0;
      const showCap = rod._thetaMax != null ? Math.max(maxB, (rod._thetaMax * 0.95) / tipAnglePerUnit) : 2.05;
      rod.bendShow = Math.min(rod.bend + quiver, showCap);
      const baseTipTheta = Math.max(0, rod.bendShow * tipAnglePerUnit);
      const maxNodRad = rod._thetaMax != null ? Math.max(0, rod._thetaMax * 0.985 - baseTipTheta) : 0.42;
      const minNodRad = -Math.min(0.36, baseTipTheta * 0.85 + 0.06);
      rod.tipNodShow = clamp(rod.tipNod, minNodRad, maxNodRad);

      // integrate the curve: Euler-Bernoulli κ(s)=M(s)/EI(s) + localized top-28% 2nd-mode tip nod;
      // the handle section (inside the grips) stays straight and tip tangent never exceeds _thetaMax
      const n = segs, ds = length / n;
      const bd = tB.copy(rod.bendDir).addScaledVector(rod.axis, -rod.bendDir.dot(rod.axis));
      if (bd.lengthSq() < 1e-8) {
        bd.set(0, -1, 0).addScaledVector(rod.axis, rod.axis.y);
        if (bd.lengthSq() < 1e-8) bd.set(0, 0, 1);
      }
      bd.normalize();
      const side = V[0].crossVectors(rod.axis, bd).normalize();
      P[0].copy(rod.base);
      let ang = 0;
      const nodScale = rod.tipNodShow / tipNodAngleGain;
      for (let i = 1; i <= n; i++) {
        const s = i / n;
        const sv = Math.max(0, (s - sStiff) / Math.max(1e-4, 1 - sStiff));
        const dAng = rod.bendShow * tipAnglePerUnit * kappaW[i] + nodScale * Math.pow(sv, 3.1) / n;
        ang += dAng;
        if (rod._thetaMax != null && ang > rod._thetaMax * 0.99) ang = rod._thetaMax * 0.99;
        tQ.setFromAxisAngle(side, ang);
        const d = V[1].copy(rod.axis).applyQuaternion(tQ);
        P[i].copy(P[i - 1]).addScaledVector(d, ds);
        T[i].copy(d);
      }
      T[0].copy(rod.axis);
      // a stable frame along the blank: the rod's up carried along the curve
      const up0 = tC.copy(Y).addScaledVector(rod.axis, -rod.axis.y);
      if (up0.lengthSq() < 1e-6) up0.set(0, 0, 1);
      up0.normalize();
      NB[0].copy(up0);
      for (let i = 1; i <= n; i++) { tQ.setFromUnitVectors(T[i - 1], T[i]); NB[i].copy(NB[i - 1]).applyQuaternion(tQ); }
      // rebuild the tube
      let k3 = 0;
      const nx = V[3], ny = V[4];
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        const r = radiusAt(s);
        ny.copy(NB[i]); nx.crossVectors(T[i], ny).normalize();
        for (let j = 0; j <= radial; j++) {
          const a = (j / radial) * Math.PI * 2;
          const cx = Math.cos(a), cy = Math.sin(a);
          const ox = nx.x * cx + ny.x * cy, oy = nx.y * cx + ny.y * cy, oz = nx.z * cx + ny.z * cy;
          pos[k3] = P[i].x + ox * r; pos[k3 + 1] = P[i].y + oy * r; pos[k3 + 2] = P[i].z + oz * r;
          nor[k3] = ox; nor[k3 + 1] = oy; nor[k3 + 2] = oz;
          k3 += 3;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
      // the hardware: a rigid group along the unbent axis, its +y on the rod, +z on the rod's up
      // basis x = the rod's right (axis × up), y = the axis, z = up; right × axis = up
      m4.makeBasis(tD.crossVectors(rod.axis, up0).normalize(), rod.axis, up0);
      hw.quaternion.setFromRotationMatrix(m4);
      hw.position.copy(rod.base);
      // the band: a narrow print on the guide side of the blank (down for a spinning rod, up
      // for a casting rod), so the type faces the angler
      {
        const sAt = decalS / length * n, i0 = Math.floor(sAt), i1 = Math.min(n, i0 + 1);
        const rr = radiusAt(sAt / n) * 1.012;
        decal.position.lerpVectors(P[i0], P[i1], sAt - i0);
        // the band's own axis (the cylinder's y) runs along the blank; its seam faces the guides
        const upS = V[16].copy(NB[i1]).multiplyScalar(guidesUp ? 1 : -1);
        const xx = V[17].crossVectors(T[i1], upS).normalize();
        m4.makeBasis(xx, T[i1], upS);
        decal.quaternion.setFromRotationMatrix(m4);
        // the print's seam sits behind the blank: turn the map round so the text faces +y
        decal.rotateY(Math.PI * 0.71);
        decal.scale.set(rr, decalLen, rr);
      }
      // guides ride the curve, standing off on the rod's up (or down) side
      const lp = guideLine.geometry.attributes.position;
      parts.forEach((gd, gi) => {
        const f = gd.s * n, i0 = Math.floor(f), i1 = Math.min(n, i0 + 1), t = f - i0;
        const at = V[6].lerpVectors(P[i0], P[i1], t);
        const tt = V[7].lerpVectors(T[i0], T[i1], t);
        if (tt.lengthSq() < 1e-10) tt.copy(T[i1]);
        else tt.normalize();
        const upS = V[8].lerpVectors(NB[i0], NB[i1], t).addScaledVector(tt, -V[8].dot(tt));
        if (upS.lengthSq() < 1e-8) upS.copy(NB[i1]);
        upS.normalize().multiplyScalar(guidesUp ? 1 : -1);
        // Keep the ring 100% tangent to the bent blank; a hair of extra stand-off so the line never clips the tube
        at.addScaledVector(upS, radiusAt(gd.s) * 0.04);
        // basis: y = stand-off direction, z = along the rod
        const xx = V[9].crossVectors(upS, tt).normalize();
        m4.makeBasis(xx, upS, tt);
        gd.group.quaternion.setFromRotationMatrix(m4);
        gd.group.position.copy(at);
        rod.guidePoints[gi].copy(gd.ringCenter).applyQuaternion(gd.group.quaternion).add(at);
        lp.setXYZ(gi + 2, rod.guidePoints[gi].x, rod.guidePoints[gi].y, rod.guidePoints[gi].z);
      });
      jointParts.forEach((jp) => {
        const f = jp.s * n, i0 = Math.floor(f), i1 = Math.min(n, i0 + 1), t = f - i0;
        const at = V[6].lerpVectors(P[i0], P[i1], t);
        const tt = V[7].lerpVectors(T[i0], T[i1], t).normalize();
        const upS = V[8].lerpVectors(NB[i0], NB[i1], t).addScaledVector(tt, -V[8].dot(tt));
        if (upS.lengthSq() < 1e-8) upS.copy(NB[i1]);
        upS.normalize();
        const xx = V[9].crossVectors(upS, tt).normalize();
        m4.makeBasis(xx, upS, tt);
        jp.group.quaternion.setFromRotationMatrix(m4);
        jp.group.position.copy(at);
      });
      // the tip-top rides the tip in the same frame as the guides, and the line ends in its ring
      {
        const upS = V[13].copy(NB[n]).multiplyScalar(guidesUp ? 1 : -1);
        const xx = V[14].crossVectors(upS, T[n]).normalize();
        m4.makeBasis(xx, upS, T[n]);
        tipTop.quaternion.setFromRotationMatrix(m4);
        tipTop.position.copy(P[n]);
      }
      const prevTip = V[10].copy(rod.tipPos);
      rod.tipPos.copy(P[n]);
      if (dt > 0) rod.tipVel.subVectors(rod.tipPos, prevTip).multiplyScalar(1 / dt);
      rod.reelMount.copy(rod.base).addScaledVector(rod.axis, reelS);
      if (reel) {
        reel.place(rod.reelMount, rod.axis, guidesUp);
        // where the line leaves the reel: its spool front (spinning), level-wind (on top) or face
        reel.group.updateMatrixWorld(true);
        const ex = V[11].copy(reel.lineExit || V[12].set(0, 0, 0)).applyMatrix4(reel.group.matrixWorld);
        lp.setXYZ(0, ex.x, ex.y, ex.z);
        const via = rod.lineVia || ex;
        lp.setXYZ(1, via.x, via.y, via.z);
        // through the tip-top's ring, not the bare tip
        const tr = V[15].copy(tipRingL).applyQuaternion(tipTop.quaternion).add(rod.tipPos);
        lp.setXYZ(parts.length + 2, tr.x, tr.y, tr.z);
        lp.needsUpdate = true;
      }
    }
  };
  if (reel) {
    group.add(reel.group);
    // the reel's foot lies on the seat's barrel, not inside it
    if (reel.setSeat) reel.setSeat(seatSurf);
  }
  /* the outer radius at station s along the axis: the turned parts where there are any (grips,
     seat, hoods, nut, checks, wraps), the blank elsewhere */
  const blankEnd = length;
  rod.surfaceR = (s) => {
    let r = s >= 0 && s <= blankEnd ? radiusAt(s / length) : 0;
    for (const pr of prof) {
      for (let i = 0; i + 1 < pr.length; i++) {
        const [ra, ya] = pr[i], [rb, yb] = pr[i + 1];
        if ((s - ya) * (s - yb) > 0 || ya === yb) continue;
        const v = ra + (rb - ra) * (s - ya) / (yb - ya);
        if (v > r) r = v;
      }
    }
    return r;
  };
  rod.seatSurf = seatSurf; rod.handleLen = handle;
  /* what a hand can touch or must keep out of, in world space: the handle and the stiff butt of
     the blank as one turned surface, moulded extras (a trigger), and the reel's parts */
  rod.shapes = (out = []) => {
    out.length = 0;
    out.push({ t: 'rod', n: 'rod', p: rod.base.clone(), d: rod.axis.clone(), s0: -handle - 0.036, s1: Math.min(length * 0.5, foreEnd + 0.35), R: rod.surfaceR });
    if (shapesExtra.length) {
      hw.updateMatrixWorld(true);
      for (const e of shapesExtra) out.push({ t: e.t, n: e.n, a: e.a.clone().applyMatrix4(hw.matrixWorld), b: e.b.clone().applyMatrix4(hw.matrixWorld), r: e.r });
    }
    if (reel && reel.shapes) reel.shapes(out);
    return out;
  };
  // hardware, guides and reel: kept out of the water's mirror (layer 1, like ground clutter);
  // only the blank, the grips and the reel body cast shadows
  const toDetail = (o) => o.traverse((x) => { if (x.isMesh || x.isLine) x.layers.set(1); });
  parts.forEach((gd) => { toDetail(gd.group); gd.group.traverse((x) => { if (x.isMesh) x.castShadow = false; }); });
  jointParts.forEach((jp) => { toDetail(jp.group); jp.group.traverse((x) => { if (x.isMesh) x.castShadow = false; }); });
  toDetail(tipTop); toDetail(decal); toDetail(guideLine);
  if (reel) { toDetail(reel.group); let n = 0; reel.group.traverse((x) => { if (x.isMesh && n++ > 6) x.castShadow = false; }); }
  rod.update(0);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  lineGeo.computeBoundingBox();
  lineGeo.computeBoundingSphere();
  group.updateMatrixWorld(true);
  return rod;
}
