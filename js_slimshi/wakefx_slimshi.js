import * as THREE from 'three';

const DEG = Math.PI / 180;
const KELVIN_ANGLE = 19.5 * DEG;
const LINE_SEGMENTS = 5;
const FISH_SEGMENTS = 8;
const LURE_SEGMENTS = 7;
const MAX_LINE_SLOTS = 36;
const MAX_FISH_SLOTS = 24;
const MAX_LURE_SLOTS = 28;
const MAX_QUADS = MAX_LINE_SLOTS * LINE_SEGMENTS * 2 + MAX_FISH_SLOTS * FISH_SEGMENTS * 2 + MAX_LURE_SLOTS * LURE_SEGMENTS;
const VERTS_PER_QUAD = 6;
const MAX_VERTS = MAX_QUADS * VERTS_PER_QUAD;

const FOAM_RGB = [0.9, 0.95, 0.99];
const FOAM_SOFT_RGB = [0.82, 0.9, 0.95];
const GLOW_RGB = [1.15, 1.28, 1.4];

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function getWaterY(water, x, z, time, fallbackY) {
  if (water && typeof water.heightAt === 'function') return water.heightAt(x, z, time);
  if (water && typeof water.level === 'number') return water.level;
  return fallbackY;
}

function makePool(size) {
  return {
    size,
    active: new Uint8Array(size),
    age: new Float32Array(size),
    life: new Float32Array(size),
    x: new Float32Array(size),
    y: new Float32Array(size),
    z: new Float32Array(size),
    dx: new Float32Array(size),
    dz: new Float32Array(size),
    strength: new Float32Array(size),
    width: new Float32Array(size),
    length: new Float32Array(size),
    aux0: new Float32Array(size),
    aux1: new Float32Array(size),
    phase: new Float32Array(size)
  };
}

function allocSlot(pool) {
  let slot = -1;
  let best = -1;
  for (let i = 0; i < pool.size; i++) {
    if (!pool.active[i]) return i;
    const ratio = pool.age[i] / Math.max(0.001, pool.life[i]);
    if (ratio > best) {
      best = ratio;
      slot = i;
    }
  }
  return slot < 0 ? 0 : slot;
}

function writeQuad(buffers, p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z, p3x, p3y, p3z, v0, v1, r, g, b, a) {
  const base = buffers.vertCount;
  const pos = buffers.position;
  const uv = buffers.uv;
  const col = buffers.color;

  let pi = base * 3;
  let ui = base * 2;
  let ci = base * 4;

  pos[pi++] = p0x; pos[pi++] = p0y; pos[pi++] = p0z;
  pos[pi++] = p1x; pos[pi++] = p1y; pos[pi++] = p1z;
  pos[pi++] = p2x; pos[pi++] = p2y; pos[pi++] = p2z;
  pos[pi++] = p0x; pos[pi++] = p0y; pos[pi++] = p0z;
  pos[pi++] = p2x; pos[pi++] = p2y; pos[pi++] = p2z;
  pos[pi++] = p3x; pos[pi++] = p3y; pos[pi++] = p3z;

  uv[ui++] = 0; uv[ui++] = v0;
  uv[ui++] = 1; uv[ui++] = v0;
  uv[ui++] = 1; uv[ui++] = v1;
  uv[ui++] = 0; uv[ui++] = v0;
  uv[ui++] = 1; uv[ui++] = v1;
  uv[ui++] = 0; uv[ui++] = v1;

  for (let i = 0; i < 6; i++) {
    col[ci++] = r;
    col[ci++] = g;
    col[ci++] = b;
    col[ci++] = a;
  }
  buffers.vertCount += 6;
}

function createRibbonMesh() {
  const position = new Float32Array(MAX_VERTS * 3);
  const uv = new Float32Array(MAX_VERTS * 2);
  const color = new Float32Array(MAX_VERTS * 4);

  const geom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(position, 3);
  const uvAttr = new THREE.BufferAttribute(uv, 2);
  const colAttr = new THREE.BufferAttribute(color, 4);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  uvAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geom.setAttribute('position', posAttr);
  geom.setAttribute('uv', uvAttr);
  geom.setAttribute('color', colAttr);
  geom.setDrawRange(0, 0);

  let alphaTex = null;
  if (typeof globalThis !== 'undefined' && typeof globalThis.customCutoutAlphaTex === 'function') {
    try {
      alphaTex = globalThis.customCutoutAlphaTex('vfx_splash_droplet_crown_cutout', {
        size: 512,
        low: 6,
        high: 44,
        chromaWeight: 0.52,
        feather: 1,
        clampEdge: false,
        srgb: false
      }) || null;
    } catch (_) {}
  }

  const uniforms = {
    uAlphaMap: { value: alphaTex },
    uUseAlphaMap: { value: alphaTex ? 1 : 0 }
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexColors: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */`
      attribute vec4 color;
      varying vec2 vUv;
      varying vec4 vColor;
      void main() {
        vUv = uv;
        vColor = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uAlphaMap;
      uniform float uUseAlphaMap;
      varying vec2 vUv;
      varying vec4 vColor;
      void main() {
        float sideFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        float headFade = smoothstep(0.0, 0.08, vUv.y);
        float tailFade = 1.0 - smoothstep(0.72, 1.0, vUv.y);
        float lace = 1.0;
        if (uUseAlphaMap > 0.5) lace = texture2D(uAlphaMap, vec2(vUv.x, fract(vUv.y * 1.8))).r;
        float alpha = vColor.a * sideFade * (0.3 + 0.7 * headFade) * (0.4 + 0.6 * tailFade) * mix(1.0, lace, uUseAlphaMap);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vColor.rgb, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });

  const mesh = new THREE.Mesh(geom, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.layers.set(1);
  mesh.userData.noAO = true;

  return {
    mesh,
    geom,
    posAttr,
    uvAttr,
    colAttr,
    buffers: { position, uv, color, vertCount: 0 }
  };
}

function emitWing(buffers, water, time, ox, oy, oz, wingDx, wingDz, baseWidth, totalLength, segments, baseAlpha, rgb, curve) {
  const sx = -wingDz;
  const sz = wingDx;
  for (let j = 0; j < segments; j++) {
    const t0 = j / segments;
    const t1 = (j + 1) / segments;
    const bend0 = (t0 * t0) * curve;
    const bend1 = (t1 * t1) * curve;
    const c0x = ox + wingDx * totalLength * t0 + sx * bend0;
    const c0z = oz + wingDz * totalLength * t0 + sz * bend0;
    const c1x = ox + wingDx * totalLength * t1 + sx * bend1;
    const c1z = oz + wingDz * totalLength * t1 + sz * bend1;
    const w0 = baseWidth * (0.35 + t0 * 1.25);
    const w1 = baseWidth * (0.35 + t1 * 1.25);
    const y0 = getWaterY(water, c0x, c0z, time, oy) + 0.009 + t0 * 0.012;
    const y1 = getWaterY(water, c1x, c1z, time, oy) + 0.009 + t1 * 0.012;
    const a = baseAlpha * (1 - t0 * 0.35);
    writeQuad(
      buffers,
      c0x - sx * w0, y0, c0z - sz * w0,
      c0x + sx * w0, y0, c0z + sz * w0,
      c1x + sx * w1, y1, c1z + sz * w1,
      c1x - sx * w1, y1, c1z - sz * w1,
      t0, t1, rgb[0], rgb[1], rgb[2], a
    );
  }
}

function emitCenterRibbon(buffers, water, time, ox, oy, oz, dx, dz, baseWidth, totalLength, segments, baseAlpha, rgb, wobbleAmp, phase) {
  const sx = -dz;
  const sz = dx;
  for (let j = 0; j < segments; j++) {
    const t0 = j / segments;
    const t1 = (j + 1) / segments;
    const wob0 = Math.sin(phase + t0 * 7.2) * wobbleAmp * (0.25 + t0 * 0.75);
    const wob1 = Math.sin(phase + t1 * 7.2) * wobbleAmp * (0.25 + t1 * 0.75);
    const c0x = ox + dx * totalLength * t0 + sx * wob0;
    const c0z = oz + dz * totalLength * t0 + sz * wob0;
    const c1x = ox + dx * totalLength * t1 + sx * wob1;
    const c1z = oz + dz * totalLength * t1 + sz * wob1;
    const w0 = baseWidth * (0.55 + t0 * 0.95);
    const w1 = baseWidth * (0.55 + t1 * 1.12);
    const y0 = getWaterY(water, c0x, c0z, time, oy) + 0.006 + t0 * 0.008;
    const y1 = getWaterY(water, c1x, c1z, time, oy) + 0.006 + t1 * 0.008;
    const a = baseAlpha * (1 - t0 * 0.28);
    writeQuad(
      buffers,
      c0x - sx * w0, y0, c0z - sz * w0,
      c0x + sx * w0, y0, c0z + sz * w0,
      c1x + sx * w1, y1, c1z + sz * w1,
      c1x - sx * w1, y1, c1z - sz * w1,
      t0, t1, rgb[0], rgb[1], rgb[2], a
    );
  }
}

function advancePool(pool, dt) {
  for (let i = 0; i < pool.size; i++) {
    if (!pool.active[i]) continue;
    const age = pool.age[i] + dt;
    if (age >= pool.life[i]) {
      pool.active[i] = 0;
      continue;
    }
    pool.age[i] = age;
  }
}

export function createWakeFx(scene, fx) {
  const linePool = makePool(MAX_LINE_SLOTS);
  const fishPool = makePool(MAX_FISH_SLOTS);
  const lurePool = makePool(MAX_LURE_SLOTS);
  const ribbons = createRibbonMesh();
  scene.add(ribbons.mesh);

  const state = {
    time: 0,
    lastLineRipple: -1e9,
    lastFishRipple: -1e9,
    lastLureRipple: -1e9
  };

  function spawn(pool, x, y, z, dx, dz, life, strength, width, length, aux0 = 0, aux1 = 0, phase = 0) {
    const i = allocSlot(pool);
    pool.active[i] = 1;
    pool.age[i] = 0;
    pool.life[i] = life;
    pool.x[i] = x;
    pool.y[i] = y;
    pool.z[i] = z;
    pool.dx[i] = dx;
    pool.dz[i] = dz;
    pool.strength[i] = strength;
    pool.width[i] = width;
    pool.length[i] = length;
    pool.aux0[i] = aux0;
    pool.aux1[i] = aux1;
    pool.phase[i] = phase;
  }

  function lineWake(x, wy, z, vx, vz, tension = 0.5) {
    const speed = Math.hypot(vx, vz);
    if (speed < 0.7 || tension <= 0.02) return;
    const inv = 1 / speed;
    const dx = -vx * inv;
    const dz = -vz * inv;
    const strength = Math.min(1.25, 0.35 + tension * 0.9 + speed * 0.08);
    const width = 0.018 + tension * 0.03 + Math.min(0.02, speed * 0.0015);
    const length = 0.22 + speed * 0.13 + tension * 0.48;
    const angle = (18 + Math.min(18, tension * 16)) * DEG;
    spawn(linePool, x, wy, z, dx, dz, 0.7 + tension * 0.45, strength, width, length, angle, tension * 0.1, state.time * 9.0);

    const sprayCount = 2 + Math.min(7, (speed * (0.18 + tension * 0.22)) | 0);
    const px = -dz;
    const pz = dx;
    for (let i = 0; i < sprayCount; i++) {
      const side = i & 1 ? 1 : -1;
      const sideKick = side * (0.35 + 0.1 * i + tension * 0.3);
      fx.normal.spawn(x + px * 0.015 * side, wy + 0.012, z + pz * 0.015 * side, {
        life: 0.22 + Math.random() * 0.16,
        vx: dx * (-0.2 - Math.random() * 0.25) + px * sideKick,
        vy: 0.35 + Math.random() * 0.75 + tension * 0.45,
        vz: dz * (-0.2 - Math.random() * 0.25) + pz * sideKick,
        grav: 8.8,
        drag: 0.9,
        size: 0.0045 + Math.random() * 0.004,
        alpha: 0.8,
        color: FOAM_RGB,
        water: 'above'
      });
    }

    if (fx.water && state.time - state.lastLineRipple > 0.08) {
      fx.water.addRipple(x, z, Math.min(1.1, 0.18 + tension * 0.34 + speed * 0.012), 0.16);
      state.lastLineRipple = state.time;
    }
  }

  function fishWake(x, wy, z, vx, vz, sizeM = 1, submergeDepth = 0) {
    if (submergeDepth >= 0.55) return;
    const speed = Math.hypot(vx, vz);
    if (speed < 0.45) return;
    const inv = 1 / speed;
    const dx = -vx * inv;
    const dz = -vz * inv;
    const surfaceK = 1 - clamp01(submergeDepth / 0.55);
    const strength = Math.min(1.15, 0.28 + sizeM * 0.22 + speed * 0.04) * surfaceK;
    const width = (0.04 + sizeM * 0.02) * (0.7 + surfaceK * 0.55);
    const length = 0.55 + sizeM * 0.48 + speed * 0.24;
    spawn(fishPool, x, wy, z, dx, dz, 1.55 + sizeM * 0.28, strength, width, length, KELVIN_ANGLE, surfaceK * 0.18, state.time * 2.3);

    if (fx.water && state.time - state.lastFishRipple > 0.12) {
      fx.water.addRipple(x, z, Math.min(1.4, 0.22 + sizeM * 0.25 + speed * 0.01), 0.28);
      state.lastFishRipple = state.time;
    }
  }

  function lureTrail(x, wy, z, vx, vz, kind = 'minnow', depth = 0) {
    const speed = Math.hypot(vx, vz);
    const surfaceKind = kind === 'popper' || kind === 'pencil' || depth < 0.38;
    if (!surfaceKind || speed < 0.2) return;
    const inv = 1 / Math.max(0.001, speed);
    const dx = -vx * inv;
    const dz = -vz * inv;
    const width = kind === 'popper' ? 0.032 : (kind === 'pencil' ? 0.024 : 0.02);
    const length = 0.28 + speed * (kind === 'minnow' ? 0.11 : 0.16);
    const strength = kind === 'popper' ? 0.62 : (kind === 'pencil' ? 0.5 : 0.42);
    spawn(lurePool, x, wy, z, dx, dz, 2.2, strength, width, length, depth, kind === 'popper' ? 0.02 : 0.012, state.time * 3.6);

    if (fx.water && state.time - state.lastLureRipple > 0.18) {
      fx.water.addRipple(x, z, 0.12 + speed * 0.004, 0.2);
      state.lastLureRipple = state.time;
    }
  }

  function breachArc(x, wy, z, vx, vz, sizeM = 1, apexH = 0.6) {
    const speed = Math.hypot(vx, vz);
    const inv = 1 / Math.max(0.001, speed);
    const dx = vx * inv;
    const dz = vz * inv;
    const px = -dz;
    const pz = dx;
    const count = 9 + Math.min(11, (sizeM * 4) | 0);
    const lift = Math.max(0.25, apexH);
    for (let i = 0; i < count; i++) {
      const t = count <= 1 ? 0 : i / (count - 1);
      const arc = 4 * t * (1 - t);
      const spiral = t * (2.4 + sizeM * 0.35) * Math.PI;
      const radial = (0.05 + t * 0.18) * (0.7 + sizeM * 0.35);
      const ox = dx * (t - 0.18) * (0.45 + sizeM * 0.12) + px * Math.cos(spiral) * radial;
      const oz = dz * (t - 0.18) * (0.45 + sizeM * 0.12) + pz * Math.sin(spiral) * radial;
      const oy = 0.06 + lift * arc + 0.06 * Math.sin(spiral * 1.3);
      fx.normal.spawn(x + ox, wy + oy, z + oz, {
        life: 0.45 + Math.random() * 0.35,
        vx: ox * 0.55 + dx * (0.35 + t * 0.65),
        vy: 0.65 + arc * (1.1 + sizeM * 0.12),
        vz: oz * 0.55 + dz * (0.35 + t * 0.65),
        grav: 9.8,
        drag: 0.32,
        size: 0.007 + Math.random() * 0.006 + sizeM * 0.0015,
        alpha: 0.86,
        color: FOAM_RGB,
        water: 'above'
      });
      if ((i & 1) === 0) {
        fx.glow.spawn(x + ox * 0.8, wy + oy * 0.92, z + oz * 0.8, {
          life: 0.18 + Math.random() * 0.14,
          vx: ox * 0.3,
          vy: 0.22 + arc * 0.4,
          vz: oz * 0.3,
          drag: 0.25,
          size: 0.018 + Math.random() * 0.012 + sizeM * 0.003,
          alpha: 0.42,
          color: GLOW_RGB
        });
      }
    }

    if (fx.water) {
      const ripple = 0.38 + sizeM * 0.34;
      fx.water.addRipple(x, z, ripple, 0.18);
      fx.water.addRipple(x + dx * 0.22, z + dz * 0.22, ripple * 0.82, 0.36);
    }
  }

  function update(dt, time, water) {
    state.time = time;
    advancePool(linePool, dt);
    advancePool(fishPool, dt);
    advancePool(lurePool, dt);

    const buffers = ribbons.buffers;
    buffers.vertCount = 0;

    for (let i = 0; i < linePool.size; i++) {
      if (!linePool.active[i]) continue;
      const age01 = linePool.age[i] / Math.max(0.001, linePool.life[i]);
      const fade = 1 - age01;
      const dx = linePool.dx[i];
      const dz = linePool.dz[i];
      const angle = linePool.aux0[i];
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const span = linePool.length[i] * (0.42 + age01 * 1.08);
      const width = linePool.width[i] * (0.9 + age01 * 1.6);
      const alpha = linePool.strength[i] * fade * fade;
      const curve = linePool.aux1[i] + age01 * 0.08;
      emitWing(buffers, water, time, linePool.x[i], linePool.y[i], linePool.z[i], dx * cosA - dz * sinA, dz * cosA + dx * sinA, width, span, LINE_SEGMENTS, alpha, FOAM_RGB, curve);
      emitWing(buffers, water, time, linePool.x[i], linePool.y[i], linePool.z[i], dx * cosA + dz * sinA, dz * cosA - dx * sinA, width, span, LINE_SEGMENTS, alpha, FOAM_RGB, -curve);
    }

    for (let i = 0; i < fishPool.size; i++) {
      if (!fishPool.active[i]) continue;
      const age01 = fishPool.age[i] / Math.max(0.001, fishPool.life[i]);
      const fade = 1 - age01;
      const dx = fishPool.dx[i];
      const dz = fishPool.dz[i];
      const cosA = Math.cos(KELVIN_ANGLE);
      const sinA = Math.sin(KELVIN_ANGLE);
      const span = fishPool.length[i] * (0.28 + age01 * 1.45);
      const width = fishPool.width[i] * (0.75 + age01 * 2.2);
      const alpha = fishPool.strength[i] * (0.82 - age01 * 0.26) * fade;
      const curve = fishPool.aux1[i] + age01 * 0.14;
      emitWing(buffers, water, time, fishPool.x[i], fishPool.y[i], fishPool.z[i], dx * cosA - dz * sinA, dz * cosA + dx * sinA, width, span, FISH_SEGMENTS, alpha, FOAM_SOFT_RGB, curve);
      emitWing(buffers, water, time, fishPool.x[i], fishPool.y[i], fishPool.z[i], dx * cosA + dz * sinA, dz * cosA - dx * sinA, width, span, FISH_SEGMENTS, alpha, FOAM_SOFT_RGB, -curve);
    }

    for (let i = 0; i < lurePool.size; i++) {
      if (!lurePool.active[i]) continue;
      const age01 = lurePool.age[i] / 2.2;
      const fade = 1 - age01;
      const span = lurePool.length[i] * (0.35 + age01 * 1.5);
      const width = lurePool.width[i] * (0.9 + age01 * 1.55);
      const alpha = lurePool.strength[i] * fade * fade;
      const wobble = lurePool.aux1[i] + age01 * 0.028;
      emitCenterRibbon(buffers, water, time, lurePool.x[i], lurePool.y[i], lurePool.z[i], lurePool.dx[i], lurePool.dz[i], width, span, LURE_SEGMENTS, alpha, FOAM_SOFT_RGB, wobble, lurePool.phase[i] + time * 2.2);
    }

    ribbons.geom.setDrawRange(0, buffers.vertCount);
    ribbons.posAttr.needsUpdate = true;
    ribbons.uvAttr.needsUpdate = true;
    ribbons.colAttr.needsUpdate = true;
    ribbons.mesh.visible = buffers.vertCount > 0;
  }

  return { lineWake, fishWake, lureTrail, breachArc, update };
}
