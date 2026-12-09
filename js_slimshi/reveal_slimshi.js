/* The catch moment. The live world blurs behind; the catch hangs from the
   "Opus 标准秤" in a separate, studio-lit scene drawn on top, swinging, flapping and
   dripping while the scale counts up. */

import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clamp, damp, lerp, rand } from './core_slimshi.js';
import { buildFish } from './fish_slimshi.js';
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

/* Procedural horological & tackle textures for the vintage brass/walnut chronograph scale & hoist */
let sharedWalnutTexCache = null;
function makeWalnutTex() {
  if (sharedWalnutTexCache) return sharedWalnutTexCache;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#784726'); bg.addColorStop(0.5, '#9c6035'); bg.addColorStop(1, '#683c1e');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 68; i++) {
    const y0 = (i / 68) * 128;
    const dark = i % 3 === 0;
    g.strokeStyle = dark ? 'rgba(42, 20, 8, 0.42)' : 'rgba(205, 142, 86, 0.26)';
    g.lineWidth = dark ? 1.8 : 1.2;
    g.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wave = Math.sin(x * 0.045 + i * 0.7) * 3.2 + Math.cos(x * 0.11 - i * 0.4) * 1.4;
      if (x === 0) g.moveTo(x, y0 + wave); else g.lineTo(x, y0 + wave);
    }
    g.stroke();
  }
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  tx.userData = { shared: true };
  sharedWalnutTexCache = tx;
  return tx;
}

function makeBraidedHempTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#6e5638'; g.fillRect(0, 0, 64, 256);
  for (let y = -32; y < 288; y += 11) {
    g.strokeStyle = '#b49366'; g.lineWidth = 5.2;
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(20, y + 6, 44, y + 12, 64, y + 18); g.stroke();
    g.strokeStyle = '#382a19'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(0, y + 5.5); g.bezierCurveTo(20, y + 11.5, 44, y + 17.5, 64, y + 23.5); g.stroke();
  }
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  tx.repeat.set(1, 14);
  tx.userData = { shared: true };
  return tx;
}

function makeDrawBarTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 64, 0);
  grd.addColorStop(0, '#9e7c3c'); grd.addColorStop(0.32, '#e0c078'); grd.addColorStop(0.68, '#cbb06a'); grd.addColorStop(1, '#8c6c32');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i <= 32; i++) {
    const y = 16 + i * 7;
    const major = i % 5 === 0;
    g.fillStyle = major ? 'rgba(34, 24, 12, 0.82)' : 'rgba(44, 32, 16, 0.55)';
    g.fillRect(major ? 8 : 16, y, major ? 48 : 32, major ? 2.2 : 1.2);
  }
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.userData = { shared: true };
  return tx;
}

/* Overhead braided dark-hemp hoist cord + forged antique-brass clevis shackle.
   Origin (0, 0, 0) sits at the inner bottom bearing valley of the U-shackle bow, interlocking
   perpendicularly with the scale's top swivel ring (`0.0mm` gap) and extending +1.78 m overhead. */
function buildOverheadHoist(antiqueBrass, champagneBrass) {
  const g = new THREE.Group();
  const hempMat = new THREE.MeshStandardMaterial({
    map: makeBraidedHempTex(),
    roughness: 0.86,
    metalness: 0.04
  });
  // Forged U-clevis shackle angled at 38° so both brass arms & thumbscrew pin read crisply from front camera
  const shackleGroup = new THREE.Group();
  shackleGroup.rotation.y = 0.66;
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.025, -0.0110),
    new THREE.Vector3(0, 0.007, -0.0118),
    new THREE.Vector3(0, -0.0028, 0),
    new THREE.Vector3(0, 0.007, 0.0118),
    new THREE.Vector3(0, 0.025, 0.0110)
  ]);
  const bow = new THREE.Mesh(new THREE.TubeGeometry(bowCurve, 24, 0.0028, 10, false), champagneBrass);
  shackleGroup.add(bow);
  for (const sz of [-1, 1]) {
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.0042, 16), antiqueBrass);
    lug.rotation.x = Math.PI / 2;
    lug.position.set(0, 0.024, sz * 0.0116);
    shackleGroup.add(lug);
  }
  const clevisPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0027, 0.0027, 0.032, 14), champagneBrass);
  clevisPin.rotation.x = Math.PI / 2;
  clevisPin.position.set(0, 0.024, 0);
  const pinThumb = new THREE.Mesh(new THREE.CylinderGeometry(0.0060, 0.0060, 0.0038, 16), antiqueBrass);
  pinThumb.rotation.x = Math.PI / 2;
  pinThumb.position.set(0, 0.024, 0.0175);
  shackleGroup.add(clevisPin, pinThumb);
  g.add(shackleGroup);

  // Wrought-brass turnbuckle collar + whipping ferrule + braided hoist rope extending +1.78 m overhead
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0088, 0.015, 18), antiqueBrass);
  crown.position.y = 0.032;
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0078, 0.0072, 0.022, 18), champagneBrass);
  ferrule.position.y = 0.049;
  const ferruleRing = new THREE.Mesh(new THREE.TorusGeometry(0.0080, 0.0014, 8, 20), antiqueBrass);
  ferruleRing.rotation.x = Math.PI / 2;
  ferruleRing.position.y = 0.039;
  const cordLen = 1.76;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, cordLen, 16), hempMat);
  cord.position.y = 0.058 + cordLen * 0.5;
  g.add(crown, ferrule, ferruleRing, cord);

  g.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false;
      o.castShadow = false;
      o.userData = o.userData || {};
      o.userData.noAO = true;
    }
  });
  return g;
}

/* Luxury Vintage Salter / Hardy Brass & Walnut Chronograph Spring Scale (`OPUS CHRONO · 精密弹簧衡`):
   Stepped lathe-turned antique-brass & walnut casing, 4 perimeter dial screws, champagne-brass
   stepped bezel, domed clearcoat sapphire crystal, 768×768 ivory-enamel guilloché dial face,
   sculpted blued-steel Breguet pointer with crescent brass counterweight & ruby jewel cap,
   and a Hooke's-law sliding graduated brass draw-bar (`plungerGroup`) + forged 316 stainless S-hook. */
function dialScale() {
  const g = new THREE.Group();
  const R0 = 0.076;
  const TOP_SEAT_Y = 0.1154;
  const SADDLE_CONTACT_Y = -0.1340;

  // Use MeshStandardMaterial across solid metals & wood so all share 2 WebGLProgram keys with zero curtain compile overhead!
  const antiqueBrass = new THREE.MeshStandardMaterial({
    color: 0xc59b4d, metalness: 0.93, roughness: 0.24
  });
  const champagneBrass = new THREE.MeshStandardMaterial({
    color: 0xe8ca80, metalness: 0.97, roughness: 0.13
  });
  const darkBronze = new THREE.MeshStandardMaterial({
    color: 0x3b2d18, metalness: 0.85, roughness: 0.38
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    map: makeWalnutTex(), roughness: 0.28, metalness: 0.06
  });
  const forgedSteel = new THREE.MeshStandardMaterial({
    color: 0xdbe1e8, metalness: 0.98, roughness: 0.13
  });
  const bluedSteel = new THREE.MeshStandardMaterial({
    color: 0x163a6c, metalness: 0.92, roughness: 0.14,
    emissive: 0x071630, emissiveIntensity: 0.22
  });
  const rubyJewel = new THREE.MeshStandardMaterial({
    color: 0xc4142c, metalness: 0.16, roughness: 0.08,
    emissive: 0x260408, emissiveIntensity: 0.18
  });
  const drawBarMat = new THREE.MeshStandardMaterial({
    map: makeDrawBarTex(), metalness: 0.88, roughness: 0.20
  });

  // Stepped lathe-profiled brushed antique-brass housing (axis rotated along Z)
  const caseProf = [
    new THREE.Vector2(0.000, -0.0175),
    new THREE.Vector2(R0 * 0.76, -0.0175),
    new THREE.Vector2(R0 * 0.86, -0.0152),
    new THREE.Vector2(R0 + 0.0078, -0.0152),
    new THREE.Vector2(R0 + 0.0092, -0.0128),
    new THREE.Vector2(R0 + 0.0092, -0.0085),
    new THREE.Vector2(R0 + 0.0062, -0.0082),
    new THREE.Vector2(R0 + 0.0062, 0.0072),
    new THREE.Vector2(R0 + 0.0094, 0.0075),
    new THREE.Vector2(R0 + 0.0094, 0.0122),
    new THREE.Vector2(R0 + 0.0052, 0.0142),
    new THREE.Vector2(R0 - 0.0012, 0.0142),
    new THREE.Vector2(R0 - 0.0012, 0.0122),
    new THREE.Vector2(0.000, 0.0122)
  ];
  const housing = new THREE.Mesh(new THREE.LatheGeometry(caseProf, 64), antiqueBrass);
  housing.rotation.x = Math.PI / 2;
  g.add(housing);

  // Warm burl-walnut side-inlay band recessed between the front & rear brass flanges
  const walnutBand = new THREE.Mesh(
    new THREE.CylinderGeometry(R0 + 0.0086, R0 + 0.0086, 0.0150, 56, 1, true),
    walnutMat
  );
  walnutBand.rotation.x = Math.PI / 2;
  walnutBand.position.z = -0.0005;
  g.add(walnutBand);

  // Polished champagne-brass stepped bezel + 4 micro slotted perimeter dial screws
  const bezelProf = [
    new THREE.Vector2(R0 - 0.0014, 0.0126),
    new THREE.Vector2(R0 + 0.0016, 0.0168),
    new THREE.Vector2(R0 + 0.0056, 0.0168),
    new THREE.Vector2(R0 + 0.0084, 0.0138),
    new THREE.Vector2(R0 + 0.0084, 0.0120),
    new THREE.Vector2(R0 - 0.0014, 0.0120)
  ];
  const bezel = new THREE.Mesh(new THREE.LatheGeometry(bezelProf, 64), champagneBrass);
  bezel.rotation.x = Math.PI / 2;
  g.add(bezel);

  const screwHeadGeo = new THREE.CylinderGeometry(0.0022, 0.0024, 0.0016, 14);
  const screwSlotGeo = new THREE.BoxGeometry(0.0034, 0.00055, 0.0008);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * 0.25 + i * Math.PI * 0.5;
    const sr = R0 + 0.0038;
    const sg = new THREE.Group();
    const sh = new THREE.Mesh(screwHeadGeo, antiqueBrass);
    sh.rotation.x = Math.PI / 2;
    const sl = new THREE.Mesh(screwSlotGeo, darkBronze);
    sl.position.z = 0.0007;
    sg.add(sh, sl);
    sg.position.set(Math.cos(a) * sr, Math.sin(a) * sr, 0.0166);
    sg.rotation.z = a * 0.6 + 0.35;
    g.add(sg);
  }

  // Knurled top finial crown + forged brass top swivel ring (`TOP_SEAT_Y = +0.1154`)
  const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0092, 0.0124, 0.009, 24), antiqueBrass);
  finialBase.position.y = R0 + 0.011;
  const finialKnurl = new THREE.Mesh(new THREE.CylinderGeometry(0.0108, 0.0108, 0.0068, 20), champagneBrass);
  finialKnurl.position.y = R0 + 0.0182;
  const finialNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0062, 0.0095, 16), antiqueBrass);
  finialNeck.position.y = R0 + 0.0255;
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.0026, 12, 28), champagneBrass);
  topRing.position.y = 0.1055;
  g.add(finialBase, finialKnurl, finialNeck, topRing);

  // Stepped bottom brass guide bushing collar
  const botCollar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0116, 0.0096, 0.0085, 24), antiqueBrass);
  botCollar1.position.y = -(R0 + 0.0105);
  const botCollar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0082, 0.0074, 0.0065, 20), champagneBrass);
  botCollar2.position.y = -(R0 + 0.0172);
  g.add(botCollar1, botCollar2);

  // High-res 768×768 ivory-enamel guilloché dial face
  const S = 768;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.generateMipmaps = false;
  tx.minFilter = THREE.LinearFilter;
  tx.magFilter = THREE.LinearFilter;
  tx.userData = { shared: true };
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(R0 - 0.0006, 64),
    new THREE.MeshBasicMaterial({ map: tx, toneMapped: false })
  );
  face.position.z = 0.0128;
  g.add(face);

  // Domed clearcoat sapphire crystal glass
  const domeR = R0 * 2.75;
  const domeTheta = Math.asin((R0 - 0.0008) / domeR);
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(domeR, 48, 16, 0, Math.PI * 2, 0, domeTheta),
    new THREE.MeshPhysicalMaterial({
      color: 0xf6fbff,
      transparent: true,
      opacity: 0.11,
      metalness: 0.0,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.35,
      depthWrite: false
    })
  );
  glass.rotation.x = Math.PI / 2;
  glass.position.z = 0.0186 - domeR * Math.cos(domeTheta);
  g.add(glass);

  // Sculpted blued-steel Breguet pointer needle + crescent brass counterweight + ruby jewel center cap
  const needle = new THREE.Group();
  {
    const moonY = R0 * 0.54, moonOuter = 0.0056, moonInner = 0.0033, tipY = R0 * 0.875;
    // Lower tapered shaft from center collet up to Breguet moon ring
    const shaftShape = new THREE.Shape();
    shaftShape.moveTo(-0.0023, -0.006);
    shaftShape.lineTo(0.0023, -0.006);
    shaftShape.lineTo(0.00145, moonY - moonOuter + 0.0006);
    shaftShape.lineTo(-0.00145, moonY - moonOuter + 0.0006);
    shaftShape.closePath();
    // Upper lance tip from Breguet moon ring to railway track
    const lanceShape = new THREE.Shape();
    lanceShape.moveTo(-0.00135, moonY + moonOuter - 0.0006);
    lanceShape.lineTo(0.00135, moonY + moonOuter - 0.0006);
    lanceShape.lineTo(0.00032, tipY - 0.004);
    lanceShape.lineTo(0.0, tipY);
    lanceShape.lineTo(-0.00032, tipY - 0.004);
    lanceShape.closePath();
    // Open Breguet ring
    const ringShape = new THREE.Shape();
    ringShape.absarc(0, moonY, moonOuter, 0, Math.PI * 2, false);
    const holePath = new THREE.Path();
    holePath.absarc(0, moonY, moonInner, 0, Math.PI * 2, true);
    ringShape.holes.push(holePath);

    const extOpts = { depth: 0.0011, bevelEnabled: true, bevelThickness: 0.00025, bevelSize: 0.0002, bevelSegments: 2 };
    const nShaft = new THREE.Mesh(new THREE.ExtrudeGeometry(shaftShape, extOpts), bluedSteel);
    const nLance = new THREE.Mesh(new THREE.ExtrudeGeometry(lanceShape, extOpts), bluedSteel);
    const nMoon = new THREE.Mesh(new THREE.ExtrudeGeometry(ringShape, extOpts), bluedSteel);
    needle.add(nShaft, nLance, nMoon);

    // Balanced champagne-brass tail stem & crescent counterweight
    const tailStem = new THREE.Mesh(new THREE.BoxGeometry(0.0024, 0.0155, 0.0012), champagneBrass);
    tailStem.position.set(0, -0.0125, 0.0005);
    const crescent = new THREE.Mesh(
      new THREE.TorusGeometry(0.0056, 0.00155, 8, 22, Math.PI * 1.28),
      champagneBrass
    );
    crescent.position.set(0, -0.0225, 0.0005);
    crescent.rotation.z = Math.PI * 0.86;
    needle.add(tailStem, crescent);
  }
  needle.position.z = 0.0138;
  g.add(needle);

  // Center horological collet + synthetic pigeon-blood ruby cap
  const hubCollet = new THREE.Mesh(new THREE.CylinderGeometry(0.0060, 0.0068, 0.0026, 24), champagneBrass);
  hubCollet.rotation.x = Math.PI / 2;
  hubCollet.position.z = 0.0152;
  const hubRuby = new THREE.Mesh(new THREE.SphereGeometry(0.0029, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), rubyJewel);
  hubRuby.rotation.x = Math.PI / 2;
  hubRuby.position.z = 0.0162;
  g.add(hubCollet, hubRuby);

  // Moving graduated brass draw-bar (`plungerGroup`) + swivel collar + forged 316 stainless S-hook
  const plungerGroup = new THREE.Group();
  const drawBar = new THREE.Mesh(new THREE.BoxGeometry(0.0098, 0.058, 0.0062), drawBarMat);
  drawBar.position.y = -0.080;
  const barChamfer = new THREE.Mesh(new THREE.BoxGeometry(0.0110, 0.0038, 0.0072), antiqueBrass);
  barChamfer.position.y = -0.1082;
  const swivelCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0058, 0.0092, 20), champagneBrass);
  swivelCollar.position.y = -0.1128;
  // Forged stainless weigh-hook whose bottom load saddle sits dead-on the central plunger axis (0, -0.1370, 0)
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0000, -0.1150, 0),
    new THREE.Vector3(-0.0055, -0.1218, 0),
    new THREE.Vector3(-0.0132, -0.1298, 0),
    new THREE.Vector3(0.0000, -0.1370, 0),
    new THREE.Vector3(0.0136, -0.1302, 0),
    new THREE.Vector3(0.0156, -0.1180, 0)
  ]);
  const hookMesh = new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 32, 0.0030, 12, false), forgedSteel);
  const hookBall = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 14, 10), champagneBrass);
  hookBall.position.set(0.0156, -0.1175, 0);
  plungerGroup.add(drawBar, barChamfer, swivelCollar, hookMesh, hookBall);
  g.add(plungerGroup);

  const hoistGroup = buildOverheadHoist(antiqueBrass, champagneBrass);

  g.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false;
      o.castShadow = false;
      o.userData = o.userData || {};
      o.userData.noAO = true;
    }
  });

  const A0 = Math.PI * 0.75, SPAN = Math.PI * 1.5;          // 270° chronograph sweep, zero at lower left
  const bgCache = new Map();
  function makeBg(dialCap) {
    const bg = document.createElement('canvas'); bg.width = bg.height = S;
    const bgCtx = bg.getContext('2d');
    const cx = S / 2, cy = S / 2;
    bgCtx.clearRect(0, 0, S, S);

    // Warm ivory-enamel dial base + subtle bezel shadow rim
    const grd = bgCtx.createRadialGradient(cx, cy - 84, 48, cx, cy, S / 2);
    grd.addColorStop(0.0, '#fdfaf1');
    grd.addColorStop(0.72, '#f3ead6');
    grd.addColorStop(0.93, '#e4d6b8');
    grd.addColorStop(1.0, '#cbb994');
    bgCtx.fillStyle = grd;
    bgCtx.beginPath(); bgCtx.arc(cx, cy, S / 2, 0, Math.PI * 2); bgCtx.fill();

    // Engine-turned guilloché rosette rings in the central medallion
    bgCtx.save();
    bgCtx.strokeStyle = 'rgba(168, 145, 102, 0.22)';
    bgCtx.lineWidth = 1.1;
    for (let r = 34; r <= 198; r += 9) {
      bgCtx.beginPath(); bgCtx.arc(cx, cy, r, 0, Math.PI * 2); bgCtx.stroke();
    }
    bgCtx.strokeStyle = 'rgba(145, 116, 66, 0.48)';
    bgCtx.lineWidth = 2.0;
    bgCtx.beginPath(); bgCtx.arc(cx, cy, 204, 0, Math.PI * 2); bgCtx.stroke();
    bgCtx.restore();

    // Crisp outer railway minute/gram track
    const rOuter = S / 2 - 26;
    const rInner = rOuter - 15;
    bgCtx.strokeStyle = '#26231c';
    bgCtx.lineWidth = 2.6;
    bgCtx.beginPath(); bgCtx.arc(cx, cy, rOuter, A0, A0 + SPAN); bgCtx.stroke();
    bgCtx.lineWidth = 1.8;
    bgCtx.beginPath(); bgCtx.arc(cx, cy, rInner, A0, A0 + SPAN); bgCtx.stroke();

    if (dialCap) {
      const majorCount = dialCap <= 2 ? 10 : 5;
      const subPerMajor = 5;
      const totalSteps = majorCount * subPerMajor;
      bgCtx.fillStyle = '#1d1b16';
      bgCtx.textAlign = 'center';
      bgCtx.textBaseline = 'middle';

      // Alternating railway cells along the outer track
      for (let s = 0; s < totalSteps; s++) {
        if (s % 2 === 1) continue;
        const a1 = A0 + (s / totalSteps) * SPAN;
        const a2 = A0 + ((s + 1) / totalSteps) * SPAN;
        bgCtx.strokeStyle = 'rgba(42, 37, 28, 0.16)';
        bgCtx.lineWidth = rOuter - rInner - 3;
        bgCtx.beginPath(); bgCtx.arc(cx, cy, (rOuter + rInner) * 0.5, a1, a2); bgCtx.stroke();
      }

      for (let s = 0; s <= totalSteps; s++) {
        const a = A0 + (s / totalSteps) * SPAN;
        const isMajor = s % subPerMajor === 0;
        const r1 = isMajor ? rInner - 28 : rInner - 10;
        bgCtx.strokeStyle = isMajor ? '#1b1914' : '#3d382e';
        bgCtx.lineWidth = isMajor ? 5.2 : 2.0;
        bgCtx.beginPath();
        bgCtx.moveTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
        bgCtx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        bgCtx.stroke();

        if (isMajor) {
          const v = (s / totalSteps) * dialCap;
          const label = dialCap === 1 && v > 0 && v < 1
            ? v.toFixed(1)
            : String(Math.round(v * 100) / 100);
          const fontPx = dialCap >= 100 ? 35 : dialCap <= 2 ? 34 : 38;
          bgCtx.font = `600 ${fontPx}px "Georgia", "Times New Roman", "Inter", serif`;
          const rt = rInner - 62;
          bgCtx.fillText(label, cx + Math.cos(a) * rt, cy + Math.sin(a) * rt);
        }
      }
    }

    // Delicate horological crest & `OPUS CHRONO · 精密弹簧衡` typography
    bgCtx.fillStyle = '#8b261d';
    bgCtx.font = '700 26px "Georgia", "Times New Roman", serif';
    bgCtx.textAlign = 'center';
    bgCtx.fillText('OPUS  CHRONO', cx, cy - 122);
    bgCtx.fillStyle = '#4a4133';
    bgCtx.font = '600 24px "Noto Serif SC", "Songti SC", "STSong", serif';
    bgCtx.fillText('精密弹簧衡', cx, cy - 86);
    bgCtx.strokeStyle = 'rgba(139, 38, 29, 0.45)';
    bgCtx.lineWidth = 1.5;
    bgCtx.beginPath(); bgCtx.moveTo(cx - 72, cy - 105); bgCtx.lineTo(cx + 72, cy - 105); bgCtx.stroke();

    // Recessed chamfered warm-brass sub-plaque window for mechanical/digital readout
    const pw = 248, ph = 86, px = cx - pw / 2, py = cy + 104, pr = 12;
    const plaqueGrad = bgCtx.createLinearGradient(px, py, px, py + ph);
    plaqueGrad.addColorStop(0, '#9c7838');
    plaqueGrad.addColorStop(0.5, '#dfbe76');
    plaqueGrad.addColorStop(1, '#8c6a2e');
    bgCtx.fillStyle = plaqueGrad;
    bgCtx.beginPath();
    bgCtx.roundRect(px - 6, py - 6, pw + 12, ph + 12, pr + 4);
    bgCtx.fill();

    const wellGrad = bgCtx.createLinearGradient(px, py, px, py + ph);
    wellGrad.addColorStop(0, '#e5dac2');
    wellGrad.addColorStop(0.18, '#f8f2e4');
    wellGrad.addColorStop(1, '#ece2cc');
    bgCtx.fillStyle = wellGrad;
    bgCtx.beginPath();
    bgCtx.roundRect(px, py, pw, ph, pr);
    bgCtx.fill();
    bgCtx.strokeStyle = 'rgba(48, 36, 18, 0.55)';
    bgCtx.lineWidth = 2.2;
    bgCtx.stroke();

    // 4 micro brass corner rivets on the sub-plaque
    for (const [rx, ry] of [[px + 10, py + 10], [px + pw - 10, py + 10], [px + 10, py + ph - 10], [px + pw - 10, py + ph - 10]]) {
      bgCtx.fillStyle = '#7a5c28';
      bgCtx.beginPath(); bgCtx.arc(rx, ry, 2.8, 0, Math.PI * 2); bgCtx.fill();
    }

    bgCtx.fillStyle = '#5a4f3e';
    bgCtx.font = '700 22px "Georgia", "Inter", serif';
    bgCtx.fillText('KG  ·  CAPACITY ' + (dialCap || 1) + ' KG', cx, cy + 216);
    return bg;
  }
  bgCache.set(1, makeBg(1));

  let cap = 1, drawn = '', lastPaintAt = -1, springExtNow = 0;
  function getBg(dialCap) {
    let b = bgCache.get(dialCap);
    if (!b) { b = makeBg(dialCap); bgCache.set(dialCap, b); }
    return b;
  }
  function paint(text, force = false) {
    const key = cap + '|' + text;
    if (key === drawn) return;
    const now = performance.now();
    if (!force && lastPaintAt > 0 && now - lastPaintAt < 75) return;
    lastPaintAt = now;
    drawn = key;
    const cx = S / 2, cy = S / 2;
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(getBg(cap || 1), 0, 0);
    ctx.fillStyle = '#1b1914';
    ctx.font = '700 60px "Inter", "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 148);
    tx.needsUpdate = true;
  }

  const scale = {
    group: g,
    hoistGroup,
    plungerGroup,
    topSeatLocal: new THREE.Vector3(0, TOP_SEAT_Y, 0),
    hookSaddleLocal: new THREE.Vector3(0, SADDLE_CONTACT_Y, 0),
    hookTip: new THREE.Vector3(0, SADDLE_CONTACT_Y, 0),
    get cap() { return cap; },
    get springExt() { return springExtNow; },
    setCapacity(kg) {
      cap = DIAL_CAPS.find((d) => d >= kg * 1.15) || DIAL_CAPS[DIAL_CAPS.length - 1];
      drawn = '';
      lastPaintAt = -1;
    },
    setKg(kg) {
      needle.rotation.z = -(A0 + Math.min(1.02, Math.max(0, kg / (cap || 1))) * SPAN) - Math.PI / 2;
    },
    setSpringExt(extM) {
      springExtNow = clamp(extM || 0, 0, 0.034);
      plungerGroup.position.y = -springExtNow;
      scale.hookTip.y = SADDLE_CONTACT_Y - springExtNow;
    },
    getTopSeatWorld(out = new THREE.Vector3()) {
      return g.localToWorld(out.set(0, TOP_SEAT_Y, 0));
    },
    getHookSaddleWorld(out = new THREE.Vector3()) {
      return plungerGroup.localToWorld(out.set(0, SADDLE_CONTACT_Y, 0));
    },
    show(text, force = false) { paint(text, force); }
  };
  scale.setCapacity(1); scale.setKg(0); scale.setSpringExt(0); scale.show('0.00', true);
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
  scene.add(scale.group, scale.hoistGroup);

  /* CNC Titanium / Walnut Boga-Style Lip-Grip (`grip`):
     Origin (0, 0, 0) is the exact inner top bearing crown of the stainless/titanium top swivel
     bail ring (resting with 0.0 mm contact inside the scale hook's bottom saddle), extending
     downward to the closed stainless pincer jaw tip at `(0, -L_GRIP, 0)` around the fish's lower lip! */
  const L_GRIP = 0.192;
  const L_HOIST = 0.52;
  const grip = (() => {
    const g = new THREE.Group();
    const tiBright = new THREE.MeshStandardMaterial({ color: 0xe2e8ee, metalness: 0.98, roughness: 0.13 });
    const tiSatin = new THREE.MeshStandardMaterial({ color: 0x7c8794, metalness: 0.90, roughness: 0.21 });
    const tiGunmetal = new THREE.MeshStandardMaterial({ color: 0x454e59, metalness: 0.88, roughness: 0.23 });
    const brassTrim = new THREE.MeshStandardMaterial({ color: 0xe2c278, metalness: 0.96, roughness: 0.15 });
    const gripWalnut = new THREE.MeshStandardMaterial({ map: makeWalnutTex(), roughness: 0.28, metalness: 0.06 });

    // Free-swiveling compact CNC titanium bail ring + clevis boss: inner top wire surface rests at (0, 0, 0)
    // with a snug 4.4 mm opening around the 6.0 mm forged stainless S-hook (zero hollow air gap!)
    const bailSwivel = new THREE.Group();
    const bailMajor = 0.0074, bailWire = 0.0030;
    const bailRing = new THREE.Mesh(new THREE.TorusGeometry(bailMajor, bailWire, 14, 28), tiBright);
    bailRing.position.y = -(bailMajor - bailWire); // inner top bearing surface at y = 0.0000!
    const bailStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0056, 0.0074, 0.009, 18), brassTrim);
    bailStem.position.y = -(bailMajor * 2 - bailWire) + 0.001;
    bailSwivel.add(bailRing, bailStem);
    g.add(bailSwivel);

    // Chamfered anodized titanium 360° swivel head & champagne-brass collar meeting the bail snugly
    const headCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0076, 0.0104, 0.020, 22), tiSatin);
    headCap.position.y = -0.021;
    const swivelSeam = new THREE.Mesh(new THREE.CylinderGeometry(0.0108, 0.0108, 0.0040, 22), brassTrim);
    swivelSeam.position.y = -0.0325;
    g.add(headCap, swivelSeam);

    // Ergonomic lathe-turned honey-walnut & satin-titanium grip barrel (zero stacked torus donuts!)
    const sleeveProf = [
      new THREE.Vector2(0.0092, -0.115),
      new THREE.Vector2(0.0116, -0.106),
      new THREE.Vector2(0.0134, -0.082),
      new THREE.Vector2(0.0138, -0.064),
      new THREE.Vector2(0.0120, -0.043),
      new THREE.Vector2(0.0100, -0.034)
    ];
    const walnutSleeve = new THREE.Mesh(new THREE.LatheGeometry(sleeveProf, 32), gripWalnut);
    const evaCollarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.0108, 0.0118, 0.0085, 24), tiGunmetal);
    evaCollarTop.position.y = -0.0385;
    const midBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0140, 0.0140, 0.0032, 26), brassTrim);
    midBand.position.y = -0.075;
    const evaCollarBot = new THREE.Mesh(new THREE.CylinderGeometry(0.0114, 0.0098, 0.0095, 24), tiGunmetal);
    evaCollarBot.position.y = -0.112;
    const trimBot = new THREE.Mesh(new THREE.CylinderGeometry(0.0102, 0.0090, 0.0034, 22), brassTrim);
    trimBot.position.y = -0.118;
    g.add(walnutSleeve, evaCollarTop, midBand, evaCollarBot, trimBot);

    // Dual-finger CNC titanium trigger collar with sculpted curved finger wings
    const trigBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0090, 0.0084, 0.017, 20), tiSatin);
    trigBarrel.position.y = -0.1275;
    g.add(trigBarrel);
    for (const sd of [-1, 1]) {
      const wingCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.122, sd * 0.0074),
        new THREE.Vector3(0, -0.125, sd * 0.0168),
        new THREE.Vector3(0, -0.132, sd * 0.0202),
        new THREE.Vector3(0, -0.1365, sd * 0.0156)
      ]);
      const wing = new THREE.Mesh(new THREE.TubeGeometry(wingCurve, 14, 0.0026, 8, false), tiGunmetal);
      const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 10, 8), brassTrim);
      tipCap.position.set(0, -0.1365, sd * 0.0156);
      g.add(wing, tipCap);
    }

    // Exposed brushed titanium inner actuator tube + CNC jaw yoke & brass pivot pins
    const actTube = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0054, 0.030, 18), tiBright);
    actTube.position.y = -0.147;
    const jawYoke = new THREE.Mesh(new THREE.BoxGeometry(0.0086, 0.015, 0.0138), tiSatin);
    jawYoke.position.y = -0.160;
    const pivotPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.0102, 12), brassTrim);
    pivotPin.rotation.z = Math.PI / 2;
    pivotPin.position.y = -0.161;
    g.add(actTube, jawYoke, pivotPin);

    // Sleek curved 316 stainless pincer jaws closing symmetrically at (0, -L_GRIP, 0) around fish lip
    for (const sd of [-1, 1]) {
      const jawCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.161, sd * 0.0046),
        new THREE.Vector3(0, -0.171, sd * 0.0106),
        new THREE.Vector3(0, -0.183, sd * 0.0082),
        new THREE.Vector3(0, -L_GRIP, sd * 0.0012)
      ]);
      const jaw = new THREE.Mesh(new THREE.TubeGeometry(jawCurve, 20, 0.0024, 10, false), tiBright);
      const lipBead = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 10, 8), tiBright);
      lipBead.position.set(0, -L_GRIP, sd * 0.0011);
      g.add(jaw, lipBead);
    }

    g.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
        o.castShadow = false;
        o.userData = o.userData || {};
        o.userData.noAO = true;
      }
    });
    g.userData.bailSwivel = bailSwivel;
    g.userData.topRingLocal = new THREE.Vector3(0, 0, 0);
    g.userData.jawTipLocal = new THREE.Vector3(0, -L_GRIP, 0);
    g.userData.getTopRingWorld = (out = new THREE.Vector3()) => g.localToWorld(out.set(0, 0, 0));
    g.userData.getJawTipWorld = (out = new THREE.Vector3()) => g.localToWorld(out.set(0, -L_GRIP, 0));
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
  const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _p3 = new THREE.Vector3(), _upOff = new THREE.Vector3();
  const _eul = new THREE.Euler(0, 0, 0, 'ZXY');
  const _qHoist = new THREE.Quaternion(), _qScale = new THREE.Quaternion(), _qGrip = new THREE.Quaternion();

  const R = {
    pass, scene, camera, active: false, t: 0, item: null, kind: null,
    swing: 0, swingV: 0, yaw: 0.0, yawV: 0, pitch: 0, pitchV: 0,
    hoverYaw: 0, hoverPitch: 0, zoom: 1, zoomTarget: 1, idleT: 0,
    baseDist: 1.6, baseCy: 0, baseShiftX: 0, baseShiftY: 0,
    prevNx: null, prevNy: null,
    size: 1, shownKg: 0, targetKg: 0, flopImpulse: 0, springExt: 0, scaleKg: 0, scaleKgV: 0, springDisp: 0, springV: 0, done: false, onReady: null,
    studioEnv, scale, grip, hoist: scale.hoistGroup
  };

  /* True Hierarchical Double-Pendulum + Hooke's-Law Kinematic Chain:
     Overhead Anchor `P0` -> Hoist Clevis `P1` (`0.0mm` on scale top ring) ->
     Scale + Sliding Brass Draw-Bar (`springExt`) -> Hook Saddle `P2` (`0.0mm` on lip-grip top ring) ->
     CNC Lip-Grip Jaw Tip `P3` (`0.0mm` on fish lower lip)! */
  function poseWeighChain({ anchorX = 0, anchorY = 0.96, swing = 0, showYaw = 0, showPitch = 0.06, springExt = 0, withGrip = true } = {}) {
    const pitchDelta = showPitch - 0.06;
    scale.hoistGroup.visible = true;
    scale.setSpringExt(springExt);
    R.springExt = scale.springExt;

    // 1. Primary overhead hoist pendulum (P0 -> P1)
    _p0.set(anchorX, anchorY, 0);
    _eul.set(pitchDelta * 0.16, showYaw * 0.12, swing * 0.26, 'ZXY');
    _qHoist.setFromEuler(_eul);
    _upOff.set(0, -L_HOIST, 0).applyQuaternion(_qHoist);
    _p1.copy(_p0).add(_upOff);
    scale.hoistGroup.position.copy(_p1);
    scale.hoistGroup.quaternion.copy(_qHoist);
    scale.hoistGroup.updateMatrixWorld(true);

    // 2. Vintage brass scale housing suspended at P1 (swings by theta_1 = swing * 0.42, pitch * 0.25)
    _eul.set(pitchDelta * 0.25, showYaw * 0.18, swing * 0.42, 'ZXY');
    _qScale.setFromEuler(_eul);
    scale.group.scale.setScalar(1);
    scale.group.quaternion.copy(_qScale);
    _upOff.copy(scale.topSeatLocal).applyQuaternion(_qScale);
    scale.group.position.copy(_p1).sub(_upOff);
    scale.group.updateMatrixWorld(true);

    // Exact world coordinate of the forged S-hook's bottom saddle
    scale.getHookSaddleWorld(_p2);

    // 3. Secondary pendulum at P2: CNC Lip-Grip + 360° swivel yaw + pitch
    if (withGrip) {
      grip.visible = true;
      _eul.set(showPitch, Math.PI / 2 + showYaw, swing, 'ZXY');
      _qGrip.setFromEuler(_eul);
      grip.position.copy(_p2);
      grip.quaternion.copy(_qGrip);
      // Free 360° swivel collar angles the sculpted titanium bail ring at ~42° so the open ring
      // visibly interlocks through the forged S-hook saddle from every camera view!
      if (grip.userData.bailSwivel) {
        grip.userData.bailSwivel.rotation.y = -(Math.PI / 2 + showYaw) + 0.74 + showYaw * 0.18;
      }
      grip.updateMatrixWorld(true);
      grip.userData.getJawTipWorld(_p3);
      return _p3;
    }
    grip.visible = false;
    return _p2;
  }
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
        const p3 = poseWeighChain({
          anchorX: x,
          anchorY: 0.96,
          swing,
          showYaw: yaw,
          showPitch: 0.10,
          springExt: 0.014,
          withGrip: true
        });
        item.holder.position.copy(p3);
        item.holder.quaternion.copy(_qGrip);
        item.holder.updateMatrixWorld(true);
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
    R.targetKg = c.weightKg; R.shownKg = 0; R.flopImpulse = 0; R.springExt = 0; R.scaleKg = 0; R.scaleKgV = 0; R.springDisp = 0; R.springV = 0;
    scale.setCapacity(c.kind === 'shiba' ? c.fakeKg || c.weightKg : c.weightKg); scale.setKg(0); scale.setSpringExt(0);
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
      const lift = dt * 2.5;
      if (R.item) R.item.holder.position.y += lift;
      scale.group.position.y += lift;
      scale.hoistGroup.position.y += lift;
      if (grip.visible) grip.position.y += lift;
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

    // hook point at the origin; scale & hoist hang physically from overhead
    const drop = 1 - Math.exp(-R.t * 5) * Math.cos(R.t * 9);
    const yIn = lerp(0.9, 0, clamp(drop, 0, 1.1));
    // pendulum swing
    R.swingV += (-12 * R.swing) * dt; R.swingV *= Math.exp(-dt * 0.9); R.swing += R.swingV * dt;

    const isDead = R.kind === 'dead';
    const flop = (it.fish && !isDead) ? Math.max(0, Math.sin(R.t * 1.7) - 0.75) * 4 : 0;
    if (flop > 0.3) {
      R.flopImpulse = Math.max(R.flopImpulse || 0, flop * (0.65 + 0.35 * Math.abs(Math.sin(R.t * 24))));
    } else {
      R.flopImpulse = damp(R.flopImpulse || 0, 0, 6.2, dt);
    }

    // Scale reading counts up, then the pointer and spring settle as a coupled damped oscillator
    // whose inertia grows with log-weight, so tuna land with a deep brass bounce and crucian barely flick it.
    const capKg = Math.max(0.5, scale.cap || 1);
    const loadLn = clamp(Math.log1p(Math.max(0.001, R.targetKg || 0)), 0.18, 4.82);
    const loadNorm = clamp(loadLn / 4.82, 0.04, 1.0);
    let dialKgTarget = 0;
    if (R.t > 0.6) {
      const prev = R.shownKg;
      R.shownKg = damp(R.shownKg, R.targetKg, 3.2, dt);
      if (Math.floor(prev * 20) !== Math.floor(R.shownKg * 20) && R.t < 2.4) sfx.tick();
      const shown = R.t > 2.3 ? R.targetKg : R.shownKg;
      const over = R.t < 2.3 ? Math.sin((R.t - 0.6) * 9) * Math.exp(-(R.t - 0.6) * 3) * 0.06 * R.targetKg : 0;
      const kickNeedle = (R.flopImpulse || 0) * 0.032 * (scale.cap || 1);
      dialKgTarget = Math.max(0, R.shownKg + over + kickNeedle);
      scale.show(formatWeightKg(shown).replace(/\s*kg$/i, ''), R.t > 2.3);
    } else {
      scale.show('- - -', true);
    }
    if (!R.done && R.t > 2.3) { R.done = true; sfx.chime(); if (R.onReady) R.onReady(); }

    const needleMass = 0.42 + loadNorm * 1.35;
    const needleK = lerp(52, 18, loadNorm);
    const needleC = 2 * Math.sqrt(needleMass * needleK) * lerp(0.74, 0.56, loadNorm);
    const needleAcc = (dialKgTarget - (R.scaleKg || 0)) * needleK - (R.scaleKgV || 0) * needleC;
    R.scaleKgV = clamp((R.scaleKgV || 0) + (needleAcc * dt) / needleMass, -capKg * 6, capKg * 6);
    R.scaleKg = clamp((R.scaleKg || 0) + R.scaleKgV * dt, 0, capKg * 1.04 + 0.4);
    scale.setKg(R.scaleKg || 0);

    const dropGate = revSmooth01(0.02, 0.22, R.t);
    const springTarget = clamp((0.18 + loadNorm * 0.82) * 0.026 * dropGate + (R.flopImpulse || 0) * 0.008, 0, 0.034);
    const springMass = 0.36 + loadNorm * 0.92;
    const springK = lerp(88, 34, loadNorm);
    const springC = 2 * Math.sqrt(springMass * springK) * lerp(0.38, 0.26, loadNorm);
    const springAcc = (springTarget - (R.springDisp || 0)) * springK - (R.springV || 0) * springC + (R.scaleKgV || 0) * 0.0016;
    R.springV = clamp((R.springV || 0) + (springAcc * dt) / springMass, -0.5, 0.5);
    R.springDisp = clamp((R.springDisp || 0) + R.springV * dt, 0, 0.034);
    const springExt = R.springDisp || 0;

    let sagNow = 0;
    if (it.fish) {
      const k = R.size;
      const anchorY = 0.96 + yIn * (0.3 + k);
      const jawTipWorld = poseWeighChain({
        anchorX: 0,
        anchorY,
        swing: R.swing,
        showYaw,
        showPitch,
        springExt,
        withGrip: true
      });
      it.holder.scale.setScalar(k);
      it.holder.position.copy(jawTipWorld);
      it.holder.quaternion.copy(_qGrip);
      it.holder.updateMatrixWorld(true);

      if (flop > 0.3 && Math.random() < dt * 4) {
        R.swingV += rand(-0.8, 0.8);
        spawnDropXYZ(jawTipWorld.x, jawTipWorld.y - k * 0.58, jawTipWorld.z, 7, 0.055 * k, 1, clamp(k * 0.020, 0.009, 0.016));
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
      scale.setSpringExt(0);
      it.holder.position.set(0, -0.15 + Math.max(0, yIn) * 0.6, 0);
      it.holder.rotation.set(R.pitch * 0.4, showYaw * 0.75, 0);
      it.shiba.animate(R.t);
      // a shake every few seconds sends water everywhere
      const sh = (R.t % 4) < 0.6 && R.t > 1.2;
      it.shiba.group.rotation.y = sh ? Math.sin(R.t * 40) * 0.25 : 0;
      if (sh && Math.random() < dt * 30) spawnDropXYZ(0, 0.3, 0, 3, 0.15, 1, 0.013);
      scale.group.position.set(0.45, 0.55, -0.2);
      scale.group.scale.setScalar(1.2);
      scale.group.rotation.set(0, 0, 0);
      scale.group.updateMatrixWorld(true);
      scale.getTopSeatWorld(_p1);
      scale.hoistGroup.visible = true;
      scale.hoistGroup.position.copy(_p1);
      scale.hoistGroup.rotation.set(0, 0, 0);
      scale.hoistGroup.updateMatrixWorld(true);
    } else {
      const hookWorld = poseWeighChain({
        anchorX: 0,
        anchorY: 0.74 + yIn,
        swing: R.swing,
        showYaw,
        showPitch: 0.06 + R.pitch * 0.6,
        springExt,
        withGrip: false
      });
      _eul.set(R.pitch * 0.6, showYaw, R.swing * 1.15, 'ZXY');
      it.holder.position.copy(hookWorld);
      it.holder.quaternion.setFromEuler(_eul);
      it.holder.updateMatrixWorld(true);
      if (R.t < 3.5 && Math.random() < dt * 12) spawnDropXYZ(hookWorld.x, hookWorld.y - 0.16, hookWorld.z, 1, 0.03, 0, 0.011);
    }

    applyCameraFraming(inp);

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
