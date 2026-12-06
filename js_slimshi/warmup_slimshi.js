/* Per-spot fish & landing shader warmup.
   When the angler enters a swim, its species geometries and procedural skin/fin/eye textures
   are built one look per frame in the background, uploaded incrementally via initTexture(),
   and compiled asynchronously against an HDR HalfFloat render target (matching EffectComposer
   and PIP's 'srgb-linear' output state) for both the live swim scene and the studio weigh-in
   scene. Compiled material anchors stay resident for the current swim so Three.js's program
   ref-counter never evicts shaders between catches. */

import * as THREE from 'three';
import { bus } from './core_slimshi.js';
import { SPECIES, SPECIALS } from './content_slimshi.js';
import { LOOKS, buildFish, warmFishLook } from './fish_slimshi.js';
import { getSeafoodTextures } from './seafood_slimshi.js';
import { buildJunk, buildShiba } from './critters_slimshi.js';
import { disposeTree } from './props_slimshi.js';
import { profile, dev } from './profile_slimshi.js';

const BIG_FIRST = new Set([
  'bluefin', 'giant', 'sailfish', 'amberjack', 'yellowtail', 'grouper', 'mahi',
  'blackcarp', 'silvercarp', 'grasscarp', 'pike', 'catfish', 'toman', 'salmon',
  'mandarin', 'bass', 'seabass', 'snapper', 'spanish', 'skipjack', 'hairtail'
]);

function collectTexturesFromObject(root, out) {
  if (!root) return;
  const push = (t) => { if (t && t.isTexture && !t.isRenderTargetTexture && !out.includes(t)) out.push(t); };
  root.traverse((o) => {
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const k of Object.keys(m)) push(m[k]);
      const u = m.uniforms || (m.userData && m.userData.u);
      if (u) for (const k of Object.keys(u)) {
        const v = u[k] && u[k].value;
        if (Array.isArray(v)) v.forEach(push); else push(v);
      }
    }
  });
}

function isHiddenInTree(obj, stopAt) {
  let cur = obj;
  while (cur && cur !== stopAt) {
    if (!cur.visible) return true;
    cur = cur.parent;
  }
  return false;
}

function addBorrowedProxies(targetGroup, sourceRoot, { onlyHidden = false, allowTransmission = true } = {}) {
  if (!sourceRoot) return;
  sourceRoot.traverse((o) => {
    if (o === sourceRoot || !o.geometry || !o.material) return;
    if (onlyHidden && !isHiddenInTree(o, sourceRoot)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!allowTransmission && mats.some((m) => m && m.transmission > 0)) return;
    if (o.isPoints) {
      targetGroup.add(new THREE.Points(o.geometry, o.material));
    } else if (o.isLineSegments) {
      targetGroup.add(new THREE.LineSegments(o.geometry, o.material));
    } else if (o.isLine) {
      targetGroup.add(new THREE.Line(o.geometry, o.material));
    } else if (o.isMesh && !o.isInstancedMesh) {
      const m = new THREE.Mesh(o.geometry, o.material);
      m.castShadow = !!o.castShadow;
      m.receiveShadow = !!o.receiveShadow;
      targetGroup.add(m);
    }
  });
}

function minimalShaderCover(looks) {
  const picked = [];
  const seen = new Set();
  for (const lookId of looks) {
    const L = LOOKS[lookId];
    if (!L) continue;
    const sig = L.kind
      ? `sea:${L.kind}`
      : `f:${L.dorsal === 'spiny' ? 1 : 0}:${L.adipose ? 1 : 0}:${L.finlets ? 1 : 0}:${L.glassEye ? 1 : 0}:${L.barbels || L.bill ? 1 : 0}:${BIG_FIRST.has(lookId) ? 1 : 0}`;
    if (!seen.has(sig)) { seen.add(sig); picked.push(lookId); }
  }
  if (!picked.length) picked.push('crucian');
  return picked;
}

export function createWarmup(game, engine) {
  const { renderer } = engine;
  const warmedLooks = new Set();
  const uploadedTex = new WeakSet();
  const compiledRevealLooks = new Set();

  // Matches EffectComposer & pipTarget (HalfFloatType -> 'srgb-linear' shader key)
  const hdrDummyRT = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
  let quadGeo = null;

  // Keep compiled materials alive (usedTimes >= 1) so Three.js never deletes their WebGLPrograms
  let liveMainAnchor = null;
  const liveRevealRoots = [];

  let gen = 0;
  let waitFrames = 0;
  let spotLooks = [];
  let lookQueue = [];
  let texQueue = [];
  let stage = 'idle';
  let lastDevSpecies = null;

  const status = {
    spotId: null,
    stage: 'idle',
    ready: false,
    looksTotal: 0,
    looksDone: 0,
    warmedCount: 0,
    compiles: 0
  };

  function releaseMainAnchor() {
    if (!liveMainAnchor) return;
    for (const r of liveMainAnchor.roots) disposeTree(r);
    for (const m of liveMainAnchor.mats) m.dispose();
    liveMainAnchor = null;
  }

  function releaseRevealAnchor() {
    while (liveRevealRoots.length) disposeTree(liveRevealRoots.pop());
    compiledRevealLooks.clear();
  }

  function compileInHdrSpace(warmScene, camera, targetScene) {
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(hdrDummyRT);
    let promise;
    try {
      promise = renderer.compileAsync
        ? renderer.compileAsync(warmScene, camera, targetScene)
        : Promise.resolve(renderer.compile(warmScene, camera, targetScene));
    } finally {
      renderer.setRenderTarget(prevRT);
    }
    return promise;
  }

  function enqueueTex(t) {
    if (t && t.isTexture && !t.isRenderTargetTexture && !uploadedTex.has(t) && !texQueue.includes(t)) {
      texQueue.push(t);
    }
  }

  function looksForSpot(spotId) {
    const set = new Set();
    for (const sp of Object.values(SPECIES)) {
      if (sp.where && (sp.where[spotId] || 0) > 0 && sp.look) set.add(sp.look);
    }
    if (SPECIALS.shiba && SPECIALS.shiba.where && SPECIALS.shiba.where[spotId]) set.add('bluefin');
    if (SPECIALS.lurker && SPECIALS.lurker.where && SPECIALS.lurker.where[spotId]) set.add('giant');
    if (spotId === 'neighbor') {
      const aq = (game.spot && game.spot.fishes) || profile.aquarium || [];
      for (const c of aq) if (c && SPECIES[c.id]) set.add(SPECIES[c.id].look);
      set.add('crucian'); set.add('carp');
    }
    if (dev.nextSpecies && SPECIES[dev.nextSpecies]) set.add(SPECIES[dev.nextSpecies].look);
    const arr = [...set];
    arr.sort((a, b) => (BIG_FIRST.has(b) ? 1 : 0) - (BIG_FIRST.has(a) ? 1 : 0));
    return arr;
  }

  function scheduleSpot(spotId) {
    gen++;
    waitFrames = 3;
    spotLooks = looksForSpot(spotId);
    lookQueue = spotLooks.filter((l) => !warmedLooks.has(l));
    texQueue = [];

    const extra = [];
    if (game.net && game.net.group) collectTexturesFromObject(game.net.group, extra);
    if (game.reveal && game.reveal.scene) collectTexturesFromObject(game.reveal.scene, extra);
    for (const t of extra) enqueueTex(t);

    stage = 'looks';
    status.spotId = spotId;
    status.stage = stage;
    status.ready = false;
    status.looksTotal = spotLooks.length;
    status.looksDone = spotLooks.length - lookQueue.length;
  }

  function compileMainAsync(myGen) {
    const warmScene = new THREE.Scene();
    const ownedRoots = [];
    const ownedMats = [];

    // Minimal shader cover (typically 3-5 models instead of 18) covers 100% of unique shader programs with minimal compile time
    for (const lookId of minimalShaderCover(spotLooks)) {
      const f = buildFish(lookId);
      warmScene.add(f.group);
      ownedRoots.push(f.group);
    }
    const junkBoot = buildJunk('boot');
    const junkBottle = buildJunk('bottle');
    const shiba = buildShiba();
    warmScene.add(junkBoot, junkBottle, shiba.group);
    ownedRoots.push(junkBoot, junkBottle, shiba.group);

    // Borrow every currently hidden mesh/points/line in game.scene (landing net, PIP motes, sea flash/foam/gulls, etc.)
    addBorrowedProxies(warmScene, game.scene, {
      onlyHidden: true,
      allowTransmission: !!(engine.quality && engine.quality.transmission)
    });

    if (game.net && game.net.group) {
      game.net.group.traverse((o) => {
        if (o.isMesh && o.material && o.material.alphaTest > 0) {
          const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: o.material.map, alphaTest: o.material.alphaTest, side: o.material.side });
          const nm = new THREE.MeshNormalMaterial({ map: o.material.map, alphaTest: o.material.alphaTest, side: o.material.side });
          warmScene.add(new THREE.Mesh(o.geometry, dm), new THREE.Mesh(o.geometry, nm));
          ownedMats.push(dm, nm);
        }
      });
    }

    const extraTex = [...getSeafoodTextures()];
    collectTexturesFromObject(warmScene, extraTex);
    for (const t of extraTex) {
      if (!uploadedTex.has(t)) { renderer.initTexture(t); uploadedTex.add(t); }
    }

    stage = 'waiting-main';
    status.stage = stage;
    compileInHdrSpace(warmScene, game.camera, game.scene).then(() => {
      if (myGen !== gen) {
        for (const r of ownedRoots) disposeTree(r);
        for (const m of ownedMats) m.dispose();
        return;
      }
      releaseMainAnchor();
      liveMainAnchor = { roots: ownedRoots, mats: ownedMats };
      status.compiles++;
      stage = 'compile-reveal';
      status.stage = stage;
    }).catch(() => {
      for (const r of ownedRoots) disposeTree(r);
      for (const m of ownedMats) m.dispose();
      if (myGen === gen) { stage = 'compile-reveal'; status.stage = stage; }
    });
  }

  function compileRevealAsync(myGen) {
    if (!game.reveal || !game.reveal.scene || !game.reveal.camera) {
      stage = 'done'; status.stage = stage; status.ready = true;
      return;
    }
    const coverLooks = minimalShaderCover(spotLooks);
    const newLooks = coverLooks.filter((l) => !compiledRevealLooks.has(l));
    if (!newLooks.length && compiledRevealLooks.has('__base__')) {
      stage = 'done'; status.stage = stage; status.ready = true;
      return;
    }

    game.reveal.scene.environment = game.scene.environment;
    const warmReveal = new THREE.Scene();
    const ownedRoots = [];

    if (!compiledRevealLooks.has('__base__')) {
      addBorrowedProxies(warmReveal, game.reveal.scene, { onlyHidden: false, allowTransmission: true });
      const junkBoot = buildJunk('boot');
      const junkBottle = buildJunk('bottle');
      const shiba = buildShiba();
      warmReveal.add(junkBoot, junkBottle, shiba.group);
      ownedRoots.push(junkBoot, junkBottle, shiba.group);
      if (game.reveal.pass) {
        if (!quadGeo) { quadGeo = new THREE.PlaneGeometry(2, 2); quadGeo.userData.shared = true; }
        if (game.reveal.pass.blurMat) warmReveal.add(new THREE.Mesh(quadGeo, game.reveal.pass.blurMat));
        if (game.reveal.pass.mixMat) warmReveal.add(new THREE.Mesh(quadGeo, game.reveal.pass.mixMat));
      }
    }

    for (const lookId of newLooks) {
      const f = buildFish(lookId);
      f.group.traverse((o) => {
        if (!o.isMesh || !o.material || o.material.clearcoat === undefined) return;
        o.material.clearcoat = Math.min(o.material.clearcoat, 0.45);
        o.material.clearcoatRoughness = Math.max(o.material.clearcoatRoughness, 0.3);
        o.material.iridescence = Math.min(o.material.iridescence || 0, 0.12);
        o.material.roughness = Math.min(1, (o.material.roughness || 0.4) + 0.12);
      });
      warmReveal.add(f.group);
      ownedRoots.push(f.group);
    }

    const extraTex = [];
    collectTexturesFromObject(warmReveal, extraTex);
    for (const t of extraTex) {
      if (!uploadedTex.has(t)) { renderer.initTexture(t); uploadedTex.add(t); }
    }

    stage = 'waiting-reveal';
    status.stage = stage;
    compileInHdrSpace(warmReveal, game.reveal.camera, game.reveal.scene).then(() => {
      if (myGen !== gen) {
        for (const r of ownedRoots) disposeTree(r);
        return;
      }
      liveRevealRoots.push(...ownedRoots);
      compiledRevealLooks.add('__base__');
      for (const l of newLooks) compiledRevealLooks.add(l);
      status.compiles++;
      stage = 'done';
      status.stage = stage;
      status.ready = true;
    }).catch(() => {
      for (const r of ownedRoots) disposeTree(r);
      if (myGen === gen) { stage = 'done'; status.stage = stage; status.ready = true; }
    });
  }

  bus.on('spot-loaded', ({ spot }) => {
    if (spot && spot.id) scheduleSpot(spot.id);
  });

  bus.on('quality', () => {
    releaseMainAnchor();
    releaseRevealAnchor();
    if (game.spot && game.spot.id) scheduleSpot(game.spot.id);
  });

  return {
    status,
    warmLookNow(lookId) {
      if (!lookId || warmedLooks.has(lookId)) return;
      const info = warmFishLook(lookId, 1);
      warmedLooks.add(lookId);
      status.warmedCount = warmedLooks.size;
      for (const t of info.textures) {
        if (!uploadedTex.has(t)) { renderer.initTexture(t); uploadedTex.add(t); }
      }
    },
    update(dt = 0.016) {
      if (dev.nextSpecies !== lastDevSpecies) {
        lastDevSpecies = dev.nextSpecies;
        const sp = lastDevSpecies && SPECIES[lastDevSpecies];
        if (sp && sp.look && !spotLooks.includes(sp.look)) {
          spotLooks.push(sp.look);
          if (!warmedLooks.has(sp.look)) lookQueue.push(sp.look);
          status.looksTotal = spotLooks.length;
          if (stage === 'done' || stage === 'idle') { stage = 'looks'; status.stage = stage; status.ready = false; }
        }
      }

      if (stage === 'idle' || stage === 'done' || stage === 'waiting-main' || stage === 'waiting-reveal') return;
      if (waitFrames > 0) { waitFrames--; return; }
      if (dt > 0.036) return;

      if (stage === 'looks') {
        if (texQueue.length > 0) {
          for (let i = 0; i < 2 && texQueue.length > 0; i++) {
            const t = texQueue.shift();
            if (t && !uploadedTex.has(t)) {
              renderer.initTexture(t);
              uploadedTex.add(t);
            }
          }
          return;
        }
        if (lookQueue.length > 0) {
          const lookId = lookQueue.shift();
          if (!warmedLooks.has(lookId)) {
            const info = warmFishLook(lookId, 1);
            warmedLooks.add(lookId);
            status.warmedCount = warmedLooks.size;
            for (const t of info.textures) enqueueTex(t);
          }
          status.looksDone = spotLooks.length - lookQueue.length;
          return;
        }
        stage = 'compile-main';
        status.stage = stage;
        return;
      }

      if (stage === 'compile-main') {
        compileMainAsync(gen);
        return;
      }

      if (stage === 'compile-reveal') {
        compileRevealAsync(gen);
      }
    }
  };
}
