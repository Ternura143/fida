/* The fight on screen. Two pieces, kept apart so neither sits over the line or the fish:
   - the instrument card (bottom-left): a Swiss-watch / Song-gold tension dial, a mode-exclusive
     tactical sub-module tailored to each of the 5 angling methods (tai / lure / sea / fly / ice),
     and an unmistakable Counter-Pull Steering Compass showing fish surge vs emerald target zone;
   - the three-stage fight banner (top centre): method gold seal, fish name & weight feel, live
     distance-to-landing-ring capsule, 3-stage stamina bar with 28% landing threshold marker,
     and calm dwell-locked action guidance (swing / net / 316 gaff / bronze toggle harpoon).
   Danger is felt at the edge of the screen (a faint red rim that grows toward the break),
   never as a box in the middle. Zero GC in the hot loop. */

import * as THREE from 'three';
import { clamp } from './core_slimshi.js';
import { SPECIES, SPECIALS } from './content_slimshi.js';
import { profile } from './profile_slimshi.js';

const NS = 'http://www.w3.org/2000/svg';
// Pre-allocated scratch vector for screen-space velocity tracking (zero per-frame allocations)
const _projV = new THREE.Vector3();

// 200° watchmaker tension arc: 0 = slack, 1 = the line's rated breaking strength
const A0 = Math.PI * 1.06, A1 = -Math.PI * 0.06, CX = 110, CY = 104, R = 84;
const ang = (v) => A0 + (A1 - A0) * clamp(v, 0, 1);
const pt = (v, r) => [CX + Math.cos(ang(v)) * r, CY - Math.sin(ang(v)) * r];
const arc = (v0, v1, r) => {
  const [x0, y0] = pt(v0, r), [x1, y1] = pt(v1, r);
  const large = Math.abs(ang(v1) - ang(v0)) > Math.PI ? 1 : 0;
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
};

const MODE_SEALS = {
  tai:  { zh: '【台钓·无轮硬刚】', en: '[Pole · Direct Flex]' },
  lure: { zh: '【路亚·星形泄力】', en: '[Lure · Star Drag]' },
  sea:  { zh: '【远海·垂直泵鱼】', en: '[Offshore · Deep Pump]' },
  fly:  { zh: '【飞蝇·指间控线】', en: '[Fly · Finger Tippet]' },
  ice:  { zh: '【冰钓·引鱼入洞】', en: '[Ice · Lead to Bore]' },
  hand: { zh: '【冰钓·徒手捯线】', en: '[Ice · Hand-Line]' }
};

function setTxt(el, s) {
  if (el._t !== s) { el.textContent = s; el._t = s; }
}
function setCls(el, c) {
  if (el._c !== c) {
    if (typeof el.className === 'string') el.className = c;
    else el.setAttribute('class', c);
    el._c = c;
  }
}
function setAttr(el, k, v) {
  const key = '_a_' + k;
  if (el[key] !== v) { el.setAttribute(k, v); el[key] = v; }
}
function setDisp(el, show) {
  const v = show ? '' : 'none';
  if (el._d !== v) { el.style.display = v; el._d = v; }
}
function setWidthPct(el, pct) {
  const q = Math.round(clamp(pct, 0, 100) * 10) * 0.1;
  if (el._wp !== q) { el.style.width = `${q.toFixed(1)}%`; el._wp = q; }
}
function setLeftPct(el, pct) {
  const q = Math.round(clamp(pct, 0, 100) * 10) * 0.1;
  if (el._lp !== q) { el.style.left = `${q.toFixed(1)}%`; el._lp = q; }
}

export function createFightHud(h, game) {
  const zh = () => profile.settings.lang !== 'en';

  if (typeof document !== 'undefined' && !document.getElementById('fida-fighthud-ext')) {
    const st = document.createElement('style');
    st.id = 'fida-fighthud-ext';
    st.textContent = `
      /* ---------- Instrument Card: Song-Dynasty Gold & Swiss Chronograph ---------- */
      #hud:not(.portrait) #fight {
        width: min(404px, calc(100vw - 32px));
        padding: 11px 14px 11px 12px;
        gap: 8px 12px;
        border-radius: 16px;
        background: linear-gradient(155deg, rgba(11, 20, 22, 0.78), rgba(8, 14, 16, 0.86));
        border: 1px solid rgba(232, 212, 168, 0.24);
        box-shadow:
          inset 0 1px 0 rgba(255, 248, 232, 0.10),
          inset 0 0 0 1px rgba(185, 138, 60, 0.08),
          0 16px 38px rgba(0, 0, 0, 0.42);
        backdrop-filter: blur(8px);
      }
      #hud.narrow:not(.portrait) #fight {
        width: min(352px, calc(100vw - 24px));
        padding: 9px 11px 9px 9px;
        gap: 6px 10px;
      }
      #fight.hot {
        border-color: rgba(242, 192, 96, 0.52);
        box-shadow: inset 0 1px 0 rgba(255, 236, 188, 0.16), 0 0 22px rgba(240, 182, 74, 0.18), 0 16px 38px rgba(0, 0, 0, 0.44);
      }
      #fight.crit {
        border-color: rgba(238, 94, 72, 0.78);
        box-shadow: inset 0 0 18px rgba(228, 76, 54, 0.22), 0 0 26px rgba(228, 76, 54, 0.34), 0 16px 38px rgba(0, 0, 0, 0.46);
      }
      #fight .fh-top {
        display: flex; align-items: center; gap: 11px; width: 100%; min-width: 0;
      }
      #fight .dialbox {
        width: 158px; flex: none; position: relative;
      }
      #fight .dial {
        display: block; width: 158px; height: 86px; overflow: visible;
        filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.38));
      }
      #fight .dial .drag-mark {
        transition: opacity .18s ease, filter .18s ease;
      }
      #fight .dial .drag-mark.slipping {
        filter: drop-shadow(0 0 6px rgba(255, 214, 112, 0.95));
      }
      #fight .num {
        margin-top: -2px;
        font-family: var(--sans); font-size: 20px; font-weight: 600;
        font-variant-numeric: tabular-nums; letter-spacing: -0.01em; color: #faf6ee;
      }
      #fight .num small {
        font-size: 11.5px; font-weight: 400; color: rgba(245, 242, 234, 0.68); margin-left: 3px;
      }
      #fight .cap {
        font-family: var(--serif); font-size: 11.5px; letter-spacing: .03em;
        color: rgba(236, 230, 214, 0.82); margin-top: 1px; white-space: nowrap;
      }
      #fight .cap.slip { color: #ffe09a; }

      /* ---------- Right-hand Mode Tactical Sub-Module ---------- */
      #fight .fh-side {
        flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px;
        font-family: var(--serif); font-size: 12.5px;
      }
      #fight .fh-mode-head {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        padding-bottom: 4px; border-bottom: 1px solid rgba(238, 224, 192, 0.14);
      }
      #fight .fh-mode-tag {
        display: inline-flex; align-items: center; gap: 4px;
        font-size: 11.5px; font-weight: 600; letter-spacing: .04em;
        color: #f3d796; white-space: nowrap;
      }
      #fight .fh-feel-chip {
        font-family: var(--sans); font-size: 11px; font-variant-numeric: tabular-nums;
        color: rgba(245, 242, 234, 0.72); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      #fight .fh-feel-chip:empty { display: none; }

      #fight .m-mod { display: flex; flex-direction: column; gap: 6px; }
      #fight .m-mod.hidden { display: none !important; }
      #fight .m-kv {
        display: flex; align-items: baseline; justify-content: space-between; gap: 6px;
        line-height: 1.2;
      }
      #fight .m-kv .k { color: rgba(245, 242, 234, 0.68); font-size: 11.5px; white-space: nowrap; }
      #fight .m-kv .v {
        font-family: var(--sans); font-size: 13.5px; font-weight: 600;
        font-variant-numeric: tabular-nums; color: #faf6ee; white-space: nowrap;
      }
      #fight .m-kv .v small {
        font-family: var(--serif); font-size: 10.5px; font-weight: 400;
        color: rgba(240, 214, 156, 0.78); margin-left: 4px;
      }
      #fight .m-kv .v.warn { color: #ffd084; }
      #fight .m-kv .v.danger { color: #ff8e76; }
      #fight .m-kv .v.jade { color: #9cf0c4; }

      /* Precision horizontal tracks inside mode sub-modules */
      #fight .m-bar {
        position: relative; height: 7px; border-radius: 4px;
        background: rgba(245, 242, 234, 0.12);
        box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.45);
        overflow: hidden;
      }
      #fight .m-bar > i {
        display: block; height: 100%; width: 0; border-radius: 4px;
        transition: width .12s linear, background .2s ease;
      }
      #fight .m-bar .red-zone {
        position: absolute; right: 0; top: 0; bottom: 0; width: 22%;
        background: repeating-linear-gradient(-45deg, rgba(228, 84, 62, 0.28) 0 3px, rgba(228, 84, 62, 0.10) 3px 6px);
        border-left: 1px solid rgba(255, 128, 102, 0.65);
        pointer-events: none;
      }
      #fight .m-bar.tai-bow > i {
        background: linear-gradient(90deg, #5ec492 0%, #c8dc7a 68%, #f0a854 85%, #e8563f 100%);
      }
      #fight .m-bar.tai-margin > i {
        background: linear-gradient(90deg, #68be96, #a8e2c2);
      }
      #fight .m-bar.tai-margin.low > i {
        background: linear-gradient(90deg, #e86248, #f0b25a);
      }
      #fight .m-bar.spool-bar > i {
        background: linear-gradient(90deg, #6cc09a, #b6e4c8);
      }
      #fight .m-bar.spool-bar.low > i {
        background: linear-gradient(90deg, #f0a85a, #e45840);
      }

      /* Lure 5-speed staircase & jump alert */
      #fight .lure-gear-row {
        display: flex; align-items: flex-end; justify-content: space-between; gap: 6px;
      }
      #fight .stair-wrap {
        display: inline-flex; align-items: flex-end; gap: 3.5px; height: 17px; padding-bottom: 1px;
      }
      #fight .stair-wrap i {
        width: 7px; border-radius: 2px 2px 1px 1px;
        background: rgba(245, 242, 234, 0.18);
        border: 1px solid rgba(245, 242, 234, 0.14);
        transition: background .14s ease, box-shadow .14s ease, border-color .14s ease;
      }
      #fight .stair-wrap i.s1 { height: 5px; }
      #fight .stair-wrap i.s2 { height: 8px; }
      #fight .stair-wrap i.s3 { height: 11px; }
      #fight .stair-wrap i.s4 { height: 14px; }
      #fight .stair-wrap i.s5 { height: 17px; }
      #fight .stair-wrap i.on {
        background: linear-gradient(180deg, #ffe7a8, #d89e3c);
        border-color: rgba(255, 238, 186, 0.85);
        box-shadow: 0 0 6px rgba(240, 194, 92, 0.42);
      }
      #fight .lure-jump-pill {
        display: none; align-items: center; justify-content: center; gap: 5px;
        padding: 3px 8px; border-radius: 6px; font-size: 11.5px; font-weight: 600;
        background: linear-gradient(90deg, rgba(214, 86, 44, 0.42), rgba(240, 158, 52, 0.38));
        border: 1px solid rgba(255, 212, 132, 0.88); color: #fff6e4;
        box-shadow: 0 0 12px rgba(240, 132, 54, 0.35);
        animation: coverFlash .42s ease-in-out infinite alternate;
      }
      #fight .lure-jump-pill.on { display: flex; }
      #fight .lure-jump-pill.shake {
        background: rgba(218, 154, 52, 0.24); border-color: rgba(248, 206, 118, 0.65);
        box-shadow: none; animation: none; color: #ffe8b6;
      }

      /* Sea Deep-Water Vertical Ascent Altimeter + 2-Beat Pump Metronome */
      #fight .sea-alt-track {
        position: relative; height: 18px; border-radius: 9px;
        background: linear-gradient(90deg, #091d2c 0%, #123e58 52%, #24788c 84%, #64d8cb 100%);
        border: 1px solid rgba(164, 230, 240, 0.34);
        box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.55);
        display: flex; align-items: center; justify-content: space-between;
        padding: 0 7px; font-family: var(--sans); font-size: 10px; color: rgba(235, 250, 255, 0.78);
        overflow: hidden;
      }
      #fight .sea-alt-fill {
        position: absolute; left: 0; top: 0; bottom: 0; width: 0;
        background: linear-gradient(90deg, rgba(64, 180, 210, 0.16), rgba(118, 242, 214, 0.32));
        border-right: 1.5px solid rgba(186, 255, 238, 0.85);
        transition: width .15s linear; pointer-events: none;
      }
      #fight .sea-alt-fish {
        position: absolute; top: 50%; left: 10%; transform: translate(-50%, -50%);
        font-size: 11.5px; line-height: 1; z-index: 2;
        filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.85));
        transition: left .15s linear; pointer-events: none;
      }
      #fight .sea-alt-lbl { position: relative; z-index: 1; font-size: 10px; letter-spacing: .01em; }
      #fight .sea-beats {
        display: grid; grid-template-columns: 1fr 1fr; gap: 4px;
      }
      #fight .sea-beat {
        text-align: center; padding: 2px 5px; border-radius: 5px;
        font-size: 10.5px; color: rgba(245, 242, 234, 0.62);
        background: rgba(245, 242, 234, 0.06); border: 1px solid rgba(245, 242, 234, 0.12);
        white-space: nowrap; transition: all .14s ease;
      }
      #fight .sea-beat.on-lift {
        color: #fff2cc; background: rgba(240, 188, 78, 0.28); border-color: rgba(255, 214, 118, 0.82);
        font-weight: 600;
      }
      #fight .sea-beat.on-wind {
        color: #e2fff0; background: rgba(76, 206, 144, 0.30); border-color: rgba(134, 242, 184, 0.88);
        font-weight: 600; box-shadow: 0 0 8px rgba(96, 224, 158, 0.25);
      }

      /* Fly Tippet Sweet-Zone Gauge */
      #fight .fly-sweet-bar {
        position: relative; height: 10px; border-radius: 5px;
        background: rgba(245, 242, 234, 0.10);
        border: 1px solid rgba(245, 242, 234, 0.16);
        overflow: hidden;
      }
      #fight .fly-sweet-zone {
        position: absolute; left: 15%; width: 53%; top: 0; bottom: 0;
        background: linear-gradient(90deg, rgba(82, 206, 146, 0.32), rgba(164, 232, 168, 0.42), rgba(232, 202, 102, 0.32));
        border-left: 1px dashed rgba(144, 238, 184, 0.8);
        border-right: 1px dashed rgba(244, 208, 116, 0.85);
      }
      #fight .fly-sweet-pip {
        position: absolute; top: 0; bottom: 0; width: 4px; margin-left: -2px;
        border-radius: 2px; background: #fff9ec;
        box-shadow: 0 0 6px rgba(255, 248, 220, 0.9);
        transition: left .1s linear, background .15s ease;
      }
      #fight .fly-sweet-pip.hot { background: #ff7e66; box-shadow: 0 0 8px #ff6e54; }

      /* Ice Bore Proximity & Ice-Rim Chafe Guard */
      #fight .ice-bore-track {
        position: relative; height: 16px; border-radius: 8px;
        background: linear-gradient(90deg, #102436 0%, #1f4f72 58%, #7cd8f0 92%, #e8fbff 100%);
        border: 1px solid rgba(182, 236, 255, 0.42);
        display: flex; align-items: center; justify-content: space-between;
        padding: 0 7px; font-family: var(--sans); font-size: 10px; color: rgba(240, 252, 255, 0.86);
        overflow: hidden;
      }
      #fight .ice-bore-fish {
        position: absolute; top: 50%; left: 20%; transform: translate(-50%, -50%);
        font-size: 11px; line-height: 1; z-index: 2;
        filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.8));
        transition: left .14s linear; pointer-events: none;
      }
      #fight .ice-bore-lbl { position: relative; z-index: 1; font-size: 10px; text-shadow: 0 1px 2px rgba(0,0,0,.65); }
      #fight .ice-rim-guard {
        font-size: 11px; padding: 2px 7px; border-radius: 5px; text-align: center;
        background: rgba(132, 214, 245, 0.12); border: 1px solid rgba(162, 228, 252, 0.28);
        color: #d8f4ff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      #fight .ice-rim-guard.near {
        background: rgba(82, 206, 168, 0.24); border-color: rgba(142, 246, 206, 0.78);
        color: #e6fff6; font-weight: 600;
      }
      #fight .ice-rim-guard.warn {
        background: rgba(224, 92, 62, 0.28); border-color: rgba(255, 152, 118, 0.82);
        color: #ffe2d6; font-weight: 600;
      }

      /* Leader abrasion row */
      #fight .row.abrasion {
        display: flex; align-items: center; gap: 6px; margin-top: 1px;
      }
      #fight .row.abrasion.hidden { display: none !important; }
      #fight .row.abrasion .k { font-size: 11px; color: #ffcf8a; min-width: auto; }
      #fight .row.abrasion b { font-size: 12.5px; color: #ffcf8a; }
      #fight .row.abrasion.scraping .k, #fight .row.abrasion.scraping b { color: #ff8a70; }
      #fight .row.abrasion .spool { flex: 1; flex-basis: auto; height: 5px; }
      #fight .row.abrasion .spool i { background: linear-gradient(90deg, #f0be5a, #e4543e); transition: width .1s linear; }
      #fight .row.abrasion.scraping .spool { box-shadow: 0 0 0 1px rgba(255,110,80,.75); }

      /* ---------- Counter-Pull Steering Compass (0.5s Instant Clarity) ---------- */
      #fight .steer-compass {
        flex-basis: 100%; width: 100%;
        padding: 6px 9px 7px; border-radius: 11px;
        background: rgba(6, 12, 14, 0.52);
        border: 1px solid rgba(240, 228, 198, 0.16);
        transition: border-color .18s ease, box-shadow .18s ease, background .18s ease;
      }
      #fight .steer-compass.good {
        background: linear-gradient(180deg, rgba(16, 42, 32, 0.56), rgba(10, 24, 20, 0.62));
        border-color: rgba(132, 232, 176, 0.62);
        box-shadow: inset 0 0 14px rgba(96, 218, 154, 0.14), 0 0 12px rgba(96, 218, 154, 0.14);
      }
      #fight .steer-head {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        margin-bottom: 5px; font-family: var(--serif); font-size: 11.5px; line-height: 1.15;
      }
      #fight .steer-title {
        color: rgba(245, 242, 234, 0.72); font-size: 11.5px; letter-spacing: .03em; white-space: nowrap;
      }
      #fight .steer-cue {
        font-style: normal; font-size: 12px; font-weight: 600; color: #ffdca0;
        white-space: nowrap; transition: color .15s ease;
      }
      #fight .steer-compass.good .steer-cue {
        color: #b4f8d2; text-shadow: 0 0 10px rgba(112, 236, 168, 0.38);
      }
      #fight .steer-track {
        position: relative; height: 26px; border-radius: 13px;
        background: linear-gradient(90deg, rgba(255,255,255,0.05), rgba(255,255,255,0.09) 50%, rgba(255,255,255,0.05));
        box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(245, 242, 234, 0.12);
        overflow: hidden;
      }
      #fight .steer-track::before {
        content: ''; position: absolute; left: 50%; top: 4px; bottom: 4px; width: 1px;
        background: rgba(245, 242, 234, 0.28); z-index: 1;
      }
      #fight .target-zone {
        position: absolute; top: 2px; bottom: 2px; width: 44%;
        border-radius: 11px;
        background: linear-gradient(90deg, rgba(58, 192, 126, 0.22), rgba(88, 214, 148, 0.28));
        border: 1px dashed rgba(126, 236, 176, 0.72);
        display: flex; align-items: center; justify-content: center;
        padding: 0 6px; z-index: 1;
        transition: left .18s cubic-bezier(.22,1,.36,1), background .16s ease, border-color .16s ease, box-shadow .16s ease;
      }
      #fight .target-zone.left-side { left: 2.5%; }
      #fight .target-zone.right-side { left: 53.5%; }
      #fight .target-zone .tz-lbl {
        font-family: var(--serif); font-size: 10.5px; font-weight: 600;
        color: #c8fbe0; letter-spacing: .01em; white-space: nowrap;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.75); pointer-events: none;
      }
      #fight .steer-compass.good .target-zone {
        border-style: solid;
        border-color: rgba(246, 224, 138, 0.92);
        background: linear-gradient(90deg, rgba(66, 206, 138, 0.40), rgba(226, 192, 92, 0.34));
        box-shadow: 0 0 14px rgba(114, 234, 168, 0.35), inset 0 0 8px rgba(255, 238, 176, 0.22);
      }
      #fight .steer-compass.good .target-zone .tz-lbl {
        color: #fff8dc;
      }
      #fight .fish-cur {
        position: absolute; top: 50%; transform: translate(-50%, -50%);
        padding: 1px 6px; height: 20px; border-radius: 10px;
        display: inline-flex; align-items: center; justify-content: center; gap: 1px;
        background: rgba(232, 132, 62, 0.34);
        border: 1px solid rgba(255, 186, 118, 0.85);
        color: #ffe8cc; font-family: var(--sans); font-size: 11.5px; font-weight: 700; line-height: 1;
        box-shadow: 0 1px 5px rgba(0, 0, 0, 0.5);
        z-index: 2; white-space: nowrap; transition: left .13s linear; pointer-events: none;
      }
      #fight .rod-cur {
        position: absolute; top: 50%; transform: translate(-50%, -50%);
        width: 24px; height: 22px; border-radius: 11px;
        display: grid; place-items: center;
        background: radial-gradient(circle at 35% 30%, #fffdf6, #dfd2b4);
        border: 1.5px solid #f5dfa2;
        color: #1c2220; font-size: 12.5px; line-height: 1;
        box-shadow: 0 2px 7px rgba(0, 0, 0, 0.65);
        z-index: 3; transition: left .07s linear, box-shadow .15s ease, border-color .15s ease;
        pointer-events: none;
      }
      #fight .steer-compass.good .rod-cur {
        border-color: #9ef8c8;
        box-shadow: 0 0 0 2px rgba(124, 240, 176, 0.45), 0 2px 8px rgba(0, 0, 0, 0.65);
      }

      /* ---------- Rhythm / Coaching Badge ---------- */
      #fight .pump-badge {
        flex-basis: 100%; width: 100%; display: flex; align-items: center; justify-content: center; gap: 6px;
        padding: 4.5px 10px; border-radius: 999px;
        font-family: var(--serif); font-size: 12px; font-weight: 600; letter-spacing: .02em;
        border: 1px solid rgba(245,242,234,.20); background: rgba(245,242,234,.07); color: #f5f2ea;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        transition: background .16s ease, border-color .16s ease, color .16s ease, transform .14s ease;
      }
      #fight .pump-badge:empty { display: none; }
      #fight .pump-badge.up { background: rgba(240,190,90,.16); border-color: rgba(240,190,90,.52); color: #ffe4aa; }
      #fight .pump-badge.lifting { background: rgba(240,190,90,.28); border-color: rgba(255,214,120,.82); color: #fff2cf; }
      #fight .pump-badge.drop { background: rgba(128,214,168,.20); border-color: rgba(128,214,168,.72); color: #ccf8de; animation: pumpCue .65s ease-in-out infinite alternate; }
      #fight .pump-badge.wind { background: rgba(96,210,152,.28); border-color: rgba(144,240,186,.90); color: #eafff2; box-shadow: 0 0 12px rgba(110,225,165,.26); }
      #fight .pump-badge.calm-jade { background: rgba(68,176,134,.20); border-color: rgba(132,226,184,.58); color: #dcfaec; }
      #fight .pump-badge.ice-near { background: rgba(88,198,232,.24); border-color: rgba(164,238,255,.82); color: #ebfbff; box-shadow: 0 0 12px rgba(108,214,248,.24); }
      #fight .pump-badge.lip-amber { background: rgba(214,154,58,.24); border-color: rgba(255,214,132,.78); color: #ffe8b6; box-shadow: 0 0 10px rgba(240,176,82,.18); }
      #fight .pump-badge.grind { background: rgba(228,84,62,.30); border-color: rgba(255,126,96,.90); color: #ffd8cc; animation: dialShake .16s linear infinite; }

      /* ---------- Top-Centre Three-Stage Fight Banner (#fishbar) ---------- */
      #fishbar {
        width: min(510px, 64vw);
        padding: 8px 14px 9px;
        border-radius: 14px;
        background: linear-gradient(180deg, rgba(10, 18, 20, 0.68), rgba(8, 14, 16, 0.52));
        border: 1px solid rgba(236, 216, 172, 0.22);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 248, 230, 0.08);
        backdrop-filter: blur(6px);
      }
      #fishbar.big { width: min(610px, 68vw); }
      #fishbar .fb-head {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        flex-wrap: wrap;
      }
      #fishbar .mode-seal {
        font-family: var(--serif); font-size: 11.5px; font-weight: 600; letter-spacing: .03em;
        padding: 2px 7px; border-radius: 5px;
        color: #f6dca0;
        background: linear-gradient(180deg, rgba(185, 138, 60, 0.26), rgba(140, 98, 34, 0.22));
        border: 1px solid rgba(232, 192, 112, 0.52);
        white-space: nowrap;
      }
      #fishbar .nm {
        font-family: var(--brush); font-size: 22px; line-height: 1.08; letter-spacing: .05em;
        color: var(--snow); text-shadow: 0 2px 8px rgba(0,0,0,.65);
        display: inline-flex; gap: 7px; justify-content: center; align-items: center;
        margin: 0 auto;
      }
      #fishbar .nm b {
        font-family: var(--serif); font-size: 11px; font-weight: 700; letter-spacing: .10em;
        color: #1f201b; background: linear-gradient(180deg, #ffe094, #e5b254);
        padding: 1px 6px 2px; border-radius: 4px; transform: none;
      }
      #fishbar .nm em.wt {
        font-style: normal; font-family: var(--sans); font-size: 11.5px; font-weight: 500;
        color: rgba(245, 236, 214, 0.78); letter-spacing: 0;
      }
      #fishbar .dist-pill {
        font-family: var(--sans); font-size: 11.5px; font-weight: 600;
        font-variant-numeric: tabular-nums;
        padding: 2px 9px; border-radius: 999px;
        background: rgba(245, 242, 234, 0.10);
        border: 1px solid rgba(245, 242, 234, 0.24);
        color: #f5f2ea; white-space: nowrap;
        transition: background .18s ease, border-color .18s ease, color .18s ease;
      }
      #fishbar .dist-pill.close {
        background: rgba(240, 190, 90, 0.22); border-color: rgba(248, 210, 122, 0.62); color: #ffe7ad;
      }
      #fishbar .dist-pill.ready {
        background: rgba(74, 198, 136, 0.30); border-color: rgba(144, 244, 190, 0.88); color: #e6fff2;
        box-shadow: 0 0 10px rgba(102, 226, 162, 0.32);
      }
      #fishbar .hook-badge {
        display: inline-flex; align-items: center; justify-content: center;
        padding: 2px 9px; border-radius: 999px;
        font-family: var(--serif); font-size: 11px; font-weight: 700; letter-spacing: .03em;
        white-space: nowrap; border: 1px solid rgba(245, 242, 234, 0.24);
        background: rgba(245, 242, 234, 0.08); color: rgba(245, 242, 234, 0.76);
        text-shadow: 0 1px 3px rgba(0,0,0,.62);
      }
      #fishbar .hook-badge.solid {
        color: #eafff2;
        background: linear-gradient(90deg, rgba(38, 134, 96, 0.46), rgba(92, 206, 154, 0.34));
        border-color: rgba(148, 246, 194, 0.92);
        box-shadow: 0 0 12px rgba(92, 222, 164, 0.24);
      }
      #fishbar .hook-badge.standard {
        color: #fff3d4;
        background: linear-gradient(90deg, rgba(112, 108, 104, 0.34), rgba(164, 146, 104, 0.28));
        border-color: rgba(232, 210, 156, 0.56);
      }
      #fishbar .hook-badge.shallow {
        color: #ffe8b8;
        background: linear-gradient(90deg, rgba(176, 112, 42, 0.42), rgba(220, 158, 58, 0.32));
        border-color: rgba(255, 214, 138, 0.88);
        box-shadow: 0 0 10px rgba(236, 176, 74, 0.18);
      }

      /* 3-stage fight progression strip + stamina bar with 28% landing line */
      #fishbar .fb-stages {
        display: flex; align-items: center; justify-content: space-between;
        margin-top: 5px; padding: 0 2px;
        font-family: var(--serif); font-size: 10.5px; color: rgba(245, 242, 234, 0.45);
        letter-spacing: .03em;
      }
      #fishbar .fb-stages span {
        display: inline-flex; align-items: center; gap: 3px; transition: color .2s ease;
      }
      #fishbar .fb-stages span.on {
        color: #f7dfb0; font-weight: 600;
      }
      #fishbar.land .fb-stages span.s3 {
        color: #fff2be; text-shadow: 0 0 8px rgba(255, 224, 132, 0.5);
      }
      #fishbar .bar-wrap {
        position: relative; margin-top: 4px; padding-top: 1px;
      }
      #fishbar .bar {
        margin-top: 0; height: 10px; border-radius: 5px;
        background: linear-gradient(90deg, rgba(240, 198, 106, 0.16) 0 28%, rgba(10, 16, 16, 0.72) 28% 100%);
      }
      #fishbar.big .bar { height: 13px; }
      #fishbar .kill-mark {
        position: absolute; left: 28%; top: -2px; bottom: -2px; width: 2px;
        background: #f4ca6c; box-shadow: 0 0 6px rgba(244, 202, 108, 0.85);
        z-index: 4; pointer-events: none;
      }
      #fishbar .kill-mark i {
        position: absolute; left: 50%; top: -13px; transform: translateX(-50%);
        font-style: normal; font-family: var(--serif); font-size: 9.5px; font-weight: 600;
        line-height: 1; padding: 1px 4px; border-radius: 3px;
        background: rgba(24, 20, 12, 0.88); border: 1px solid rgba(244, 202, 108, 0.65);
        color: #f7da8e; white-space: nowrap;
      }
      #fishbar .kill-mark.passed {
        background: #9ef8c6; box-shadow: 0 0 8px rgba(142, 248, 192, 0.95);
      }
      #fishbar .kill-mark.passed i {
        border-color: rgba(148, 246, 194, 0.88); color: #d8ffea; background: rgba(14, 34, 26, 0.92);
      }
      #fishbar .tag { margin-top: 6px; font-size: 14.5px; min-height: 1.35em; }

      /* Cover escape alert & special landing tools */
      #fishbar .cover-alert {
        display: none; margin: 6px auto 0; padding: 5px 12px 6px; max-width: 98%; border-radius: 9px;
        background: linear-gradient(90deg, rgba(185,56,28,.88), rgba(218,116,28,.88));
        border: 1px solid rgba(255,212,140,.92); color: #fff8ec;
        font-family: var(--serif); font-size: 13px; font-weight: 600;
        box-shadow: 0 4px 16px rgba(220,68,36,.42);
        animation: coverFlash .48s ease-in-out infinite alternate;
      }
      #fishbar .cover-alert.on { display: block; }
      #fishbar .cover-alert .turn-bar {
        height: 4px; margin-top: 4px; border-radius: 2px; background: rgba(10,16,16,.45); overflow: hidden;
      }
      #fishbar .cover-alert .turn-bar i {
        display: block; height: 100%; width: 0; background: linear-gradient(90deg, #ffe08a, #98f0b8);
        transition: width .08s linear;
      }
      #fishbar.land.harpoon .tag {
        padding: 4px 12px; border-radius: 999px;
        background: linear-gradient(90deg, rgba(168,104,34,.88), rgba(214,148,56,.88));
        border: 1px solid rgba(255,226,158,.95); color: #fffaf0; font-weight: 700;
        box-shadow: 0 3px 16px rgba(214,142,48,.48);
        animation: coverFlash .52s ease-in-out infinite alternate;
      }
      #fishbar.land.harpoon .tag .cap.land {
        background: rgba(28,18,8,.72); border-color: rgba(255,232,176,.9); color: #ffe8ad;
      }
      #fishbar.land.gaff .tag {
        padding: 4px 12px; border-radius: 999px;
        background: linear-gradient(90deg, rgba(30,78,118,.88), rgba(54,118,162,.88));
        border: 1px solid rgba(196,234,255,.92); color: #f4fbff; font-weight: 700;
        box-shadow: 0 3px 15px rgba(58,138,192,.44);
        animation: coverFlash .56s ease-in-out infinite alternate;
      }
      #fishbar.land.gaff .tag .cap.land {
        background: rgba(10,24,38,.72); border-color: rgba(198,236,255,.88); color: #dff4ff;
      }

      /* Responsive refinements (narrow / portrait / 4K) */
      #hud.narrow #fight .dialbox, #hud.narrow #fight .dial { width: 128px; }
      #hud.narrow #fight .dial { height: 70px; }
      #hud.narrow #fight .num { font-size: 17px; }
      #hud.narrow #fishbar { padding: 6px 10px 7px; }
      #hud.narrow #fishbar .mode-seal { font-size: 10.5px; padding: 1px 5px; }
      #hud.narrow #fishbar .dist-pill { font-size: 10.5px; padding: 1px 7px; }
      #hud.narrow #fishbar .fb-stages { display: none; }

      #hud.portrait #fight {
        flex-wrap: wrap; padding: 7px 10px; gap: 5px 8px;
        background: linear-gradient(160deg, rgba(10, 18, 20, 0.84), rgba(8, 14, 16, 0.90));
      }
      #hud.portrait #fight .fh-top { gap: 8px; }
      #hud.portrait #fight .dialbox, #hud.portrait #fight .dial { width: 102px; }
      #hud.portrait #fight .dial { height: 56px; }
      #hud.portrait #fight .num { font-size: 15.5px; }
      #hud.portrait #fight .cap { font-size: 10.5px; }
      #hud.portrait #fight .fh-mode-head, #hud.portrait #fight .sea-beats, #hud.portrait #fight .pump-badge { display: none; }
      #hud.portrait #fight .steer-compass { padding: 4px 7px 5px; }
      #hud.portrait #fight .steer-track { height: 22px; }
      #hud.portrait #fight .target-zone .tz-lbl { font-size: 9.5px; }
      #hud.portrait #fishbar {
        width: min(94vw, 370px);
        padding: 6px 10px 7px;
        border-radius: 12px;
      }
      #hud.portrait #fishbar .nm {
        font-size: 18px;
        gap: 5px;
      }
      #hud.portrait #fishbar .mode-seal,
      #hud.portrait #fishbar .dist-pill {
        font-size: 10px;
      }
      #hud.portrait #fishbar .fb-stages {
        display: none;
      }
      #hud.portrait #fishbar .tag {
        margin-top: 5px;
        font-size: 12.5px;
        min-height: 1.2em;
      }
      #hud.short-landscape #fight {
        width: min(322px, calc(100vw - 24px));
        padding: 7px 9px 8px;
        gap: 4px 8px;
      }
      #hud.short-landscape #fight .dialbox,
      #hud.short-landscape #fight .dial {
        width: 112px;
      }
      #hud.short-landscape #fight .dial {
        height: 60px;
      }
      #hud.short-landscape #fight .num {
        font-size: 15px;
      }
      #hud.short-landscape #fight .cap,
      #hud.short-landscape #fight .fh-side {
        font-size: 10.5px;
      }
      #hud.short-landscape #fight .fh-mode-head {
        display: none;
      }
      #hud.short-landscape #fight .steer-compass {
        padding: 4px 7px 5px;
      }
      #hud.short-landscape #fight .steer-track {
        height: 20px;
      }
      #hud.short-landscape #fight .pump-badge {
        padding: 3px 8px;
        font-size: 10.5px;
      }
      #hud.short-landscape #fishbar {
        width: min(420px, 60vw);
        padding: 5px 9px 6px;
        border-radius: 12px;
      }
      #hud.short-landscape #fishbar .nm {
        font-size: 17px;
      }
      #hud.short-landscape #fishbar .mode-seal,
      #hud.short-landscape #fishbar .dist-pill {
        font-size: 10px;
      }
      #hud.short-landscape #fishbar .fb-stages {
        display: none;
      }
      #hud.short-landscape #fishbar .tag {
        margin-top: 4px;
        font-size: 12px;
      }

      @media (min-width: 1800px) and (min-height: 950px) {
        #hud:not(.portrait) #fight { width: 456px; padding: 14px 18px 13px 14px; }
        #fight .dialbox, #fight .dial { width: 184px; }
        #fight .dial { height: 98px; }
        #fight .num { font-size: 23px; }
        #fishbar { width: min(590px, 48vw); padding: 10px 18px 11px; }
        #fishbar.big { width: min(700px, 56vw); }
      }
      @keyframes pumpCue { from { transform: translateY(0); } to { transform: translateY(1.5px); } }
      @keyframes coverFlash { from { opacity: .86; transform: scale(.992); } to { opacity: 1; transform: scale(1.012); } }
    `;
    document.head.appendChild(st);
  }

  /* ---------- 1. Swiss Mechanical Watch + Song-Gold SVG Tension Dial ---------- */
  const dial = document.createElementNS(NS, 'svg');
  dial.setAttribute('viewBox', '0 0 220 122');
  dial.setAttribute('class', 'dial');
  let ticks = '';
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const major = i % 5 === 0 || i === 14 || i === 17;
    const r0 = major ? 69.5 : 73.5, r1 = 78.5;
    const [x0, y0] = pt(u, r0), [x1, y1] = pt(u, r1);
    const col = i >= 17 ? 'rgba(242,108,86,.82)' : i >= 14 ? 'rgba(244,198,104,.78)' : `rgba(245,242,234,${major ? 0.62 : 0.25})`;
    ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${col}" stroke-width="${major ? 1.8 : 1.0}" stroke-linecap="round"/>`;
  }
  const initNeedleDeg = (-ang(0) * 180 / Math.PI).toFixed(1);
  dial.innerHTML = `
    <defs>
      <linearGradient id="fh-grad-safe" x1="0%" y1="100%" x2="72%" y2="0%">
        <stop offset="0%" stop-color="#4ea27a"/>
        <stop offset="100%" stop-color="#9fe4be"/>
      </linearGradient>
      <linearGradient id="fh-grad-warn" x1="0%" y1="0%" x2="100%" y2="40%">
        <stop offset="0%" stop-color="#d8a248"/>
        <stop offset="100%" stop-color="#ffdc82"/>
      </linearGradient>
      <linearGradient id="fh-grad-crit" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#e05840"/>
        <stop offset="100%" stop-color="#ff7b63"/>
      </linearGradient>
      <linearGradient id="fh-grad-gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fff0bc"/>
        <stop offset="55%" stop-color="#e4b456"/>
        <stop offset="100%" stop-color="#9e7124"/>
      </linearGradient>
    </defs>
    <path d="${arc(0, 1, 92)}" stroke="rgba(232,208,158,.22)" stroke-width="0.9" stroke-dasharray="1.5 3.5" fill="none"/>
    <path d="${arc(0, 1, 66)}" stroke="rgba(245,242,234,.10)" stroke-width="0.8" fill="none"/>
    <path d="${arc(0, 1, R)}" stroke="rgba(245,242,234,.12)" stroke-width="9.5" fill="none" stroke-linecap="round"/>
    <path d="${arc(0, 0.70, R)}" stroke="url(#fh-grad-safe)" stroke-width="9.5" fill="none" stroke-linecap="round" opacity=".78"/>
    <path d="${arc(0.70, 0.85, R)}" stroke="url(#fh-grad-warn)" stroke-width="9.5" fill="none" opacity=".86"/>
    <path d="${arc(0.85, 1, R)}" stroke="url(#fh-grad-crit)" stroke-width="9.5" fill="none" stroke-linecap="round" opacity=".92"/>
    <path class="live" d="${arc(0, 0.002, R)}" stroke="#fffaf0" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".95"/>
    ${ticks}
    <g class="drag-mark">
      <line x1="0" y1="2" x2="0" y2="15" stroke="#ffe29a" stroke-width="1.3" stroke-dasharray="2 1.5"/>
      <path d="M0 2 L-5.2 -7.5 L0 -5.6 L5.2 -7.5 Z" fill="url(#fh-grad-gold)" stroke="#fff4d0" stroke-width="0.6"/>
    </g>
    <g class="needle-grp" transform="translate(${CX},${CY}) rotate(${initNeedleDeg})">
      <path d="M-13 0 L-4 -2.3 L54 -1.4 L72 0 L54 1.4 L-4 2.3 Z" fill="#fbf7ee"/>
      <path d="M-13 0 L-4 2.3 L54 1.4 L72 0 Z" fill="#d9c08c"/>
      <circle cx="0" cy="0" r="6.4" fill="url(#fh-grad-gold)"/>
      <circle cx="0" cy="0" r="2.6" fill="#141e1e"/>
    </g>`;

  const liveArcEl = dial.querySelector('.live');
  const dragMarkEl = dial.querySelector('.drag-mark');
  const needleGrpEl = dial.querySelector('.needle-grp');

  const numMain = h('span');
  const numSub = h('small');
  const num = h('div', { class: 'num' }, numMain, numSub);
  const cap = h('div', { class: 'cap' });
  const dialBox = h('div', { class: 'dialbox' }, dial, num, cap);

  /* ---------- 2. Five Mode-Exclusive Tactical Sub-Modules ---------- */
  const modeTagEl = h('span', { class: 'fh-mode-tag' });
  const feelChipEl = h('span', { class: 'fh-feel-chip' });
  const modeHead = h('div', { class: 'fh-mode-head' }, modeTagEl, feelChipEl);

  // ① TAI (台钓手竿：竿身满弓蓄能条 + 当前线长余量)
  const taiBowLbl = h('span', { class: 'k' });
  const taiBowVal = h('span', { class: 'v' });
  const taiBowFill = h('i');
  const taiBowBar = h('div', { class: 'm-bar tai-bow' }, taiBowFill, h('span', { class: 'red-zone' }));
  const taiLenLbl = h('span', { class: 'k' });
  const taiLenVal = h('span', { class: 'v' });
  const taiLenFill = h('i');
  const taiLenBar = h('div', { class: 'm-bar tai-margin' }, taiLenFill);
  const modTai = h('div', { class: 'm-mod hidden' },
    h('div', { class: 'm-kv' }, taiBowLbl, taiBowVal),
    taiBowBar,
    h('div', { class: 'm-kv' }, taiLenLbl, taiLenVal),
    taiLenBar
  );

  // ② LURE (路亚：星形泄力 + 1~5速收线阶梯柱 + 主线余量 + 跃水洗鳃瞬时高亮)
  const lureDragLbl = h('span', { class: 'k' });
  const lureDragVal = h('span', { class: 'v' });
  const lureGearLbl = h('span', { class: 'k' });
  const gearBars = [1, 2, 3, 4, 5].map((k) => h('i', { class: `s${k}` }));
  const lureStairWrap = h('span', { class: 'stair-wrap' }, ...gearBars);
  const lureLineLbl = h('span', { class: 'k' });
  const lureLineVal = h('span', { class: 'v' });
  const lureSpoolFill = h('i');
  const lureSpoolBar = h('div', { class: 'm-bar spool-bar' }, lureSpoolFill);
  const lureJumpPill = h('div', { class: 'lure-jump-pill' });
  const modLure = h('div', { class: 'm-mod hidden' },
    h('div', { class: 'm-kv' }, lureDragLbl, lureDragVal),
    h('div', { class: 'lure-gear-row' }, lureGearLbl, lureStairWrap),
    h('div', { class: 'm-kv' }, lureLineLbl, lureLineVal),
    lureSpoolBar,
    lureJumpPill
  );

  // ③ SEA (远海大物船钓：深海垂直起浮高度计 + 双键连携泵鱼节拍槽 + 杠杆泄力)
  const seaDepthLbl = h('span', { class: 'k' });
  const seaDepthVal = h('span', { class: 'v' });
  const seaAltFill = h('i', { class: 'sea-alt-fill' });
  const seaAltLeft = h('span', { class: 'sea-alt-lbl' });
  const seaAltRight = h('span', { class: 'sea-alt-lbl' });
  const seaAltFish = h('span', { class: 'sea-alt-fish' }, '🐟▸');
  const seaAltTrack = h('div', { class: 'sea-alt-track' }, seaAltFill, seaAltLeft, seaAltRight, seaAltFish);
  const seaDragLbl = h('span', { class: 'k' });
  const seaDragVal = h('span', { class: 'v' });
  const seaBeat1 = h('span', { class: 'sea-beat' });
  const seaBeat2 = h('span', { class: 'sea-beat' });
  const seaBeats = h('div', { class: 'sea-beats' }, seaBeat1, seaBeat2);
  const modSea = h('div', { class: 'm-mod hidden' },
    h('div', { class: 'm-kv' }, seaDepthLbl, seaDepthVal),
    seaAltTrack,
    h('div', { class: 'm-kv' }, seaDragLbl, seaDragVal),
    seaBeats
  );

  // ④ FLY (山溪飞蝇：细子线护线甜区 + 指间阻尼 & 手控收线节奏)
  const flySweetLbl = h('span', { class: 'k' });
  const flySweetVal = h('span', { class: 'v' });
  const flySweetPip = h('i', { class: 'fly-sweet-pip' });
  const flySweetBar = h('div', { class: 'fly-sweet-bar' }, h('span', { class: 'fly-sweet-zone' }), flySweetPip);
  const flyLineLbl = h('span', { class: 'k' });
  const flyLineVal = h('span', { class: 'v' });
  const flyRhythmLbl = h('span', { class: 'k' });
  const flyRhythmVal = h('span', { class: 'v' });
  const modFly = h('div', { class: 'm-mod hidden' },
    h('div', { class: 'm-kv' }, flySweetLbl, flySweetVal),
    flySweetBar,
    h('div', { class: 'm-kv' }, flyLineLbl, flyLineVal),
    h('div', { class: 'm-kv' }, flyRhythmLbl, flyRhythmVal)
  );

  // ⑤ ICE (冰湖冰钓：距冰洞口垂直距离 + 冰洞导引槽 + 防蹭冰棱警戒)
  const iceDistLbl = h('span', { class: 'k' });
  const iceDistVal = h('span', { class: 'v' });
  const iceLeftLbl = h('span', { class: 'ice-bore-lbl' });
  const iceRightLbl = h('span', { class: 'ice-bore-lbl' });
  const iceFishCur = h('span', { class: 'ice-bore-fish' }, '🐟▸');
  const iceBoreTrack = h('div', { class: 'ice-bore-track' }, iceLeftLbl, iceRightLbl, iceFishCur);
  const iceRimGuard = h('div', { class: 'ice-rim-guard' });
  const modIce = h('div', { class: 'm-mod hidden' },
    h('div', { class: 'm-kv' }, iceDistLbl, iceDistVal),
    iceBoreTrack,
    iceRimGuard
  );

  // Leader abrasion against underwater cover (0..100%, shared across modes when near cover)
  const abrK = h('span', { class: 'k' });
  const abrB = h('b', {});
  const abrFill = h('i');
  const abrasionRow = h('div', { class: 'row abrasion hidden' }, abrK, abrB, h('span', { class: 'spool' }, abrFill));

  const sidePanel = h('div', { class: 'fh-side' }, modeHead, modTai, modLure, modSea, modFly, modIce, abrasionRow);
  const topCluster = h('div', { class: 'fh-top' }, dialBox, sidePanel);

  /* ---------- 3. Counter-Pull Steering Compass (0.5s Zero-Learning-Curve) ---------- */
  const steerTitle = h('span', { class: 'steer-title' });
  const steerCue = h('em', { class: 'steer-cue' });
  const targetLbl = h('span', { class: 'tz-lbl' });
  const targetZone = h('div', { class: 'target-zone left-side' }, targetLbl);
  const fishCur = h('span', { class: 'fish-cur' }, '🐟▸');
  const rodCur = h('span', { class: 'rod-cur' }, '🎣');
  const steerTrack = h('div', { class: 'steer-track' }, targetZone, fishCur, rodCur);
  const steerCompass = h('div', { class: 'steer-compass' },
    h('div', { class: 'steer-head' }, steerTitle, steerCue),
    steerTrack
  );

  const pumpBadge = h('div', { class: 'pump-badge' });
  const card = h('div', { id: 'fight', class: 'shadowed' }, topCluster, steerCompass, pumpBadge);

  /* ---------- 4. Top-Centre Three-Stage Fight Banner (#fishbar) ---------- */
  const modeSealEl = h('span', { class: 'mode-seal' });
  const nmBadgeEl = h('b');
  const nmTextEl = h('span');
  const nmWtEl = h('em', { class: 'wt' });
  const nmEl = h('div', { class: 'nm' }, nmBadgeEl, nmTextEl, nmWtEl);
  const hookBadgeEl = h('span', { class: 'hook-badge' });
  const distPillEl = h('span', { class: 'dist-pill' });
  const fbHead = h('div', { class: 'fb-head' }, modeSealEl, nmEl, hookBadgeEl, distPillEl);

  const stg1El = h('span', { class: 's1' });
  const stg2El = h('span', { class: 's2' });
  const stg3El = h('span', { class: 's3' });
  const fbStages = h('div', { class: 'fb-stages' }, stg1El, stg2El, stg3El);

  const ghostBarEl = h('i', { class: 'ghost' });
  const fillBarEl = h('i', { class: 'fill' });
  const killLblEl = h('i');
  const killMarkEl = h('span', { class: 'kill-mark' }, killLblEl);
  const barWrap = h('div', { class: 'bar-wrap' },
    h('div', { class: 'bar' }, ghostBarEl, fillBarEl),
    killMarkEl
  );

  const arrowEl = h('span', { class: 'arrow' });
  const tagTxtEl = h('span', { class: 'txt' });
  const keyCapEl = h('kbd', { class: 'cap land' });
  const tagRow = h('div', { class: 'tag' }, arrowEl, tagTxtEl, keyCapEl);

  const coverTxt = h('div', { class: 'cover-txt' });
  const coverTurnFill = h('i');
  const coverAlert = h('div', { class: 'cover-alert' }, coverTxt, h('div', { class: 'turn-bar' }, coverTurnFill));

  const fishbar = h('div', { id: 'fishbar' }, fbHead, fbStages, barWrap, tagRow, coverAlert);
  const edge = h('div', { id: 'dangeredge' });

  let ghost = 1, seen = false, runT = 0, landed0 = false, tired0 = false, sx = null, vx = 0, feelKg = 0, onBeat = null;
  let pumpHoldT = 0, heldPumpCls = 'pump-badge', heldPumpTxt = '';
  let tagHoldT = 0, heldTagTxt = '', heldArrowTxt = '';
  let lastGear = -1, lastEdgeOp = -1;

  const F = { card, fishbar, edge };
  F.onBeat = (fn) => { onBeat = fn; };
  F.hooked = (c) => { feelKg = c.kind === 'shiba' ? c.fakeKg : c.weightKg * (0.8 + Math.random() * 0.4); };
  F.run = () => { runT = 1.3; fishbar.classList.remove('kick'); void fishbar.offsetWidth; fishbar.classList.add('kick'); };
  F.reset = () => {
    card.classList.remove('on', 'hot', 'crit', 'pole');
    fishbar.classList.remove('on', 'land', 'harpoon', 'gaff', 'tiring', 'run', 'big', 'kick');
    coverAlert.classList.remove('on');
    abrasionRow.classList.add('hidden');
    setTxt(hookBadgeEl, ''); setCls(hookBadgeEl, 'hook-badge');
    setTxt(pumpBadge, ''); setCls(pumpBadge, 'pump-badge');
    pumpHoldT = 0; heldPumpTxt = ''; tagHoldT = 0; heldTagTxt = ''; heldArrowTxt = '';
    if (game && game._snagRing) game._snagRing.group.visible = false;
    edge.style.opacity = '0'; lastEdgeOp = 0;
    ghost = 1; seen = false; runT = 0; landed0 = false; tired0 = false; sx = null; vx = 0;
  };

  F.update = (m, dt, W, H) => {
    const f = m && m.fight;
    const fighting = !!f && (m.state === 'fight' || m.state === 'hand') && game.state === 'play';
    if (!fighting) {
      if (card.classList.contains('on') || fishbar.classList.contains('on')) F.reset();
      return;
    }

    const Z = zh();
    const rawMode = game.modeId || f.rodMode || f.mode || (f.dragKg == null ? 'tai' : 'lure');
    const isIceHand = rawMode === 'ice' && (m.state === 'hand' || f.dragKg == null);
    const modeId = ['tai', 'lure', 'sea', 'fly', 'ice'].includes(rawMode) ? rawMode : (f.dragKg == null ? 'tai' : 'lure');
    const noDrag = f.dragKg == null;
    const c = f.c;

    card.classList.add('on');
    card.classList.toggle('pole', noDrag);

    /* ---------- 1. Watchmaker Tension Dial ---------- */
    const v = clamp(f.tension / f.lineKg, 0, 1.1);
    const clampedV = Math.min(v, 1.02);
    const needleDeg = (-ang(clampedV) * 180 / Math.PI).toFixed(1);
    setAttr(needleGrpEl, 'transform', `translate(${CX},${CY}) rotate(${needleDeg})`);

    const arcV = Math.round(Math.max(0.002, Math.min(v, 1)) * 250) / 250;
    if (liveArcEl._av !== arcV) {
      liveArcEl._av = arcV;
      liveArcEl.setAttribute('d', arc(0, arcV, R));
    }
    setAttr(liveArcEl, 'stroke', v > 0.85 ? '#ff9d88' : v > 0.70 ? '#ffe49c' : '#fffaf0');

    setDisp(dragMarkEl, !noDrag);
    if (!noDrag) {
      const dv = clamp(f.dragKg / f.lineKg, 0, 1);
      const dvQ = Math.round(dv * 200) / 200;
      if (dragMarkEl._dv !== dvQ) {
        dragMarkEl._dv = dvQ;
        const [dx, dy] = pt(dvQ, R + 8.5);
        const rot = (90 - ang(dvQ) * 180 / Math.PI).toFixed(1);
        dragMarkEl.setAttribute('transform', `translate(${dx.toFixed(1)},${dy.toFixed(1)}) rotate(${rot})`);
      }
      setCls(dragMarkEl, f.paying ? 'drag-mark slipping' : 'drag-mark');
    }

    const danger = clamp((v - 0.72) / 0.28, 0, 1);
    const isCrit = (f.overT || 0) > 0.02 || v > 0.98;
    card.classList.toggle('hot', v > 0.85 && !isCrit);
    card.classList.toggle('crit', isCrit);

    const tStr = f.tension < 10 ? f.tension.toFixed(1) : f.tension.toFixed(0);
    setTxt(numMain, tStr);
    setTxt(numSub, `/ ${f.lineKg} kg`);

    let capTxt, capCls = 'cap';
    if (v > 0.98) {
      capTxt = Z ? '⚠ 断线红区 · 立刻松手' : '⚠ Breaking! Release now';
    } else if (v > 0.85) {
      capTxt = Z ? '张力逼近极限 · 准备卸力' : 'High load · Ease off';
    } else if (f.paying) {
      capTxt = Z ? '✦ 泄力滑出护线中' : '✦ Drag slipping safely';
      capCls = 'cap slip';
    } else {
      capTxt = Z ? '线组张力（安全区）' : 'Line Tension (Safe)';
    }
    setCls(cap, capCls);
    setTxt(cap, capTxt);

    const edgeOp = Math.round(danger * danger * 850) / 1000;
    if (edgeOp !== lastEdgeOp) {
      lastEdgeOp = edgeOp;
      edge.style.opacity = edgeOp.toFixed(3);
    }

    /* ---------- 2. Mode Header & Weight Feel ---------- */
    const feelTxt = f.t > 1.1
      ? (c.kind === 'shiba'
          ? (Z ? `${SPECIALS.shiba.fakeZh} ≈${c.fakeKg}kg` : `${SPECIALS.shiba.fakeEn} ~${c.fakeKg}kg`)
          : (Z ? `手感 ≈ ${feelKg.toFixed(feelKg < 10 ? 1 : 0)} kg` : `Feels ~${feelKg.toFixed(feelKg < 10 ? 1 : 0)} kg`))
      : '';
    setTxt(feelChipEl, feelTxt);

    modTai.classList.toggle('hidden', modeId !== 'tai');
    modLure.classList.toggle('hidden', modeId !== 'lure');
    modSea.classList.toggle('hidden', modeId !== 'sea');
    modFly.classList.toggle('hidden', modeId !== 'fly');
    modIce.classList.toggle('hidden', modeId !== 'ice');

    const g = clamp(game.reelGear || 3, 1, 5);
    const inpDown = !!(game.input && game.input.down);
    let wantPumpCls = 'pump-badge', wantPumpTxt = '', urgentPump = false;

    /* ---- Mode Sub-Module ①: TAI (台钓手竿模式) ---- */
    if (modeId === 'tai') {
      setTxt(modeTagEl, Z ? '🎋 手竿满弓溜鱼' : '🎋 Fixed-Pole Cushion');
      const reachFrac = clamp(f.dist / Math.max(1, f.maxDist), 0, 1.08);
      const rodOver = f.rodLoad || 0;
      const bowLoad = clamp(Math.max(v, rodOver * 0.85, reachFrac > 0.86 ? (reachFrac - 0.12) : 0), 0, 1);
      const tugWarn = reachFrac > 0.84 || v > 0.82 || rodOver > 0.88;

      setTxt(taiBowLbl, Z ? '🎋 竿身满弓蓄能' : '🎋 Blank Bow Flex');
      setCls(taiBowVal, tugWarn ? 'v danger' : bowLoad > 0.35 ? 'v jade' : 'v');
      setTxt(taiBowVal, tugWarn
        ? (Z ? '⚠ 拔河切线警戒' : '⚠ Straight-Pull Risk')
        : (Z ? `弹性护线 ${Math.round(bowLoad * 100)}%` : `Flex Cushion ${Math.round(bowLoad * 100)}%`));
      setWidthPct(taiBowFill, bowLoad * 100);

      const marginM = Math.max(0, f.maxDist - f.dist);
      const lowMargin = marginM < 1.3 || reachFrac > 0.78;
      setTxt(taiLenLbl, Z ? '当前线长余量' : 'Line Reach Left');
      setCls(taiLenVal, lowMargin ? 'v warn' : 'v');
      setTxt(taiLenVal, Z ? `余 ${marginM.toFixed(1)} m（距尖 ${f.dist.toFixed(1)}m）` : `${marginM.toFixed(1)} m left`);
      setCls(taiLenBar, lowMargin ? 'm-bar tai-margin low' : 'm-bar tai-margin');
      setWidthPct(taiLenFill, clamp(marginM / Math.max(1, f.maxDist), 0, 1) * 100);

      if (!f.canLand) {
        if (v > 0.85 || reachFrac > 0.90) {
          wantPumpCls += ' grind';
          wantPumpTxt = Z ? '● 拔河红区警戒 · 立刻松开左键借竿身回弹卸力！' : '● Red Zone · Release LMB to let blank cushion!';
          urgentPump = true;
        } else if (inpDown) {
          wantPumpCls += ' lifting';
          wantPumpTxt = Z ? '🎋 立竿满弓蓄劲中 · 进红区松手借竿身回弹溜鱼' : '🎋 Pole Bowed · Release in red zone to cushion';
        } else {
          wantPumpCls += ' calm-jade';
          wantPumpTxt = Z ? '🎋 按住左键抬竿立弓 · 进红区松手借竿身回弹溜鱼' : '🎋 Hold LMB to bow pole · Release in red to cushion';
        }
      }
    }

    /* ---- Mode Sub-Module ②: LURE (路亚模式) ---- */
    else if (modeId === 'lure') {
      setTxt(modeTagEl, Z ? '⚙️ 星形泄力 · 路亚' : '⚙️ Star-Drag Lure');
      const dragVal = (f.dragKg || 0).toFixed(1);
      setTxt(lureDragLbl, Z ? '星形泄力 [Q/E]' : 'Star Drag [Q/E]');
      setCls(lureDragVal, f.paying ? 'v warn' : 'v');
      setTxt(lureDragVal, f.paying ? (Z ? `${dragVal} kg · 出线中` : `${dragVal} kg · Slip`) : `${dragVal} kg`);

      setTxt(lureGearLbl, Z ? `收线档位 ${g}/5 速 [滚轮]` : `Retrieve ${g}/5 [Wheel]`);
      if (g !== lastGear) {
        lastGear = g;
        for (let i = 0; i < 5; i++) gearBars[i].classList.toggle('on', i < g);
      }

      const outM = f.dist + 1.5;
      const spFrac = clamp(f.dist / Math.max(1, f.maxDist), 0, 1);
      setTxt(lureLineLbl, Z ? '线杯出线' : 'Line Out');
      setCls(lureLineVal, spFrac > 0.72 ? 'v danger' : 'v');
      setTxt(lureLineVal, `${outM.toFixed(1)} / ${Math.round(f.maxDist)} m`);
      setCls(lureSpoolBar, spFrac > 0.72 ? 'm-bar spool-bar low' : 'm-bar spool-bar');
      setWidthPct(lureSpoolFill, spFrac * 100);

      const jumping = f.behaviour === 'jump';
      const shaking = !jumping && f.behaviour === 'headshake';
      if (jumping) {
        setCls(lureJumpPill, 'lure-jump-pill on');
        setTxt(lureJumpPill, Z ? '💦 跃水洗鳃！松手压竿护线防脱钩！' : '💦 Gill-jump! Release & drop tip!');
      } else if (shaking) {
        setCls(lureJumpPill, 'lure-jump-pill on shake');
        setTxt(lureJumpPill, Z ? '〰 水下顿头洗鳃 · 稳住张力勿硬拽' : '〰 Headshake · Keep steady cushion');
      } else {
        setCls(lureJumpPill, 'lure-jump-pill');
      }
    }

    /* ---- Mode Sub-Module ③: SEA (远海大物船钓模式) ---- */
    else if (modeId === 'sea') {
      const bottomM = Math.max(12, Math.round(m.bottomM || 78));
      const curDepth = clamp(Number.isFinite(m.depthM) ? m.depthM : (f.fishDepth != null ? f.fishDepth : f.dist * 0.65), 0.3, bottomM);
      const ascentPct = clamp((1 - curDepth / bottomM) * 100, 3, 97);
      const hullDive = !!m.dive;

      setTxt(modeTagEl, hullDive ? (Z ? '⚠ 巨物钻船底警戒' : '⚠ Hull-Keel Dive!') : (Z ? '🌊 深海垂直起浮计' : '🌊 Deep Ascent Meter'));
      setTxt(seaDepthLbl, Z ? `海底 ${bottomM}m` : `Seabed ${bottomM}m`);
      setCls(seaDepthVal, hullDive ? 'v danger' : curDepth < 5 ? 'v jade' : 'v');
      setTxt(seaDepthVal, hullDive
        ? (Z ? '⚠ 防蹭龙骨！反压竿' : '⚠ Clear the keel!')
        : (Z ? `鱼深 ${curDepth.toFixed(1)} m ▶ 水面` : `Depth ${curDepth.toFixed(1)} m ▶ 0m`));

      setTxt(seaAltLeft, `${bottomM}m`);
      setTxt(seaAltRight, Z ? '水面 0m' : 'Surface');
      setWidthPct(seaAltFill, ascentPct);
      setLeftPct(seaAltFish, ascentPct);

      const dragVal = (f.dragKg || 0).toFixed(1);
      setTxt(seaDragLbl, Z ? '杠杆泄力 [Q/E]' : 'Lever Drag [Q/E]');
      setCls(seaDragVal, f.paying ? 'v warn' : 'v');
      setTxt(seaDragVal, `${dragVal} kg · ${Z ? '出线' : 'Out'} ${(f.dist + 1.5).toFixed(0)}m`);

      const liftingStep = !!(f.pumpLift || (f.dualCoop && !f.windWindow));
      const windStep = !!(f.windWindow || f.pumpTopped || (f.dualCoop && !f.pumpLift));
      setCls(seaBeat1, liftingStep ? 'sea-beat on-lift' : 'sea-beat');
      setTxt(seaBeat1, f.dualCoop ? (Z ? '① 双键自动拔起' : '① Auto Lift') : (Z ? '① 按住右键拔起' : '① Hold RMB Lift'));
      setCls(seaBeat2, windStep ? 'sea-beat on-wind' : 'sea-beat');
      setTxt(seaBeat2, f.dualCoop ? (Z ? '② 自动 2× 快收' : '② Auto 2× Wind') : (Z ? '② 松右按左 2×快收' : '② Drop + LMB 2×'));
    }

    /* ---- Mode Sub-Module ④: FLY (山溪飞蝇模式) ---- */
    else if (modeId === 'fly') {
      setTxt(modeTagEl, Z ? '🪶 细子线护线控鱼' : '🪶 Fine Tippet Control');
      const sweetIn = v >= 0.15 && v <= 0.68;
      const tippetHot = v > 0.68;
      setTxt(flySweetLbl, Z ? '🪶 细子线护线甜区' : '🪶 Tippet Sweet Zone');
      setCls(flySweetVal, tippetHot ? 'v danger' : sweetIn ? 'v jade' : 'v warn');
      setTxt(flySweetVal, tippetHot
        ? (Z ? '⚠ 过载 · 松手滑线' : '⚠ Overload · Slip!')
        : sweetIn
          ? (Z ? '✓ 甜区缓冲中' : '✓ In Sweet Zone')
          : (Z ? '偏松 · 轻收绷紧' : 'Light · Strip taut'));
      setCls(flySweetPip, tippetHot ? 'fly-sweet-pip hot' : 'fly-sweet-pip');
      setLeftPct(flySweetPip, clamp(v, 0.02, 0.98) * 100);

      setTxt(flyLineLbl, Z ? '指间阻尼 [Q/E]' : 'Finger Drag [Q/E]');
      setTxt(flyLineVal, `${(f.dragKg || 0).toFixed(1)} kg · ${(f.dist + 1.5).toFixed(1)}m`);

      setTxt(flyRhythmLbl, Z ? '手控收线节奏' : 'Hand-Strip Pace');
      setCls(flyRhythmVal, f.paying ? 'v warn' : 'v');
      setTxt(flyRhythmVal, f.paying
        ? (Z ? '指间滑线卸力中' : 'Slipping through fingers')
        : inpDown
          ? (Z ? `轻柔捯线 · ${g}档` : `Gentle strip · G${g}`)
          : (Z ? '长竿满弓缓冲中' : '9ft rod cushioning'));

      if (!f.canLand) {
        if (f.behaviour === 'jump') {
          wantPumpCls += ' grind';
          wantPumpTxt = Z ? '🪶 溪鳟跃水！松开按键轻垂竿尖防断细子线！' : '🪶 Trout jumping! Ease off to save tippet!';
          urgentPump = true;
        } else if (v > 0.78) {
          wantPumpCls += ' grind';
          wantPumpTxt = Z ? '● 细子线逼近极限 · 松开左键让飞蝇线滑出缓冲' : '● Fine tippet strained · Release LMB to slip line';
          urgentPump = true;
        } else {
          wantPumpCls += ' calm-jade';
          wantPumpTxt = Z ? '🪶 左键轻柔收线保持翠绿甜区 · 猛冲松手护细子线' : '🪶 Feather LMB in sweet zone · Let runs slip gently';
        }
      }
    }

    /* ---- Mode Sub-Module ⑤: ICE (冰湖冰洞模式) ---- */
    else if (modeId === 'ice') {
      setTxt(modeTagEl, isIceHand ? (Z ? '❄️ 冰洞徒手捯线' : '❄️ Tip-Up Handline') : (Z ? '❄️ 冰洞短竿垂直控鱼' : '❄️ Ice-Bore Short Rod'));
      const maxHoleD = Math.max(3, Math.round(m.bottom || 10));
      const boreDist = m.fishPos ? Math.max(0, -m.fishPos.y - 0.16) : Math.max(0, f.dist - 0.2);
      const nearHole = boreDist < 1.5;
      const rimScrapeRisk = boreDist < 2.6 && (Math.abs(f.lateral || 0) > 0.42 || v > 0.80);
      const iceProg = clamp((1 - boreDist / maxHoleD) * 100, 4, 96);

      setTxt(iceDistLbl, Z ? '❄️ 距冰洞口垂直距离' : '❄️ Vertical to Ice Bore');
      setCls(iceDistVal, f.canLand || nearHole ? 'v jade' : rimScrapeRisk ? 'v warn' : 'v');
      setTxt(iceDistVal, f.canLand ? (Z ? '0.0 m（已入洞口）' : '0.0 m (In bore)') : `${boreDist.toFixed(1)} m`);

      setTxt(iceLeftLbl, Z ? `冰下 ${maxHoleD}m` : `Deep ${maxHoleD}m`);
      setTxt(iceRightLbl, Z ? '❄️ 冰洞口' : '❄️ Bore');
      setLeftPct(iceFishCur, iceProg);

      if (rimScrapeRisk && !f.canLand) {
        setCls(iceRimGuard, 'ice-rim-guard warn');
        setTxt(iceRimGuard, Z ? '⚠ 防蹭冰棱！柔带居中切勿猛拽' : '⚠ Ice-rim chafe risk! Steer gently');
      } else if (nearHole) {
        setCls(iceRimGuard, 'ice-rim-guard near');
        setTxt(iceRimGuard, f.canLand
          ? (Z ? '✓ 鱼头已入洞 · 按空格拎鱼上冰' : '✓ Nose in bore · Press Space!')
          : (Z ? '❄️ <1.5m 临近洞口 · 稳住垂直轻提领鱼入洞' : '❄️ <1.5m to bore · Steady vertical lift'));
      } else {
        setCls(iceRimGuard, 'ice-rim-guard');
        setTxt(iceRimGuard, isIceHand
          ? (Z ? '徒手无竿缓冲 · 猛冲立刻松手放线' : 'No rod flex · Release when fish surges')
          : (Z ? `冰轮泄力 ${(f.dragKg || 0).toFixed(1)}kg · 稳提防蹭冰口` : `Drag ${(f.dragKg || 0).toFixed(1)}kg · Lift steady`));
      }

      if (!f.canLand) {
        if (v > 0.86) {
          wantPumpCls += ' grind';
          wantPumpTxt = Z ? '● 冰下张力过高 · 立刻松手防冰棱割断细线！' : '● High tension · Ease off before ice rim cuts line!';
          urgentPump = true;
        } else if (nearHole) {
          wantPumpCls += ' ice-near';
          wantPumpTxt = Z ? '❄️ 鱼已抵冰洞正下方 (<1.5m) · 稳住垂直轻提领鱼入洞！' : '❄️ Under the bore (<1.5m) · Lift smoothly into hole!';
        } else if (isIceHand) {
          wantPumpCls += ' up';
          wantPumpTxt = Z ? '🧤 按住左键一把把捯线 · 遇猛冲松手滑线卸力' : '🧤 Hold LMB hand-over-hand · Release on surges';
        } else {
          wantPumpCls += ' calm-jade';
          wantPumpTxt = Z ? '❄️ 轻提短竿稳速摇轮 · 靠近洞口时居中防蹭冰棱' : '❄️ Steady reel up · Keep centred near ice bore';
        }
      }
    }

    /* Shared Pump + Wind rhythm pill for LURE & SEA when not overridden */
    if ((modeId === 'lure' || modeId === 'sea') && !f.canLand) {
      if (modeId === 'sea' && m.dive) {
        wantPumpCls += ' grind';
        wantPumpTxt = Z ? '⚠ 巨物钻向船底龙骨 · 往反侧死压竿身拉出！' : '⚠ Diving under keel · Pull rod opposite hard!';
        urgentPump = true;
      } else if (modeId === 'lure' && f.behaviour === 'jump') {
        wantPumpCls += ' grind';
        wantPumpTxt = Z ? '💦 路亚洗鳃跃水 · 松开按键放低竿尖防脱钩！' : '💦 Jumping! Release & bow tip to keep hook!';
        urgentPump = true;
      } else if (f.grinding) {
        wantPumpCls += ' grind';
        wantPumpTxt = Z ? '● 红区强摇过载 · 松开左键用右键拔鱼' : '● Red Zone Grind · Release LMB & Pump';
        urgentPump = true;
      } else if (f.dualCoop) {
        wantPumpCls += ' wind';
        wantPumpTxt = Z ? '◆ 左右双键连携中 · 自动扬竿拔鱼与 2× 快收' : '◆ LMB+RMB Co-op · Auto Pump & 2× Wind';
      } else if (f.windWindow && inpDown) {
        wantPumpCls += ' wind';
        wantPumpTxt = Z ? '▼ 借回落余线 · 2× 高速收线中' : '▼ Recovering slack · Fast Wind 2×';
      } else if (f.pumpTopped || (!f.pumpLift && (f.windWindow || (f.pumpSlack || 0) > 0.025))) {
        wantPumpCls += ' drop';
        wantPumpTxt = Z ? '▼ 已拔到顶 · 松右键按住左键 2× 快收' : '▼ Topped · Release RMB & Hold LMB 2×';
      } else if (f.pumpLift) {
        wantPumpCls += ' lifting';
        wantPumpTxt = Z ? '▲ 扬竿拔鱼起浮中 · 到顶松右键换快收' : '▲ Pumping fish up · Drop at top to wind';
      } else if (f.usePump) {
        wantPumpCls += ' up';
        wantPumpTxt = Z ? '▲ 按住右键扬竿拔起 → 松右按左快收（或双键同按）' : '▲ Hold RMB Lift → LMB Wind (or Hold Both)';
      } else {
        wantPumpCls += ' calm-jade';
        wantPumpTxt = Z ? '按住左键稳收 · 进红区松手让泄力出线缓冲' : 'Hold LMB to reel · Ease off in red zone';
      }
    }

    if (f.hooksetTier === 'shallow' && !f.canLand) {
      if (v > 0.80 || (f.lipTear || 0) > 0.72) {
        wantPumpCls = 'pump-badge lip-amber grind';
        wantPumpTxt = Z ? '【唇皮浅挂 · 已进红区】立刻松手降张力，柔竿控在绿区慢溜！' : '[Shallow Lip Skin] Too hot! Ease off and play it in the green.';
        urgentPump = true;
      } else if (!urgentPump) {
        wantPumpCls = 'pump-badge lip-amber';
        wantPumpTxt = Z ? '【唇皮浅挂 · 柔竿控在绿区慢溜】别红区硬拔，顺鱼势温柔控线也能稳稳上岸。' : '[Shallow Lip Skin] Stay green and guide gently for a safe landing.';
      }
    }

    /* Dwell-locked rhythm pill update (>= 2.0s calm dwell unless urgent) */
    pumpHoldT = Math.max(0, pumpHoldT - dt);
    if (wantPumpTxt) {
      if (!heldPumpTxt || urgentPump || pumpHoldT <= 0) {
        if (wantPumpTxt !== heldPumpTxt || urgentPump) {
          heldPumpCls = wantPumpCls;
          heldPumpTxt = wantPumpTxt;
          pumpHoldT = urgentPump ? 1.3 : 2.1;
        }
      }
      setCls(pumpBadge, heldPumpCls);
      setTxt(pumpBadge, heldPumpTxt);
    } else if (heldPumpTxt) {
      heldPumpTxt = '';
      setTxt(pumpBadge, '');
      setCls(pumpBadge, 'pump-badge');
    }

    /* ---------- 3. Leader Abrasion Row ---------- */
    const abr = clamp(f.abrasion || 0, 0, 1);
    const showAbr = abr > 0.004 || !!f.coverTarget || !!f.inCover;
    abrasionRow.classList.toggle('hidden', !showAbr);
    abrasionRow.classList.toggle('scraping', !!f.inCover);
    if (showAbr) {
      const abrPct = Math.round(abr * 100);
      setTxt(abrK, Z ? '⚠ 障碍磨线' : '⚠ Chafe');
      setTxt(abrB, `${abrPct}%`);
      setWidthPct(abrFill, abrPct);
    }

    /* ---------- 4. Counter-Pull Steering Compass ---------- */
    const sideGain = modeId === 'sea' ? 1.2 : modeId === 'fly' ? 1.3 : 1.4;
    const rawLat = (modeId === 'sea' && m.dive) ? (m.dive.side * 0.85) : (f.lateral || 0);
    const fishX = clamp(rawLat / 1.2, -1, 1);
    const rodX = clamp(((game.input && game.input.nx) || 0) * sideGain, -1, 1);
    const fishRight = (rawLat || 1e-3) >= 0; // matches modes_slimshi.js: Math.sign(f.lateral || 1e-3)
    const good = (modeId === 'sea' && m.dive) ? (-rodX * m.dive.side > 0.3) : ((f.sidePress || 0) > 0.2);

    setTxt(steerTitle, Z ? '反向控鱼牵引' : 'Counter-Pull');
    setCls(steerCompass, good ? 'steer-compass good' : 'steer-compass');
    setCls(targetZone, fishRight ? 'target-zone left-side' : 'target-zone right-side');
    setTxt(targetLbl, good
      ? (Z ? '🎯 反拉命中 ✦' : '🎯 Locked ✦')
      : (Z ? '🎯 移鼠标至此反拉' : '🎯 Move Mouse Here'));

    setTxt(fishCur, fishRight ? '🐟▸' : '◂🐟');
    setLeftPct(fishCur, 50 + fishX * 42);
    setLeftPct(rodCur, 50 + rodX * 43);

    let cueTxt;
    if (good) {
      cueTxt = Z ? '✓ 反向控头 · 耗体加速' : '✓ Counter-Pull · Fast Drain';
    } else if (Math.abs(fishX) > 0.14) {
      cueTxt = fishRight
        ? (Z ? '← 往左带竿牵制' : '← Pull Rod Left')
        : (Z ? '往右带竿牵制 →' : 'Pull Rod Right →');
    } else {
      cueTxt = Z ? '↔ 移入翠绿靶区反拉' : '↔ Aim into green zone';
    }
    setTxt(steerCue, cueTxt);

    /* ---------- 5. Top-Centre Three-Stage Fight Banner (#fishbar) ---------- */
    const sealObj = MODE_SEALS[isIceHand ? 'hand' : modeId] || MODE_SEALS.lure;
    setTxt(modeSealEl, Z ? sealObj.zh : sealObj.en);
    if (f.hooksetTier === 'solid') {
      setCls(hookBadgeEl, 'hook-badge solid');
      setTxt(hookBadgeEl, Z ? '【正口稳锁】' : '[Solid Jaw Corner]');
    } else if (f.hooksetTier === 'shallow') {
      setCls(hookBadgeEl, 'hook-badge shallow');
      setTxt(hookBadgeEl, Z ? '【唇皮浅挂 · 柔竿慢溜】' : '[Shallow Lip Skin]');
    } else {
      setCls(hookBadgeEl, 'hook-badge standard');
      setTxt(hookBadgeEl, Z ? '【常规挂颌】' : '[Standard Hookset]');
    }

    const big = c.kind === 'shiba' ? true : c.weightKg >= 2.5 || (c.rarity || 0) >= 3;
    if (!seen && f.dist < 6 && f.depthFrac < 0.5) seen = true;
    const sp = c.kind === 'fish' ? SPECIES[c.id] : null;
    const fishName = c.kind === 'fish' && seen && sp
      ? (Z ? sp.zh : sp.en)
      : c.kind === 'shiba' && seen
        ? (Z ? SPECIALS.shiba.zh : SPECIALS.shiba.en)
        : (Z ? '水下有货' : 'Fish On');
    setDisp(nmBadgeEl, big);
    if (big) setTxt(nmBadgeEl, Z ? '大鱼' : 'Big');
    setTxt(nmTextEl, fishName);
    const wtHint = f.t > 1.2
      ? (c.kind === 'shiba' ? `≈${c.fakeKg}kg` : `≈${feelKg.toFixed(feelKg < 10 ? 1 : 0)}kg`)
      : '';
    setDisp(nmWtEl, !!wtHint);
    if (wtHint) setTxt(nmWtEl, wtHint);

    // Distance to landing ring (matches modes_slimshi.js: landDist + (mode === 'sea' ? 1.2 : 0))
    const effLandDist = (f.landDist || (modeId === 'ice' ? 1.0 : 2.4)) + (f.mode === 'sea' ? 1.2 : 0);
    const remDist = Math.max(0, f.dist - effLandDist);
    if (f.canLand) {
      setCls(distPillEl, 'dist-pill ready');
      setTxt(distPillEl, Z ? '✓ 已入起鱼圈' : '✓ In Ring');
    } else if (remDist <= 0.08) {
      setCls(distPillEl, 'dist-pill close');
      setTxt(distPillEl, Z ? '已入圈 · 耗体中' : 'In Ring · Tiring');
    } else {
      setCls(distPillEl, remDist < 2.5 ? 'dist-pill close' : 'dist-pill');
      setTxt(distPillEl, Z ? `距起鱼圈 ${remDist.toFixed(1)} m` : `To ring ${remDist.toFixed(1)} m`);
    }

    const st = clamp(f.stamina, 0, 1);
    ghost = Math.max(st, ghost - 0.22 * dt);
    setWidthPct(fillBarEl, st * 100);
    setWidthPct(ghostBarEl, ghost * 100);

    // 3-stage fight progression + 28% landing threshold tick
    const stg = st < 0.28 ? 3 : st < 0.58 ? 2 : 1;
    setCls(stg1El, stg === 1 ? 's1 on' : 's1');
    setCls(stg2El, stg === 2 ? 's2 on' : 's2');
    setCls(stg3El, stg === 3 ? 's3 on' : 's3');
    setTxt(stg1El, Z ? 'Ⅰ 猛冲卸力' : 'I Surge');
    setTxt(stg2El, Z ? 'Ⅱ 相持消耗' : 'II Wear Down');
    setTxt(stg3El, Z ? 'Ⅲ 斩杀起鱼' : 'III Land');

    const killPassed = st < 0.28;
    setCls(killMarkEl, killPassed ? 'kill-mark passed' : 'kill-mark');
    setTxt(killLblEl, killPassed ? (Z ? '✓ 可起鱼' : '✓ Ready') : (Z ? '起鱼线' : 'Land'));

    // Zero-GC screen-space fish velocity projection
    if (m.fishPos && game.camera) {
      _projV.copy(m.fishPos).project(game.camera);
      const x = _projV.x * W * 0.5;
      if (sx != null) vx = vx * 0.85 + ((x - sx) / Math.max(dt, 1e-3)) * 0.15;
      sx = x;
    }

    runT = Math.max(0, runT - dt);
    tagHoldT = Math.max(0, tagHoldT - dt);
    const tiring = !f.canLand && (st < 0.32);
    const running = runT > 0 || (f.behaviour === 'run' && st > 0.25);
    const landTool = f.canLand
      ? (modeId === 'ice' ? 'ice' : game.landingToolFor ? game.landingToolFor(c) : (game.canSwing && game.canSwing(c) ? 'swing' : 'net'))
      : null;

    let nextTag = '', nextArrow = '', nextKey = '', urgentTag = false;
    const isTouch = !!(game.input && game.input.touch);
    if (f.canLand) {
      if (landTool === 'harpoon') {
        nextTag = isTouch
          ? (Z ? '【青铜脱镖鱼叉】巨物翻白 · 点按钮刺鱼叉' : '[Bronze Harpoon] Giant spent · Tap Harpoon')
          : (Z ? '【青铜脱镖鱼叉】巨物翻白 · 按空格投掷鱼叉' : '[Bronze Harpoon] Giant spent · Press Space');
        nextKey = isTouch ? (Z ? '投掷鱼叉' : 'Harpoon') : (Z ? '空格' : 'Space');
      } else if (landTool === 'gaff') {
        nextTag = isTouch
          ? (Z ? '【316海钓搭钩】大鱼靠舷 · 点按钮下搭钩' : '[316 Sea Gaff] Close in · Tap Gaff')
          : (Z ? '【316海钓搭钩】大鱼靠舷 · 按空格下搭钩' : '[316 Sea Gaff] Close in · Press Space');
        nextKey = isTouch ? (Z ? '下搭钩' : 'Gaff') : (Z ? '空格' : 'Space');
      } else if (landTool === 'swing') {
        nextTag = isTouch
          ? (Z ? '乏力入圈 · 点按钮直接飞鱼上岸' : 'Spent · Tap to Swing Ashore')
          : (Z ? '乏力入圈 · 按空格直接飞鱼上岸' : 'Spent · Press Space to Swing');
        nextKey = isTouch ? (Z ? '飞鱼上岸' : 'Swing') : (Z ? '空格' : 'Space');
      } else if (landTool === 'ice') {
        nextTag = isTouch
          ? (Z ? '鱼头入冰洞 · 点按钮拎鱼上冰' : 'In the bore · Tap to Lift')
          : (Z ? '鱼头入冰洞 · 按空格顺洞拎鱼上冰' : 'In the bore · Press Space to Lift');
        nextKey = isTouch ? (Z ? '拎鱼上冰' : 'Lift') : (Z ? '空格' : 'Space');
      } else {
        nextTag = isTouch
          ? (Z ? '翻白入圈 · 点按钮下抄网起鱼' : 'Spent in ring · Tap Net')
          : (Z ? '翻白入圈 · 按空格下抄网起鱼' : 'Spent in ring · Press Space to Net');
        nextKey = isTouch ? (Z ? '下抄网' : 'Net') : (Z ? '空格' : 'Space');
      }
      urgentTag = true;
    } else if (v > 0.92) {
      nextTag = Z ? '【红区警报】张力过载 · 立刻松手护线！' : '[Red Zone] Overload · Ease off now!';
      urgentTag = true;
    } else if (f.behaviour === 'jump') {
      nextTag = Z ? '洗鳃跃出水面 · 松手压低竿尖护线！' : 'Airborne jump · Release & bow tip!';
      urgentTag = true;
    } else if (modeId === 'sea' && m.dive) {
      nextTag = Z ? '巨物钻船底 · 往翠绿靶区死压竿身防磨断！' : 'Diving under hull · Pull into green zone!';
      urgentTag = true;
    } else if (tiring) {
      nextTag = remDist > 0.1
        ? (Z ? `体力已破起鱼线 · 再收 ${remDist.toFixed(1)}m 入圈即可起鱼` : `Below threshold · Reel ${remDist.toFixed(1)}m closer`)
        : (Z ? '体力即将见底 · 稳住竿角准备起鱼' : 'Almost spent · Steady for landing');
    } else if (running) {
      nextArrow = Math.abs(vx) > W * 0.02 ? (vx > 0 ? '→' : '←') : '';
      nextTag = noDrag
        ? (Z ? '发力猛冲 · 松手送竿借弹性缓冲' : 'Surging · Ease hand & let blank flex')
        : (Z ? '发力冲刺 · 顺势出线并移入反拉靶区' : 'Running · Let drag work & counter-pull');
    } else {
      nextTag = Z ? '相持消耗中 · 将 🎣 保持在翠绿反拉靶区' : 'Wearing it down · Keep 🎣 in green zone';
    }

    if (!heldTagTxt || urgentTag || tagHoldT <= 0) {
      if (nextTag !== heldTagTxt || urgentTag) {
        heldTagTxt = nextTag;
        heldArrowTxt = nextArrow;
        tagHoldT = urgentTag ? 1.2 : 2.3;
      }
    }
    setTxt(tagTxtEl, heldTagTxt);
    setTxt(arrowEl, heldArrowTxt);
    setTxt(keyCapEl, nextKey);

    /* ---------- 6. Directional Structure Escape Banner ---------- */
    const covActive = !f.canLand && (!!f.coverTarget || !!f.inCover);
    coverAlert.classList.toggle('on', covActive);
    if (covActive) {
      const dirWord = (f.coverSide || 1) < 0 ? (Z ? '← 鼠标往左带' : '← Pull Left') : (Z ? '→ 鼠标往右带' : '→ Pull Right');
      const liftWord = noDrag ? (Z ? '按住左键抬竿' : 'Hold LMB') : (Z ? '按住右键扬竿' : 'Hold RMB');
      const alertMsg = f.inCover
        ? (Z ? `${dirWord} + ${liftWord} · 强拔脱离障碍区！` : `${dirWord} + ${liftWord} · Wrench clear!`)
        : (Z ? `鱼窜向水下障碍 · ${dirWord} + ${liftWord}！` : `Bolting to snag · ${dirWord} + ${liftWord}!`);
      setTxt(coverTxt, alertMsg);
      const turnProg = f.coverTarget ? clamp((f.coverTarget.turnT || 0) / Math.max(0.2, f.coverTarget.turnNeed || 1.0), 0, 1) : 0;
      const escProg = clamp(f.escapeProg || 0, 0, 1);
      setWidthPct(coverTurnFill, Math.max(turnProg, escProg) * 100);
    }

    fishbar.classList.toggle('big', big);
    fishbar.classList.toggle('tiring', tiring);
    fishbar.classList.toggle('land', !!f.canLand);
    fishbar.classList.toggle('harpoon', landTool === 'harpoon');
    fishbar.classList.toggle('gaff', landTool === 'gaff');
    fishbar.classList.toggle('run', running && !tiring && !f.canLand);
    fishbar.classList.add('on');

    if (f.canLand && !landed0) { landed0 = true; onBeat && onBeat('land'); }
    if (!f.canLand) landed0 = false;
    if (tiring && !tired0) { tired0 = true; onBeat && onBeat('tiring'); }
  };

  return F;
}
