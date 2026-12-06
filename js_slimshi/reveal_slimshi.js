/* The catch moment. The live world blurs behind; the catch hangs from the
   "Opus 标准秤" in a separate, studio-lit scene drawn on top, swinging, flapping and
   dripping while the scale counts up. */

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clamp, damp, lerp, rand } from './core_slimshi.js';
import { buildFish } from './fish_slimshi.js';
import { MAT } from './tackle_slimshi.js';
import { disposeTree } from './props_slimshi.js';
import { buildJunk, buildShiba } from './critters_slimshi.js';
import { SPECIES } from './content_slimshi.js';
import { sfx } from './audio_slimshi.js';

const BLUR = {
  uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uDir, uRes; varying vec2 vUv;
    void main(){
      vec2 px = uDir / uRes * 2.2;
      vec4 c = texture2D(tDiffuse, vUv) * 0.1964;
      c += (texture2D(tDiffuse, vUv + px * 1.41) + texture2D(tDiffuse, vUv - px * 1.41)) * 0.2969;
      c += (texture2D(tDiffuse, vUv + px * 3.29) + texture2D(tDiffuse, vUv - px * 3.29)) * 0.0941;
      c += (texture2D(tDiffuse, vUv + px * 5.18) + texture2D(tDiffuse, vUv - px * 5.18)) * 0.0108;
      gl_FragColor = c;
    }`
};
const MIX = {
  uniforms: { tA: { value: null }, tB: { value: null }, uAmt: { value: 0 }, uDim: { value: 0.75 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tA, tB; uniform float uAmt, uDim; varying vec2 vUv;
    void main(){
      vec4 a = texture2D(tA, vUv), b = texture2D(tB, vUv);
      vec4 c = mix(a, b, uAmt);
      // dim toward the card side so text stays readable
      float side = smoothstep(0.45, 1.0, vUv.x);
      c.rgb *= mix(1.0, uDim, uAmt * (0.35 + 0.65 * side));
      gl_FragColor = c;
    }`
};

class RevealPass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene; this.camera = camera;
    this.amount = 0;
    this.needsSwap = true;
    this.enabled = false;
    this.rtA = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
    this.rtB = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
    this.blurMat = new THREE.ShaderMaterial(BLUR);
    this.mixMat = new THREE.ShaderMaterial(MIX);
    this.quad = new FullScreenQuad(this.blurMat);
  }
  setSize(w, h) {
    this.rtA.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    this.rtB.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    this.blurMat.uniforms.uRes.value.set(Math.max(2, w >> 1), Math.max(2, h >> 1));
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.blurMat.uniforms;
    // two blur passes at half resolution, twice for a soft background
    let src = readBuffer.texture;
    for (let i = 0; i < 2; i++) {
      this.quad.material = this.blurMat;
      u.tDiffuse.value = src; u.uDir.value.set(1, 0);
      renderer.setRenderTarget(this.rtA); this.quad.render(renderer);
      u.tDiffuse.value = this.rtA.texture; u.uDir.value.set(0, 1);
      renderer.setRenderTarget(this.rtB); this.quad.render(renderer);
      src = this.rtB.texture;
    }
    this.quad.material = this.mixMat;
    this.mixMat.uniforms.tA.value = readBuffer.texture;
    this.mixMat.uniforms.tB.value = this.rtB.texture;
    this.mixMat.uniforms.uAmt.value = this.amount;
    renderer.setRenderTarget(writeBuffer);
    this.quad.render(renderer);
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = ac;
  }
}

/* The Opus standard scale: a round-faced spring balance, the kind that hangs at every weigh-in.
   A cream dial with the capacity picked for the catch (1, 2, 5 … 200 kg), a red needle that
   swings to the weight, and the reading written out under the hub, so it can be read at a
   glance from across the screen. show(text) keeps the old interface; setKg() moves the needle. */
function dialScale() {
  const g = new THREE.Group();
  const R0 = 0.075;
  const brass = new THREE.MeshPhysicalMaterial({ color: 0xb8924a, metalness: 0.9, roughness: 0.32, clearcoat: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R0 + 0.006, R0 + 0.006, 0.026, 48), brass);
  body.rotation.x = Math.PI / 2;
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(R0 + 0.003, 0.0045, 10, 48), MAT.chrome());
  bezel.position.z = 0.013;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter;
  const face = new THREE.Mesh(new THREE.CircleGeometry(R0, 64), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
  face.position.z = 0.0132;
  // the glass: a faint sheen over the face
  const glass = new THREE.Mesh(new THREE.CircleGeometry(R0, 48), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.05, clearcoat: 1 }));
  glass.position.z = 0.0145;
  const needle = new THREE.Group();
  const nMat = new THREE.MeshBasicMaterial({ color: 0xc0261c, toneMapped: false });
  const nBlade = new THREE.Mesh(new THREE.BoxGeometry(0.0028, R0 * 0.86, 0.0012), nMat);
  nBlade.position.y = R0 * 0.36;
  const nTail = new THREE.Mesh(new THREE.BoxGeometry(0.004, R0 * 0.22, 0.0012), nMat);
  nTail.position.y = -R0 * 0.1;
  needle.add(nBlade, nTail);
  needle.position.z = 0.0138;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 20), MAT.chrome());
  hub.rotation.x = Math.PI / 2; hub.position.z = 0.0145;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0032, 8, 22), MAT.chrome());
  ring.position.y = R0 + 0.022;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.016, 10), MAT.chrome());
  stem.position.y = R0 + 0.008;
  const hookCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -R0 + 0.002, 0), new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.012, -0.118, 0), new THREE.Vector3(0.016, -0.1, 0)]);
  const hook = new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 14, 0.0024, 6), MAT.chrome());
  g.add(body, bezel, face, glass, needle, hub, ring, stem, hook);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  const A0 = Math.PI * 0.75, SPAN = Math.PI * 1.5;          // 270° of scale, zero at lower left
  const CAPS = [1, 2, 5, 10, 20, 50, 100, 200];
  const bg = document.createElement('canvas'); bg.width = bg.height = 512;
  const bgCtx = bg.getContext('2d');
  let cap = 0, bgCap = -1, drawn = '', lastPaintAt = -1;
  function paintBg() {
    if (bgCap === cap) return;
    bgCap = cap;
    const S = 512, cx = S / 2, cy = S / 2;
    bgCtx.clearRect(0, 0, S, S);
    const grd = bgCtx.createRadialGradient(cx, cy - 60, 40, cx, cy, S / 2);
    grd.addColorStop(0, '#fbf6ea'); grd.addColorStop(1, '#e6dcc4');
    bgCtx.fillStyle = grd; bgCtx.beginPath(); bgCtx.arc(cx, cy, S / 2, 0, Math.PI * 2); bgCtx.fill();
    bgCtx.strokeStyle = '#2a2a24'; bgCtx.lineWidth = 3; bgCtx.beginPath(); bgCtx.arc(cx, cy, S / 2 - 18, A0, A0 + SPAN); bgCtx.stroke();
    if (cap) {
      const major = cap <= 2 ? cap / 10 : cap / 5, minor = major / 5;
      bgCtx.fillStyle = '#1f201b'; bgCtx.textAlign = 'center'; bgCtx.textBaseline = 'middle';
      for (let v = 0; v <= cap + 1e-6; v += minor) {
        const a = A0 + (v / cap) * SPAN, big = Math.abs(v / major - Math.round(v / major)) < 1e-3;
        const r0 = S / 2 - 18, r1 = r0 - (big ? 34 : 16);
        bgCtx.lineWidth = big ? 5 : 2;
        bgCtx.beginPath(); bgCtx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); bgCtx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); bgCtx.stroke();
        if (big) {
          bgCtx.font = '600 36px "Inter", "Helvetica Neue", Arial, sans-serif';
          const rt = r0 - 64;
          bgCtx.fillText(String(+v.toFixed(2)), cx + Math.cos(a) * rt, cy + Math.sin(a) * rt);
        }
      }
    }
    bgCtx.fillStyle = '#b3352a'; bgCtx.font = '600 30px "Noto Serif SC", "Songti SC", serif'; bgCtx.textAlign = 'center';
    bgCtx.fillText('Opus 标准秤', cx, cy - 92);
    bgCtx.fillStyle = '#5a564a'; bgCtx.font = '500 26px "Inter", Arial, sans-serif';
    bgCtx.fillText('kg', cx, cy + 160);
  }
  function paint(text, force = false) {
    const key = cap + '|' + text;
    if (key === drawn) return;
    const now = performance.now();
    if (!force && lastPaintAt > 0 && now - lastPaintAt < 75) return;
    lastPaintAt = now;
    drawn = key;
    paintBg();
    const S = 512, cx = S / 2, cy = S / 2;
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(bg, 0, 0);
    ctx.fillStyle = '#1f201b'; ctx.font = '700 64px "Inter", "Helvetica Neue", Arial, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(text, cx, cy + 112);
    tx.needsUpdate = true;
  }
  const scale = {
    group: g, hookTip: new THREE.Vector3(0.016, -0.1, 0),
    // pick the dial for a catch of this weight, with a little headroom
    setCapacity(kg) { cap = CAPS.find((c) => c >= kg * 1.15) || CAPS[CAPS.length - 1]; drawn = ''; lastPaintAt = -1; },
    setKg(kg) { needle.rotation.z = -(A0 + Math.min(1.02, Math.max(0, kg / (cap || 1))) * SPAN) - Math.PI / 2; },
    show(text, force = false) { paint(text, force); }
  };
  scale.setCapacity(1); scale.setKg(0); scale.show('0.00', true);
  return scale;
}

export function createReveal(engine, mainScene) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.01, 50);
  const key = new THREE.DirectionalLight(0xfff2e0, 1.3);
  // off to the side and above: a key straight down the lens turns a wet, glossy flank into a
  // white sheet and hides the fish's colour
  key.position.set(-2.0, 2.0, 0.8);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 0.9);
  rim.position.set(1.8, 0.8, -1.6);
  const hemi = new THREE.HemisphereLight(0xdfeaf2, 0x3a3428, 0.45);
  scene.add(key, rim, hemi);
  /* A sky probe for the scene. Without one, the fish's clearcoat and iridescence have
     nothing to reflect but the bare key light, and a wet flank bleaches to white. */
  {
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 p; void main(){ float y = normalize(p).y; vec3 c = mix(vec3(0.16,0.15,0.13), vec3(0.62,0.70,0.80), smoothstep(-0.3, 0.6, y)); c += vec3(1.6) * smoothstep(0.972, 0.995, dot(normalize(p), normalize(vec3(-0.5,0.7,0.6)))); gl_FragColor = vec4(c,1.0); }'
    })));
    const pm = new THREE.PMREMGenerator(engine.renderer);
    scene.environment = pm.fromScene(es, 0.03).texture;
    scene.environmentIntensity = 0.6;
  }

  const pass = new RevealPass(scene, camera);
  const scale = dialScale();
  scene.add(scale.group);
  // a stainless lip grip: anglers clamp it on the lower jaw and hang it from the scale
  const grip = (() => {
    const g = new THREE.Group();
    const ss = new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 1, roughness: 0.18 });
    const rub = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.8 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0022, 8, 18), ss); ring.position.y = 0.205; g.add(ring);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.1, 16), rub); handle.position.y = 0.14; g.add(handle);
    for (let i = 0; i < 6; i++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0012, 5, 16), rub); rib.rotation.x = Math.PI / 2; rib.position.y = 0.1 + i * 0.016; g.add(rib); }
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.07, 10), ss); shaft.position.y = 0.055; g.add(shaft);
    const trig = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0025, 6, 14, Math.PI), ss); trig.position.set(0.012, 0.085, 0); trig.rotation.z = -Math.PI / 2; g.add(trig);
    // the jaws: two curved prongs closing on the lip
    for (const sd of [-1, 1]) {
      const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0028, 6, 14, Math.PI * 0.8), ss);
      jaw.position.set(0, 0.014, sd * 0.004); jaw.rotation.set(0, Math.PI / 2, -Math.PI / 2 + sd * 0.2); g.add(jaw);
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.visible = false;
    scene.add(g);
    return g;
  })();

  // drips
  const DN = 120;
  const dpos = new Float32Array(DN * 3);
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3).setUsage(THREE.DynamicDrawUsage));
  const drops = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xdfefff, size: 0.012, transparent: true, opacity: 0.85, depthWrite: false }));
  drops.frustumCulled = false;
  scene.add(drops);
  const D = Array.from({ length: DN }, () => ({ y: -99, v: 0, x: 0, z: 0, vx: 0, vz: 0 }));
  let di = 0;

  const R = {
    pass, scene, camera, active: false, t: 0, item: null, kind: null,
    swing: 0, swingV: 0, yaw: 0.0, yawV: 0, size: 1, shownKg: 0, targetKg: 0, done: false, onReady: null
  };

  function drip(at, n = 1, spread = 0.02, burst = 0) {
    for (let i = 0; i < n; i++) {
      const d = D[di]; di = (di + 1) % DN;
      d.x = at.x + rand(-spread, spread); d.y = at.y; d.z = at.z + rand(-spread, spread);
      d.v = burst ? rand(0.5, 1.5) : 0; d.vx = burst ? rand(-1.2, 1.2) : 0; d.vz = burst ? rand(-1.2, 1.2) : 0;
    }
  }

  R.show = (c, onReady) => {
    R.clear();
    R.c = c; R.kind = c.kind; R.t = 0; R.done = false; R.onReady = onReady;
    // hang it with the flank to the lens: a fish seen edge-on is a knife, not a catch
    R.swing = rand(-0.22, 0.22); R.swingV = 0; R.yaw = -0.35; R.yawV = 0;
    R.targetKg = c.weightKg; R.shownKg = 0;
    scale.setCapacity(c.kind === 'shiba' ? c.fakeKg || c.weightKg : c.weightKg); scale.setKg(0);
    scene.environment = mainScene.environment;
    pass.enabled = true; pass.amount = 0; R.active = true;
    if (c.kind === 'fish' || c.kind === 'dead') {
      const f = buildFish(SPECIES[c.id].look);
      // held 40 cm from the lens the full wet-gloss stack blows out; damp it for the portrait
      // (buildFish already creates per-fish materials; mutate in place so swimify's shader hook stays intact)
      f.group.traverse((o) => {
        if (!o.isMesh || !o.material || o.material.clearcoat === undefined) return;
        o.material.clearcoat = Math.min(o.material.clearcoat, 0.45);
        o.material.clearcoatRoughness = Math.max(o.material.clearcoatRoughness, 0.3);
        o.material.iridescence = Math.min(o.material.iridescence || 0, 0.12);
        o.material.roughness = Math.min(1, (o.material.roughness || 0.4) + 0.12);
      });
      // fish hang head up from the hook in the lower lip
      const L = 1;      // model is unit length; the camera frames it
      f.group.rotation.x = -Math.PI / 2;
      const holder = new THREE.Group();
      holder.add(f.group);
      f.group.position.set(0, -0.5 * L, 0);
      R.item = { holder, fish: f };
      R.size = Math.max(0.08, c.lengthCm / 100);
      scene.add(holder);
    } else if (c.kind === 'shiba') {
      const s = buildShiba();
      const holder = new THREE.Group(); holder.add(s.group);
      R.item = { holder, shiba: s };
      R.size = 0.7;
      scene.add(holder);
    } else {
      const j = buildJunk(c.junk);
      const holder = new THREE.Group(); holder.add(j);
      j.position.y = -0.02;
      R.item = { holder, junk: j };
      R.size = 0.32;
      scene.add(holder);
    }
    R.layout();
  };

  R.layout = () => {
    const aspect = engine.width / engine.height;
    camera.aspect = aspect;
    // frame the catch at its true size: scale on top, the catch below, left of centre
    const isFish = R.kind === 'fish';
    const hFill = R.kind === 'shiba' ? 0.75 : isFish ? R.size + 0.52 : 0.55;
    const cy = R.kind === 'shiba' ? 0.3 : isFish ? 0.36 - (R.size + 0.52) / 2 : -0.12;
    const portrait = aspect < 0.9;
    // in portrait the slip takes the lower half, so frame the catch in the upper half
    const fill = portrait ? 0.42 : 0.78;
    const dist = hFill / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * fill);
    const shiftX = aspect > 1.2 ? 0.27 * hFill * aspect * 0.5 : 0;
    const shiftY = portrait ? -hFill * 0.62 : 0;
    camera.position.set(shiftX, cy + shiftY, dist);
    camera.lookAt(shiftX, cy + shiftY, 0);
    camera.updateProjectionMatrix();
  };

  R.hide = () => {
    R.active = false;
    R.t = 0;
    R.fading = true;
  };

  R.clear = () => {
    grip.visible = false;
    if (R.item) { scene.remove(R.item.holder); disposeTree(R.item.holder); R.item = null; }
    D.forEach((d) => { d.y = -99; });
  };

  R.update = (dt, inp) => {
    if (!pass.enabled) return;
    if (R.fading) {
      pass.amount = damp(pass.amount, 0, 8, dt);
      if (R.item) R.item.holder.position.y += dt * 2.5;
      if (pass.amount < 0.02) { pass.enabled = false; R.fading = false; R.clear(); }
      return;
    }
    R.t += dt;
    pass.amount = damp(pass.amount, 1, 6, dt);
    const it = R.item;
    if (!it) return;
    // hook point at the origin; scale hangs above
    const drop = 1 - Math.exp(-R.t * 5) * Math.cos(R.t * 9);
    const yIn = lerp(0.9, 0, clamp(drop, 0, 1.1));
    // drag to turn the catch
    if (inp && inp.down) R.yawV += inp.dx * 0.004;
    R.yawV *= Math.exp(-dt * 2.5);
    R.yaw += R.yawV + (inp && !inp.down ? Math.sin(R.t * 0.4) * 0.002 : 0);
    // pendulum swing
    R.swingV += (-12 * R.swing) * dt; R.swingV *= Math.exp(-dt * 0.9); R.swing += R.swingV * dt;

    if (it.fish) {
      // fish hang at true scale relative to the scale; the camera zooms to fit
      const k = R.size;
      it.holder.scale.setScalar(k);
      it.holder.position.set(0, yIn * (0.3 + k), 0);
      // a little toe-in toward the lens, so both the flank and the eye read
      it.holder.rotation.set(0.06, Math.PI / 2 + R.yaw, R.swing);
      const flop = Math.max(0, Math.sin(R.t * 1.7) - 0.75) * 4;
      if (flop > 0.3 && Math.random() < dt * 4) { R.swingV += rand(-0.8, 0.8); drip(new THREE.Vector3(0, -k * 0.6, 0), 6, 0.05 * k, 1); sfx.splash(0.08); }
      // a hanging fish sags: the body curves under its own weight, more the heavier it is
      const sag = clamp(0.1 + R.c.weightKg * 0.035, 0, 0.42);
      it.fish.animate(R.t, { speed: 0.2, struggle: 0.08 + flop * 0.5, bend: sag * (0.85 + 0.15 * Math.sin(R.t * 0.9)) });
      // the lip grip holds the jaw at the hang point; the scale hangs above the grip's ring
      grip.visible = true;
      grip.position.copy(it.holder.position);
      grip.rotation.set(0, Math.PI / 2 + R.yaw, R.swing);
      scale.group.position.set(Math.sin(-R.swing) * 0.21, it.holder.position.y + 0.21 + 0.12, 0);
      scale.group.scale.setScalar(1);
      scale.group.rotation.set(0, R.yaw * 0.3, R.swing * 0.6);
      if (Math.random() < dt * 8) drip(new THREE.Vector3(Math.sin(R.swing) * k * 0.9, it.holder.position.y - k * 0.95, 0), 1, 0.02);
    } else if (it.shiba) {
      grip.visible = false;
      it.holder.position.set(0, -0.15 + Math.max(0, yIn) * 0.6, 0);
      it.holder.rotation.y = R.yaw * 0.6;
      it.shiba.animate(R.t);
      // a shake every few seconds sends water everywhere
      const sh = (R.t % 4) < 0.6 && R.t > 1.2;
      it.shiba.group.rotation.y = sh ? Math.sin(R.t * 40) * 0.25 : 0;
      if (sh && Math.random() < dt * 30) drip(new THREE.Vector3(0, 0.3, 0), 3, 0.15, 1);
      scale.group.position.set(0.45, 0.55, -0.2);
      scale.group.scale.setScalar(1.2);
    } else {
      grip.visible = false;
      it.holder.position.set(0, yIn - 0.03, 0);
      it.holder.rotation.set(0, R.yaw, R.swing * 1.2);
      scale.group.position.set(0, yIn + 0.1, 0);
      scale.group.scale.setScalar(1);
      scale.group.rotation.set(0, R.yaw * 0.3, R.swing);
      if (Math.random() < dt * 10) drip(new THREE.Vector3(Math.sin(R.swing) * 0.2, yIn - 0.22, 0), 1, 0.03);
    }

    // scale reading counts up, then settles
    if (R.t > 0.6) {
      const prev = R.shownKg;
      R.shownKg = damp(R.shownKg, R.targetKg, 3.2, dt);
      if (Math.floor(prev * 20) !== Math.floor(R.shownKg * 20) && R.t < 2.4) sfx.tick();
      const shown = R.t > 2.3 ? R.targetKg : R.shownKg;
      // the needle swings past and settles, like a spring
      const over = R.t < 2.3 ? Math.sin((R.t - 0.6) * 9) * Math.exp(-(R.t - 0.6) * 3) * 0.06 * R.targetKg : 0;
      scale.setKg(Math.max(0, R.shownKg + over));
      scale.show(shown >= 100 ? shown.toFixed(0) : shown >= 10 ? shown.toFixed(1) : shown.toFixed(2), R.t > 2.3);
    } else {
      scale.setKg(0);
      scale.show('- - -', true);
    }
    if (!R.done && R.t > 2.3) { R.done = true; sfx.chime(); if (R.onReady) R.onReady(); }

    // drips fall
    for (const d of D) {
      if (d.y < -50) continue;
      d.v -= 9.8 * dt; d.y += d.v * dt; d.x += d.vx * dt; d.z += d.vz * dt;
      if (d.y < -3) d.y = -99;
    }
    for (let i = 0; i < DN; i++) { dpos[i * 3] = D[i].x; dpos[i * 3 + 1] = D[i].y; dpos[i * 3 + 2] = D[i].z; }
    dg.attributes.position.needsUpdate = true;
    scene.environment = mainScene.environment;
  };

  R.resize = () => { if (R.item) R.layout(); };
  return R;
}
