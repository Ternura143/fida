/* Photo mode: the world keeps breathing (water, wind, birds) while the fishing pauses.
   A free camera flies anywhere near the swim; a lens panel sets zoom, focus point and
   depth, film looks, exposure, vignette, grain and letterbox; one click saves a PNG with
   a small seal in the corner. */

import * as THREE from 'three';
import { clamp, damp, bus } from './core_slimshi.js';
import { profile } from './profile_slimshi.js';
import { sfx } from './audio_slimshi.js';

const FILMS = {
  none:    { zh: '原片', en: 'Natural', tint: [1, 1, 1], lift: [0, 0, 0], sat: 1.04, contrast: 1, grain: 0.035 },
  film:    { zh: '胶片', en: 'Film', tint: [1.04, 1.0, 0.92], lift: [0.04, 0.03, 0.05], sat: 0.92, contrast: 1.06, grain: 0.06 },
  mono:    { zh: '黑白', en: 'Mono', tint: [1, 1, 1], lift: [0.02, 0.02, 0.02], sat: 0, contrast: 1.15, grain: 0.05 },
  cool:    { zh: '冷调', en: 'Cool', tint: [0.9, 1.0, 1.1], lift: [0, 0.02, 0.05], sat: 0.95, contrast: 1.04, grain: 0.03 },
  warm:    { zh: '暖调', en: 'Warm', tint: [1.1, 1.0, 0.86], lift: [0.03, 0.01, 0], sat: 1.08, contrast: 1.03, grain: 0.03 },
  ink:     { zh: '水墨', en: 'Ink', tint: [1.0, 0.98, 0.9], lift: [0.1, 0.09, 0.07], sat: 0.12, contrast: 1.35, grain: 0.07 }
};

export function createPhoto(game, engine, ui) {
  const P = { on: false, pos: new THREE.Vector3(), yaw: 0, pitch: 0, fov: 50, film: 'none', aperture: 0, focus: [0.5, 0.5], exposure: 0, vig: 0.32, bars: 0, seal: true };
  let saved = null;
  const el = document.createElement('div');
  el.id = 'photo';
  el.className = 'paper hidden';
  document.body.appendChild(el);
  const zh = () => profile.settings.lang === 'zh';

  function row(label, input) { const r = document.createElement('div'); r.className = 'prow'; const l = document.createElement('label'); l.textContent = label; r.append(l, input); return r; }
  function slider(min, max, step, val, on) { const i = document.createElement('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = val; i.oninput = () => on(+i.value); return i; }
  function paint() {
    el.innerHTML = '';
    const head = document.createElement('div'); head.className = 'phead';
    head.innerHTML = `<b>${zh() ? '拍照' : 'Photo'}</b><span>${zh() ? 'WASD 移动 · 拖动转向 · 滚轮变焦 · 点画面对焦' : 'WASD move · drag to look · wheel zooms · click to focus'}</span>`;
    el.append(head);
    const films = document.createElement('div'); films.className = 'seg';
    for (const [k, f] of Object.entries(FILMS)) {
      const b = document.createElement('button'); b.textContent = zh() ? f.zh : f.en; if (k === P.film) b.className = 'on';
      b.onclick = () => { P.film = k; sfx.click(); paint(); apply(); };
      films.append(b);
    }
    el.append(row(zh() ? '滤镜' : 'Look', films));
    el.append(row(zh() ? '焦距' : 'Zoom', slider(15, 75, 1, 90 - P.fov, (v) => { P.fov = 90 - v; })));
    el.append(row(zh() ? '虚化' : 'Depth', slider(0, 6, 0.1, P.aperture, (v) => { P.aperture = v; apply(); })));
    el.append(row(zh() ? '曝光' : 'Exposure', slider(-1, 1, 0.05, P.exposure, (v) => { P.exposure = v; apply(); })));
    el.append(row(zh() ? '暗角' : 'Vignette', slider(0, 0.8, 0.02, P.vig, (v) => { P.vig = v; apply(); })));
    el.append(row(zh() ? '画幅' : 'Frame', (() => { const s = document.createElement('div'); s.className = 'seg'; for (const [v, n] of [[0, zh() ? '全幅' : 'Full'], [0.1, '2.35:1'], [0.06, '1.85:1']]) { const b = document.createElement('button'); b.textContent = n; if (P.bars === v) b.className = 'on'; b.onclick = () => { P.bars = v; paint(); apply(); }; s.append(b); } return s; })()));
    el.append(row(zh() ? '印章' : 'Seal', (() => { const s = document.createElement('div'); s.className = 'seg'; for (const [v, n] of [[true, zh() ? '加' : 'On'], [false, zh() ? '不加' : 'Off']]) { const b = document.createElement('button'); b.textContent = n; if (P.seal === v) b.className = 'on'; b.onclick = () => { P.seal = v; paint(); }; s.append(b); } return s; })()));
    const act = document.createElement('div'); act.className = 'pact';
    const shot = document.createElement('button'); shot.className = 'btn seal'; shot.textContent = zh() ? '保存照片' : 'Save photo'; shot.onclick = () => P.capture();
    const hide = document.createElement('button'); hide.className = 'btn'; hide.textContent = zh() ? '隐藏面板 (H)' : 'Hide panel (H)'; hide.onclick = () => el.classList.toggle('mini');
    const exit = document.createElement('button'); exit.className = 'btn'; exit.textContent = zh() ? '退出 (P)' : 'Exit (P)'; exit.onclick = () => P.toggle(false);
    act.append(shot, hide, exit);
    el.append(act);
  }

  function apply() {
    const g = engine.grade.uniforms;
    const f = FILMS[P.film];
    g.uTint.value.setRGB(...f.tint).multiplyScalar(Math.pow(2, P.exposure));
    g.uLift.value.setRGB(...f.lift);
    g.uSat.value = f.sat; g.uContrast.value = f.contrast; g.uGrain.value = f.grain;
    g.uVignette.value = P.vig; g.uBars.value = P.bars;
    g.uFocus.value.set(P.focus[0], P.focus[1], P.aperture);
  }

  P.toggle = (on = !P.on) => {
    if (on === P.on) return;
    if (on && (game.state !== 'play' || ui.screen)) return;
    P.on = on;
    const g = engine.grade.uniforms;
    if (on) {
      saved = { tint: g.uTint.value.clone(), lift: g.uLift.value.clone(), sat: g.uSat.value, grain: g.uGrain.value, vig: g.uVignette.value, bars: g.uBars.value, contrast: g.uContrast.value };
      const cam = game.camera;
      P.pos.copy(cam.position);
      const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
      P.yaw = e.y; P.pitch = e.x; P.fov = cam.fov;
      game.photo = P; game.paused = true;
      document.body.classList.add('photo-on');
      el.classList.remove('hidden', 'mini');
      paint(); apply();
      sfx.click();
    } else {
      game.photo = null; game.paused = false;
      document.body.classList.remove('photo-on');
      el.classList.add('hidden');
      if (saved) {
        g.uTint.value.copy(saved.tint); g.uLift.value.copy(saved.lift); g.uSat.value = saved.sat; g.uGrain.value = saved.grain;
        g.uVignette.value = saved.vig; g.uBars.value = saved.bars; g.uContrast.value = saved.contrast;
      }
      g.uFocus.value.z = 0;
    }
  };

  /* fly the camera: WASD/arrows, R/F up and down, Shift faster; drag to look; wheel zooms */
  P.update = (dt, input) => {
    if (!P.on) return;
    apply();
    const k = input.keys;
    const sp = (k.has('ShiftLeft') || k.has('ShiftRight') ? 6 : 2) * dt;
    const f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), r = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
    if (k.has('KeyW') || k.has('ArrowUp')) P.pos.addScaledVector(f, sp);
    if (k.has('KeyS') || k.has('ArrowDown')) P.pos.addScaledVector(f, -sp);
    if (k.has('KeyD') || k.has('ArrowRight')) P.pos.addScaledVector(r, sp);
    if (k.has('KeyA') || k.has('ArrowLeft')) P.pos.addScaledVector(r, -sp);
    if (k.has('KeyR')) P.pos.y += sp;
    if (k.has('KeyF')) P.pos.y -= sp;
    // stay near the swim and above the ground and water
    const a = game.spot.angler;
    const off = new THREE.Vector3().subVectors(P.pos, a);
    if (off.length() > 40) P.pos.copy(a).addScaledVector(off.normalize(), 40);
    const gy = Math.max(game.spot.heightFn ? game.spot.heightFn(P.pos.x, P.pos.z) : -99, game.water ? game.water.heightAt(P.pos.x, P.pos.z, game.time) : -99);
    P.pos.y = clamp(P.pos.y, gy + 0.08, a.y + 25);
    if (input.down && !P.dragging) { P.dragging = true; P.moved = 0; }
    if (P.dragging) {
      P.yaw -= input.dx * 0.004; P.pitch = clamp(P.pitch - input.dy * 0.004, -1.4, 1.4);
      P.moved += Math.abs(input.dx) + Math.abs(input.dy);
      if (!input.down) {
        P.dragging = false;
        // a click without a drag sets the focus point
        if (P.moved < 4) { P.focus = [input.nx * 0.5 + 0.5, input.ny * 0.5 + 0.5]; apply(); sfx.tick(); }
      }
    }
    if (input.wheel) P.fov = clamp(P.fov + input.wheel * 2.5, 15, 75);
    const cam = game.camera;
    cam.position.copy(P.pos);
    cam.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
    cam.fov = damp(cam.fov, P.fov, 8, dt);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  };

  /* render one frame and save it, with an optional red seal in the corner */
  P.capture = () => {
    el.classList.add('hidden');
    game.render();
    const src = engine.renderer.domElement;
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0);
    if (P.seal) {
      const s = Math.round(c.height * 0.085), m = Math.round(c.height * 0.04);
      const bx = c.width - s - m, by = c.height - s - m - (P.bars ? c.height * P.bars : 0);
      x.fillStyle = 'rgba(179,53,42,.88)';
      x.fillRect(bx, by, s, s);
      x.strokeStyle = 'rgba(245,235,220,.9)'; x.lineWidth = Math.max(2, s * 0.04); x.strokeRect(bx + s * 0.08, by + s * 0.08, s * 0.84, s * 0.84);
      x.fillStyle = 'rgba(250,240,225,.95)'; x.font = `${Math.round(s * 0.34)}px "Ma Shan Zheng", "ZCOOL XiaoWei", serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('钓场', bx + s / 2, by + s * 0.36); x.font = `${Math.round(s * 0.2)}px Georgia, serif`; x.fillText('Fida', bx + s / 2, by + s * 0.7);
      x.font = `${Math.round(c.height * 0.022)}px "ZCOOL XiaoWei", serif`; x.textAlign = 'right'; x.fillStyle = 'rgba(255,255,255,.75)';
      x.fillText(`${game.spotDef ? (zh() ? game.spotDef.zh : game.spotDef.en) : ''} · ${new Date().toLocaleDateString()}`, bx - m * 0.5, by + s - 4);
    }
    const url = c.toDataURL('image/png');
    P.lastUrl = url;
    const a = document.createElement('a'); a.href = url; a.download = `fida_${Date.now()}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    engine.grade.uniforms.uFlash.value = 0.6;
    sfx.click(); setTimeout(() => sfx.tick(), 60);
    setTimeout(() => el.classList.remove('hidden'), 400);
    bus.emit('toast', 'photoSaved');
    bus.emit('photo');
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyP' && !e.repeat) P.toggle();
    if (e.code === 'KeyH' && P.on) el.classList.toggle('mini');
    if (e.code === 'Escape' && P.on) P.toggle(false);
  });
  return P;
}
