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
import { formatWeightKg, formatLengthCm } from './profile_slimshi.js';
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
const DIAL_CAPS = [1, 2, 5, 10, 20, 50, 100, 200];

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
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter; tx.userData = { shared: true };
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
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData = o.userData || {}; o.userData.noAO = true; } });

  const A0 = Math.PI * 0.75, SPAN = Math.PI * 1.5;          // 270° of scale, zero at lower left
  const CAPS = [1, 2, 5, 10, 20, 50, 100, 200];
  const bgCache = new Map();
  function makeBg(cap) {
    const bg = document.createElement('canvas'); bg.width = bg.height = 512;
    const bgCtx = bg.getContext('2d');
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
    return bg;
  }
  for (const dialCap of DIAL_CAPS) bgCache.set(dialCap, makeBg(dialCap));
  let cap = 0, drawn = '', lastPaintAt = -1;
  function paint(text, force = false) {
    const key = cap + '|' + text;
    if (key === drawn) return;
    const now = performance.now();
    if (!force && lastPaintAt > 0 && now - lastPaintAt < 75) return;
    lastPaintAt = now;
    drawn = key;
    const S = 512, cx = S / 2, cy = S / 2;
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(bgCache.get(cap) || bgCache.get(1), 0, 0);
    ctx.fillStyle = '#1f201b'; ctx.font = '700 64px "Inter", "Helvetica Neue", Arial, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(text, cx, cy + 112);
    tx.needsUpdate = true;
  }
  const scale = {
    group: g, hookTip: new THREE.Vector3(0.016, -0.1, 0),
    // pick the dial for a catch of this weight, with a little headroom
    setCapacity(kg) { cap = DIAL_CAPS.find((c) => c >= kg * 1.15) || DIAL_CAPS[DIAL_CAPS.length - 1]; drawn = ''; lastPaintAt = -1; },
    setKg(kg) { needle.rotation.z = -(A0 + Math.min(1.02, Math.max(0, kg / (cap || 1))) * SPAN) - Math.PI / 2; },
    show(text, force = false) { paint(text, force); }
  };
  scale.setCapacity(1); scale.setKg(0); scale.show('0.00', true);
  return scale;
}

function makeDropSprite() {
  const S = 64;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const cx = S * 0.5, cy = S * 0.5, R = S * 0.44;
  // Soft refractive water sphere body with dark meniscus rim & lower-right aqua-gold caustic focus
  const bodyG = g.createRadialGradient(cx + R * 0.16, cy + R * 0.22, R * 0.05, cx, cy, R);
  bodyG.addColorStop(0.0, 'rgba(210, 250, 255, 0.88)');
  bodyG.addColorStop(0.38, 'rgba(165, 228, 252, 0.52)');
  bodyG.addColorStop(0.76, 'rgba(92, 168, 206, 0.34)');
  bodyG.addColorStop(0.91, 'rgba(255, 226, 168, 0.46)');
  bodyG.addColorStop(1.0, 'rgba(130, 225, 255, 0.0)');
  g.fillStyle = bodyG;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  // Crisp upper-left sun/key specular pinpoint glint
  const specG = g.createRadialGradient(cx - R * 0.30, cy - R * 0.32, 0, cx - R * 0.30, cy - R * 0.32, R * 0.30);
  specG.addColorStop(0.0, 'rgba(255, 255, 255, 0.98)');
  specG.addColorStop(0.45, 'rgba(255, 252, 240, 0.62)');
  specG.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  g.fillStyle = specG;
  g.beginPath(); g.arc(cx - R * 0.30, cy - R * 0.32, R * 0.30, 0, Math.PI * 2); g.fill();
  // Secondary cyan-gold rim glint opposite the key
  const rimG = g.createRadialGradient(cx + R * 0.32, cy + R * 0.30, 0, cx + R * 0.32, cy + R * 0.30, R * 0.22);
  rimG.addColorStop(0.0, 'rgba(168, 248, 255, 0.78)');
  rimG.addColorStop(1.0, 'rgba(168, 248, 255, 0.0)');
  g.fillStyle = rimG;
  g.beginPath(); g.arc(cx + R * 0.32, cy + R * 0.30, R * 0.22, 0, Math.PI * 2); g.fill();
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.userData.shared = true;
  return tx;
}

const DROP_SHADER = {
  vertexShader: `
    attribute vec3 aDrop;
    uniform float uPixScale;
    varying float vAlpha;
    varying float vStretch;
    void main() {
      vAlpha = aDrop.y;
      vStretch = aDrop.z;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = aDrop.y > 0.001 ? clamp(aDrop.x * uPixScale / max(0.12, -mv.z), 1.5, 44.0) : 0.0;
    }
  `,
  fragmentShader: `
    uniform sampler2D uMap;
    varying float vAlpha;
    varying float vStretch;
    void main() {
      if (vAlpha <= 0.002) discard;
      vec2 uv = gl_PointCoord - 0.5;
      uv.x *= 1.0 + vStretch * 0.55;
      uv += 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
      vec4 c = texture2D(uMap, uv);
      if (c.a < 0.02) discard;
      gl_FragColor = vec4(c.rgb * 1.12, c.a * vAlpha);
    }
  `
};

const revSmooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function createReveal(engine, mainScene) {
  void mainScene;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.01, 50);

  // 3A Studio Lighting Rig: Raking Key + Warm Golden Sun Rim + Cyan Water-Bounce Kicker + Sky Fill
  // Carves an unmistakable golden-cyan liquid water-film silhouette around the wet fish & backlit fins
  const key = new THREE.DirectionalLight(0xfff3e2, 1.36);
  key.position.set(-2.15, 2.08, 1.28);
  const warmRim = new THREE.DirectionalLight(0xffcb74, 1.44);
  warmRim.position.set(1.98, 1.16, -1.78);
  const cyanRim = new THREE.DirectionalLight(0x5ee4ff, 1.08);
  cyanRim.position.set(-1.72, -0.82, -1.68);
  const hemi = new THREE.HemisphereLight(0xd8eeff, 0x463826, 0.56);
  scene.add(key, warmRim, cyanRim, hemi);

  /* Dedicated waterfront golden-hour + kingfisher-cyan studio PMREM probe so the fish's wet
     clearcoat and guanine iridescence gleam vividly even during night or foggy sessions. */
  let studioEnv = null;
  {
    const es = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(10, 32, 18);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 p;
        void main(){
          vec3 d = normalize(p);
          float y = d.y;
          vec3 ground = vec3(0.14, 0.16, 0.18);
          vec3 horizon = vec3(0.86, 0.78, 0.66);
          vec3 zenith = vec3(0.46, 0.68, 0.88);
          vec3 c = y < 0.0 ? mix(horizon * 0.55, ground, smoothstep(0.0, -0.55, y))
                           : mix(horizon, zenith, smoothstep(0.0, 0.68, y));
          // Key softbox specular strip + golden sun-rim strip + aqua water-surface bounce
          c += vec3(2.1, 1.98, 1.82) * smoothstep(0.955, 0.994, dot(d, normalize(vec3(-0.62, 0.65, 0.44))));
          c += vec3(2.0, 1.48, 0.78) * smoothstep(0.945, 0.992, dot(d, normalize(vec3(0.68, 0.38, -0.62))));
          c += vec3(0.55, 1.45, 1.75) * smoothstep(0.92, 0.988, dot(d, normalize(vec3(-0.54, -0.34, -0.66))));
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    es.add(new THREE.Mesh(domeGeo, domeMat));
    const pm = new THREE.PMREMGenerator(engine.renderer);
    studioEnv = pm.fromScene(es, 0.028).texture;
    pm.dispose();
    domeGeo.dispose();
    domeMat.dispose();
    scene.environment = studioEnv;
    scene.environmentIntensity = 0.76;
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
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData = o.userData || {}; o.userData.noAO = true; } });
    g.visible = false;
    scene.add(g);
    return g;
  })();

  // Zero-GC pre-allocated crystalline droplet particle pool (condense -> slide down wet belly/tail -> free-fall)
  const DN = 180;
  const dpos = new Float32Array(DN * 3);
  const dmeta = new Float32Array(DN * 3);
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3).setUsage(THREE.DynamicDrawUsage));
  dg.setAttribute('aDrop', new THREE.BufferAttribute(dmeta, 3).setUsage(THREE.DynamicDrawUsage));
  const dropMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: makeDropSprite() },
      uPixScale: { value: 600 }
    },
    vertexShader: DROP_SHADER.vertexShader,
    fragmentShader: DROP_SHADER.fragmentShader,
    transparent: true,
    depthWrite: false
  });
  const drops = new THREE.Points(dg, dropMat);
  drops.frustumCulled = false;
  scene.add(drops);
  // mode: 0 = free-fall, 1 = condensing & sliding along wet belly, 2 = beading on caudal fin tip
  const D = Array.from({ length: DN }, () => ({
    active: false, mode: 0, age: 0, cling: 0, u: 0.4, side: 1, lobe: 0,
    x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, size: 0.012, alpha: 0
  }));
  let di = 0, bellyEmitAcc = 0, tailEmitAcc = 0;
  const _vScratch = new THREE.Vector3();

  const R = {
    pass, scene, camera, active: false, t: 0, item: null, kind: null,
    swing: 0, swingV: 0, yaw: 0.0, yawV: 0, pitch: 0, pitchV: 0,
    hoverYaw: 0, hoverPitch: 0, zoom: 1, zoomTarget: 1, idleT: 0,
    baseDist: 1.6, baseCy: 0, baseShiftX: 0, baseShiftY: 0,
    prevNx: null, prevNy: null,
    size: 1, shownKg: 0, targetKg: 0, done: false, onReady: null,
    studioEnv, scale
  };
  const poolRoot = new THREE.Group();
  poolRoot.visible = false;
  poolRoot.userData.keepHidden = true;
  scene.add(poolRoot);
  R.poolRoot = poolRoot;
  const fishPool = new Map();
  const junkPool = new Map();
  const shibaPool = [];
  let warmBakeItems = null;

  function tuneRevealFish(fish, isDead = false) {
    if (!fish || !fish.group) return fish;
    fish.group.traverse((o) => {
      o.frustumCulled = false;
      o.userData = o.userData || {};
      o.userData.noAO = true;
      if (o.isMesh) o.castShadow = false;
      if (!o.isMesh || !o.material || o.material.clearcoat === undefined) return;
      if (isDead) {
        o.material.clearcoat = Math.min(o.material.clearcoat, 0.55);
        o.material.clearcoatRoughness = Math.max(o.material.clearcoatRoughness, 0.24);
      } else {
        o.material.clearcoat = Math.max(o.material.clearcoat, 0.94);
        o.material.clearcoatRoughness = Math.min(o.material.clearcoatRoughness, 0.088);
        o.material.envMapIntensity = Math.max(o.material.envMapIntensity || 0, 1.05);
      }
    });
    return fish;
  }

  function resetPooledHolder(holder) {
    if (!holder) return;
    holder.visible = false;
    holder.position.set(0, -999, 0);
    holder.rotation.set(0, 0, 0);
    holder.scale.setScalar(1);
    holder.updateMatrixWorld(true);
  }

  function stashPooledItem(item, list) {
    if (!item || !item.holder || !list) return;
    resetPooledHolder(item.holder);
    if (item.holder.parent !== poolRoot) poolRoot.add(item.holder);
    if (!list.includes(item)) list.push(item);
  }

  function createFishItem(lookId) {
    const fish = buildFish(lookId);
    fish.group.rotation.x = -Math.PI / 2;
    fish.group.position.set(0, -0.5, 0);
    const holder = new THREE.Group();
    holder.userData.look = lookId;
    holder.add(fish.group);
    const item = { holder, fish, pooled: true, poolType: 'fish', poolKey: lookId };
    tuneRevealFish(fish, false);
    stashPooledItem(item, fishPool.get(lookId) || fishPool.set(lookId, []).get(lookId));
    return item;
  }

  function createShibaItem() {
    const shiba = buildShiba();
    shiba.group.traverse((o) => { o.frustumCulled = false; o.userData = o.userData || {}; o.userData.noAO = true; if (o.isMesh) o.castShadow = false; });
    const holder = new THREE.Group();
    holder.userData.look = 'shiba';
    holder.add(shiba.group);
    const item = { holder, shiba, pooled: true, poolType: 'shiba', poolKey: 'shiba' };
    stashPooledItem(item, shibaPool);
    return item;
  }

  function createJunkItem(junkId) {
    const junk = buildJunk(junkId);
    junk.traverse((o) => { o.frustumCulled = false; o.userData = o.userData || {}; o.userData.noAO = true; if (o.isMesh) o.castShadow = false; });
    const holder = new THREE.Group();
    holder.userData.look = `junk:${junkId}`;
    holder.add(junk);
    junk.position.y = -0.02;
    const item = { holder, junk, pooled: true, poolType: 'junk', poolKey: junkId };
    stashPooledItem(item, junkPool.get(junkId) || junkPool.set(junkId, []).get(junkId));
    return item;
  }

  function ensureFishItem(lookId) {
    const list = fishPool.get(lookId);
    return list && list.length ? list[0] : createFishItem(lookId);
  }

  function ensureShibaItem() {
    return shibaPool.length ? shibaPool[0] : createShibaItem();
  }

  function ensureJunkItem(junkId) {
    const list = junkPool.get(junkId);
    return list && list.length ? list[0] : createJunkItem(junkId);
  }

  function acquirePooledItem(c) {
    if (!c) return null;
    if (c.kind === 'fish' || c.kind === 'dead') {
      const lookId = SPECIES[c.id] && SPECIES[c.id].look;
      if (!lookId) return null;
      const list = fishPool.get(lookId) || fishPool.set(lookId, []).get(lookId);
      const item = list.length ? list.pop() : createFishItem(lookId) && (fishPool.get(lookId).pop());
      if (item && item.fish) tuneRevealFish(item.fish, c.kind === 'dead');
      return item || null;
    }
    if (c.kind === 'shiba') {
      return shibaPool.length ? shibaPool.pop() : createShibaItem() && shibaPool.pop();
    }
    if (c.kind === 'junk') {
      const list = junkPool.get(c.junk) || junkPool.set(c.junk, []).get(c.junk);
      return list.length ? list.pop() : createJunkItem(c.junk) && junkPool.get(c.junk).pop();
    }
    return null;
  }

  function releasePooledItem(item) {
    if (!item || !item.pooled) return false;
    if (item.holder.parent) item.holder.parent.remove(item.holder);
    if (item.poolType === 'fish') stashPooledItem(item, fishPool.get(item.poolKey) || fishPool.set(item.poolKey, []).get(item.poolKey));
    else if (item.poolType === 'junk') stashPooledItem(item, junkPool.get(item.poolKey) || junkPool.set(item.poolKey, []).get(item.poolKey));
    else if (item.poolType === 'shiba') stashPooledItem(item, shibaPool);
    return true;
  }

  R.ensureWarmFishItem = (lookId) => (lookId ? ensureFishItem(lookId) : null);

  R.hasWarmFishItem = (lookId) => {
    const list = lookId ? fishPool.get(lookId) : null;
    return !!(list && list.length > 0);
  };

  R.warmSpotLooks = (looks = [], { includeShiba = true, junkKinds = [] } = {}) => {
    for (const lookId of [...new Set((looks || []).filter(Boolean))]) ensureFishItem(lookId);
    if (includeShiba) ensureShibaItem();
    for (const junkId of [...new Set((junkKinds || []).filter(Boolean))]) ensureJunkItem(junkId);
  };

  R.acquireWarmFishItem = (lookId) => {
    if (!lookId) return null;
    const list = fishPool.get(lookId) || fishPool.set(lookId, []).get(lookId);
    const item = list.length ? list.pop() : createFishItem(lookId) && fishPool.get(lookId).pop();
    return item || null;
  };

  R.releaseWarmItem = (item) => releasePooledItem(item);

  R.endWarmBake = () => {
    grip.visible = false;
    pass.enabled = false;
    pass.amount = 0;
    if (warmBakeItems) {
      for (const item of warmBakeItems) {
        if (!item || !item.holder) continue;
        if (item.holder.parent) item.holder.parent.remove(item.holder);
        resetPooledHolder(item.holder);
      }
    }
    warmBakeItems = null;
    for (let i = 0; i < DN; i++) {
      D[i].active = false;
      D[i].y = -99;
      dpos[i * 3 + 1] = -99;
      dmeta[i * 3 + 1] = 0;
    }
    dg.attributes.position.needsUpdate = true;
    dg.attributes.aDrop.needsUpdate = true;
  };

  R.beginWarmBake = (items = [], step = 0, total = 1) => {
    R.endWarmBake();
    warmBakeItems = (items || []).filter(Boolean);
    scene.environment = studioEnv;
    pass.enabled = true;
    pass.amount = 1;
    const aspect = engine.width / engine.height;
    camera.aspect = aspect;
    camera.position.set(aspect > 1 ? 0.20 : 0.08, 0.04, aspect > 1 ? 1.34 : 1.52);
    camera.lookAt(0, 0.03, 0);
    camera.updateProjectionMatrix();
    scale.setKg(2.4 + (step % 3) * 0.3);
    scale.show(formatWeightKg(2.4 + (step % 3) * 0.3).replace(/\s*kg$/i, ''), true);
    const count = Math.max(1, warmBakeItems.length);
    for (let i = 0; i < warmBakeItems.length; i++) {
      const item = warmBakeItems[i];
      const x = (i - (count - 1) * 0.5) * 0.26;
      const yaw = -0.22 + (i - (count - 1) * 0.5) * 0.18 + (step - total * 0.5) * 0.025;
      const swing = (i % 2 === 0 ? 1 : -1) * 0.05;
      item.holder.visible = true;
      item.holder.position.set(x, 0.02, 0);
      item.holder.rotation.set(0.10, Math.PI / 2 + yaw, swing);
      item.holder.scale.setScalar(item.fish ? 0.38 + i * 0.02 : 0.30);
      item.holder.updateMatrixWorld(true);
      scene.add(item.holder);
      if (item.fish) {
        item.fish.animate(1.05 + i * 0.09, {
          speed: 0.26,
          struggle: 0.10,
          bend: 0.15,
          gulp: 0.24,
          sway: 0.16,
          wetness: 1.18
        });
      } else if (item.shiba) {
        item.shiba.animate(0.85 + i * 0.1);
      }
      if (i === 0) {
        grip.visible = true;
        grip.position.copy(item.holder.position);
        grip.rotation.set(0.03, Math.PI / 2 + yaw, swing);
        scale.group.position.set(item.holder.position.x, item.holder.position.y + 0.33, 0);
        scale.group.scale.setScalar(1);
        scale.group.rotation.set(0, yaw * 0.22, swing * 0.6);
      }
    }
    spawnDropXYZ(0, -0.08, 0, 6 + count * 2, 0.06, 1, 0.012);
    dg.attributes.position.needsUpdate = true;
    dg.attributes.aDrop.needsUpdate = true;
  };

  function spawnDropXYZ(x, y, z, n = 1, spread = 0.02, burst = 0, baseSize = 0.011) {
    for (let i = 0; i < n; i++) {
      const d = D[di]; di = (di + 1) % DN;
      d.active = true; d.mode = 0; d.age = 0; d.cling = 0;
      d.x = x + rand(-spread, spread);
      d.y = y + rand(-spread * 0.5, spread * 0.5);
      d.z = z + rand(-spread, spread);
      d.vy = burst ? rand(0.35, 1.35) : rand(-0.08, 0.02);
      d.vx = burst ? rand(-1.05, 1.05) : rand(-0.06, 0.06);
      d.vz = burst ? rand(-1.05, 1.05) : rand(-0.06, 0.06);
      d.size = baseSize * rand(0.78, 1.32);
      d.alpha = rand(0.80, 0.98);
    }
  }

  function spawnSurfaceBead(mode, kScale) {
    const d = D[di]; di = (di + 1) % DN;
    d.active = true; d.mode = mode; d.age = 0;
    d.cling = mode === 1 ? rand(0.22, 0.48) : rand(0.18, 0.42);
    d.u = mode === 1 ? rand(0.18, 0.68) : rand(-0.03, 0.03);
    d.side = Math.random() < 0.5 ? -1 : 1;
    d.lobe = Math.random() < 0.72 ? (Math.random() < 0.5 ? -1 : 1) : 0;
    d.vx = 0; d.vy = 0; d.vz = 0;
    d.size = clamp(kScale * 0.022, 0.0085, 0.0175) * rand(0.82, 1.26);
    d.alpha = 0.92;
  }

  // Evaluate exact world-space point on the hanging fish's curved wet belly or caudal fin tip (zero GC)
  function sampleFishWetPoint(it, d, sagBend, out) {
    const f = it.fish;
    const L = f && f.look ? f.look : null;
    if (!L || L.kind) {
      // Seafood (crab / shrimp / squid / scallop)
      const w = (L && L.w) || 0.12, h = (L && L.h) || 0.08;
      if (d.mode === 1) out.set(d.side * w * 0.45, -0.5 + (d.u - 0.5) * 0.55, h * 0.7);
      else out.set(d.lobe * w * 0.35, -0.88 + d.u, h * 0.25);
      return out.applyMatrix4(it.holder.matrixWorld);
    }
    if (d.mode === 1) {
      // Belly & lower flank condensation path sliding down toward the ventral keel / anal fin
      const u = clamp(d.u, 0.06, 0.78);
      const fz = lerp(-0.33, 0.5, u);
      const env = Math.sin(Math.PI * clamp(u / 0.88, 0.08, 0.96));
      const bot = (L.belly || L.h || 0.12) * (0.35 + 0.65 * env);
      const wid = (L.w || 0.065) * (0.28 + 0.72 * env);
      const s = 0.5 - fz, dp = Math.max(0, s - 0.03);
      const kap = sagBend * 1.8;
      const sagX = 0.5 * kap * dp * dp;
      const fx = sagX + d.side * wid * 0.42;
      const fy = -bot * 0.92;
      // f.group has rotation.x = -PI/2 and position (0, -0.5, 0): (fx, fy, fz) -> (fx, fz - 0.5, -fy)
      out.set(fx, fz - 0.5, -fy);
    } else {
      // Caudal fin trailing tips & notch meniscus
      const cf = L.caudal || 'forked';
      const fz = (cf === 'none' ? -0.36 : cf === 'round' ? -0.47 : -0.525) + d.u * 0.4;
      const lobeSpan = cf === 'lunate' ? 0.19 : cf === 'forked' ? 0.155 : cf === 'round' ? 0.045 : 0.105;
      const fy = d.lobe * lobeSpan * rand(0.96, 1.0);
      const dp = 0.5 - fz - 0.03;
      const sagX = 0.5 * (sagBend * 1.8) * dp * dp;
      out.set(sagX, fz - 0.5, -fy);
    }
    return out.applyMatrix4(it.holder.matrixWorld);
  }

  R.show = (c, onReady) => {
    R.clear();
    R.c = c; R.kind = c.kind; R.t = 0; R.done = false; R.onReady = onReady;
    // hang it with the flank to the lens: a fish seen edge-on is a knife, not a catch
    R.swing = rand(-0.20, 0.20); R.swingV = 0;
    R.yaw = -0.35; R.yawV = 0; R.pitch = 0; R.pitchV = 0;
    R.hoverYaw = 0; R.hoverPitch = 0; R.zoom = 1; R.zoomTarget = 1; R.idleT = 0;
    R.prevNx = null; R.prevNy = null;
    bellyEmitAcc = 0.9; tailEmitAcc = 0.9;
    R.targetKg = c.weightKg; R.shownKg = 0;
    scale.setCapacity(c.kind === 'shiba' ? c.fakeKg || c.weightKg : c.weightKg); scale.setKg(0);
    scene.environment = studioEnv;
    pass.enabled = true; pass.amount = 0; R.active = true;
    R.item = acquirePooledItem(c);
    if (!R.item) {
      if (c.kind === 'fish' || c.kind === 'dead') {
        const f = tuneRevealFish(buildFish(SPECIES[c.id].look), c.kind === 'dead');
        f.group.rotation.x = -Math.PI / 2;
        const holder = new THREE.Group();
        holder.add(f.group);
        f.group.position.set(0, -0.5, 0);
        R.item = { holder, fish: f, pooled: false };
      } else if (c.kind === 'shiba') {
        const s = buildShiba();
        const holder = new THREE.Group(); holder.add(s.group);
        R.item = { holder, shiba: s, pooled: false };
      } else {
        const j = buildJunk(c.junk);
        const holder = new THREE.Group(); holder.add(j);
        j.position.y = -0.02;
        R.item = { holder, junk: j, pooled: false };
      }
    }
    R.item.holder.visible = true;
    R.item.holder.position.set(0, 0, 0);
    R.item.holder.rotation.set(0, 0, 0);
    const spRev = c && SPECIES[c.id];
    const effLengthCm = (Number(c.lengthCm) > 0)
      ? Number(c.lengthCm)
      : (spRev && Number(c.weightKg) > 0
          ? Math.pow((Number(c.weightKg) * 1000) / spRev.a, 1 / spRev.b)
          : (spRev && spRev.len ? (spRev.len[0] + spRev.len[1]) * 0.5 : 32));
    if ((c.kind === 'fish' || c.kind === 'dead') && !(Number(c.lengthCm) > 0)) {
      c.lengthCm = Math.round(effLengthCm * 10) / 10;
    }
    R.size = c.kind === 'shiba' ? 0.7 : (c.kind === 'junk' ? 0.32 : Math.max(0.08, effLengthCm / 100));
    R.formattedWeight = formatWeightKg(R.targetKg);
    R.formattedLength = (c.kind === 'fish' || c.kind === 'dead') ? formatLengthCm(effLengthCm) : '';
    R.item.holder.scale.setScalar(c.kind === 'fish' || c.kind === 'dead' ? R.size : 1);
    scene.add(R.item.holder);
    R.layout();
  };

  function applyCameraFraming(inp) {
    const zMul = R.zoom;
    const dist = R.baseDist * zMul;
    const zoomIn = clamp((1 - zMul) / 0.54, 0, 1);
    let lookY = R.baseCy + R.baseShiftY;
    let lookX = R.baseShiftX * lerp(1, 0.72, zoomIn);
    if (zoomIn > 0.001 && R.item && R.item.fish) {
      const panY = inp ? clamp(inp.ny, -0.85, 0.85) * R.size * 0.24 : 0;
      const fishMidY = R.item.holder.position.y - R.size * 0.44 + panY;
      lookY = lerp(lookY, fishMidY, zoomIn * 0.82);
    }
    camera.position.set(lookX, lookY, dist);
    camera.lookAt(lookX, lookY, 0);
  }

  R.layout = () => {
    const aspect = engine.width / engine.height;
    camera.aspect = aspect;
    // frame the catch at its true size: scale on top, the catch below, left of centre
    const isFish = R.kind === 'fish' || R.kind === 'dead';
    const hFill = R.kind === 'shiba' ? 0.75 : isFish ? R.size + 0.52 : 0.55;
    const cy = R.kind === 'shiba' ? 0.3 : isFish ? 0.36 - (R.size + 0.52) / 2 : -0.12;
    const portrait = aspect < 0.9;
    // in portrait the slip takes the lower half, so frame the catch in the upper half
    const fill = portrait ? 0.42 : 0.78;
    R.baseDist = hFill / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * fill);
    R.baseShiftX = aspect > 1.2 ? 0.27 * hFill * aspect * 0.5 : 0;
    R.baseShiftY = portrait ? -hFill * 0.62 : 0;
    R.baseCy = cy;
    dropMat.uniforms.uPixScale.value = (engine.height * (engine.renderer.getPixelRatio ? engine.renderer.getPixelRatio() : 1)) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    applyCameraFraming(null);
    camera.updateProjectionMatrix();
  };

  R.hide = () => {
    R.active = false;
    R.t = 0;
    R.fading = true;
  };

  R.clear = () => {
    grip.visible = false;
    if (R.item) {
      if (!releasePooledItem(R.item)) {
        scene.remove(R.item.holder);
        disposeTree(R.item.holder);
      }
      R.item = null;
    }
    for (let i = 0; i < DN; i++) {
      D[i].active = false; D[i].y = -99;
      dpos[i * 3 + 1] = -99; dmeta[i * 3 + 1] = 0;
    }
    dg.attributes.position.needsUpdate = true;
    dg.attributes.aDrop.needsUpdate = true;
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

    // Scroll-wheel macro zoom to inspect scale iridescence & wet slime clearcoat up close
    if (inp && inp.wheel) {
      R.zoomTarget = clamp(R.zoomTarget + inp.wheel * 0.12, 0.46, 1.36);
      R.idleT = 0;
    }
    R.zoom = damp(R.zoom, R.zoomTarget, 8.2, dt);

    // 360° interactive rotation (left/right drag for full 360° spin + free mouse-move inspection + silky damping & pose recovery)
    const dragging = !!(inp && (inp.down || inp.right));
    let mdx = 0, mdy = 0;
    if (inp) {
      if (R.prevNx === null) { R.prevNx = inp.nx; R.prevNy = inp.ny; }
      mdx = inp.nx - R.prevNx; mdy = inp.ny - R.prevNy;
      R.prevNx = inp.nx; R.prevNy = inp.ny;
    }
    if (dragging) {
      const dYaw = inp.dx * 0.0068;
      R.yaw += dYaw * 0.68;
      R.yawV = lerp(R.yawV, dYaw / Math.max(dt, 0.008), 1 - Math.exp(-dt * 22));
      const dPit = inp.dy * 0.0040;
      R.pitch = clamp(R.pitch + dPit * 0.72, -0.50, 0.50);
      R.pitchV = lerp(R.pitchV, dPit / Math.max(dt, 0.008), 1 - Math.exp(-dt * 18));
      R.swingV = clamp(R.swingV + inp.dx * 0.0016, -1.5, 1.5);
      R.idleT = 0;
    } else {
      R.yaw += R.yawV * dt;
      R.yawV *= Math.exp(-dt * 3.4);
      R.pitch = clamp(R.pitch + R.pitchV * dt, -0.50, 0.50);
      R.pitchV *= Math.exp(-dt * 4.5);
      // Free mouse-move turn & parallax over the 3D showcase side (left of the weigh slip card)
      const overStage = inp && (engine.width / engine.height < 0.9 ? inp.ny > -0.1 : inp.nx < 0.28);
      if (overStage && Math.abs(mdx) + Math.abs(mdy) > 1e-5) {
        R.hoverYaw = clamp(R.hoverYaw + mdx * 0.92, -0.62, 0.62);
        R.hoverPitch = clamp(R.hoverPitch - mdy * 0.36, -0.24, 0.24);
        R.yawV += mdx * 1.25;
        R.idleT = 0;
      } else {
        R.idleT += dt;
        if (R.idleT > 1.25 && Math.abs(R.yawV) < 0.18) {
          const TAU = Math.PI * 2;
          const heroYaw = -0.35 + TAU * Math.round((R.yaw + 0.35) / TAU);
          R.yaw = damp(R.yaw, heroYaw, 0.82, dt);
          R.pitch = damp(R.pitch, 0, 1.8, dt);
          R.hoverYaw = damp(R.hoverYaw, 0, 1.5, dt);
          R.hoverPitch = damp(R.hoverPitch, 0, 1.8, dt);
        }
      }
    }

    const breathBlend = dragging ? 0 : revSmooth01(0.35, 1.6, R.idleT);
    const showYaw = R.yaw + R.hoverYaw + Math.sin(R.t * 0.58) * 0.065 * breathBlend;
    const showPitch = clamp(0.06 + R.pitch + R.hoverPitch + Math.cos(R.t * 0.46) * 0.022 * breathBlend, -0.52, 0.56);

    // hook point at the origin; scale hangs above
    const drop = 1 - Math.exp(-R.t * 5) * Math.cos(R.t * 9);
    const yIn = lerp(0.9, 0, clamp(drop, 0, 1.1));
    // pendulum swing
    R.swingV += (-12 * R.swing) * dt; R.swingV *= Math.exp(-dt * 0.9); R.swing += R.swingV * dt;

    let sagNow = 0;
    if (it.fish) {
      const isDead = R.kind === 'dead';
      const k = R.size;
      it.holder.scale.setScalar(k);
      it.holder.position.set(0, yIn * (0.3 + k), 0);
      it.holder.rotation.set(showPitch, Math.PI / 2 + showYaw, R.swing);
      it.holder.updateMatrixWorld(true);

      const flop = isDead ? 0 : Math.max(0, Math.sin(R.t * 1.7) - 0.75) * 4;
      if (flop > 0.3 && Math.random() < dt * 4) {
        R.swingV += rand(-0.8, 0.8);
        spawnDropXYZ(0, it.holder.position.y - k * 0.58, 0, 7, 0.055 * k, 1, clamp(k * 0.020, 0.009, 0.016));
      }
      // a hanging fish sags: the body curves under its own weight, more the heavier it is
      const sag = clamp(0.1 + R.c.weightKg * 0.035, 0, 0.42);
      sagNow = sag * (0.85 + 0.15 * Math.sin(R.t * 0.9));
      const wetnessNow = isDead ? 0.65 : lerp(1.06, 1.34, Math.exp(-R.t * 0.30));
      const gulpNow = isDead ? 0 : 0.30 + 0.34 * Math.exp(-R.t * 0.35) + flop * 0.35;
      const swayVel = clamp(R.yawV * 0.34 + R.swingV * 0.55, -2.2, 2.2);
      it.fish.animate(R.t, {
        speed: isDead ? 0 : 0.22,
        struggle: isDead ? 0 : 0.08 + flop * 0.5,
        bend: sagNow,
        gulp: gulpNow,
        sway: swayVel,
        wetness: wetnessNow,
        dead: isDead
      });

      // the lip grip holds the jaw at the hang point; the scale hangs above the grip's ring
      grip.visible = true;
      grip.position.copy(it.holder.position);
      grip.rotation.set(showPitch * 0.35, Math.PI / 2 + showYaw, R.swing);
      scale.group.position.set(Math.sin(-R.swing) * 0.21, it.holder.position.y + 0.21 + 0.12, 0);
      scale.group.scale.setScalar(1);
      scale.group.rotation.set(0, showYaw * 0.22, R.swing * 0.6);

      // First 3.5s freshly-landed crystalline water droplets condensing & sliding off belly & caudal fin tips
      if (R.t < 3.5) {
        const freshFade = 1 - 0.55 * revSmooth01(1.8, 3.5, R.t);
        bellyEmitAcc += dt * 15.5 * freshFade;
        tailEmitAcc += dt * 12.5 * freshFade;
        while (bellyEmitAcc >= 1) { bellyEmitAcc -= 1; spawnSurfaceBead(1, k); }
        while (tailEmitAcc >= 1) { tailEmitAcc -= 1; spawnSurfaceBead(2, k); }
      } else if (Math.random() < dt * 2.6) {
        spawnSurfaceBead(2, k);
      }
    } else if (it.shiba) {
      grip.visible = false;
      it.holder.position.set(0, -0.15 + Math.max(0, yIn) * 0.6, 0);
      it.holder.rotation.set(R.pitch * 0.4, showYaw * 0.75, 0);
      it.shiba.animate(R.t);
      // a shake every few seconds sends water everywhere
      const sh = (R.t % 4) < 0.6 && R.t > 1.2;
      it.shiba.group.rotation.y = sh ? Math.sin(R.t * 40) * 0.25 : 0;
      if (sh && Math.random() < dt * 30) spawnDropXYZ(0, 0.3, 0, 3, 0.15, 1, 0.013);
      scale.group.position.set(0.45, 0.55, -0.2);
      scale.group.scale.setScalar(1.2);
    } else {
      grip.visible = false;
      it.holder.position.set(0, yIn - 0.03, 0);
      it.holder.rotation.set(R.pitch * 0.6, showYaw, R.swing * 1.2);
      scale.group.position.set(0, yIn + 0.1, 0);
      scale.group.scale.setScalar(1);
      scale.group.rotation.set(0, showYaw * 0.25, R.swing);
      if (R.t < 3.5 && Math.random() < dt * 12) spawnDropXYZ(Math.sin(R.swing) * 0.14, yIn - 0.18, 0, 1, 0.03, 0, 0.011);
    }

    applyCameraFraming(inp);

    // scale reading counts up, then settles
    if (R.t > 0.6) {
      const prev = R.shownKg;
      R.shownKg = damp(R.shownKg, R.targetKg, 3.2, dt);
      if (Math.floor(prev * 20) !== Math.floor(R.shownKg * 20) && R.t < 2.4) sfx.tick();
      const shown = R.t > 2.3 ? R.targetKg : R.shownKg;
      // the needle swings past and settles, like a spring
      const over = R.t < 2.3 ? Math.sin((R.t - 0.6) * 9) * Math.exp(-(R.t - 0.6) * 3) * 0.06 * R.targetKg : 0;
      scale.setKg(Math.max(0, R.shownKg + over));
      scale.show(formatWeightKg(shown).replace(/\s*kg$/i, ''), R.t > 2.3);
    } else {
      scale.setKg(0);
      scale.show('- - -', true);
    }
    if (!R.done && R.t > 2.3) { R.done = true; sfx.chime(); if (R.onReady) R.onReady(); }

    // Update crystalline droplets: condense & slide along wet skin, then detach & accelerate under gravity
    for (let i = 0; i < DN; i++) {
      const d = D[i];
      if (!d.active) {
        dpos[i * 3 + 1] = -99;
        dmeta[i * 3 + 1] = 0;
        continue;
      }
      d.age += dt;
      if (d.mode > 0 && it.fish) {
        const prevX = d.x, prevY = d.y, prevZ = d.z;
        if (d.mode === 1) {
          // Slide downward along the curved belly toward the peduncle as the water bead swells
          d.u -= dt * (0.20 + 0.28 * (d.age / Math.max(0.1, d.cling)));
        } else {
          d.u -= dt * 0.04;
        }
        sampleFishWetPoint(it, d, sagNow, _vScratch);
        d.x = _vScratch.x; d.y = _vScratch.y; d.z = _vScratch.z;
        if (d.age > dt * 1.5 && dt > 1e-4) {
          d.vx = clamp((d.x - prevX) / dt * 0.35, -0.8, 0.8);
          d.vy = clamp(Math.min(-0.04, (d.y - prevY) / dt * 0.45), -1.2, 0);
          d.vz = clamp((d.z - prevZ) / dt * 0.35, -0.8, 0.8);
        }
        const grow = revSmooth01(0, d.cling * 0.75, d.age);
        dpos[i * 3] = d.x; dpos[i * 3 + 1] = d.y; dpos[i * 3 + 2] = d.z;
        dmeta[i * 3] = d.size * (0.42 + 0.58 * grow);
        dmeta[i * 3 + 1] = d.alpha * (0.45 + 0.55 * grow);
        dmeta[i * 3 + 2] = d.mode === 1 ? 0.18 : 0.10;
        if (d.age >= d.cling || (d.mode === 1 && d.u <= 0.07)) {
          d.mode = 0;
          d.vy = Math.min(d.vy, -0.06);
        }
      } else {
        d.vy -= 9.8 * dt;
        d.vx *= Math.exp(-dt * 1.6);
        d.vz *= Math.exp(-dt * 1.6);
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y < -3.2) {
          d.active = false; d.y = -99;
          dpos[i * 3 + 1] = -99; dmeta[i * 3 + 1] = 0;
          continue;
        }
        const fallFade = revSmooth01(-3.2, -2.1, d.y);
        dpos[i * 3] = d.x; dpos[i * 3 + 1] = d.y; dpos[i * 3 + 2] = d.z;
        dmeta[i * 3] = d.size;
        dmeta[i * 3 + 1] = d.alpha * fallFade;
        dmeta[i * 3 + 2] = clamp(Math.abs(d.vy) * 0.16, 0, 0.75);
      }
    }
    dg.attributes.position.needsUpdate = true;
    dg.attributes.aDrop.needsUpdate = true;
  };

  R.resize = () => { if (R.item) R.layout(); };
  return R;
}
