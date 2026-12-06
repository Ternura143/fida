/* An underwater charge going off, in the order a camera sees it:
     1. a white dome heaves up out of the surface in the first tenth of a second,
     2. it tears open into a column: sheets of spray shoot up 8–14 m, streaked along their
        flight, and fall back under gravity in a curtain,
     3. a skirt of fine mist rolls out low over the water and hangs for seconds,
     4. a ring of white water races outward over the surface,
     5. a foam slick is left behind and fades over half a minute,
     6. mud and weed thrown up with the water fall back as dark specks.
   Everything is soft-edged and lit by the sky; there are no hard round particles. */

import * as THREE from 'three';
import { clamp, lerp, rand } from './core_slimshi.js';

/* ---------- painted sprites ---------- */

function canvasTex(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d', { willReadFrequently: true }), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// a puff of mist: several overlapping soft lobes with fine grain, never a perfect disc
const PUFF = canvasTex(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  let seed = 11;
  const r1 = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 26; i++) {
    const a = r1() * Math.PI * 2, d = r1() * 52;
    const x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d * 0.8, r = 40 + r1() * 46;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${0.16 + r1() * 0.12})`);
    gr.addColorStop(0.6, 'rgba(255,255,255,0.05)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  const id = g.getImageData(0, 0, w, h);
  for (let i = 0; i < id.data.length; i += 4) id.data[i + 3] *= 0.82 + r1() * 0.36;
  g.putImageData(id, 0, 0);
});
// a sheet of spray: a bright core that frays into separate jets and droplets toward its tip
const SHEET = canvasTex(64, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  let seed = 5;
  const r1 = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let j = 0; j < 14; j++) {
    const x = w * (0.2 + r1() * 0.6), len = h * (0.45 + r1() * 0.5), wd = 2 + r1() * 6;
    const gr = g.createLinearGradient(0, h, 0, h - len);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.25, `rgba(255,255,255,${0.25 + r1() * 0.25})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(x, h - len / 2, wd, len / 2, (r1() - 0.5) * 0.12, 0, Math.PI * 2); g.fill();
  }
  for (let k = 0; k < 120; k++) {
    const y = r1() * h * 0.7, x = w * (0.15 + r1() * 0.7);
    g.fillStyle = `rgba(255,255,255,${0.2 + r1() * 0.5})`;
    g.beginPath(); g.arc(x, y, 0.6 + r1() * 1.6, 0, Math.PI * 2); g.fill();
  }
});
// foam lace for the ring and the slick
const FOAM = canvasTex(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  let seed = 3;
  const r1 = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 900; i++) {
    const x = r1() * w, y = r1() * h, r = 1 + r1() * 7;
    g.strokeStyle = `rgba(255,255,255,${0.15 + r1() * 0.45})`;
    g.lineWidth = 0.6 + r1() * 1.6;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  }
});
FOAM.wrapS = FOAM.wrapT = THREE.RepeatWrapping;

/* soft sprites lit by the sky: colour = mix(shadow, lit) by height, alpha from the sprite */
function spriteMat(map, additive = false) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uLit: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(0.55, 0.6, 0.65) } },
    vertexShader: /* glsl */`
      attribute vec4 aInst;      // x,y,z centre ; w = size
      attribute vec4 aInst2;     // x = alpha, y = rotation, z = stretch along velocity (screen y), w = shade 0..1
      attribute vec3 aVel;
      varying vec2 vUv; varying float vA; varying float vShade;
      void main(){
        vUv = uv; vA = aInst2.x; vShade = aInst2.w;
        vec4 mv = viewMatrix * vec4(aInst.xyz, 1.0);
        // stretch along the projected velocity so spray reads as streaks, not dots
        vec3 vv = (viewMatrix * vec4(aVel, 0.0)).xyz;
        vec2 dir = length(vv.xy) > 1e-4 ? normalize(vv.xy) : vec2(0.0, 1.0);
        vec2 side = vec2(dir.y, -dir.x);
        float c = cos(aInst2.y), s = sin(aInst2.y);
        vec2 p = position.xy;
        p = aInst2.z > 1.001 ? (side * p.x + dir * p.y * aInst2.z) : vec2(c * p.x - s * p.y, s * p.x + c * p.y);
        mv.xy += p * aInst.w;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 uLit, uShade;
      varying vec2 vUv; varying float vA; varying float vShade;
      void main(){
        vec4 t = texture2D(map, vUv);
        float a = t.a * vA;
        if (a < 0.004) discard;
        vec3 col = mix(uShade, uLit, vShade) * t.rgb;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false
  });
}

function spritePool(n, map, renderOrder) {
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
  const inst = new Float32Array(n * 4), inst2 = new Float32Array(n * 4), vel = new Float32Array(n * 3);
  g.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aInst2', new THREE.InstancedBufferAttribute(inst2, 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aVel', new THREE.InstancedBufferAttribute(vel, 3).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = n;
  const mat = spriteMat(map);
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = renderOrder;
  const P = Array.from({ length: n }, () => ({ on: false }));
  return { mesh, mat, P, inst, inst2, vel, g, n };
}

/* ---------- the effect ---------- */

export function createBlastFx(scene, { waterAt, addRipple, sparks }) {
  const mist = spritePool(90, PUFF, 9);
  const spray = spritePool(160, SHEET, 9);
  scene.add(mist.mesh, spray.mesh);
  // the dome: a hemisphere of white water
  const domeMat = new THREE.MeshStandardMaterial({ color: 0xf2f6f6, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.9, depthWrite: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.visible = false; dome.renderOrder = 7; scene.add(dome);
  // the racing ring and the slick, both flat on the water
  const ringMat = new THREE.MeshBasicMaterial({ map: FOAM, transparent: true, opacity: 0, depthWrite: false, color: 0xffffff });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 96, 1), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 6; scene.add(ring);
  const slickMat = new THREE.MeshBasicMaterial({ map: FOAM, transparent: true, opacity: 0, depthWrite: false, color: 0xe8eeea });
  const slick = new THREE.Mesh(new THREE.CircleGeometry(1, 64), slickMat);
  slick.rotation.x = -Math.PI / 2; slick.visible = false; slick.renderOrder = 6; scene.add(slick);
  const flash = new THREE.PointLight(0xffd7a0, 0, 40, 2);
  scene.add(flash);
  const debris = [];

  let t = -1, at = new THREE.Vector3(), scale = 1;
  const B = {
    active: false,
    trigger(x, z, power = 1) {
      at.set(x, waterAt(x, z), z); t = 0; scale = power; B.active = true;
      dome.position.copy(at); dome.visible = true;
      ring.position.set(x, at.y + 0.02, z); ring.visible = true;
      slick.position.set(x, at.y + 0.015, z); slick.visible = true;
      flash.position.set(x, at.y + 0.6, z);
      // spray sheets: a column, steeper at the centre, with a fringe that leans out
      for (let i = 0; i < spray.n; i++) {
        const p = spray.P[i];
        const core = i < spray.n * 0.55;
        const a = Math.random() * Math.PI * 2, r = (core ? 0.15 : 0.5) * Math.sqrt(Math.random()) * 2.0;
        const up = (core ? 10 : 6) + Math.random() * (core ? 7 : 5);
        const out = core ? 0.5 + Math.random() * 1.2 : 1.6 + Math.random() * 3.0;
        Object.assign(p, {
          on: true, delay: Math.random() * (core ? 0.12 : 0.25), age: 0, life: 1.6 + Math.random() * 1.1,
          x: x + Math.cos(a) * r, y: at.y, z: z + Math.sin(a) * r,
          vx: Math.cos(a) * out, vy: up * power, vz: Math.sin(a) * out,
          size: (core ? 0.9 : 0.6) + Math.random() * 0.8, stretch: 2.6 + Math.random() * 1.6
        });
      }
      // mist: half rises with the column, half rolls out low as a skirt
      for (let i = 0; i < mist.n; i++) {
        const p = mist.P[i];
        const skirt = i % 2 === 0;
        const a = Math.random() * Math.PI * 2;
        Object.assign(p, {
          on: true, delay: skirt ? 0.25 + Math.random() * 0.5 : 0.15 + Math.random() * 0.4, age: 0,
          life: skirt ? 5 + Math.random() * 4 : 3 + Math.random() * 2.5,
          x: x + Math.cos(a) * 0.5, y: at.y + (skirt ? 0.4 : 2 + Math.random() * 7), z: z + Math.sin(a) * 0.5,
          vx: Math.cos(a) * (skirt ? 2.2 + Math.random() * 1.8 : 0.6), vy: skirt ? 0.15 : 0.8 + Math.random() * 1.2, vz: Math.sin(a) * (skirt ? 2.2 + Math.random() * 1.8 : 0.6),
          size: skirt ? 2.2 + Math.random() * 2 : 2.6 + Math.random() * 2.6, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.25, stretch: 1
        });
      }
      // mud, weed and grit
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * Math.PI * 2, out = 1 + Math.random() * 4;
        debris.push({ x: x, y: at.y + 0.2, z: z, vx: Math.cos(a) * out, vy: 5 + Math.random() * 9, vz: Math.sin(a) * out });
      }
      addRipple(x, z, 3.0); addRipple(x, z, 2.2, 0.35); addRipple(x, z, 1.6, 0.8); addRipple(x, z, 1.2, 1.4);
    },
    update(dt, lit, shade) {
      if (!B.active) return;
      t += dt;
      for (const pool of [mist, spray]) { pool.mat.uniforms.uLit.value.copy(lit); pool.mat.uniforms.uShade.value.copy(shade); }
      // 1. dome: up in 0.12 s, torn open and slumping by 0.6 s
      const du = t / 0.12;
      if (t < 0.7) {
        const h = t < 0.12 ? Math.sin(du * Math.PI / 2) * 2.4 * scale : lerp(2.4 * scale, 0.2, clamp((t - 0.12) / 0.55));
        const w = (1.2 + t * 6) * scale;
        dome.scale.set(w, Math.max(0.05, h), w);
        domeMat.opacity = 0.92 * (1 - clamp((t - 0.25) / 0.45));
      } else dome.visible = false;
      // flash
      flash.intensity = t < 0.15 ? 60 * (1 - t / 0.15) : 0;
      // 4. ring races out and thins
      const rr = 1 + t * 9;
      ring.scale.setScalar(rr);
      ringMat.opacity = clamp(1 - t / 2.2) * 0.85;
      ring.position.y = waterAt(at.x, at.z) + 0.02;
      if (t > 2.3) ring.visible = false;
      // 5. slick: spreads to ~6 m and fades over 30 s
      slick.scale.setScalar(Math.min(6.5, 0.5 + t * 2.5) * scale);
      slickMat.opacity = clamp(t / 0.8) * clamp(1 - (t - 4) / 28) * 0.75;
      slick.position.y = waterAt(at.x, at.z) + 0.015;
      // 2 + 3. sprites
      let any = false;
      for (const pool of [spray, mist]) {
        const isSpray = pool === spray;
        for (let i = 0; i < pool.n; i++) {
          const p = pool.P[i];
          const o = i * 4;
          if (!p.on) { pool.inst2[o] = 0; continue; }
          if (p.delay > 0) { p.delay -= dt; pool.inst2[o] = 0; any = true; continue; }
          p.age += dt;
          if (p.age > p.life) { p.on = false; pool.inst2[o] = 0; continue; }
          any = true;
          if (isSpray) {
            p.vy -= 9.8 * dt; const k = 1 - 0.25 * dt; p.vx *= k; p.vz *= k;
          } else {
            const k = 1 - 0.9 * dt; p.vx *= k; p.vz *= k; p.vy = p.vy * (1 - 0.6 * dt) - 0.05 * dt;
            p.rot += p.spin * dt;
          }
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          const wy = waterAt(p.x, p.z);
          if (isSpray && p.y < wy && p.vy < 0) {
            // a sheet hitting the water ends in a splash of drops
            if (sparks && Math.random() < 0.5) sparks(p.x, p.z);
            p.on = false; pool.inst2[o] = 0; continue;
          }
          if (!isSpray && p.y < wy + 0.3) p.y = wy + 0.3;
          const u = p.age / p.life;
          pool.inst[o] = p.x; pool.inst[o + 1] = p.y; pool.inst[o + 2] = p.z;
          pool.inst[o + 3] = isSpray ? p.size * (0.7 + u * 0.8) : p.size * (1 + u * 1.8);
          pool.inst2[o] = isSpray ? (0.95 * Math.min(1, p.age * 10) * (1 - u * u)) : (0.55 * Math.min(1, p.age * 2) * (1 - u) * (1 - u));
          pool.inst2[o + 1] = isSpray ? 0 : p.rot;
          // spray stretches along its flight while it is fast, then relaxes into a puff of drops
          pool.inst2[o + 2] = isSpray ? Math.max(1.002, Math.min(p.stretch, Math.hypot(p.vx, p.vy, p.vz) * 0.35)) : 1;
          // lit from above: the top of the column catches the sky, the base is in its own shade
          pool.inst2[o + 3] = clamp(0.35 + (p.y - at.y) * 0.08 + (isSpray ? 0.2 : 0));
          pool.vel[i * 3] = p.vx; pool.vel[i * 3 + 1] = p.vy; pool.vel[i * 3 + 2] = p.vz;
        }
        pool.g.attributes.aInst.needsUpdate = true; pool.g.attributes.aInst2.needsUpdate = true; pool.g.attributes.aVel.needsUpdate = true;
      }
      // 6. debris: dark specks back into the water
      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y < waterAt(d.x, d.z)) { debris.splice(i, 1); if (Math.random() < 0.3) addRipple(d.x, d.z, 0.12); continue; }
        if (sparks && Math.random() < 0.25) sparks(d.x, d.z, d.y, true);
      }
      if (!any && t > 3 && t > 34) { B.active = false; slick.visible = false; }
      if (t > 34) { B.active = false; slick.visible = false; }
    }
  };
  return B;
}
