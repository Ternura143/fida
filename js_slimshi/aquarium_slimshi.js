/* The home aquarium: a room with a lit tank where kept fish swim. Rendered instead of
   the swim while it is open; the swim keeps its state underneath. */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tex, pbr, clamp, damp, rand, seeded } from './core_slimshi.js';
import { buildFish } from './fish_slimshi.js';
import { buildShiba } from './critters_slimshi.js';
import { bladeClump, foliageMaterial, scatterInstances, rockGeometry, rockMaterial, SHARED } from './nature_slimshi.js';
import { SPECIES } from './content_slimshi.js';
import { woodMat } from './props_slimshi.js';

const TANK = { w: 2.4, h: 0.95, d: 0.9, y: 0.85 };
const MAX_SHOWN = 14;        // fish swimming in the tank at once; the list beside it shows them all
const V0 = new THREE.Vector3();
const LAP = 0.3;            // radians a second round the tank: a lap in about 20 s

export function createAquarium(engine) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1714);
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 60);
  const room = new THREE.Group();
  scene.add(room);

  // light: a window on the left, a warm lamp on the right, and the tank's own light
  const sun = new THREE.DirectionalLight(0xffe6c8, 2.2);
  sun.position.set(-4, 4, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -2, near: 0.5, far: 14 });
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xcfd8e0, 0x3a2e24, 0.55));
  const tankLight = new THREE.RectAreaLight ? new THREE.PointLight(0xbfe8ff, 6, 4, 1.5) : null;
  tankLight.position.set(0, TANK.y + TANK.h + 0.15, 0);
  scene.add(tankLight);
  const lamp = new THREE.PointLight(0xffb070, 5, 6, 1.6);
  lamp.position.set(2.4, 1.9, 1.2);
  scene.add(lamp);

  // floor, walls, a window
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), woodMat(1.4, 0xc8b090));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  room.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd8d0c2, roughness: 0.95, map: tex('concrete_albedo_slimshi.jpg', { repeat: 2 }) });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(12, 4), wallMat); back.position.set(0, 2, -1.6); back.receiveShadow = true; room.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), wallMat); left.position.set(-4.5, 2, 2); left.rotation.y = Math.PI / 2; room.add(left);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.1, 1.9) }));
  win.position.set(-4.48, 2.0, 0.8); win.rotation.y = Math.PI / 2; room.add(win);
  // a framed print of the reservoir on the back wall
  const frame = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.75, 0.04, 2, 0.01), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.6 }));
  frame.position.set(1.9, 2.35, -1.57); room.add(frame);

  // stand and tank
  const stand = new THREE.Mesh(new RoundedBoxGeometry(TANK.w + 0.1, TANK.y - 0.02, TANK.d + 0.1, 3, 0.02), woodMat(0.6, 0x5a3e28));
  stand.position.y = (TANK.y - 0.02) / 2; stand.castShadow = stand.receiveShadow = true;
  room.add(stand);
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xeaf6f4, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.12, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
  const panes = new THREE.Group();
  const pane = (w, h, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat); m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 10; panes.add(m); };
  const cy = TANK.y + TANK.h / 2;
  pane(TANK.w, TANK.h, 0, cy, TANK.d / 2); pane(TANK.w, TANK.h, 0, cy, -TANK.d / 2);
  pane(TANK.d, TANK.h, -TANK.w / 2, cy, 0, Math.PI / 2); pane(TANK.d, TANK.h, TANK.w / 2, cy, 0, Math.PI / 2);
  room.add(panes);
  const trim = new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.4, metalness: 0.3 });
  for (const y of [TANK.y, TANK.y + TANK.h]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(TANK.w + 0.03, 0.03, TANK.d + 0.03), trim);
    t.position.y = y; room.add(t);
  }
  // the water volume: tints what is behind it, brighter at the top
  const water = new THREE.Mesh(new THREE.BoxGeometry(TANK.w - 0.01, TANK.h - 0.08, TANK.d - 0.01),
    new THREE.MeshPhysicalMaterial({ color: 0x7ac8c0, roughness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.BackSide }));
  water.position.y = TANK.y + (TANK.h - 0.08) / 2;
  water.renderOrder = 9;
  room.add(water);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(TANK.w - 0.01, TANK.d - 0.01, 30, 12),
    new THREE.MeshPhysicalMaterial({ color: 0xbfe8e4, roughness: 0.05, transparent: true, opacity: 0.35, normalMap: tex('water_normal_slimshi.jpg', { srgb: false }), side: THREE.DoubleSide, depthWrite: false }));
  surface.rotation.x = -Math.PI / 2; surface.position.y = TANK.y + TANK.h - 0.08;
  room.add(surface);
  // sand with moving caustics
  const sandMat = new THREE.MeshStandardMaterial({ map: tex('sand_albedo_slimshi.jpg', { repeat: 0.5 }), roughness: 1 });
  sandMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uCaustic = SHARED.uCaustic;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime; uniform sampler2D uCaustic;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float c1 = texture2D(uCaustic, vWp.xz * 1.3 + vec2(uTime * 0.04, uTime * 0.03)).r;
        float c2 = texture2D(uCaustic, vWp.xz * 1.1 - vec2(uTime * 0.03, -uTime * 0.02)).r;
        diffuseColor.rgb += vec3(0.6, 0.85, 0.85) * smoothstep(0.1, 0.9, min(c1, c2)) * 0.35;`);
  };
  const sandGeo = new THREE.PlaneGeometry(TANK.w - 0.02, TANK.d - 0.02, 40, 16);
  const sp = sandGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.sin(sp.getX(i) * 3) * 0.02 + (sp.getY(i) + TANK.d / 2) * 0.12);
  sandGeo.computeVertexNormals();
  const sand = new THREE.Mesh(sandGeo, sandMat);
  sand.rotation.x = -Math.PI / 2; sand.position.y = TANK.y + 0.04; sand.receiveShadow = true;
  room.add(sand);
  const rm = rockMaterial(0xa8a49a);
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(rockGeometry(80 + i, 2), rm);
    r.scale.setScalar(0.06 + Math.random() * 0.08);      // low stones, so the lowest fish passes over them
    r.position.set(rand(-1, 1), TANK.y + 0.07, rand(-0.35, 0.05));
    r.castShadow = true;
    room.add(r);
  }
  const plantMat = foliageMaterial(null, { sway: 0.35, translucency: 0.5, vertexColors: true, roughness: 0.5 });
  const plant = bladeClump({ seed: 9, blades: 18, radius: 0.08, hMin: 0.25, hMax: 0.6, wBase: 0.012, lean: 0.3, segs: 6, green: [0.18, 0.42, 0.2], tip: [0.42, 0.66, 0.3], dryShare: 0 });
  room.add(scatterInstances(plant, plantMat.mat, plantMat.depth, [
    { x: -1.0, y: TANK.y + 0.05, z: -0.3, s: 1.2 }, { x: -0.8, y: TANK.y + 0.05, z: -0.25, s: 0.9 }, { x: 0.9, y: TANK.y + 0.05, z: -0.32, s: 1.3 },
    { x: 1.05, y: TANK.y + 0.05, z: -0.15, s: 0.8 }, { x: 0.2, y: TANK.y + 0.05, z: -0.35, s: 0.7 }
  ]));
  // bubbler
  const BN = 60;
  const bpos = new Float32Array(BN * 3);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bpos, 3).setUsage(THREE.DynamicDrawUsage));
  const bubbles = new THREE.Points(bg, new THREE.PointsMaterial({ color: 0xe8fbff, size: 0.012, transparent: true, opacity: 0.8, depthWrite: false }));
  bubbles.frustumCulled = false;
  room.add(bubbles);
  const B = Array.from({ length: BN }, () => ({ y: TANK.y + Math.random() * TANK.h, x: 1.0, z: -0.3, v: 0.2 + Math.random() * 0.2 }));

  // a brass plaque on the stand: whose tank this is (set when visiting someone)
  const plaqueC = document.createElement('canvas'); plaqueC.width = 512; plaqueC.height = 96;
  const plaqueT = new THREE.CanvasTexture(plaqueC); plaqueT.colorSpace = THREE.SRGBColorSpace; plaqueT.anisotropy = 4;
  const brass = new THREE.MeshStandardMaterial({ color: 0x8a6a34, roughness: 0.35, metalness: 0.9 });
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.115, 0.012), [
    brass, brass, brass, brass, new THREE.MeshStandardMaterial({ map: plaqueT, roughness: 0.32, metalness: 0.85 }), brass
  ]);
  plaque.position.set(0, TANK.y * 0.62, (TANK.d + 0.1) / 2 + 0.007);
  plaque.visible = false;
  room.add(plaque);

  /* A protected fish swims inside a faint glass shell: a fresnel rim, nearly clear face-on,
     so the fish stays readable and the shell reads as "kept safe" rather than as a bubble. */
  const shellMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide,
    uniforms: { uTime: SHARED.uTime, uCol: { value: new THREE.Color(0xffe2a0) } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); vP = position;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() { float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
        float band = 0.5 + 0.5 * sin(vP.y * 18.0 - uTime * 1.6);
        gl_FragColor = vec4(uCol, f * (0.32 + 0.12 * band)); }`
  });
  const shellGeo = new THREE.SphereGeometry(1, 32, 18);

  const aq = { scene, camera, active: false, fish: [], shiba: null, yaw: 0.12, pitch: 0.12, dist: 3.9, t: 0 };

  /* whose tank: a name on the plaque, or null for your own (no plaque) */
  aq.setOwner = (name) => {
    plaque.visible = !!name;
    if (!name) return;
    const g = plaqueC.getContext('2d');
    g.clearRect(0, 0, 512, 96);
    const gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, '#c9a45c'); gr.addColorStop(1, '#8c6a30');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 96);
    g.strokeStyle = 'rgba(60,40,10,.6)'; g.lineWidth = 4; g.strokeRect(8, 8, 496, 80);
    g.fillStyle = '#2a1c08'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 46;
    const text = String(name);
    do { g.font = `600 ${fs}px "Noto Serif SC", "Songti SC", serif`; fs -= 2; } while (g.measureText(text).width > 460 && fs > 18);
    g.fillText(text, 256, 50);
    plaqueT.needsUpdate = true;
  };

  aq.fill = (items) => {
    aq.fish.forEach((f) => { room.remove(f.model.group); if (f.shell) room.remove(f.shell); if (f.model.dispose) f.model.dispose(); });
    aq.fish = [];
    if (aq.shiba) { room.remove(aq.shiba.group); aq.shiba = null; }
    const nFish = Math.min(MAX_SHOWN, items.filter((c) => c.kind === 'fish' && SPECIES[c.id]).length);
    const crowd = nFish > 4 ? Math.sqrt(4 / nFish) : 1;
    for (const c of items) {
      if (c.kind === 'shiba') {
        if (!aq.shiba) { aq.shiba = buildShiba(); aq.shiba.group.position.set(1.85, 0, 0.9); aq.shiba.group.rotation.y = -0.6; aq.shiba.group.scale.setScalar(0.9); room.add(aq.shiba.group); }
        continue;
      }
      if (c.kind !== 'fish') continue;
      if (!SPECIES[c.id]) continue;
      if (aq.fish.length >= MAX_SHOWN) continue;
      const model = buildFish(SPECIES[c.id].look, { detail: 0.6 });
      // big fish are shown smaller so they fit the tank; small ones keep their size; a crowded
      // tank shows everyone a little smaller so there is room to pass
      const L = clamp(c.lengthCm / 100 * 1.6, 0.22, 0.6) * crowd;
      model.group.scale.setScalar(L);
      room.add(model.group);
      // the posed body, measured once at the origin: its length, width, height and middle
      model.group.position.set(0, 0, 0); model.group.rotation.set(0, 0, 0); model.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model.group);
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      let shell = null;
      if (c.guarded) {
        shell = new THREE.Mesh(shellGeo, shellMat);
        shell.scale.set(size.x * 0.62 + 0.02, size.y * 0.62 + 0.02, size.z * 0.6 + 0.02);
        shell.userData.mid = mid;
        shell.renderOrder = 11;
        room.add(shell);
      }
      // each fish gets its own depth band and lane, so two fish never swim through each other
      const k = aq.fish.length;
      aq.fish.push({ c, model, L, shell, size, mid, k, yb: 0, lane: 0, dy: 0, dz: 0,
        phase: Math.random() * 6, speed: 0.22 + Math.random() * 0.2, wob: Math.random() * 9, pos: new THREE.Vector3(), head: new THREE.Vector3(0, 0, 1) });
    }
    spread();
  };

  /* spread the fish over depth bands (and alternate front and back lanes) once the tank is filled */
  function spread() {
    const n = aq.fish.length;
    // evenly spaced round the lap at one shared pace, so two fish never meet in the same turn;
    // fish on opposite runs pass on opposite sides of the tank, and in their own depth bands
    const base = Math.random() * 6.28;
    aq.fish.forEach((f, i) => {
      f.yb = n > 1 ? ((i * 3) % n) / (n - 1) : 0.5;
      f.lane = (i % 2 ? 0.03 : -0.03);
      f.phase = base + (i / Math.max(1, n)) * Math.PI * 2;
    });
  }

  /* closest points of two segments (the fish bodies as capsules) */
  const C1 = new THREE.Vector3(), C2 = new THREE.Vector3(), D1 = new THREE.Vector3(), D2 = new THREE.Vector3(), R0 = new THREE.Vector3();
  function closest(p1, q1, p2, q2) {
    D1.subVectors(q1, p1); D2.subVectors(q2, p2); R0.subVectors(p1, p2);
    const a = D1.dot(D1), e = D2.dot(D2), f = D2.dot(R0);
    let s1 = 0, t = 0;
    const c = D1.dot(R0), b = D1.dot(D2), den = a * e - b * b;
    s1 = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0;
    t = (b * s1 + f) / e;
    if (t < 0) { t = 0; s1 = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s1 = clamp((b - c) / a, 0, 1); }
    C1.copy(p1).addScaledVector(D1, s1); C2.copy(p2).addScaledVector(D2, t);
    return C1.distanceTo(C2);
  }
  const A1 = new THREE.Vector3(), A2 = new THREE.Vector3(), B1 = new THREE.Vector3(), B2 = new THREE.Vector3(), PUSH = new THREE.Vector3();
  // the water a fish may use: above the stones, below the surface, inside the glass
  const Y_LO = TANK.y + 0.22, Y_HI = TANK.y + TANK.h - 0.1, X_IN = TANK.w / 2 - 0.03, Z_IN = TANK.d / 2 - 0.03;

  aq.update = (dt, inp) => {
    aq.t += dt;
    if (inp) {
      if (inp.down) { aq.yaw = clamp(aq.yaw - inp.dx * 0.004, -0.9, 0.9); aq.pitch = clamp(aq.pitch + inp.dy * 0.003, -0.15, 0.5); }
      aq.dist = clamp(aq.dist + inp.wheel * 0.2, 2.2, 5);
    }
    // the list sits on the right, so the tank sits left of centre; on a tall screen the list
    // is a sheet along the bottom, so the tank sits above centre and the camera backs off to fit it
    const tall = engine.height > engine.width * 1.05;
    const vis = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));          // view height per metre away
    // tall: far enough back that the whole tank width fits, aimed low so the tank's top sits near
    // the top edge and the tank stays above the sheet (which may cover up to 56 % of the height)
    const dist = tall ? Math.max(aq.dist, (TANK.w + 0.3) / (vis * engine.width / engine.height)) : aq.dist;
    const tgt = tall ? new THREE.Vector3(0, TANK.y + TANK.h + 0.05 - 0.4 * vis * dist, 0) : new THREE.Vector3(0.75, TANK.y + TANK.h * 0.42, 0);
    camera.position.set(tgt.x + Math.sin(aq.yaw) * dist, tgt.y + Math.sin(aq.pitch) * dist, Math.cos(aq.yaw) * dist);
    camera.lookAt(tgt);
    camera.aspect = engine.width / engine.height;
    camera.updateProjectionMatrix();
    // each fish laps the tank on a long flat oval: straight runs along the glass, a tight turn at
    // each end (the turn sweeps the nose across the tank's depth, as a real fish has to)
    for (const f of aq.fish) {
      // the same pace for all, with a slow breathing of speed that averages out
      f.phase += dt * LAP * (1 + 0.08 * Math.sin(aq.t * 0.31 + f.wob));
      const half = f.size.z / 2, r = Math.max(f.size.x, f.size.y) / 2;
      const ax = X_IN - half * 0.35 - r, az = Math.max(0.02, Z_IN - half - 0.02);
      const th = f.phase;
      const ybase = Y_LO + r + f.yb * (Y_HI - Y_LO - 2 * r);
      f.pos.set(Math.cos(th) * ax, ybase + Math.sin(f.phase * 1.3 + f.wob) * 0.03 + f.dy, f.lane + Math.sin(th) * az * 0.9 + f.dz);
      f.head.set(-Math.sin(th) * ax, 0, Math.cos(th) * az * 0.9).normalize();
    }
    // fish steer round each other: bodies as capsules, pushed apart mostly up and down; the
    // glass, the stones and the surface are applied inside every pass so a push never ends in them
    const keepIn = (f) => {
      const half = f.size.z / 2, r = Math.max(f.size.x, f.size.y) / 2;
      const ex = Math.abs(f.head.x) * half + r, ez = Math.abs(f.head.z) * half + r;
      f.pos.x = clamp(f.pos.x, -X_IN + ex, X_IN - ex);
      f.pos.z = clamp(f.pos.z, -Z_IN + ez, Z_IN - ez);
      f.pos.y = clamp(f.pos.y, Y_LO + f.size.y / 2, Y_HI - f.size.y / 2);
    };
    aq.fish.forEach(keepIn);
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 0; i < aq.fish.length; i++) {
        const a = aq.fish[i];
        A1.copy(a.pos).addScaledVector(a.head, a.size.z * 0.45); A2.copy(a.pos).addScaledVector(a.head, -a.size.z * 0.45);
        for (let j = i + 1; j < aq.fish.length; j++) {
          const b = aq.fish[j];
          B1.copy(b.pos).addScaledVector(b.head, b.size.z * 0.45); B2.copy(b.pos).addScaledVector(b.head, -b.size.z * 0.45);
          const need = Math.max(a.size.x, a.size.y) / 2 + Math.max(b.size.x, b.size.y) / 2 + 0.015;
          const d = closest(A1, A2, B1, B2);
          if (d >= need) continue;
          PUSH.subVectors(C1, C2); PUSH.x *= 0.5;            // a fish may also hang back a little
          if (PUSH.lengthSq() < 1e-8) PUSH.set(0, a.yb >= b.yb ? 1 : -1, 0);
          PUSH.y *= 2; PUSH.normalize().multiplyScalar((need - d) / 2 + 0.002);
          a.pos.add(PUSH); a.dy += PUSH.y * 0.5; a.dz += PUSH.z * 0.5;
          b.pos.sub(PUSH); b.dy -= PUSH.y * 0.5; b.dz -= PUSH.z * 0.5;
          keepIn(a); keepIn(b);
        }
      }
    }
    for (const f of aq.fish) {
      // the offsets relax back toward the fish's own band
      f.dy *= 1 - Math.min(1, dt * 0.35); f.dz *= 1 - Math.min(1, dt * 0.35);
      const g = f.model.group;
      g.position.copy(f.pos).sub(V0.copy(f.mid));                 // the body's middle sits on the path
      g.lookAt(g.position.x + f.head.x, g.position.y, g.position.z + f.head.z);
      g.position.copy(f.pos).sub(V0.copy(f.mid).applyQuaternion(g.quaternion));
      const turning = 1 - Math.abs(f.head.x);
      f.model.animate(aq.t + f.wob, { speed: 0.6 + turning * 0.8, bend: turning * 0.25 * Math.sign(Math.sin(f.phase)) });
      if (f.shell) {
        f.shell.quaternion.copy(g.quaternion);
        f.shell.position.copy(f.pos);
      }
    }
    if (aq.shiba) aq.shiba.animate(aq.t);
    for (let i = 0; i < BN; i++) {
      const b = B[i];
      b.y += b.v * dt;
      if (b.y > TANK.y + TANK.h - 0.09) { b.y = TANK.y + 0.06; b.x = 1.0 + rand(-0.02, 0.02); b.z = -0.3 + rand(-0.02, 0.02); }
      bpos[i * 3] = b.x + Math.sin(aq.t * 6 + i) * 0.006; bpos[i * 3 + 1] = b.y; bpos[i * 3 + 2] = b.z;
    }
    bg.attributes.position.needsUpdate = true;
    surface.material.normalMap.offset.set(aq.t * 0.02, aq.t * 0.015);
  };

  /* Which kept fish is under the pointer (for its card). */
  const ray = new THREE.Raycaster();
  aq.pick = (nx, ny) => {
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
    let best = null, bd = 1e9;
    for (const f of aq.fish) {
      const d = ray.ray.distanceToPoint(f.pos);
      if (d < f.size.z * 0.5 && d < bd) { bd = d; best = f; }
    }
    return best;
  };
  return aq;
}
