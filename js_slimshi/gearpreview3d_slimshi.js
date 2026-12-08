import * as THREE from 'three';
import { createRod as createRod3D, resolveRodVisualProfile } from './rod_slimshi.js';
import { reelFor, flyReel, buildReelSpecForTheme } from './reels_slimshi.js';
import { createFloat, createLure, hookMesh } from './tackle_slimshi.js';
import { createFly, iceJig, springBobber } from './tackle2_slimshi.js';
import { pencilLure, seaPopper, liveRig, circleHook } from './seagear_slimshi.js';
import { createLandingNet } from './net_slimshi.js';
import { createSeaGaff, createHarpoonRig } from './gaff_slimshi.js';
import { buildFish } from './fish_slimshi.js';
import { gearCoutureCardUrl } from './customtex_slimshi.js';

const STUDIO_BY_RENDERER = new WeakMap();
const V3 = new THREE.Vector3();
const V3B = new THREE.Vector3();
const BOX = new THREE.Box3();
const COLOR = new THREE.Color();
const LOOK = new THREE.Vector3();
const DIR = new THREE.Vector3();
const FRAME = new THREE.Vector3();
const CUSTOM_ASSET_ROOT = new URL('../assets_slimshi/custom_slimshi/', import.meta.url);

function noOpStudio() {
  return {
    attachThumbnail(host, desc) {
      if (!host) return;
      if (paintStillFigure(host, desc, 'thumb')) return;
      host.innerHTML = '';
      host.append(document.createTextNode((desc && desc.emoji) || '🎣'));
    },
    mountStage(host, desc) {
      let view = 'still';
      if (!host) return { setDescriptor() {}, setStillUrl() {}, setView(v) { view = v === '3d' ? '3d' : 'still'; }, getView() { return view; }, destroy() {} };
      host.innerHTML = '';
      const viewport = document.createElement('div');
      viewport.className = 'arm-stage-viewport';
      const still = document.createElement('div');
      still.className = 'arm-preview-still';
      viewport.append(still);
      host.append(viewport);
      host.dataset.previewView = view;
      paintStillFigure(still, desc, 'stage', { stageHost: host });
      return {
        setDescriptor(next, opts = {}) { paintStillFigure(still, next, 'stage', { ...opts, stageHost: host }); },
        setStillUrl(url, alt = '') { syncStageStillUrl(still, url, alt, host); },
        setView(v) {
          view = v === '3d' ? '3d' : 'still';
          host.dataset.previewView = view;
        },
        getView() { return view; },
        destroy() {
          if (still && still._fadeTimer) {
            clearTimeout(still._fadeTimer);
            still._fadeTimer = 0;
          }
          host.innerHTML = '';
        }
      };
    }
  };
}

function hex(color, fallback = '#e7f2fb') {
  try {
    if (typeof color === 'number') return `#${color.toString(16).padStart(6, '0')}`;
    if (typeof color === 'string' && color) return color;
  } catch (_) {}
  return fallback;
}

function lineColorForStrength(strength = 10) {
  if (strength >= 120) return 0x86e8ff;
  if (strength >= 80) return 0xffd86d;
  if (strength >= 40) return 0x58d39f;
  if (strength >= 20) return 0x6ab7ff;
  return 0xf4a7b8;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function rodBadgeLabel(theme) {
  if (!theme || !theme.id) return 'M';
  if (theme.id === 'TAI_SHORT') return '3.6-4.5m';
  if (theme.id === 'TAI_MID') return '4.8-6.3m';
  if (theme.id === 'TAI_LONG') return '6.3m+';
  return theme.id;
}

function rodCurvePreset(type = 'progressive') {
  switch (type) {
    case 'parabolic': return { s: [0.08, 0.80], c1: [0.26, 0.14], c2: [0.58, 0.10], e: [0.92, 0.82] };
    case 'round': return { s: [0.09, 0.79], c1: [0.28, 0.20], c2: [0.61, 0.16], e: [0.91, 0.80] };
    case 'supple': return { s: [0.09, 0.80], c1: [0.30, 0.26], c2: [0.64, 0.20], e: [0.92, 0.80] };
    case 'fast': return { s: [0.10, 0.80], c1: [0.40, 0.64], c2: [0.74, 0.20], e: [0.92, 0.78] };
    case 'extra-fast': return { s: [0.11, 0.81], c1: [0.50, 0.73], c2: [0.80, 0.28], e: [0.92, 0.76] };
    case 'tanago': return { s: [0.08, 0.83], c1: [0.23, 0.30], c2: [0.64, 0.24], e: [0.93, 0.81] };
    case 'cannon': return { s: [0.11, 0.81], c1: [0.46, 0.72], c2: [0.84, 0.42], e: [0.93, 0.78] };
    default: return { s: [0.10, 0.81], c1: [0.34, 0.48], c2: [0.70, 0.20], e: [0.92, 0.79] };
  }
}

function customAssetUrl(file) {
  if (!file) return '';
  try {
    return new URL(file, CUSTOM_ASSET_ROOT).href;
  } catch (_) {
    return `./assets_slimshi/custom_slimshi/${file}`;
  }
}

function formatMeters(length) {
  const n = Number(length || 0);
  if (!Number.isFinite(n) || n <= 0) return '';
  return `${n.toFixed(n < 1 ? 2 : 1)}m`;
}

export function descriptorBadges(desc = {}) {
  const meta = desc.meta || {};
  const out = { eyebrow: '', primary: '', secondary: '', curveTheme: null };
  if (desc.family === 'rod') {
    const theme = resolveRodVisualProfile({ ...(meta.rodSpec || {}), actionId: meta.actionId });
    const mode = meta.mode || 'tai';
    out.eyebrow = mode === 'sea' ? 'OFFSHORE ROD' : mode === 'lure' ? 'LURE ROD' : mode === 'fly' ? 'FLY ROD' : mode === 'ice' ? 'ICE ROD' : 'TAI ROD';
    out.primary = [formatMeters(meta.rodSpec && meta.rodSpec.length), theme && (theme.id || theme.badgeLabel || meta.actionId)].filter(Boolean).join(' · ');
    out.secondary = [meta.reelKind === 'conv' ? 'CONVENTIONAL' : meta.reelKind === 'bait' ? 'BAITCAST' : meta.reelKind === 'fly' ? 'LARGE ARBOR' : 'SPINNING', meta.lineStrength ? `${meta.lineStrength}kg` : ''].filter(Boolean).join(' · ');
    out.curveTheme = theme || null;
    return out;
  }
  if (desc.family === 'reel') {
    if (meta.stage === 'line') {
      out.eyebrow = 'LINE SPOOL';
      out.primary = (meta.lineId === 'l20' || (meta.lineId && /fluoro|fc|leader/i.test(meta.lineId)))
        ? 'FLUOROCARBON'
        : (meta.lineStrength || 0) >= 20
          ? 'PE 8X BRAID'
          : 'NYLON MONO';
      out.secondary = meta.lineStrength ? `${meta.lineStrength}kg TEST` : '';
      return out;
    }
    out.eyebrow = meta.kind === 'conv' ? 'OFFSHORE REEL' : meta.kind === 'bait' ? 'BAITCAST REEL' : meta.kind === 'fly' ? 'FLY REEL' : 'SPINNING REEL';
    out.primary = meta.kind === 'conv' ? 'DRUM FRAME' : meta.kind === 'bait' ? 'LOW PROFILE' : meta.kind === 'fly' ? 'LARGE ARBOR' : 'LONG STROKE';
    out.secondary = meta.lineStrength ? `${meta.lineStrength}kg SPOOL` : '';
    return out;
  }
  if (desc.family === 'float-rig' || desc.family === 'float') {
    out.eyebrow = 'FLOAT RIG';
    out.primary = meta.hookName || 'HERABUNA SET';
    out.secondary = desc.subtitle || '';
    return out;
  }
  if (desc.family === 'sea-rig') {
    out.eyebrow = 'OFFSHORE RIG';
    out.primary = meta.hookName || 'CIRCLE RIG';
    out.secondary = meta.sabiki ? 'SABIKI READY' : 'LIVE BAIT LEADER';
    return out;
  }
  if (desc.family === 'ice-rig') {
    out.eyebrow = 'ICE RIG';
    out.primary = meta.hookName || 'MORMYSHKA';
    out.secondary = 'SPRING BOBBER';
    return out;
  }
  if (desc.family === 'hook') {
    out.eyebrow = meta.mode === 'sea' ? 'HOOK RIG' : meta.mode === 'ice' ? 'ICE JIG' : 'HOOK DETAIL';
    out.primary = meta.hookName || desc.title || 'HOOK';
    out.secondary = meta.sabiki ? 'SABIKI' : desc.subtitle || '';
    return out;
  }
  if (desc.family === 'lure') {
    out.eyebrow = meta.lureId === 'jig' ? 'METAL JIG' : meta.lureId === 'popper' || meta.lureId === 'pencil' || meta.lureId === 'sea-popper' ? 'TOPWATER' : 'LURE';
    out.primary = desc.title || 'LURE';
    out.secondary = desc.subtitle || '';
    return out;
  }
  if (desc.family === 'fly') {
    out.eyebrow = 'STREAM FLY';
    out.primary = desc.title || 'FLY';
    out.secondary = desc.subtitle || '';
    return out;
  }
  if (desc.family === 'live-bait') {
    out.eyebrow = meta.bucket ? 'LIVE BAIT BUCKET' : 'LIVE BAIT';
    out.primary = desc.title || 'LIVE BAIT';
    out.secondary = desc.subtitle || '';
    return out;
  }
  if (desc.family === 'market') {
    out.eyebrow = 'SEAFOOD MARKET';
    out.primary = desc.title || 'SEAFOOD';
    out.secondary = desc.subtitle || '';
    return out;
  }
  if (desc.family === 'chum') {
    out.eyebrow = 'GROUNDBAIT CHUM';
    out.primary = desc.title || 'CHUM';
    out.secondary = desc.subtitle || '';
    return out;
  }
  if (desc.family === 'topups' || desc.family === 'supply') {
    out.eyebrow = desc.family === 'topups' || meta.supplyId === 'topups' ? 'ANGLER BOUNTY' : 'TACKLE SUPPLY';
    out.primary = desc.title || 'SUPPLY';
    out.secondary = desc.subtitle || '';
    return out;
  }
  if (desc.family === 'bait') {
    out.eyebrow = meta.baitId === 'bucket' ? 'AERATED BUCKET' : 'NATURAL BAIT';
    out.primary = desc.title || 'BAIT';
    out.secondary = desc.subtitle || '';
    return out;
  }
  if (desc.family === 'landing') {
    out.eyebrow = 'LANDING TOOL';
    out.primary = desc.title || 'LANDING';
    out.secondary = meta.kind === 'net' ? 'SILICONE CRADLE' : meta.kind === 'gaff' ? '316 GAFF' : meta.kind === 'harpoon' ? 'BRONZE HARPOON' : 'NET / GAFF / HARPOON';
    return out;
  }
  out.eyebrow = 'TACKLE STUDIO';
  out.primary = desc.title || '';
  out.secondary = desc.subtitle || '';
  return out;
}

const DEX_LIVE_STEMS = new Set([
  'topmouth', 'sharpbelly', 'loach', 'crucian', 'prawn',
  'sardine', 'horsemackerel', 'mackerel', 'crab', 'squid', 'scallop',
  'carp', 'grasscarp', 'bream', 'tilapia', 'bighead', 'bass', 'culter',
  'mandarin', 'snakehead', 'koi', 'goldenkoi', 'blackcarp', 'rainbow',
  'browntrout', 'char', 'salmon', 'pike', 'perch', 'walleye', 'burbot',
  'catfish', 'yellowtail', 'seabass', 'seabream', 'grouper', 'skipjack',
  'hairtail', 'bluefin', 'marlin', 'giant'
]);

function stillFileForDesc(desc = {}) {
  const meta = desc.meta || {};
  if (desc.family === 'rod') {
    if (meta.mode === 'sea') return 'gear_card_rod_sea_heavy_slimshi.jpg';
    if (meta.mode === 'lure') return 'gear_card_rod_lure_custom_slimshi.jpg';
    if (meta.mode === 'fly' || meta.mode === 'ice') return 'gear_card_rod_fly_ice_slimshi.jpg';
    return 'gear_card_rod_tai_master_slimshi.jpg';
  }
  if (desc.family === 'reel') {
    if (meta.stage === 'line') {
      if (meta.lineId === 'l20' || (meta.lineId && /fluoro|fc|leader/i.test(meta.lineId))) {
        return 'gear_card_line_fluorocarbon_leader_slimshi.jpg';
      }
      if ((meta.lineStrength || 0) >= 20) return 'gear_card_line_pe_8braid_spool_slimshi.jpg';
      return 'gear_card_line_nylon_monofilament_slimshi.jpg';
    }
    if (meta.kind === 'conv') return 'gear_card_reel_sea_saltiga_drum_slimshi.jpg';
    if (meta.kind === 'bait') return 'gear_card_reel_baitcast_antares_slimshi.jpg';
    if (meta.kind === 'fly') return 'gear_card_reel_fly_large_arbor_slimshi.jpg';
    return 'gear_card_reel_spinning_stella_slimshi.jpg';
  }
  if (desc.family === 'float-rig' || desc.family === 'float') {
    if (meta.sabiki) return 'gear_card_sea_circle_rig_slimshi.jpg';
    return 'gear_card_float_herabuna_set_slimshi.jpg';
  }
  if (desc.family === 'sea-rig') return 'gear_card_sea_circle_rig_slimshi.jpg';
  if (desc.family === 'ice-rig') return 'gear_card_ice_jig_mormyshka_slimshi.jpg';
  if (desc.family === 'hook') {
    if (meta.mode === 'sea' || meta.sabiki) return 'gear_card_sea_circle_rig_slimshi.jpg';
    if (meta.mode === 'ice') return 'gear_card_ice_jig_mormyshka_slimshi.jpg';
    if (meta.mode === 'fly') return 'gear_card_fly_dry_nymph_slimshi.jpg';
    return 'gear_card_float_herabuna_set_slimshi.jpg';
  }
  if (desc.family === 'lure') {
    if (meta.lureId === 'spinner' || meta.lureId === 'spoon') return 'gear_card_lure_spinner_spoon_slimshi.jpg';
    if (meta.lureId === 'vib' || meta.lureId === 'softbait') return 'gear_card_lure_vib_softbait_slimshi.jpg';
    if (meta.lureId === 'popper' || meta.lureId === 'pencil' || meta.lureId === 'sea-popper') return 'gear_card_lure_popper_topwater_slimshi.jpg';
    if (meta.lureId === 'jig') return 'gear_card_sea_knife_jig_slimshi.jpg';
    return 'gear_card_lure_minnow_jerkbait_slimshi.jpg';
  }
  if (desc.family === 'fly') return 'gear_card_fly_dry_nymph_slimshi.jpg';
  if (desc.family === 'chum') return 'gear_bait_corn_dough_pair_macro_slimshi.jpg';
  if (desc.family === 'topups' || (desc.family === 'supply' && meta.supplyId === 'topups')) {
    return 'buff_emblem_wealth_bounty_slimshi.jpg';
  }
  if (desc.family === 'supply') return 'gear_card_bait_live_bucket_slimshi.jpg';
  if (desc.family === 'market') {
    const mid = String(meta.marketId || meta.baitId || '').toLowerCase();
    if (DEX_LIVE_STEMS.has(mid)) return `dex_${mid}_slimshi.jpg`;
    return 'gear_card_bait_live_bucket_slimshi.jpg';
  }
  if (desc.family === 'bait') {
    if (meta.baitId === 'worm') return 'gear_bait_nightcrawler_macro_slimshi.jpg';
    if (meta.baitId === 'red') return 'gear_bait_bloodworm_cluster_macro_slimshi.jpg';
    if (meta.baitId === 'corn' || meta.baitId === 'dough' || meta.baitId === 'chum') {
      return 'gear_bait_corn_dough_pair_macro_slimshi.jpg';
    }
    if (meta.baitId && DEX_LIVE_STEMS.has(meta.baitId)) return `dex_${meta.baitId}_slimshi.jpg`;
    return 'gear_card_bait_live_bucket_slimshi.jpg';
  }
  if (desc.family === 'live-bait') {
    if (meta.liveId && DEX_LIVE_STEMS.has(meta.liveId)) return `dex_${meta.liveId}_slimshi.jpg`;
    return 'gear_card_bait_live_bucket_slimshi.jpg';
  }
  if (desc.family === 'landing') {
    if (meta.kind === 'net' || meta.kind === 'auto') return 'gear_card_tool_silicone_net_slimshi.jpg';
    return 'gear_card_tool_gaff_316_slimshi.jpg';
  }
  return 'gear_card_rod_tai_master_slimshi.jpg';
}

export function stillAssetForDescriptor(desc = {}) {
  if (!desc) return customAssetUrl('gear_card_rod_tai_master_slimshi.jpg');
  if (desc.coutureUrl) return desc.coutureUrl;
  const rawCouture = gearCoutureCardUrl({ family: desc.family, key: desc.key, ...(desc.meta || {}) });
  if (rawCouture) {
    try {
      return new URL(String(rawCouture).replace(/^\.\//, '../'), import.meta.url).href;
    } catch (_) {
      return rawCouture;
    }
  }
  const fallbackFile = stillFileForDesc(desc) || 'gear_card_rod_tai_master_slimshi.jpg';
  return customAssetUrl(fallbackFile);
}

export function buildCurveBadge(theme) {
  if (!theme) return null;
  const curve = rodCurvePreset(theme.badgeCurve);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 24');
  svg.setAttribute('aria-hidden', 'true');
  const glow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const d = `M ${curve.s[0] * 64} ${curve.s[1] * 24} C ${curve.c1[0] * 64} ${curve.c1[1] * 24}, ${curve.c2[0] * 64} ${curve.c2[1] * 24}, ${curve.e[0] * 64} ${curve.e[1] * 24}`;
  glow.setAttribute('d', d);
  glow.setAttribute('fill', 'none');
  glow.setAttribute('stroke', theme.badgeGlow || 'rgba(47,111,174,.32)');
  glow.setAttribute('stroke-width', '5');
  glow.setAttribute('stroke-linecap', 'round');
  glow.setAttribute('opacity', '0.28');
  line.setAttribute('d', d);
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', '#2a6aa6');
  line.setAttribute('stroke-width', '2.2');
  line.setAttribute('stroke-linecap', 'round');
  svg.append(glow, line);
  return svg;
}

export function studioToneForUrl(url) {
  const s = String(url || '');
  return (s.includes('gold_sode') || s.includes('night_luminous')) ? 'slate' : 'light';
}

function syncStageStillUrl(stillHost, nextSrc, altText = '', stageHost = null) {
  if (!stillHost || !nextSrc) return false;
  const tone = studioToneForUrl(nextSrc);
  stillHost.dataset.studioTone = tone;
  if (stageHost) stageHost.dataset.studioTone = tone;

  let prevImg = stillHost.querySelector(':scope > img.arm-preview-still-prev');
  let currImg = stillHost.querySelector(':scope > img.arm-preview-still-img');
  if (!prevImg || !currImg) {
    stillHost.innerHTML = '';
    prevImg = document.createElement('img');
    prevImg.className = 'arm-preview-still-prev';
    prevImg.alt = '';
    prevImg.decoding = 'async';
    prevImg.setAttribute('aria-hidden', 'true');
    currImg = document.createElement('img');
    currImg.className = 'arm-preview-still-img';
    currImg.decoding = 'async';
    currImg.loading = 'eager';
    stillHost.append(prevImg, currImg);
  }

  const prevSrc = stillHost._lastSrc || '';
  currImg.alt = altText || 'gear showcase';
  if (prevSrc && prevSrc === nextSrc && currImg.getAttribute('src') === nextSrc) {
    return true;
  }

  if (stillHost._fadeTimer) {
    clearTimeout(stillHost._fadeTimer);
    stillHost._fadeTimer = 0;
  }

  if (prevSrc && prevSrc !== nextSrc) {
    if (prevImg.getAttribute('src') !== prevSrc) prevImg.src = prevSrc;
    prevImg.classList.add('is-visible');
    currImg.classList.remove('is-entering');
    currImg.style.animation = 'none';
    currImg.src = nextSrc;
    void currImg.offsetWidth;
    currImg.style.animation = '';
    currImg.classList.add('is-entering');
    const clearPrev = () => {
      prevImg.classList.remove('is-visible');
    };
    stillHost._fadeTimer = setTimeout(() => {
      stillHost._fadeTimer = 0;
      if (currImg.complete && currImg.naturalWidth > 0) clearPrev();
      else currImg.addEventListener('load', clearPrev, { once: true });
    }, 285);
  } else {
    if (currImg.getAttribute('src') !== nextSrc) currImg.src = nextSrc;
    if (!prevSrc) prevImg.classList.remove('is-visible');
  }
  stillHost._lastSrc = nextSrc;
  return true;
}

function paintStillFigure(host, desc, variant = 'thumb', opts = {}) {
  if (!host || !desc) return false;
  const src = desc.coutureUrl || stillAssetForDescriptor(desc);
  if (!src) return false;
  host.style.setProperty('--arm-preview-accent', hex(desc.accent));
  if (variant === 'stage') {
    return syncStageStillUrl(host, src, desc.title || 'gear showcase', opts.stageHost || host.closest('.arm-preview-canvas-wrap'));
  }
  const tone = studioToneForUrl(src);
  host.dataset.studioTone = tone;
  let img = host.querySelector(':scope > img.arm-gear-art');
  if (!img) {
    host.innerHTML = '';
    img = document.createElement('img');
    img.decoding = 'async';
    img.loading = 'lazy';
    img.className = 'arm-gear-art';
    host.append(img);
  }
  img.alt = desc.title || 'gear showcase';
  if (img.getAttribute('src') !== src) img.src = src;
  return true;
}

function drawRodActionBadge(ctx, desc, width, height) {
  const meta = desc && desc.meta ? desc.meta : {};
  const theme = resolveRodVisualProfile({ ...(meta.rodSpec || {}), actionId: meta.actionId });
  if (!theme) return;
  const boxW = Math.round(width * 0.24);
  const boxH = Math.round(height * 0.34);
  const x = width - boxW - 10;
  const y = 10;
  const r = 16;
  ctx.save();
  const grad = ctx.createLinearGradient(x, y, x, y + boxH);
  grad.addColorStop(0, 'rgba(10,18,28,0.82)');
  grad.addColorStop(1, 'rgba(20,36,52,0.62)');
  drawRoundedRect(ctx, x, y, boxW, boxH, r);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = theme.badgeColor || '#cde9ff';
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.globalAlpha = 1;
  const curve = rodCurvePreset(theme.badgeCurve);
  const px = (u) => x + u * boxW;
  const py = (v) => y + v * boxH;
  ctx.beginPath();
  ctx.moveTo(px(curve.s[0]), py(curve.s[1]));
  ctx.bezierCurveTo(px(curve.c1[0]), py(curve.c1[1]), px(curve.c2[0]), py(curve.c2[1]), px(curve.e[0]), py(curve.e[1]));
  ctx.strokeStyle = theme.badgeGlow || 'rgba(255,255,255,.92)';
  ctx.lineWidth = 6;
  ctx.globalAlpha = 0.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(px(curve.s[0]), py(curve.s[1]));
  ctx.bezierCurveTo(px(curve.c1[0]), py(curve.c1[1]), px(curve.c2[0]), py(curve.c2[1]), px(curve.e[0]), py(curve.e[1]));
  ctx.strokeStyle = theme.badgeColor || '#dff4ff';
  ctx.lineWidth = 2.4;
  ctx.globalAlpha = 1;
  ctx.stroke();
  ctx.fillStyle = '#f6fbff';
  ctx.font = `700 ${Math.max(14, Math.round(boxH * 0.24))}px Inter, Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(rodBadgeLabel(theme), x + boxW * 0.5, y + boxH - 12);
  ctx.restore();
}

function metalMat(color, opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: opts.metalness != null ? opts.metalness : 0.92,
    roughness: opts.roughness != null ? opts.roughness : 0.22,
    clearcoat: opts.clearcoat != null ? opts.clearcoat : 0.85,
    clearcoatRoughness: opts.clearcoatRoughness != null ? opts.clearcoatRoughness : 0.08
  });
}

function softPlasticMat(color) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 0.84, clearcoatRoughness: 0.14 });
}

function makeTreble(scale = 1, color = 0xb9c2ce) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const hk = hookMesh(0.55 * scale);
    hk.rotation.set(Math.PI / 2, i * (Math.PI * 2 / 3), 0);
    hk.traverse((node) => {
      if (node.isMesh) node.material = metalMat(color, { roughness: 0.26 });
    });
    g.add(hk);
  }
  return g;
}

function makeHookCurve({ wire = 0.032, shank = 0.72, gape = 0.42, bend = 0.32, pointLift = 0.18, color = 0xbec5ce } = {}) {
  const pts = [
    new THREE.Vector3(-shank * 0.52, shank * 0.48, 0),
    new THREE.Vector3(-shank * 0.48, shank * 0.08, 0),
    new THREE.Vector3(-gape * 0.34, -bend * 0.28, 0),
    new THREE.Vector3(gape * 0.10, -bend * 0.42, 0),
    new THREE.Vector3(gape * 0.30, -bend * 0.12, 0),
    new THREE.Vector3(gape * 0.24, pointLift, 0)
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const hook = new THREE.Mesh(new THREE.TubeGeometry(curve, 56, wire, 10, false), metalMat(color, { roughness: 0.24 }));
  const eye = new THREE.Mesh(new THREE.TorusGeometry(wire * 2.1, wire * 0.48, 8, 20), metalMat(color, { roughness: 0.2 }));
  eye.position.set(-shank * 0.53, shank * 0.55, 0);
  const point = new THREE.Mesh(new THREE.ConeGeometry(wire * 1.1, wire * 4.4, 8), metalMat(color, { roughness: 0.18 }));
  point.rotation.z = -0.26;
  point.position.set(gape * 0.26, pointLift + wire * 1.1, 0);
  const g = new THREE.Group();
  g.add(hook, eye, point);
  return g;
}

function hookStyleFromMeta(meta = {}) {
  const tag = `${meta.mode || ''} ${meta.hookId || ''} ${meta.hookName || ''}`.toLowerCase();
  if (meta.mode === 'sea') return meta.sabiki ? 'sabiki' : 'circle';
  if (meta.mode === 'ice') return 'ice';
  if (tag.includes('sabiki') || tag.includes('串')) return 'sabiki';
  if (tag.includes('圆') || tag.includes('circle')) return 'circle';
  if (tag.includes('关东') || tag.includes('kanto')) return 'kanto';
  if (tag.includes('伊势尼') || tag.includes('iseni')) return 'iseni';
  return 'sode';
}

function buildHookObject(meta = {}, scale = 1) {
  const style = hookStyleFromMeta(meta);
  if (style === 'sabiki') {
    const g = new THREE.Group();
    const lineMat = new THREE.LineBasicMaterial({ color: 0x4b7ba8, transparent: true, opacity: 0.78 });
    for (let i = 0; i < 6; i++) {
      const y = 0.46 - i * 0.18;
      const branch = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.02, y + 0.08, 0), new THREE.Vector3(0.16, y, 0.03)]);
      g.add(new THREE.Line(branch, lineMat));
      const hk = makeHookCurve({ wire: 0.018, shank: 0.26, gape: 0.18, bend: 0.18, pointLift: 0.08, color: 0xd7b654 });
      hk.rotation.z = -0.28;
      hk.position.set(0.2, y - 0.03, 0.03);
      const skin = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.12, 10), new THREE.MeshPhysicalMaterial({ color: 0xf7bfd1, roughness: 0.54, clearcoat: 0.22 }));
      skin.rotation.z = -1.05;
      skin.position.set(0.11, y + 0.01, 0.04);
      g.add(hk, skin);
    }
    return g.scale.setScalar(scale), g;
  }
  if (style === 'circle') {
    const g = new THREE.Group();
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xcaf76f, emissive: 0x94d94e, emissiveIntensity: 0.36, roughness: 0.2, clearcoat: 0.8 }));
    bead.position.set(-0.14, 0.18, 0);
    const snell = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.32, 0.34, 0), new THREE.Vector3(-0.10, 0.22, 0), new THREE.Vector3(0.08, 0.12, 0)]);
    g.add(new THREE.Line(snell, new THREE.LineBasicMaterial({ color: 0xc03c32, linewidth: 2 })));
    const hook = circleHook(Math.max(0.74, scale * 0.88));
    hook.rotation.set(0.2, -0.62, 0.18);
    g.add(bead, hook);
    return g;
  }
  if (style === 'ice') {
    const g = new THREE.Group();
    const jig = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 14), new THREE.MeshPhysicalMaterial({ color: 0xf08b28, roughness: 0.16, metalness: 0.7, clearcoat: 0.86 }));
    jig.scale.set(0.88, 1.16, 0.88);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), new THREE.MeshPhysicalMaterial({ color: 0xff4a3e, roughness: 0.08, clearcoat: 1 }));
    dot.position.set(0.03, 0.03, 0.09);
    const hook = makeHookCurve({ wire: 0.022, shank: 0.18, gape: 0.13, bend: 0.12, pointLift: 0.06, color: 0x78838f });
    hook.rotation.z = -0.86;
    hook.position.set(0.03, -0.05, 0);
    g.add(jig, dot, hook);
    g.scale.setScalar(scale);
    return g;
  }
  const params = style === 'iseni'
    ? { wire: 0.040, shank: 0.62, gape: 0.46, bend: 0.38, pointLift: 0.18, color: 0x23272d }
    : style === 'kanto'
      ? { wire: 0.032, shank: 0.76, gape: 0.34, bend: 0.24, pointLift: 0.24, color: 0x68707a }
      : { wire: 0.024, shank: 0.80, gape: 0.26, bend: 0.22, pointLift: 0.19, color: 0xd5c26f };
  const hook = makeHookCurve(params);
  hook.scale.setScalar(scale);
  return hook;
}

function makeMinnowPreview() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.72, 10, 18), new THREE.MeshPhysicalMaterial({ color: 0xa5d4ec, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0.38 }));
  body.rotation.z = Math.PI / 2;
  body.scale.set(1.0, 0.72, 0.72);
  const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.68, 8, 16), new THREE.MeshPhysicalMaterial({ color: 0x4b6986, roughness: 0.24, clearcoat: 0.9 }));
  back.rotation.z = Math.PI / 2;
  back.scale.set(1.02, 0.34, 0.64);
  back.position.y = 0.08;
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.018), new THREE.MeshPhysicalMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.7, roughness: 0.06, transmission: 0.4 }));
  lip.rotation.set(0.2, 0.34, 0.28);
  lip.position.set(0.42, -0.04, 0.02);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 4), new THREE.MeshPhysicalMaterial({ color: 0xe7f4fb, transparent: true, opacity: 0.66, roughness: 0.16, side: THREE.DoubleSide }));
  tail.rotation.z = -Math.PI / 2;
  tail.position.set(-0.48, 0, 0);
  const bellyTreble = makeTreble(0.46, 0xbcc7d2); bellyTreble.position.set(-0.04, -0.18, 0);
  const tailTreble = makeTreble(0.40, 0xbcc7d2); tailTreble.position.set(-0.34, -0.14, 0);
  g.add(body, back, lip, tail, bellyTreble, tailTreble);
  return g;
}

function makePopperPreview() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.64, 10, 18), new THREE.MeshPhysicalMaterial({ color: 0xe8eef2, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06 }));
  body.rotation.z = Math.PI / 2;
  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.15, 0.14, 26, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xe54432, roughness: 0.18, clearcoat: 0.84 }));
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0.37, 0, 0);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 4), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, roughness: 0.24 }));
  tail.rotation.z = -Math.PI / 2;
  tail.position.set(-0.42, 0.02, 0);
  const feather = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 6), new THREE.MeshPhysicalMaterial({ color: 0xff6a5c, roughness: 0.4 }));
  feather.rotation.z = -Math.PI / 2;
  feather.position.set(-0.52, -0.03, 0);
  const bellyTreble = makeTreble(0.5, 0xc8d1d8); bellyTreble.position.set(-0.02, -0.22, 0);
  const tailTreble = makeTreble(0.42, 0xc8d1d8); tailTreble.position.set(-0.31, -0.17, 0);
  g.add(body, mouth, tail, feather, bellyTreble, tailTreble);
  return g;
}

function makeSpinnerPreview() {
  const g = new THREE.Group();
  const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.38, -0.18, 0),
    new THREE.Vector3(-0.12, 0.18, 0),
    new THREE.Vector3(0.14, 0.38, 0),
    new THREE.Vector3(0.42, 0.14, 0)
  ]), 48, 0.016, 8, false), metalMat(0xcfd6df, { roughness: 0.18 }));
  const blade = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 14), metalMat(0xf4d16e, { roughness: 0.14 }));
  blade.scale.set(0.62, 1.24, 0.20);
  blade.rotation.z = 0.44;
  blade.position.set(0.10, 0.32, 0);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.10, 16, 12), metalMat(0xc57a52, { roughness: 0.24 }));
  body.position.set(-0.12, -0.02, 0);
  const skirtMat = new THREE.MeshPhysicalMaterial({ color: 0xa2d77a, roughness: 0.64, clearcoat: 0.16, side: THREE.DoubleSide });
  for (let i = 0; i < 10; i++) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.22), skirtMat);
    strip.position.set(-0.30, -0.18, 0);
    strip.rotation.set(0, i * 0.62, 0.2);
    g.add(strip);
  }
  const hook = makeHookCurve({ wire: 0.026, shank: 0.30, gape: 0.22, bend: 0.20, pointLift: 0.09, color: 0x525a63 });
  hook.rotation.z = -1.0;
  hook.position.set(-0.28, -0.24, 0);
  g.add(wire, blade, body, hook);
  return g;
}

function makeSpoonPreview() {
  const g = new THREE.Group();
  const spoon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), metalMat(0xd7a85a, { roughness: 0.14 }));
  spoon.scale.set(1.26, 0.22, 0.62);
  spoon.rotation.set(0.26, -0.22, 0.58);
  const tailTreble = makeTreble(0.48, 0xbcc7d3);
  tailTreble.position.set(-0.29, -0.18, 0);
  g.add(spoon, tailTreble);
  return g;
}

function makeVibPreview() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.08), new THREE.MeshPhysicalMaterial({ color: 0xa9bbc8, roughness: 0.18, metalness: 0.62, clearcoat: 0.92 }));
  body.geometry.translate(0.02, 0, 0);
  body.rotation.z = -0.12;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.09), new THREE.MeshPhysicalMaterial({ color: 0x4f5d6e, roughness: 0.18, clearcoat: 0.82 }));
  back.position.y = 0.11;
  back.rotation.z = -0.12;
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 8, 18), metalMat(0xcad3dc, { roughness: 0.16 }));
  eye.position.set(0.08, 0.18, 0);
  const bellyTreble = makeTreble(0.42, 0xc0cad3); bellyTreble.position.set(-0.02, -0.22, 0);
  const tailTreble = makeTreble(0.38, 0xc0cad3); tailTreble.position.set(-0.26, -0.18, 0);
  g.add(body, back, eye, bellyTreble, tailTreble);
  return g;
}

function makeSoftbaitPreview() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.58, 6, 12), softPlasticMat(0x7d7a4f));
  body.rotation.z = Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.008, 6, 18), new THREE.MeshPhysicalMaterial({ color: 0xd9cf70, roughness: 0.42, clearcoat: 0.2 }));
    rib.rotation.y = Math.PI / 2;
    rib.position.x = -0.16 + i * 0.08;
    g.add(rib);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 12), softPlasticMat(0xc9bb6a));
  tail.scale.set(0.56, 0.18, 1.0);
  tail.position.set(-0.42, 0, 0);
  const hook = makeHookCurve({ wire: 0.024, shank: 0.44, gape: 0.26, bend: 0.22, pointLift: 0.10, color: 0x3d4046 });
  hook.rotation.z = -0.4;
  hook.position.set(0.06, -0.04, 0);
  const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.02, 0.18, 18), metalMat(0x4a4b50, { roughness: 0.18 }));
  bullet.rotation.z = Math.PI / 2;
  bullet.position.set(0.34, 0.05, 0);
  g.add(body, tail, hook, bullet);
  return g;
}

function makeJigPreview() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.10), metalMat(0xd7e3ef, { roughness: 0.12 }));
  body.rotation.set(0.16, 0.18, -0.32);
  const stripeMat = new THREE.MeshPhysicalMaterial({ color: 0xfff48a, emissive: 0xd8d05a, emissiveIntensity: 0.16, roughness: 0.2, clearcoat: 0.7 });
  for (let i = 0; i < 4; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.23, 0.104), stripeMat);
    stripe.position.set(-0.22 + i * 0.15, 0, 0.004);
    stripe.rotation.copy(body.rotation);
    g.add(stripe);
  }
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 16), metalMat(0xc9b468, { roughness: 0.18 }));
  cord.position.set(0.28, 0.12, 0);
  const doubleHook = makeTreble(0.30, 0xc1cad3);
  doubleHook.position.set(0.37, 0.02, 0);
  g.add(body, cord, doubleHook);
  return g;
}

function makePencilPreview() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.84, 8, 18), new THREE.MeshPhysicalMaterial({ color: 0xc7d7e3, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 }));
  body.rotation.z = Math.PI / 2;
  body.scale.set(1.1, 0.6, 0.6);
  const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.80, 8, 18), new THREE.MeshPhysicalMaterial({ color: 0x6485a6, roughness: 0.24, clearcoat: 0.86 }));
  back.rotation.z = Math.PI / 2;
  back.scale.set(1.12, 0.22, 0.64);
  back.position.y = 0.07;
  const bellyTreble = makeTreble(0.44, 0xc1cbd4); bellyTreble.position.set(-0.06, -0.16, 0);
  const tailTreble = makeTreble(0.40, 0xc1cbd4); tailTreble.position.set(-0.34, -0.12, 0);
  g.add(body, back, bellyTreble, tailTreble);
  return g;
}

function buildLureObject(lureId = 'minnow') {
  switch (lureId) {
    case 'minnow': return makeMinnowPreview();
    case 'popper':
    case 'sea-popper': return makePopperPreview();
    case 'spinner': return makeSpinnerPreview();
    case 'spoon': return makeSpoonPreview();
    case 'vib': return makeVibPreview();
    case 'softbait': return makeSoftbaitPreview();
    case 'jig': return makeJigPreview();
    case 'pencil': return makePencilPreview();
    default: return createLure(lureId || 'minnow');
  }
}

function buildLineSpoolDisplay(meta = {}) {
  const kg = meta.lineStrength || 10;
  const g = new THREE.Group();
  let flangeColor = 0xb9c8d6;
  let lineColor = lineColorForStrength(kg);
  let width = 0.44;
  let radius = 0.34;
  let arbor = 0.12;
  let sidePorts = 10;
  let leaderStyle = 'none';
  if (kg <= 4) {
    flangeColor = 0xcfe8f6;
    lineColor = 0xbfe9ff;
    width = 0.34;
    radius = 0.28;
    arbor = 0.10;
  } else if (kg <= 10) {
    flangeColor = 0xc8b38a;
    lineColor = kg <= 6 ? 0xd7b15b : 0x66c78e;
    width = 0.38;
    radius = 0.30;
    arbor = 0.105;
  } else if (kg <= 25) {
    flangeColor = 0x3c4651;
    lineColor = 0xe7f26d;
    width = 0.44;
    radius = 0.34;
    arbor = 0.11;
    sidePorts = 14;
    leaderStyle = 'pe';
  } else {
    flangeColor = 0x174d7b;
    lineColor = 0xdca448;
    width = 0.52;
    radius = 0.39;
    arbor = 0.13;
    sidePorts = 16;
    leaderStyle = 'offshore';
  }
  const flangeMat = metalMat(flangeColor, { roughness: 0.18 });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(arbor, arbor, width, 28), flangeMat);
  core.rotation.z = Math.PI / 2;
  const sideGeo = new THREE.CylinderGeometry(radius, radius * 0.94, 0.028, 28);
  for (const x of [-width * 0.5, width * 0.5]) {
    const side = new THREE.Mesh(sideGeo, flangeMat);
    side.rotation.z = Math.PI / 2;
    side.position.x = x;
    g.add(side);
  }
  const wraps = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.92, radius * 0.92, width * 0.86, 28), new THREE.MeshPhysicalMaterial({ color: lineColor, roughness: kg > 10 ? 0.55 : 0.28, clearcoat: kg > 10 ? 0.1 : 0.62 }));
  wraps.rotation.z = Math.PI / 2;
  g.add(core, wraps);
  if (kg > 10) {
    const peBands = kg > 25
      ? [0xd8902f, 0xc74e35, 0xd8902f]
      : [0xe8f06f, 0x5bc5ff, 0xff7c6a, 0xffffff, 0x69d36d];
    peBands.forEach((col, i) => {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.925, radius * 0.925, width * 0.10, 24), new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.52, clearcoat: 0.08 }));
      band.rotation.z = Math.PI / 2;
      band.position.x = -width * 0.24 + i * (width * 0.12);
      g.add(band);
    });
  }
  for (let i = 0; i < sidePorts; i++) {
    const a = (i / sidePorts) * Math.PI * 2;
    const port = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.032, 10), new THREE.MeshStandardMaterial({ color: 0x11161c, roughness: 0.84 }));
    port.rotation.z = Math.PI / 2;
    port.position.set(0, Math.cos(a) * radius * 0.74, Math.sin(a) * radius * 0.74);
    g.add(port);
  }
  if (leaderStyle !== 'none') {
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 27) * Math.PI * 1.8;
      pts.push(new THREE.Vector3(0.18 + i * 0.015, Math.cos(a) * 0.04, Math.sin(a) * 0.04));
    }
    const leader = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, leaderStyle === 'offshore' ? 0.014 : 0.009, 8, false), new THREE.MeshPhysicalMaterial({ color: leaderStyle === 'offshore' ? 0xc1c7d0 : 0xdde8f0, roughness: 0.28, metalness: leaderStyle === 'offshore' ? 0.12 : 0.02, clearcoat: 0.5 }));
    leader.position.set(width * 0.4, 0.1, 0);
    g.add(leader);
    if (leaderStyle === 'pe') {
      const swivel = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 6, 16), metalMat(0xcbd1d9, { roughness: 0.18 }));
      swivel.position.set(width * 0.62, 0.13, 0);
      g.add(swivel);
    } else {
      const bite = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.16, 12), metalMat(0x7f8e9b, { roughness: 0.18 }));
      bite.rotation.z = 0.34;
      bite.position.set(width * 0.58, 0.10, 0);
      g.add(bite);
    }
  }
  return g;
}

function buildLiveBaitObject(meta = {}) {
  const live = meta.liveLook ? buildFish(meta.liveLook, { detail: 0.72 }) : makeBaitObject(meta.baitId);
  const g = new THREE.Group();
  live.rotation.y = 0.64;
  live.scale.setScalar(0.58);
  g.add(live);
  return g;
}

function makeLandingAutoRack() {
  const g = new THREE.Group();
  const net = createLandingNet();
  net.setLength(1.58);
  net.update(0, 0, { sway: 0.12, wet: 0 });
  net.root.scale.setScalar(0.54);
  net.root.rotation.set(0.26, 0.86, 0.06);
  net.root.position.set(-0.42, -0.02, 0.08);
  const gaff = createSeaGaff().root;
  gaff.scale.setScalar(0.58);
  gaff.rotation.set(0.22, 0.82, -0.08);
  gaff.position.set(0.02, 0.0, 0.02);
  const harpoon = createHarpoonRig().root;
  harpoon.scale.setScalar(0.56);
  harpoon.rotation.set(0.16, 0.72, -0.12);
  harpoon.position.set(0.42, 0.03, -0.04);
  g.add(net.root, gaff, harpoon);
  return g;
}

function createCycloramaTexture() {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 160;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const lin = ctx.createLinearGradient(0, 0, 0, cv.height);
  lin.addColorStop(0.0, '#f3f6fa');
  lin.addColorStop(0.56, '#ebf0f5');
  lin.addColorStop(1.0, '#e1e7ee');
  ctx.fillStyle = lin;
  ctx.fillRect(0, 0, cv.width, cv.height);
  const rad = ctx.createRadialGradient(cv.width * 0.5, cv.height * 0.42, 12, cv.width * 0.5, cv.height * 0.46, cv.width * 0.62);
  rad.addColorStop(0.0, 'rgba(255, 255, 255, 0.34)');
  rad.addColorStop(0.68, 'rgba(235, 240, 245, 0.06)');
  rad.addColorStop(1.0, 'rgba(212, 220, 230, 0.14)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, cv.width, cv.height);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftShadowTexture() {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(24, 42, 62, 0.21)');
  grad.addColorStop(0.40, 'rgba(34, 54, 76, 0.10)');
  grad.addColorStop(0.74, 'rgba(46, 68, 92, 0.03)');
  grad.addColorStop(1.0, 'rgba(46, 68, 92, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createEnvironmentMap(renderer) {
  const envScene = new THREE.Scene();
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(8, 32, 20),
    new THREE.MeshBasicMaterial({ color: 0xf7f9fc, side: THREE.BackSide })
  );
  envScene.add(shell);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 64),
    new THREE.MeshBasicMaterial({ color: 0xe6ebf1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.05;
  envScene.add(floor);

  const keySoftbox = new THREE.Mesh(
    new THREE.PlaneGeometry(5.1, 3.2),
    new THREE.MeshBasicMaterial({ color: 0xfffdf8 })
  );
  keySoftbox.position.set(0.32, 1.28, 2.8);
  envScene.add(keySoftbox);

  const warmKick = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 2.3),
    new THREE.MeshBasicMaterial({ color: 0xfbe3c2 })
  );
  warmKick.position.set(2.35, 0.88, -0.68);
  warmKick.rotation.y = -0.94;
  envScene.add(warmKick);

  const coolFill = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 2.4),
    new THREE.MeshBasicMaterial({ color: 0xc2e2ff })
  );
  coolFill.position.set(-2.45, 0.36, -0.55);
  coolFill.rotation.y = 0.88;
  envScene.add(coolFill);

  const rimStripL = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 2.95),
    new THREE.MeshBasicMaterial({ color: 0xeaf6ff })
  );
  rimStripL.position.set(-3.05, 0.86, 0.46);
  rimStripL.rotation.y = 1.26;
  envScene.add(rimStripL);

  const rimStripR = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 2.95),
    new THREE.MeshBasicMaterial({ color: 0xfff7ea })
  );
  rimStripR.position.set(3.08, 0.68, 0.18);
  rimStripR.rotation.y = -1.2;
  envScene.add(rimStripR);

  const ceilingGlow = new THREE.Mesh(
    new THREE.CircleGeometry(1.9, 44),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.98 })
  );
  ceilingGlow.position.set(0, 2.62, -0.14);
  ceilingGlow.rotation.x = Math.PI / 2;
  envScene.add(ceilingGlow);

  envScene.add(new THREE.HemisphereLight(0xffffff, 0xd8e8f8, 1.42));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(envScene, 0.042).texture;
  pmrem.dispose();
  return env;
}

function createBackdrop(scene) {
  const shadowTex = createSoftShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    depthWrite: false
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.85), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.52;
  scene.add(shadow);
  return { shadow };
}

function makeLights(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd4e6f7, 1.32);
  scene.add(hemi);

  const key = new THREE.SpotLight(0xfff8ed, 4.45, 0, 0.72, 0.46, 1.02);
  key.position.set(2.15, 2.55, 2.85);
  key.target.position.set(0.04, 0.02, 0.0);
  scene.add(key, key.target);

  const skyRim = new THREE.SpotLight(0xc2e4ff, 3.35, 0, 0.76, 0.38, 1.02);
  skyRim.position.set(-2.42, 1.68, -2.12);
  skyRim.target.position.set(0.12, 0.06, 0.0);
  scene.add(skyRim, skyRim.target);

  const fill = new THREE.PointLight(0xd9eeff, 2.1, 9.5, 1.75);
  fill.position.set(-1.35, 0.48, 2.1);
  scene.add(fill);

  const warmAccent = new THREE.PointLight(0xffe1b8, 1.35, 7.2, 1.9);
  warmAccent.position.set(1.24, -0.18, 1.56);
  scene.add(warmAccent);

  const bounce = new THREE.PointLight(0xf3f9ff, 0.95, 6.2, 2.0);
  bounce.position.set(0, -0.92, 1.15);
  scene.add(bounce);
}

function tunePreviewMaterials(root, renderer) {
  const maxAnisotropy = Math.max(8, (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy && renderer.capabilities.getMaxAnisotropy()) || 8);
  root.traverse((node) => {
    const mats = node && node.material
      ? (Array.isArray(node.material) ? node.material : [node.material])
      : [];
    mats.forEach((mat) => {
      if (!mat) return;
      if (typeof mat.envMapIntensity === 'number') mat.envMapIntensity = Math.max(mat.envMapIntensity, 1.18);
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'alphaMap', 'emissiveMap']) {
        const tex = mat[key];
        if (tex && typeof tex.anisotropy === 'number' && tex.anisotropy < maxAnisotropy) {
          tex.anisotropy = maxAnisotropy;
          tex.needsUpdate = true;
        }
      }
      mat.needsUpdate = true;
    });
  });
}

function disposePreviewObject(root) {
  root.traverse((node) => {
    if (node.geometry && typeof node.geometry.dispose === 'function') node.geometry.dispose();
    if (!node.material) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    mats.forEach((mat) => {
      if (mat && typeof mat.dispose === 'function') mat.dispose();
    });
  });
}

function updateBackdrop(backdrop, desc, built, normalized) {
  if (!backdrop || !backdrop.shadow || !normalized) return;
  const frame = normalized.frameSize || normalized.fullSize || FRAME.set(1, 1, 1);
  const footprint = Math.max(0.68, Math.min(1.88, Math.max(frame.x, frame.z * 1.12)));
  const stretch = desc.family === 'rod' || desc.family === 'landing' ? 1.24 : 1;
  const shadowW = THREE.MathUtils.clamp(footprint * stretch, 0.84, 2.15);
  const shadowH = shadowW * (desc.family === 'rod' ? 0.38 : 0.56);
  backdrop.shadow.scale.set(shadowW, shadowH, 1);
}

function addSoftLine(group, from, to, color = 0x5280ac, opacity = 0.78) {
  const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
  group.add(line);
}

function makeCornKernel(col = 0xf7d45f) {
  const mat = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.28, clearcoat: 0.58 });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), mat);
  mesh.scale.set(1.1, 0.84, 0.78);
  return mesh;
}

function makeWormGroup(count = 3, color = 0xb05b49, glow = 0xd88b74) {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.54,
    clearcoat: 0.65,
    emissive: glow,
    emissiveIntensity: 0.06
  });
  for (let i = 0; i < count; i++) {
    const pts = [
      new THREE.Vector3(-0.34, 0.02 * i, -0.07 + i * 0.06),
      new THREE.Vector3(-0.08, 0.12 + i * 0.015, 0.08),
      new THREE.Vector3(0.16, -0.03 + i * 0.02, -0.05),
      new THREE.Vector3(0.34, 0.04 - i * 0.02, 0.1)
    ];
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, 0.038, 7, false), mat);
    mesh.rotation.y = i * 0.55 - 0.35;
    mesh.position.y = (i - 1) * 0.06;
    g.add(mesh);
  }
  return g;
}

function makeDoughBall() {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xe6c39a, roughness: 0.86, clearcoat: 0.18 });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 2), mat);
  const pos = mesh.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const s = 0.92 + (((i * 7) % 5) * 0.03);
    pos.setXYZ(i, pos.getX(i) * s, pos.getY(i) * (0.96 + (i % 3) * 0.03), pos.getZ(i) * (0.94 + (i % 4) * 0.02));
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  return mesh;
}

function makeBloodworms() {
  const g = new THREE.Group();
  const worm = makeWormGroup(5, 0xb6202c, 0xff7582);
  worm.scale.setScalar(0.65);
  g.add(worm);
  return g;
}

function makeSimpleFishBody(colorA = 0xa9d0ef, colorB = 0xffffff) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorA,
    roughness: 0.34,
    clearcoat: 0.82,
    clearcoatRoughness: 0.12,
    iridescence: 0.38
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 26, 18), bodyMat);
  body.scale.set(1.7, 0.88, 0.64);
  g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.29, 22, 16), new THREE.MeshPhysicalMaterial({ color: colorB, roughness: 0.24, clearcoat: 0.82 }));
  belly.scale.set(1.4, 0.46, 0.54);
  belly.position.set(0.03, -0.12, 0);
  g.add(belly);
  const finMat = new THREE.MeshPhysicalMaterial({ color: 0xeaf4fd, transparent: true, opacity: 0.62, roughness: 0.2, side: THREE.DoubleSide });
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 3), finMat);
  tail.rotation.z = Math.PI / 2;
  tail.rotation.y = Math.PI / 2;
  tail.position.set(-0.77, 0, 0);
  g.add(tail);
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 3), finMat);
  dorsal.position.set(-0.05, 0.22, 0);
  dorsal.rotation.z = Math.PI;
  g.add(dorsal);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), new THREE.MeshPhysicalMaterial({ color: 0x111111, roughness: 0.08, clearcoat: 1 }));
  for (const side of [-1, 1]) {
    const e = eye.clone();
    e.position.set(0.46, 0.04, side * 0.15);
    g.add(e);
  }
  return g;
}

function makeBucketWithContents(kind = 'live') {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.38, 0.58, 28, 1, true),
    new THREE.MeshPhysicalMaterial({ color: 0xdfe9f0, transparent: true, opacity: 0.9, roughness: 0.22, transmission: 0.18, thickness: 0.18, clearcoat: 0.85 })
  );
  g.add(shell);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.028, 8, 30), new THREE.MeshPhysicalMaterial({ color: 0x9bb0c6, roughness: 0.2, metalness: 0.42 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.3;
  g.add(rim);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.31, 0.18, 28), new THREE.MeshPhysicalMaterial({ color: 0x86d7ff, transparent: true, opacity: 0.46, roughness: 0.08, transmission: 0.48 }));
  water.position.y = 0.15;
  g.add(water);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.012, 6, 24, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8598aa, metalness: 0.68, roughness: 0.24 }));
  handle.rotation.z = Math.PI;
  handle.position.y = 0.29;
  g.add(handle);

  if (kind === 'live') {
    const fish = makeSimpleFishBody(0xc8d9e7, 0xfbfbff);
    fish.scale.setScalar(0.36);
    fish.rotation.y = 0.55;
    fish.position.set(-0.04, 0.12, 0.04);
    g.add(fish);
    const fish2 = makeSimpleFishBody(0xb8d89f, 0xf7fff1);
    fish2.scale.setScalar(0.28);
    fish2.rotation.y = -0.78;
    fish2.position.set(0.08, 0.08, -0.07);
    g.add(fish2);
  }
  return g;
}

function makePrawn() {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffb488, roughness: 0.38, clearcoat: 0.62 });
  const segs = [];
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Mesh(new THREE.SphereGeometry(0.12 - i * 0.01, 14, 10), mat);
    seg.scale.set(1.25, 0.78, 0.72);
    seg.position.set(i * 0.09 - 0.2, Math.sin(i * 0.42) * 0.08, 0);
    seg.rotation.z = -0.16 + i * 0.1;
    segs.push(seg);
    g.add(seg);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.2, 5), new THREE.MeshPhysicalMaterial({ color: 0xffcaa5, roughness: 0.28, clearcoat: 0.6 }));
  tail.rotation.z = Math.PI / 2;
  tail.position.set(0.43, -0.05, 0);
  g.add(tail);
  addSoftLine(g, new THREE.Vector3(-0.28, 0.08, 0.04), new THREE.Vector3(-0.5, 0.28, 0.06), 0xfbe7da, 0.68);
  addSoftLine(g, new THREE.Vector3(-0.28, 0.05, -0.04), new THREE.Vector3(-0.52, 0.22, -0.08), 0xfbe7da, 0.68);
  return g;
}

function makeCrab() {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 18), new THREE.MeshPhysicalMaterial({ color: 0xa55e43, roughness: 0.54, clearcoat: 0.42 }));
  shell.scale.set(1.3, 0.6, 1);
  g.add(shell);
  for (const side of [-1, 1]) {
    const clawArm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.28, 8), new THREE.MeshStandardMaterial({ color: 0xb96d4b, roughness: 0.7 }));
    clawArm.rotation.z = side * 0.92;
    clawArm.position.set(side * 0.28, 0.03, 0.08);
    g.add(clawArm);
    const claw = new THREE.Mesh(new THREE.TorusKnotGeometry(0.09, 0.024, 28, 5, 2, 3), new THREE.MeshPhysicalMaterial({ color: 0xd48761, roughness: 0.36, clearcoat: 0.42 }));
    claw.scale.set(0.82, 0.62, 0.28);
    claw.rotation.set(0.24, 0, side * 0.22);
    claw.position.set(side * 0.46, 0.11, 0.12);
    g.add(claw);
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.34, 5), new THREE.MeshStandardMaterial({ color: 0xb77759, roughness: 0.7 }));
      leg.rotation.z = side * (1.0 + i * 0.18);
      leg.position.set(side * (0.08 + i * 0.08), -0.02, -0.16 + i * 0.1);
      g.add(leg);
    }
  }
  return g;
}

function makeSquid() {
  const g = new THREE.Group();
  const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 20), new THREE.MeshPhysicalMaterial({
    color: 0xf3d8c9,
    roughness: 0.14,
    clearcoat: 1,
    transmission: 0.2,
    thickness: 0.14
  }));
  mantle.rotation.x = Math.PI / 2;
  g.add(mantle);
  for (let i = 0; i < 8; i++) {
    const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.004, 0.45, 5), new THREE.MeshStandardMaterial({ color: 0xf7e5db, roughness: 0.48 }));
    tent.rotation.x = Math.PI / 2 + 0.4;
    tent.rotation.z = (i / 8) * Math.PI * 2;
    tent.position.set(Math.cos((i / 8) * Math.PI * 2) * 0.08, -0.05, Math.sin((i / 8) * Math.PI * 2) * 0.06);
    g.add(tent);
  }
  const fin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), new THREE.MeshPhysicalMaterial({ color: 0xf9d7cb, transparent: true, opacity: 0.64, roughness: 0.18 }));
  for (const side of [-1, 1]) {
    const f = fin.clone();
    f.scale.set(1.5, 0.3, 0.9);
    f.position.set(side * 0.14, 0.08, -0.08);
    f.rotation.z = side * 0.55;
    g.add(f);
  }
  return g;
}

function makeScallop() {
  const shellMat = new THREE.MeshPhysicalMaterial({ color: 0xf4d3b4, roughness: 0.82, clearcoat: 0.22 });
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.34, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), shellMat);
  top.scale.set(1.1, 0.55, 1);
  const bottom = top.clone();
  bottom.rotation.x = Math.PI;
  bottom.position.y = -0.02;
  const g = new THREE.Group();
  g.add(top, bottom);
  return g;
}

function makeBaitObject(baitId) {
  if (baitId === 'worm') return makeWormGroup(3);
  if (baitId === 'red') return makeBloodworms();
  if (baitId === 'dough') return makeDoughBall();
  if (baitId === 'corn') {
    const g = new THREE.Group();
    for (const [x, y, z] of [[-0.12, 0.03, 0], [0.12, -0.03, 0.04], [0.02, 0.12, -0.04]]) {
      const k = makeCornKernel();
      k.position.set(x, y, z);
      k.rotation.set(y * 2.6, x * 1.8, z * 4.2);
      g.add(k);
    }
    return g;
  }
  if (baitId === 'prawn') return makePrawn();
  if (baitId === 'crab') return makeCrab();
  if (baitId === 'squid') return makeSquid();
  if (baitId === 'scallop') return makeScallop();
  if (baitId === 'bucket') return makeBucketWithContents('live');
  return makeSimpleFishBody(0xc5d5e4, 0xfcfdff);
}

function addFloatRig(skinId, hookScale = 0.78, hookMeta = {}) {
  const g = new THREE.Group();
  const fl = createFloat(skinId);
  fl.rotation.z = 0.12;
  fl.rotation.y = -0.5;
  fl.position.set(0, 0.06, 0);
  g.add(fl);
  addSoftLine(g, new THREE.Vector3(0, 0.84, 0), new THREE.Vector3(0, 0.18, 0), 0x4c7aa6, 0.78);
  addSoftLine(g, new THREE.Vector3(0, -0.16, 0), new THREE.Vector3(0, -0.54, 0), 0x5886b2, 0.74);
  const hk = buildHookObject(hookMeta, hookScale);
  hk.rotation.x = Math.PI / 2;
  hk.position.set(0.04, -0.58, 0.02);
  g.add(hk);
  return g;
}

function addHookPreview(meta = {}, hookScale = 1) {
  const hook = buildHookObject(meta, hookScale);
  hook.rotation.set(Math.PI / 2, meta.mode === 'sea' ? -0.22 : 0.38, 0);
  return hook;
}

function addIceRig(meta = {}) {
  const g = new THREE.Group();
  const bobber = springBobber();
  bobber.rotation.z = 0.34;
  bobber.position.set(-0.16, 0.1, 0);
  bobber.scale.setScalar(0.92);
  g.add(bobber);
  const jig = buildHookObject({ ...meta, mode: 'ice' }, 1.08);
  jig.rotation.set(Math.PI / 2, 0.54, 0.36);
  jig.position.set(0.26, -0.18, 0.06);
  g.add(jig);
  return g;
}

function makeLanding(kind) {
  if (kind === 'auto') return makeLandingAutoRack();
  if (kind === 'net') {
    const net = createLandingNet();
    net.setLength(1.64);
    net.update(0, 0, { sway: 0.14, wet: 0 });
    net.root.rotation.set(0.2, 0.88, 0.08);
    return net.root;
  }
  if (kind === 'gaff') {
    const gaff = createSeaGaff();
    gaff.root.rotation.set(0.14, 0.78, -0.08);
    return gaff.root;
  }
  const harpoon = createHarpoonRig();
  harpoon.root.rotation.set(0.1, 0.82, -0.08);
  return harpoon.root;
}

function buildDescriptorObject(desc = {}) {
  const meta = desc.meta || {};
  if (desc.family === 'rod') {
    const rodTheme = resolveRodVisualProfile({ ...(meta.rodSpec || {}), actionId: meta.actionId });
    const wantsPole = meta.rodSpec && meta.rodSpec.kind === 'pole';
    const reelBase = {
      kind: meta.reelKind || 'spin',
      size: meta.reelSize || 1,
      spoolCap: meta.lineStrength || 20,
      spool: meta.lineStrength || 20
    };
    const reelSpec = wantsPole ? null : meta.reelKind === 'fly'
      ? flyReel(buildReelSpecForTheme({ kind: 'fly' }, rodTheme.id, { lineColor: meta.lineColor || lineColorForStrength(meta.lineStrength || 20) }))
      : reelFor(buildReelSpecForTheme(reelBase, rodTheme.id, { lineColor: meta.lineColor || lineColorForStrength(meta.lineStrength || 20) }));
    const rod = createRod3D({
      ...(meta.rodSpec || {}),
      actionId: meta.actionId || (meta.rodSpec && meta.rodSpec.actionId) || rodTheme.id,
      reel: reelSpec,
      handle: meta.handle != null ? meta.handle : (meta.reelKind === 'conv' ? 0.34 : meta.reelKind === 'fly' ? 0.17 : 0.26),
      lineColor: meta.lineColor || lineColorForStrength(meta.lineStrength || 20)
    });
    rod.bend = rod.target = 0.08;
    rod.bendVel = 0;
    rod.update(0);
    rod.group.rotation.set(0.24, 0.92, -0.10);
    return {
      object: rod.group,
      baseRotation: [0.26, -0.78, 0.14],
      targetSpan: 1.42,
      yLift: -0.02,
      focusAxis: 'x',
      focusSpan: 0.28,
      focusBias: [0.23, 0.03, 0.02],
      stageFill: 0.9,
      thumbFill: 0.83,
      camera: { position: [1.38, 0.54, 1.72], lookAt: [0.24, 0.04, 0.02], fov: 21.8, minDistance: 0.82 }
    };
  }

  if (desc.family === 'reel') {
    if (meta.stage === 'line') {
      const spool = buildLineSpoolDisplay(meta);
      spool.rotation.set(0.2, 0.8, -0.08);
      return {
        object: spool,
        baseRotation: [0.12, -0.28, 0.04],
        targetSpan: 1.14,
        stageFill: 0.84,
        thumbFill: 0.86,
        camera: { position: [0.92, 0.52, 1.96], lookAt: [0, 0.01, 0], fov: 27.6 }
      };
    }
    const reel = meta.kind === 'fly'
      ? flyReel(buildReelSpecForTheme({ kind: 'fly' }, meta.actionId || 'M', { lineColor: meta.lineColor || 0xcce26b }))
      : reelFor(buildReelSpecForTheme({
        kind: meta.kind || 'spin',
        size: meta.size || 1,
        spoolCap: meta.lineStrength || 20,
        spool: meta.lineStrength || 20
      }, meta.actionId || 'M', { lineColor: meta.lineColor || lineColorForStrength(meta.lineStrength || 20) }));
    reel.group.rotation.set(0.32, 0.82, 0);
    return {
      object: reel.group,
      baseRotation: [0.18, -0.42, 0.05],
      targetSpan: 1.18,
      focusBias: [0.04, 0.02, 0],
      stageFill: 0.82,
      thumbFill: 0.85,
      camera: { position: [1.06, 0.58, 2.2], lookAt: [0.02, 0.02, 0], fov: 27.4 }
    };
  }

  if (desc.family === 'lure') {
    const lure = buildLureObject(meta.lureId || 'minnow');
    lure.rotation.set(0.26, -0.82, 0.18);
    return { object: lure, baseRotation: [0.2, -0.36, 0.05], targetSpan: 1.1, stageFill: 0.82, thumbFill: 0.85, camera: { position: [0.96, 0.56, 2.02], lookAt: [0, 0.02, 0], fov: 27.6 } };
  }

  if (desc.family === 'fly') {
    const fly = createFly(meta.flyId || 'dry');
    fly.rotation.set(0.62, -0.9, 0.42);
    return { object: fly, baseRotation: [0.24, -0.58, 0.08], targetSpan: 1.02, stageFill: 0.83, thumbFill: 0.86, camera: { position: [0.92, 0.54, 1.9], lookAt: [0, 0.02, 0], fov: 27.2 } };
  }

  if (desc.family === 'float-rig') {
    return { object: addFloatRig(meta.skinId || 'ry', meta.hookScale || 0.78, meta), baseRotation: [0.1, -0.28, 0.02], targetSpan: 1.34, stageFill: 0.81, thumbFill: 0.84, camera: { position: [1, 0.5, 2.08], lookAt: [0, -0.04, 0], fov: 28.4 } };
  }

  if (desc.family === 'hook') {
    const object = addHookPreview(meta, meta.hookScale || 1);
    return { object, baseRotation: [0.18, -0.42, 0.04], targetSpan: 0.94, stageFill: 0.84, thumbFill: 0.86, camera: { position: [0.88, 0.5, 1.84], lookAt: [0.02, 0.01, 0], fov: 27.2 } };
  }

  if (desc.family === 'sea-rig') {
    const rig = liveRig();
    if (rig.hook && rig.hook.parent && rig.hook.parent.remove) rig.hook.parent.remove(rig.hook);
    const hook = buildHookObject(meta, 0.88);
    hook.rotation.set(0.2, -0.62, 0.12);
    hook.position.set(0.36, -0.18, 0.06);
    rig.add(hook);
    rig.rotation.set(-0.1, 0.62, 0.1);
    return { object: rig, baseRotation: [0.1, -0.3, 0.04], targetSpan: 1.38, stageFill: 0.81, thumbFill: 0.84, camera: { position: [1.02, 0.52, 2.08], lookAt: [0.02, -0.04, 0], fov: 27.8 } };
  }

  if (desc.family === 'ice-rig') {
    return { object: addIceRig(meta), baseRotation: [0.12, -0.26, 0.06], targetSpan: 1.34, stageFill: 0.81, thumbFill: 0.84, camera: { position: [0.96, 0.52, 2], lookAt: [0.02, -0.05, 0], fov: 27.8 } };
  }

  if (desc.family === 'bait' || desc.family === 'market' || desc.family === 'chum' || desc.family === 'supply' || desc.family === 'topups') {
    const bid = desc.family === 'chum'
      ? 'dough'
      : desc.family === 'topups'
        ? 'corn'
        : (meta.marketId || meta.baitId || 'bucket');
    const bait = makeBaitObject(bid);
    bait.rotation.set(0.32, 0.72, 0.06);
    return {
      object: bait,
      baseRotation: [0.12, -0.32, 0.04],
      targetSpan: bid === 'bucket' ? 1.42 : 1.14,
      stageFill: bid === 'bucket' ? 0.8 : 0.84,
      thumbFill: bid === 'bucket' ? 0.82 : 0.86,
      camera: { position: [0.94, 0.5, bid === 'bucket' ? 2.02 : 1.9], lookAt: [0.01, bid === 'bucket' ? -0.02 : 0.01, 0], fov: 27.8 }
    };
  }

  if (desc.family === 'live-bait') {
    const live = buildLiveBaitObject(meta);
    live.rotation.set(0.24, 0.7, -0.04);
    return { object: live, baseRotation: [0.12, -0.34, 0.02], targetSpan: 1.44, stageFill: 0.8, thumbFill: 0.83, camera: { position: [0.98, 0.54, 2.02], lookAt: [0.02, -0.02, 0], fov: 27.8 } };
  }

  if (desc.family === 'landing') {
    return {
      object: makeLanding(meta.kind || 'auto'),
      baseRotation: [0.16, -0.58, 0.04],
      targetSpan: meta.kind === 'net' ? 1.72 : 1.86,
      focusAxis: 'x',
      focusSpan: meta.kind === 'net' ? 0.58 : 0.52,
      focusBias: [0.08, 0.02, 0],
      stageFill: 0.79,
      thumbFill: 0.82,
      camera: { position: [1.22, 0.6, 2.16], lookAt: [0.06, 0, 0], fov: 26.4 }
    };
  }

  const fallback = makeCornKernel(0x9ec6eb);
  fallback.scale.setScalar(1.75);
  return { object: fallback, baseRotation: [0, 0, 0], targetSpan: 0.8 };
}

function normalizeObject(info) {
  const wrap = new THREE.Group();
  const obj = info.object;
  wrap.add(obj);
  BOX.setFromObject(obj);
  const size = BOX.getSize(V3);
  const focusSpan = info.focusAxis === 'x'
    ? size.x * (info.focusSpan || 1)
    : info.focusAxis === 'y'
      ? size.y * (info.focusSpan || 1)
      : info.focusAxis === 'z'
        ? size.z * (info.focusSpan || 1)
        : 0;
  const maxDim = Math.max(
    info.focusAxis === 'x' ? focusSpan : size.x,
    info.focusAxis === 'y' ? focusSpan : size.y,
    info.focusAxis === 'z' ? focusSpan : size.z,
    0.001
  );
  const targetSpan = info.targetSpan || 1.18;
  const scale = targetSpan / maxDim;
  obj.scale.multiplyScalar(scale);
  BOX.setFromObject(obj);
  const scaledSize = BOX.getSize(V3B);
  const center = BOX.getCenter(V3.clone());
  if (info.focusBias) {
    center.x += scaledSize.x * (info.focusBias[0] || 0);
    center.y += scaledSize.y * (info.focusBias[1] || 0);
    center.z += scaledSize.z * (info.focusBias[2] || 0);
  }
  obj.position.sub(center);
  obj.position.y += info.yLift || 0;
  return {
    wrap,
    built: info,
    fullSize: scaledSize.clone(),
    frameSize: computeFrameSize(scaledSize, info)
  };
}

function computeFrameSize(size, info) {
  const frame = size.clone();
  if (info.focusAxis === 'x') frame.x = Math.max(0.001, size.x * (info.focusSpan || 1));
  else if (info.focusAxis === 'y') frame.y = Math.max(0.001, size.y * (info.focusSpan || 1));
  else if (info.focusAxis === 'z') frame.z = Math.max(0.001, size.z * (info.focusSpan || 1));
  if (info.frameScale) frame.multiplyScalar(info.frameScale);
  return frame;
}

function createStudio(engine) {
  const { renderer } = engine;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 20);
  camera.position.set(0.98, 0.56, 2.48);
  camera.lookAt(0, 0, 0);
  scene.background = createCycloramaTexture() || new THREE.Color(0xebf0f5);
  scene.environment = createEnvironmentMap(renderer);
  const hero = new THREE.Group();
  scene.add(hero);
  const backdrop = createBackdrop(scene);
  makeLights(scene);

  const thumbCache = new Map();
  const thumbSettled = new Set();
  let work = Promise.resolve();
  let rt = null;
  let pixelBuffer = null;
  let imgData = null;

  function ensureTarget(width, height) {
    const w = Math.max(8, Math.round(width));
    const h = Math.max(8, Math.round(height));
    if (!rt || rt.width !== w || rt.height !== h) {
      if (rt) rt.dispose();
      rt = new THREE.WebGLRenderTarget(w, h, {
        depthBuffer: true,
        stencilBuffer: false,
        generateMipmaps: false
      });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      pixelBuffer = new Uint8Array(w * h * 4);
    }
    return rt;
  }

  function withHero(desc, apply) {
    hero.clear();
    const built = buildDescriptorObject(desc);
    const normalized = normalizeObject(built);
    tunePreviewMaterials(normalized.wrap, renderer);
    updateBackdrop(backdrop, desc, built, normalized);
    hero.add(normalized.wrap);
    hero.rotation.set(...(built.baseRotation || [0, 0, 0]));
    apply(hero, built, normalized);
    hero.clear();
    disposePreviewObject(normalized.wrap);
  }

  function renderInto(width, height, desc, rotation = null, mode = 'stage', opts = {}) {
    const target = ensureTarget(width, height);
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevClear = renderer.getClearColor(COLOR.clone());
    const prevAlpha = renderer.getClearAlpha();
    const aspect = width / Math.max(1, height);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    withHero(desc, (pivot, built, normalized) => {
      const baseRot = built.baseRotation || [0, 0, 0];
      if (rotation) {
        pivot.rotation.set(baseRot[0] + rotation.x, baseRot[1] + rotation.y, baseRot[2] + rotation.z);
      }
      const cam = mode === 'stage' && built.stageCamera
        ? built.stageCamera
        : mode === 'thumb' && built.thumbCamera
          ? built.thumbCamera
          : (built.camera || {});
      camera.fov = cam.fov || 28;
      const aim = cam.lookAt || [0, 0, 0];
      LOOK.set(aim[0], aim[1], aim[2]);
      const pos = cam.position || [0.98, 0.56, 2.48];
      DIR.set(pos[0] - LOOK.x, pos[1] - LOOK.y, pos[2] - LOOK.z);
      if (DIR.lengthSq() < 1e-6) DIR.set(0.42, 0.24, 1);
      DIR.normalize();
      const frame = normalized.frameSize || normalized.fullSize || FRAME.set(1, 1, 1);
      const radius = Math.max(0.08, frame.length() * 0.5);
      const halfV = THREE.MathUtils.degToRad(camera.fov) * 0.5;
      const halfH = Math.atan(Math.tan(halfV) * aspect);
      const fillBase = THREE.MathUtils.clamp(
        mode === 'thumb' ? (built.thumbFill || built.frameFill || 0.84) : (built.stageFill || built.frameFill || 0.8),
        0.78,
        0.86
      );
      const zoom = THREE.MathUtils.clamp(opts.zoom || 0, -1.2, 1.6);
      const fill = THREE.MathUtils.clamp(fillBase + zoom * 0.045, 0.72, 0.94);
      const fitAngle = Math.max(0.16, Math.min(halfV, halfH) * fill);
      const baseDistance = radius / Math.sin(fitAngle);
      const distance = Math.max((cam.minDistance || 0), THREE.MathUtils.clamp(baseDistance * (1 - zoom * 0.18), baseDistance * 0.52, baseDistance * 1.9));
      camera.position.copy(LOOK).addScaledVector(DIR, distance);
      camera.near = Math.max(0.01, distance - radius * 2.6);
      camera.far = Math.max(12, distance + radius * 5.2);
      camera.lookAt(LOOK);
      camera.updateProjectionMatrix();
      renderer.autoClear = true;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0xebf0f5, 1);
      renderer.clear(true, true, true);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixelBuffer);
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClear, prevAlpha);
      renderer.autoClear = prevAutoClear;
    });
    return target;
  }

  function pixelDataToCanvas(width, height, canvas) {
    const cvs = canvas || document.createElement('canvas');
    cvs.width = width;
    cvs.height = height;
    const ctx = cvs.getContext('2d');
    if (!ctx) return cvs;
    imgData = imgData && imgData.width === width && imgData.height === height ? imgData : ctx.createImageData(width, height);
    const out = imgData.data;
    for (let y = 0; y < height; y++) {
      const srcY = height - 1 - y;
      for (let x = 0; x < width; x++) {
        const src = (srcY * width + x) * 4;
        const dst = (y * width + x) * 4;
        out[dst] = pixelBuffer[src];
        out[dst + 1] = pixelBuffer[src + 1];
        out[dst + 2] = pixelBuffer[src + 2];
        out[dst + 3] = pixelBuffer[src + 3];
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return cvs;
  }

  function queue(task) {
    work = work.then(task, task);
    return work;
  }

  function thumbKeyFor(desc, width, height) {
    return `${desc.key || desc.title || desc.family}:${width}x${height}`;
  }

  function renderThumb(desc, width = 300, height = 168, force = false) {
    const key = thumbKeyFor(desc, width, height);
    if (!force && thumbCache.has(key)) return Promise.resolve(thumbCache.get(key));
    return queue(() => {
      const ss = desc && desc.family === 'fly' ? 3.15 : desc && desc.family === 'rod' ? 2.95 : 2.7;
      const target = renderInto(Math.round(width * ss), Math.round(height * ss), desc, null, 'thumb');
      const hires = pixelDataToCanvas(target.width, target.height);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(hires, 0, 0, width, height);
      }
      const url = canvas.toDataURL('image/png');
      thumbCache.set(key, url);
      return url;
    });
  }

  function attachThumbnail(host, desc) {
    if (!host || !desc) return;
    host.innerHTML = '';
    host.style.setProperty('--arm-preview-accent', hex(desc.accent));
    if (paintStillFigure(host, desc, 'thumb')) return;
    const img = document.createElement('img');
    img.alt = desc.title || 'gear preview';
    img.decoding = 'async';
    img.loading = 'lazy';
    img.className = 'arm-gear-art';
    host.append(img);
    const key = thumbKeyFor(desc, 300, 168);
    const applyUrl = (url) => {
      if (img.isConnected && url) img.src = url;
    };
    renderThumb(desc, 300, 168).then(applyUrl).catch(() => {});
    if (!thumbSettled.has(key) && typeof window !== 'undefined') {
      thumbSettled.add(key);
      [220, 980].forEach((delay) => {
        window.setTimeout(() => {
          if (!img.isConnected) return;
          renderThumb(desc, 300, 168, true).then(applyUrl).catch(() => {});
        }, delay);
      });
    }
  }

  function mountStage(host, initialDesc) {
    const viewport = document.createElement('div');
    viewport.className = 'arm-stage-viewport';
    const still = document.createElement('div');
    still.className = 'arm-preview-still';
    const canvas = document.createElement('canvas');
    canvas.className = 'arm-preview-canvas';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    host.innerHTML = '';
    viewport.append(still, canvas);
    host.append(viewport);
    const state = {
      canvas,
      still,
      desc: initialDesc,
      view: 'still',
      yaw: 0,
      pitch: 0,
      zoom: 0,
      pointerId: null,
      dragX: 0,
      dragY: 0,
      move: null,
      up: null,
      frameId: 0,
      spinStamp: 0,
      paintStamp: -Infinity,
      needsPaint: false,
      resizeObserver: null
    };

    function fitCanvas() {
      const w = Math.max(160, Math.round(host.clientWidth || 160));
      const h = Math.max(84, Math.round(host.clientHeight || 84));
      const dpr = Math.max(2, Math.min(2.5, (typeof window !== 'undefined' && window.devicePixelRatio) || 2));
      state.canvas.width = w * dpr;
      state.canvas.height = h * dpr;
    }

    function paint() {
      state.needsPaint = true;
    }

    function drawStage() {
      if (!state.desc || state.view !== '3d') return;
      queue(() => {
        if (!canvas.isConnected || state.view !== '3d') return;
        const target = renderInto(
          state.canvas.width,
          state.canvas.height,
          state.desc,
          new THREE.Euler(state.pitch, state.yaw, 0),
          'stage',
          { zoom: state.zoom }
        );
        pixelDataToCanvas(target.width, target.height, state.canvas);
      }).catch(() => {});
    }

    function tick(ts) {
      if (!canvas.isConnected || state.view !== '3d') {
        state.frameId = 0;
        return;
      }
      if (state.pointerId == null && (!state.spinStamp || ts - state.spinStamp >= 70)) {
        state.yaw += 0.026;
        state.spinStamp = ts;
        paint();
      }
      // Coalesce drag, wheel and resize events into the latest pose at the active tier's cap.
      if (state.needsPaint && ts - state.paintStamp >= 1000 / engine.quality.fpsCap) {
        state.needsPaint = false;
        state.paintStamp = ts;
        drawStage();
      }
      state.frameId = window.requestAnimationFrame(tick);
    }

    function stopDragging() {
      if (state.pointerId == null) return;
      try { canvas.releasePointerCapture(state.pointerId); } catch (_) {}
      state.pointerId = null;
      if (state.move) window.removeEventListener('pointermove', state.move);
      if (state.up) {
        window.removeEventListener('pointerup', state.up);
        window.removeEventListener('pointercancel', state.up);
      }
      state.move = null;
      state.up = null;
    }

    let wheelBound = false;
    const onCanvasWheel = (e) => {
      if (state.view !== '3d') return;
      e.preventDefault();
      e.stopPropagation();
      const delta = Math.max(-1, Math.min(1, e.deltaY / 120));
      state.zoom = THREE.MathUtils.clamp(state.zoom - delta * 0.14, -1.2, 1.6);
      paint();
    };
    const syncInteractiveMode = () => {
      const is3D = state.view === '3d';
      canvas.style.pointerEvents = is3D ? 'auto' : 'none';
      if (is3D && !wheelBound) {
        canvas.addEventListener('wheel', onCanvasWheel, { passive: false });
        wheelBound = true;
      } else if (!is3D && wheelBound) {
        canvas.removeEventListener('wheel', onCanvasWheel);
        wheelBound = false;
      }
      if (is3D && !state.frameId) {
        state.spinStamp = 0;
        state.frameId = window.requestAnimationFrame(tick);
      } else if (!is3D && state.frameId) {
        window.cancelAnimationFrame(state.frameId);
        state.frameId = 0;
      }
    };

    canvas.addEventListener('pointerdown', (e) => {
      if (state.view !== '3d') return;
      state.pointerId = e.pointerId;
      state.dragX = e.clientX;
      state.dragY = e.clientY;
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      state.move = (ev) => {
        if (state.pointerId == null || ev.pointerId !== state.pointerId) return;
        const dx = ev.clientX - state.dragX;
        const dy = ev.clientY - state.dragY;
        state.dragX = ev.clientX;
        state.dragY = ev.clientY;
        state.yaw += dx * 0.012;
        state.pitch = Math.max(-0.55, Math.min(0.55, state.pitch + dy * 0.008));
        paint();
      };
      state.up = (ev) => {
        if (state.pointerId != null && ev.pointerId === state.pointerId) stopDragging();
      };
      window.addEventListener('pointermove', state.move);
      window.addEventListener('pointerup', state.up);
      window.addEventListener('pointercancel', state.up);
    });

    canvas.addEventListener('dblclick', () => {
      if (state.view !== '3d') return;
      state.yaw = 0;
      state.pitch = 0;
      state.zoom = 0;
      paint();
    });

    fitCanvas();
    paintStillFigure(still, initialDesc, 'stage', { stageHost: host });
    host.dataset.previewView = state.view;
    syncInteractiveMode();
    if (typeof ResizeObserver !== 'undefined') {
      state.resizeObserver = new ResizeObserver(() => {
        fitCanvas();
        if (state.view === '3d') paint();
      });
      state.resizeObserver.observe(host);
    }

    return {
      setDescriptor(desc, opts = {}) {
        state.desc = desc;
        state.yaw = 0;
        state.pitch = 0;
        state.zoom = 0;
        paintStillFigure(still, desc, 'stage', { ...opts, stageHost: host });
        if (state.view === '3d') paint();
      },
      setStillUrl(url, alt = '') {
        syncStageStillUrl(still, url, alt, host);
      },
      setView(view) {
        state.view = view === 'still' ? 'still' : '3d';
        if (state.view !== '3d') stopDragging();
        host.dataset.previewView = state.view;
        syncInteractiveMode();
        if (state.view === '3d') {
          fitCanvas();
          paint();
        }
      },
      getView() {
        return state.view;
      },
      destroy() {
        stopDragging();
        if (wheelBound) {
          canvas.removeEventListener('wheel', onCanvasWheel);
          wheelBound = false;
        }
        if (still && still._fadeTimer) {
          clearTimeout(still._fadeTimer);
          still._fadeTimer = 0;
        }
        if (state.frameId) {
          window.cancelAnimationFrame(state.frameId);
          state.frameId = 0;
        }
        if (state.resizeObserver) state.resizeObserver.disconnect();
        host.innerHTML = '';
      }
    };
  }

  return { attachThumbnail, mountStage };
}

export function createGearPreviewStudio(game) {
  const engine = game && game.engine;
  const renderer = engine && engine.renderer;
  if (!renderer) return noOpStudio();
  if (!STUDIO_BY_RENDERER.has(renderer)) STUDIO_BY_RENDERER.set(renderer, createStudio(engine));
  return STUDIO_BY_RENDERER.get(renderer);
}
