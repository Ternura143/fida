/* Per-spot fish, rig & landing shader + VBO + GPU pipeline warmup.
   When the angler enters a swim (or changes method / quality), its species geometries and
   procedural skin/fin/eye/junk textures are built incrementally in the background, uploaded
   via initTexture(), compiled asynchronously for every render pass (HDR lit scene, PIP,
   planar reflection, lightless WebGLShadowMap depth pass, studio weigh-in scene, and
   lightless RevealPass blur/mix quads), and micro-drawn into 1x1 offscreen render targets
   matching each pass's MSAA sample count so all shared VBOs and driver PSOs are resident
   before the first hook, net scoop, or weigh-in. */

import * as THREE from 'three';
import { bus } from './core_slimshi.js';
import { SPECIES, SPECIALS, JUNK, BAITFISH } from './content_slimshi.js';
import {
  buildFish,
  warmFishLook,
  prepareFishLook,
  preloadSpotFishAssets,
  fishAssetWarmStatus
} from './fish_slimshi.js';
import * as customTex from './customtex_slimshi.js';
import { SEAFOOD_LOOKS, getSeafoodTextures } from './seafood_slimshi.js';
import { buildJunk, buildShiba } from './critters_slimshi.js';
import { disposeTree } from './props_slimshi.js';
import { profile, dev, liveBaitFor } from './profile_slimshi.js';
import { optimizeLiveFishGroup, ensureSnagRing } from './modes_slimshi.js';
const SEAFOOD_POOL_LOOKS = [...new Set([
  ...Object.keys(SEAFOOD_LOOKS),
  ...Object.values(SPECIES)
    .filter((sp) => sp && (sp.seafood || sp.look === 'seafood' || SEAFOOD_LOOKS[sp.look]))
    .map((sp) => (SEAFOOD_LOOKS[sp.look] ? sp.look : (SEAFOOD_LOOKS[sp.id] ? sp.id : sp.look)))
    .filter(Boolean)
])];

const BIG_FIRST = new Set([
  'bluefin', 'giant', 'marlin', 'yellowtail', 'grouper',
  'blackcarp', 'bighead', 'grasscarp', 'pike', 'catfish', 'salmon',
  'mandarin', 'bass', 'seabass', 'seabream', 'skipjack', 'hairtail',
  ...SEAFOOD_POOL_LOOKS
]);
const ALL_JUNK_KINDS = Object.keys(JUNK);

function shadowSideOf(side) {
  if (side === THREE.FrontSide) return THREE.BackSide;
  if (side === THREE.BackSide) return THREE.FrontSide;
  return THREE.DoubleSide;
}

function collectTexturesFromObject(root, out) {
  if (!root) return;
  const push = (t) => { if (t && t.isTexture && !t.isRenderTargetTexture && !out.includes(t)) out.push(t); };
  root.traverse((o) => {
    const mats = [].concat(o.material || [], o.customDepthMaterial || [], o.customDistanceMaterial || []);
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

function disableFrustumCull(root) {
  if (!root) return root;
  root.traverse((o) => { o.frustumCulled = false; });
  return root;
}

function addBorrowedProxies(targetGroup, sourceRoot, { allowTransmission = true, fallbackInstMat = null } = {}) {
  const proxies = [];
  if (!sourceRoot) return proxies;
  sourceRoot.traverse((o) => {
    if (o === sourceRoot || !o.geometry || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => !m || m.visible === false)) return;
    if (!allowTransmission && mats.some((m) => m && m.transmission > 0)) return;
    let proxy = null;
    if (o.isPoints) {
      proxy = new THREE.Points(o.geometry, o.material);
    } else if (o.isLineSegments) {
      proxy = new THREE.LineSegments(o.geometry, o.material);
    } else if (o.isLine) {
      proxy = new THREE.Line(o.geometry, o.material);
    } else if (o.isInstancedMesh) {
      const hasLiveInstances = (o.count ?? 0) > 0 && o.instanceMatrix && o.instanceMatrix.count > 0;
      const instMat = hasLiveInstances ? o.instanceMatrix : fallbackInstMat;
      if (instMat) {
        const im = new THREE.InstancedMesh(o.geometry, o.material, 0);
        im.instanceMatrix = instMat;
        im.instanceColor = (o.instanceColor && o.instanceColor.count > 0) ? o.instanceColor : null;
        im.count = 1;
        im.castShadow = !!o.castShadow;
        im.receiveShadow = !!o.receiveShadow;
        proxy = im;
      }
    } else if (o.isMesh) {
      const m = new THREE.Mesh(o.geometry, o.material);
      m.castShadow = !!o.castShadow;
      m.receiveShadow = !!o.receiveShadow;
      proxy = m;
    }
    if (proxy) {
      proxy.frustumCulled = false;
      targetGroup.add(proxy);
      proxies.push(proxy);
    }
  });
  return proxies;
}

function makeUnitGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
  g.userData.shared = true;
  return g;
}

export function createWarmup(game, engine) {
  const { renderer } = engine;
  const warmedLooks = new Set();
  const uploadedTex = new WeakSet();

  let rtFlat = null, rtMsaa = null, rtPip = null, rtShadow = null;
  let quadGeo = null, unitGeo = null, unitInstMat = null;

  const microCam = new THREE.PerspectiveCamera(50, 1, 0.01, 100);
  microCam.position.set(0, 0, 2);
  microCam.lookAt(0, 0, 0);
  microCam.layers.enableAll();
  microCam.updateProjectionMatrix();
  microCam.updateMatrixWorld();
  const compileCam = new THREE.PerspectiveCamera(50, 1, 0.03, 6000);
  compileCam.layers.enableAll();
  const savedViewport = new THREE.Vector4();
  const bakeForward = new THREE.Vector3();
  const bakeRight = new THREE.Vector3();
  const bakeUp = new THREE.Vector3();
  const bakeBase = new THREE.Vector3();
  const BAKE_WORLD_UP = new THREE.Vector3(0, 1, 0);

  function buildRenderTargets() {
    if (rtMsaa && rtMsaa !== rtFlat) rtMsaa.dispose();
    if (rtPip && rtPip !== rtFlat) rtPip.dispose();
    if (rtFlat) rtFlat.dispose();
    if (rtShadow) rtShadow.dispose();
    const msaa = (engine.quality && engine.quality.msaa) || 0;
    rtFlat = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    rtMsaa = msaa > 0 ? new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: msaa }) : rtFlat;
    rtPip = rtFlat;
    rtShadow = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  }
  buildRenderTargets();

  function ensureHelpers() {
    if (!quadGeo) {
      quadGeo = new THREE.PlaneGeometry(2, 2);
      quadGeo.userData.shared = true;
    }
    if (!unitGeo) unitGeo = makeUnitGeo();
    if (!unitInstMat) {
      const arr = new Float32Array(16);
      arr[0] = arr[5] = arr[10] = arr[15] = 1;
      unitInstMat = new THREE.InstancedBufferAttribute(arr, 16);
    }
  }

  // Keep compiled materials alive (usedTimes >= 1) for the active swim so Three.js never evicts programs
  let liveMainAnchor = null;
  let liveShadowAnchor = null;
  let pendingCompile = null;
  let activeDrawSession = null;
  let liveBakeTask = null;

  let gen = 0;
  let waitFrames = 0;
  let activeSpotKey = null;
  let spotLooks = [];
  let lookQueue = [];
  let backgroundLooks = [];
  let lookWork = null;
  let texQueue = [];
  let stage = 'idle';
  let lastLoadout = '';
  let auxiliaryWork = prepareAuxiliaryItems();

  const status = {
    spotId: null,
    stage: 'idle',
    ready: false,
    looksTotal: 0,
    looksDone: 0,
    bakeTotal: 0,
    bakeDone: 0,
    warmedCount: 0,
    compiles: 0
  };
  const fishPoolRoot = new THREE.Group();
  fishPoolRoot.visible = false;
  fishPoolRoot.userData.keepHidden = true;
  game.scene.add(fishPoolRoot);
  if (game && game._liveFishPoolMisses == null) game._liveFishPoolMisses = 0;
  const readyPool = new Map();
  const pooledFish = new Map();
  let waitCustomT = 0;
  let waitScansT = 0;

  function warmupProfile() {
    const q = engine.quality || {};
    const gpu = engine.gpuProfile || {};
    return {
      texUploadsPerTick: gpu.isSoftware ? 1 : q.fastPath ? 3 : 4,
      revealBatch: q.fastPath ? 4 : 2
    };
  }

  function customTexReady() {
    try {
      const st = customTex.customTexStatus ? customTex.customTexStatus() : null;
      const fishSt = fishAssetWarmStatus ? fishAssetWarmStatus() : null;
      const customReady = !st || st.ready !== false;
      const fishReady = !fishSt || fishSt.ready !== false;
      return customReady && fishReady;
    } catch (_) {
      return true;
    }
  }

  function spotScansReady() {
    const st = game && game.scanWarmStatus;
    return !st || st.ready !== false;
  }

  function pooledCountForLook(lookId) {
    let n = 0;
    for (const meta of pooledFish.values()) {
      if (meta.lookId === lookId && !meta.stale) n++;
    }
    return n;
  }

  function resetPooledFish(fish) {
    if (!fish || !fish.group) return;
    const g = fish.group;
    g.visible = false;
    g.position.set(0, -9999, 0);
    g.rotation.set(0, 0, 0);
    g.scale.setScalar(1);
    if (g.userData) g.userData._shadowSub = false;
    g.traverse((o) => {
      if (o.isMesh && o.userData && o.userData.silhouetteCaster !== undefined) {
        o.castShadow = o.userData.silhouetteCaster === true;
      }
    });
    try {
      if (fish.animate) fish.animate(0, { speed: 0, struggle: 0, bend: 0 });
    } catch (_) {}
    g.updateMatrixWorld(true);
  }

  function stashPooledFish(fish) {
    if (!fish || !fish.group) return;
    resetPooledFish(fish);
    if (fish.group.parent !== fishPoolRoot) fishPoolRoot.add(fish.group);
  }

  function createPooledFish(lookId) {
    const fish = buildFish(lookId);
    optimizeLiveFishGroup(fish.group);
    pooledFish.set(fish, { lookId, busy: false, stale: false });
    stashPooledFish(fish);
    let list = readyPool.get(lookId);
    if (!list) {
      list = [];
      readyPool.set(lookId, list);
    }
    list.push(fish);
    return fish;
  }

  function ensurePooledShiba() {
    for (const [item, meta] of pooledFish.entries()) {
      if (meta.lookId === '__shiba' && !meta.stale) return item;
    }
    const shiba = buildShiba();
    disableFrustumCull(shiba.group);
    optimizeLiveFishGroup(shiba.group);
    pooledFish.set(shiba, { lookId: '__shiba', busy: false, stale: false, permanent: true });
    stashPooledFish(shiba);
    let list = readyPool.get('__shiba');
    if (!list) {
      list = [];
      readyPool.set('__shiba', list);
    }
    if (!list.includes(shiba)) list.push(shiba);
    return shiba;
  }

  function ensurePooledJunk(jk) {
    const key = `__junk:${jk}`;
    for (const [item, meta] of pooledFish.entries()) {
      if (meta.lookId === key && !meta.stale) return item;
    }
    const jg = disableFrustumCull(buildJunk(jk));
    jg.traverse((o) => { o.userData = o.userData || {}; o.userData.noAO = true; });
    const item = { group: jg, animate() {}, junk: true, junkKind: jk };
    pooledFish.set(item, { lookId: key, busy: false, stale: false, permanent: true });
    stashPooledFish(item);
    let list = readyPool.get(key);
    if (!list) {
      list = [];
      readyPool.set(key, list);
    }
    if (!list.includes(item)) list.push(item);
    return item;
  }

  function pooledFishForLooks(lookIds) {
    const wanted = new Set(lookIds);
    const out = [];
    for (const [fish, meta] of pooledFish.entries()) {
      if (!meta.stale && wanted.has(meta.lookId)) out.push(fish);
    }
    return out;
  }

  function clearFishPool() {
    for (const [key] of readyPool.entries()) {
      if (key === '__shiba' || (typeof key === 'string' && key.startsWith('__junk:'))) continue;
      readyPool.delete(key);
    }
    for (const meta of pooledFish.values()) {
      if (meta.permanent) continue;
      meta.stale = true;
    }
  }

  function purgeStaleFreeFish() {
    for (const [fish, meta] of pooledFish.entries()) {
      if (!meta.stale || meta.busy) continue;
      if (fish.group.parent) fish.group.parent.remove(fish.group);
      disposeTree(fish.group);
      pooledFish.delete(fish);
    }
  }

  function releaseAnchor(anchor) {
    if (!anchor) return;
    for (const material of anchor) material.dispose();
  }

  function closeDrawSession() {
    if (liveBakeTask && liveBakeTask.cleanup) {
      try { liveBakeTask.cleanup(); } catch (_) { /* ignore */ }
      liveBakeTask = null;
    }
    if (game) game.liveBakePip = false;
    if (!activeDrawSession) return;
    activeDrawSession = null;
    if (game) game.liveBakeActive = false;
    if (game.reveal && game.reveal.endWarmBake) game.reveal.endWarmBake();
  }

  function compileAsyncWithRT(sceneToCompile, camera, targetScene, rt, myGen) {
    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    let materials;
    try {
      materials = renderer.compile(sceneToCompile, camera, targetScene);
    } finally {
      renderer.setRenderTarget(prevRT);
    }
    if (!materials || materials.size === 0 || !renderer.properties) return Promise.resolve(sceneToCompile);
    const tPoll0 = performance.now();
    return new Promise((resolve) => {
      function poll() {
        try {
          if ((myGen !== undefined && myGen !== gen) || (performance.now() - tPoll0 >= 2400)) {
            materials.clear();
            resolve(sceneToCompile);
            return;
          }
          materials.forEach((mat) => {
            const mp = renderer.properties.get(mat);
            const prog = mp && mp.currentProgram;
            if (!prog || typeof prog.isReady !== 'function' || prog.isReady()) {
              materials.delete(mat);
            }
          });
          if (materials.size === 0) resolve(sceneToCompile);
          else setTimeout(poll, 10);
        } catch (_) {
          materials.clear();
          resolve(sceneToCompile);
        }
      }
      setTimeout(poll, 10);
    });
  }

  function finishCompilation(tasks, generation, finish, failed) {
    Promise.all(tasks).then(() => {
      if (generation === gen && !game.warmingCurtain && game.isActiveAction()) {
        pendingCompile = () => { try { finish(); } catch (_) { failed(); } };
      } else finish();
    }).catch(failed);
  }

  function resumeCompilation() {
    const finish = pendingCompile;
    pendingCompile = null;
    finish?.();
  }

  function microRender(sceneToDraw, targets) {
    const prevRT = renderer.getRenderTarget();
    if (prevRT === null) renderer.getViewport(savedViewport);
    const prevAC = renderer.autoClear;
    const prevSA = renderer.shadowMap.autoUpdate;
    const prevSN = renderer.shadowMap.needsUpdate;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    try {
      for (const rt of targets) {
        renderer.setRenderTarget(rt);
        renderer.setViewport(0, 0, 1, 1);
        renderer.render(sceneToDraw, microCam);
      }
    } finally {
      renderer.autoClear = prevAC;
      renderer.shadowMap.autoUpdate = prevSA;
      renderer.shadowMap.needsUpdate = prevSN;
      renderer.setRenderTarget(prevRT);
      if (prevRT === null) renderer.setViewport(savedViewport);
    }
  }

  function mirrorSceneEnvAndLights(dstScene, srcScene, camera) {
    dstScene.fog = srcScene.fog || null;
    dstScene.environment = srcScene.environment || null;
    if (srcScene.environmentIntensity !== undefined) dstScene.environmentIntensity = srcScene.environmentIntensity;
    const shadowClones = [];
    srcScene.traverseVisible((o) => {
      if (!o.isLight || (camera && !o.layers.test(camera.layers))) return;
      let clone = null;
      if (o.isDirectionalLight) {
        clone = new THREE.DirectionalLight(o.color, o.intensity);
        clone.position.copy(o.position);
      } else if (o.isHemisphereLight) {
        clone = new THREE.HemisphereLight(o.color, o.groundColor, o.intensity);
      } else if (o.isPointLight) {
        clone = new THREE.PointLight(o.color, o.intensity, o.distance, o.decay);
        clone.position.copy(o.position);
      } else if (o.isSpotLight) {
        clone = new THREE.SpotLight(o.color, o.intensity, o.distance, o.angle, o.penumbra, o.decay);
        clone.position.copy(o.position);
      } else if (o.isAmbientLight) {
        clone = new THREE.AmbientLight(o.color, o.intensity);
      } else if (o.isLightProbe) {
        clone = o.clone();
      }
      if (clone) {
        if (o.castShadow && clone.shadow) {
          clone.castShadow = true;
          clone.shadow.map = (o.shadow && o.shadow.map) || rtShadow;
          shadowClones.push(clone);
        }
        dstScene.add(clone);
      }
    });
    return () => {
      for (const l of shadowClones) if (l.shadow) l.shadow.map = null;
      dstScene.clear();
      dstScene.environment = null;
      dstScene.fog = null;
    };
  }

  function buildShadowWarmScene(sourceRoot, lightSource = sourceRoot) {
    ensureHelpers();
    const shadowScene = new THREE.Scene();
    const mats = [];
    const seenAlpha = new Set();

    const addInst = (geo, mat) => {
      const im = new THREE.InstancedMesh(geo, mat, 0);
      im.instanceMatrix = unitInstMat;
      im.count = 1;
      im.frustumCulled = false;
      shadowScene.add(im);
    };

    // WebGLShadowMap renders with scene = null (_emptyScene -> fog: null, environment: null)
    // while currentRenderState retains game.scene's lights & shadows!
    const cleanShadowRig = lightSource ? mirrorSceneEnvAndLights(shadowScene, lightSource, game.camera) : () => {};
    shadowScene.fog = null;
    shadowScene.environment = null;

    // Built-in WebGLShadowMap depth variants
    for (const side of [THREE.BackSide, THREE.DoubleSide, THREE.FrontSide]) {
      const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side });
      const m = new THREE.Mesh(unitGeo, dm);
      m.frustumCulled = false;
      shadowScene.add(m);
      if (side !== THREE.FrontSide) addInst(unitGeo, dm);
      mats.push(dm);
    }

    if (sourceRoot) {
      sourceRoot.traverse((o) => {
        if (!o.castShadow || !o.geometry) return;
        if (o.customDepthMaterial) {
          if (o.isInstancedMesh) addInst(o.geometry, o.customDepthMaterial);
          else {
            const m = new THREE.Mesh(o.geometry, o.customDepthMaterial);
            m.frustumCulled = false;
            shadowScene.add(m);
          }
          return;
        }
        const list = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const mat of list) {
          if (!mat || !(mat.alphaTest > 0) || !(mat.map || mat.alphaMap)) continue;
          const sSide = shadowSideOf(mat.side);
          const key = `${mat.map ? mat.map.uuid : ''}|${mat.alphaMap ? mat.alphaMap.uuid : ''}|${sSide}|${o.isInstancedMesh ? 1 : 0}`;
          if (seenAlpha.has(key)) continue;
          seenAlpha.add(key);
          const dm = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: mat.map || null,
            alphaMap: mat.alphaMap || null,
            alphaTest: mat.alphaTest,
            side: sSide
          });
          if (o.isInstancedMesh) addInst(o.geometry, dm);
          else {
            const m = new THREE.Mesh(o.geometry, dm);
            m.frustumCulled = false;
            shadowScene.add(m);
          }
          mats.push(dm);
        }
      });
    }
    return { shadowScene, mats, cleanShadowRig };
  }

  function enqueueTex(t) {
    if (t && t.isTexture && !t.isRenderTargetTexture && !uploadedTex.has(t) && !texQueue.includes(t)) {
      texQueue.push(t);
    }
  }

  function looksForSpot(spotId) {
    const mode = game.modeId;
    const liveBait = liveBaitFor(mode);
    const score = (id, sp) => {
      let preference;
      if (liveBait) preference = BAITFISH[liveBait].eats[id];
      else if (mode === 'tai') preference = sp.bait?.[profile.bait];
      else if (mode === 'fly') preference = sp.fly?.[profile.fly];
      else if (mode === 'ice') preference = sp.ice?.jig;
      else preference = sp.lure?.[mode === 'sea' ? 'jig' : profile.lure];
      return sp.where[spotId] * (preference || 0.03);
    };
    const local = Object.entries(SPECIES).filter(([, sp]) => sp.where?.[spotId] > 0);
    local.sort(([a, sa], [b, sb]) => score(b, sb) - score(a, sa));
    const looks = [...new Set(local.map(([, sp]) => sp.look))];
    // Cover common first catches and explicit targets before the curtain lifts.
    const first = new Set(looks.slice(0, 7));
    for (const id of [liveBait, dev.nextSpecies, profile.devTarget?.id]) {
      if (SPECIES[id]) first.add(SPECIES[id].look);
    }
    if (SPECIALS.shiba.where[spotId]) first.add('bluefin');
    if (SPECIALS.lurker.where[spotId]) first.add('giant');
    if (spotId === 'neighbor') {
      first.add('crucian'); first.add('carp');
      for (const c of game.spot?.fishes || profile.aquarium || []) {
        if (SPECIES[c.id]) first.add(SPECIES[c.id].look);
      }
    }
    return { first: [...first], later: looks.filter(look => !first.has(look)) };
  }

  let activeSpot = null;
  function scheduleSpot(spotId, force = false) {
    const spotKey = `${spotId}|${game.modeId || ''}`;
    if (!force && activeSpot === game.spot && activeSpotKey === spotKey) return;
    if (activeSpot?.id !== spotId) clearFishPool();
    activeSpot = game.spot;
    lookWork?.return();
    lookWork = null;
    gen++;
    resumeCompilation(); // the previous generation now only releases its resources
    closeDrawSession();
    activeSpotKey = spotKey;
    waitFrames = 1;
    const looks = looksForSpot(spotId);
    spotLooks = looks.first;
    lookQueue = [...spotLooks];
    backgroundLooks = looks.later;
    texQueue = [];
    waitCustomT = 0;
    waitScansT = 0;
    preloadSpotFishAssets(spotLooks);

    ensureSnagRing(game);
    if (engine.noTransmissionAll) engine.noTransmissionAll(game.scene);

    const extra = [];
    if (game.net && game.net.group) collectTexturesFromObject(game.net.group, extra);
    if (game.gaff && game.gaff.group) collectTexturesFromObject(game.gaff.group, extra);
    if (game.harpoon && game.harpoon.group) collectTexturesFromObject(game.harpoon.group, extra);
    if (game.fx && game.scene) collectTexturesFromObject(game.scene, extra);
    if (game.reveal && game.reveal.scene) collectTexturesFromObject(game.reveal.scene, extra);
    for (const t of extra) enqueueTex(t);

    stage = 'looks';
    status.spotId = spotId;
    status.stage = stage;
    status.ready = false;
    status.looksTotal = lookQueue.length;
    status.looksDone = 0;
    status.bakeTotal = 0;
    status.bakeDone = 0;
  }


  function syncCompileCamera() {
    if (game.camera) {
      compileCam.position.copy(game.camera.position);
      compileCam.quaternion.copy(game.camera.quaternion);
      compileCam.fov = game.camera.fov;
      compileCam.aspect = game.camera.aspect;
      compileCam.near = game.camera.near;
      compileCam.far = game.camera.far;
      compileCam.updateProjectionMatrix();
      compileCam.updateMatrixWorld();
    }
    compileCam.layers.enableAll();
    return compileCam;
  }

  function compileMainAsync(myGen) {
    ensureHelpers();
    ensureSnagRing(game);
    if (engine.noTransmissionAll) engine.noTransmissionAll(game.scene);
    const pooledLookIds = spotLooks;
    const pooledRoots = pooledFishForLooks(pooledLookIds);

    const warmScene = new THREE.Scene();
    const ownedMats = [];

    const allowTx = !!(engine.quality && engine.quality.transmission);
    for (const jk of ALL_JUNK_KINDS) {
      const junkItem = ensurePooledJunk(jk);
      const g = new THREE.Group();
      const proxies = addBorrowedProxies(g, junkItem.group, {
        allowTransmission: allowTx,
        fallbackInstMat: unitInstMat
      });
      if (proxies.length > 0) warmScene.add(g);
    }
    const shiba = ensurePooledShiba();
    {
      const g = new THREE.Group();
      const proxies = addBorrowedProxies(g, shiba.group, {
        allowTransmission: allowTx,
        fallbackInstMat: unitInstMat
      });
      if (proxies.length > 0) warmScene.add(g);
    }
    for (const fish of pooledRoots) {
      const g = new THREE.Group();
      const proxies = addBorrowedProxies(g, fish.group, {
        allowTransmission: allowTx,
        fallbackInstMat: unitInstMat
      });
      if (proxies.length > 0) {
        warmScene.add(g);
      }
    }
    for (const root of [
      game.net && game.net.group,
      game.gaff && game.gaff.group,
      game.harpoon && game.harpoon.group,
      game._snagRing && game._snagRing.group
    ]) {
      if (!root) continue;
      const g = new THREE.Group();
      const proxies = addBorrowedProxies(g, root, {
        allowTransmission: allowTx,
        fallbackInstMat: unitInstMat
      });
      if (proxies.length > 0) {
        warmScene.add(g);
      }
    }

    // The curtain renders the swim from five real camera angles. The offscreen draws
    // only need the catch and landing equipment that are hidden during that sweep.

    // Normal pre-pass material matching SoftGTAOPass
    const aoNorm = new THREE.MeshNormalMaterial();
    aoNorm.blending = THREE.NoBlending;
    const aoMesh = new THREE.Mesh(unitGeo, aoNorm);
    aoMesh.frustumCulled = false;
    warmScene.add(aoMesh);
    ownedMats.push(aoNorm);

    const cleanMainRig = mirrorSceneEnvAndLights(warmScene, game.scene, game.camera);
    // Shadow depth scene matching WebGLShadowMap, including pooled fish materials and game lights
    const { shadowScene, mats: shadowMats, cleanShadowRig } = buildShadowWarmScene(warmScene, game.scene);

    const extraTex = [...getSeafoodTextures()];
    collectTexturesFromObject(warmScene, extraTex);
    collectTexturesFromObject(fishPoolRoot, extraTex);
    collectTexturesFromObject(shadowScene, extraTex);
    for (const t of extraTex) {
      if (!uploadedTex.has(t)) { renderer.initTexture(t); uploadedTex.add(t); }
    }

    const camAll = syncCompileCamera();
    const mainMsaaRT = (engine.composer && engine.composer.readBuffer) || rtMsaa;
    const mainCompileTasks = [
      compileAsyncWithRT(warmScene, camAll, game.scene, mainMsaaRT, myGen),
      compileAsyncWithRT(shadowScene, camAll, shadowScene, rtShadow, myGen)
    ];
    if (mainMsaaRT.samples > 0) {
      mainCompileTasks.push(compileAsyncWithRT(warmScene, camAll, game.scene, rtFlat, myGen));
    }

    stage = 'waiting-main';
    status.stage = stage;
    finishCompilation(mainCompileTasks, myGen, () => {
      if (myGen !== gen) {
        cleanMainRig();
        cleanShadowRig();
        releaseAnchor(ownedMats);
        releaseAnchor(shadowMats);
        return;
      }
      try {
        microRender(warmScene, rtMsaa !== rtFlat ? [rtMsaa, rtFlat] : [rtFlat]);
        microRender(shadowScene, [rtShadow]);
      } catch (_) { /* ignore microRender edge cases */ }
      cleanMainRig();
      cleanShadowRig();

      const prevMain = liveMainAnchor;
      const prevShadow = liveShadowAnchor;
      liveMainAnchor = ownedMats;
      liveShadowAnchor = shadowMats;
      releaseAnchor(prevMain);
      releaseAnchor(prevShadow);
      purgeStaleFreeFish();

      status.compiles++;
      stage = 'compile-reveal';
      status.stage = stage;
    }, () => {
      cleanMainRig();
      cleanShadowRig();
      releaseAnchor(ownedMats);
      releaseAnchor(shadowMats);
      purgeStaleFreeFish();
      if (myGen === gen) { stage = 'compile-reveal'; status.stage = stage; }
    });
  }

  function compileRevealAsync(myGen) {
    ensureHelpers();
    if (!game.reveal || !game.reveal.scene || !game.reveal.camera) {
      stage = 'wait-assets';
      status.stage = stage;
      return;
    }

    const allRevealLooks = spotLooks;
    if (game.reveal.warmSpotLooks) {
      game.reveal.warmSpotLooks(allRevealLooks, { includeShiba: true, junkKinds: ALL_JUNK_KINDS });
    }
    const revealEnv = game.reveal.studioEnv || game.reveal.scene.environment || game.scene.environment || null;
    game.reveal.scene.environment = revealEnv;
    const warmReveal = new THREE.Scene();

    addBorrowedProxies(warmReveal, game.reveal.scene, { allowTransmission: true, fallbackInstMat: unitInstMat });
    const cleanRevRig = mirrorSceneEnvAndLights(warmReveal, game.reveal.scene, game.reveal.camera);

    // Lightless, fogless post-processing scene matching FullScreenQuad (0 lights!)
    const postBlurScene = new THREE.Scene();
    const postMixScene = new THREE.Scene();
    if (game.reveal.pass) {
      if (game.reveal.pass.blurMat) {
        const bm = new THREE.Mesh(quadGeo, game.reveal.pass.blurMat);
        bm.frustumCulled = false;
        postBlurScene.add(bm);
      }
      if (game.reveal.pass.mixMat) {
        const mm = new THREE.Mesh(quadGeo, game.reveal.pass.mixMat);
        mm.frustumCulled = false;
        postMixScene.add(mm);
      }
    }

    const extraTex = [];
    collectTexturesFromObject(warmReveal, extraTex);
    for (const t of extraTex) {
      if (!uploadedTex.has(t)) { renderer.initTexture(t); uploadedTex.add(t); }
    }

    stage = 'waiting-reveal';
    status.stage = stage;
    const revMsaaRT = (engine.composer && engine.composer.writeBuffer) || rtMsaa;
    const revealCompileTasks = [
      compileAsyncWithRT(warmReveal, game.reveal.camera, game.reveal.scene, revMsaaRT, myGen),
      compileAsyncWithRT(postBlurScene, microCam, postBlurScene, rtFlat, myGen),
      compileAsyncWithRT(postMixScene, microCam, postMixScene, revMsaaRT, myGen)
    ];
    if (revMsaaRT.samples > 0) {
      revealCompileTasks.push(compileAsyncWithRT(warmReveal, game.reveal.camera, game.reveal.scene, rtFlat, myGen));
      revealCompileTasks.push(compileAsyncWithRT(postMixScene, microCam, postMixScene, rtFlat, myGen));
    }
    finishCompilation(revealCompileTasks, myGen, () => {
      if (myGen !== gen) {
        cleanRevRig();
        return;
      }
      try {
        microRender(warmReveal, rtMsaa !== rtFlat ? [rtMsaa, rtFlat] : [rtFlat]);
        microRender(postBlurScene, [rtFlat]);
        microRender(postMixScene, rtMsaa !== rtFlat ? [rtMsaa, rtFlat] : [rtFlat]);
      } catch (_) { /* ignore microRender edge cases */ }
      cleanRevRig();

      status.compiles++;
      stage = 'wait-assets';
      status.stage = stage;
    }, () => {
      cleanRevRig();
      if (myGen === gen) {
        stage = 'wait-assets';
        status.stage = stage;
      }
    });
  }

  function captureObjectState(root) {
    const childVis = [];
    if (root && root.traverse) {
      root.traverse((o) => { if (o !== root) childVis.push([o, o.visible]); });
    }
    return {
      parent: root.parent || null,
      visible: root.visible,
      childVis,
      keepHidden: !!(root.userData && root.userData.keepHidden),
      position: root.position.clone(),
      quaternion: root.quaternion.clone(),
      scale: root.scale.clone()
    };
  }

  function restoreObjectState(root, saved) {
    if (!root || !saved) return;
    if (root.parent && root.parent !== saved.parent) root.parent.remove(root);
    if (saved.parent && root.parent !== saved.parent) saved.parent.add(root);
    else if (!saved.parent && root.parent) root.parent.remove(root);
    root.visible = saved.visible;
    if (Array.isArray(saved.childVis)) {
      for (const [o, vis] of saved.childVis) o.visible = vis;
    }
    if (root.userData) root.userData.keepHidden = saved.keepHidden;
    root.position.copy(saved.position);
    root.quaternion.copy(saved.quaternion);
    root.scale.copy(saved.scale);
    root.updateMatrixWorld(true);
  }

  function poseMainBakeRoot(root, idx, total, scale = 0.16, lift = 0, frameIdx = 0, frameTotal = 1) {
    if (!root || !game.camera) return;
    game.camera.getWorldDirection(bakeForward).normalize();
    bakeRight.crossVectors(bakeForward, BAKE_WORLD_UP).normalize();
    if (bakeRight.lengthSq() < 1e-6) bakeRight.set(1, 0, 0);
    bakeUp.crossVectors(bakeRight, bakeForward).normalize();
    const x = total > 1 ? ((idx / Math.max(1, total - 1)) - 0.5) * 0.62 : 0;
    const y = (idx % 2 === 0 ? 0.02 : -0.015) + lift;
    bakeBase.copy(game.camera.position)
      .addScaledVector(bakeForward, 2.2)
      .addScaledVector(bakeRight, x)
      .addScaledVector(bakeUp, -0.10 + y);
    root.visible = true;
    if (root.userData) root.userData.keepHidden = false;
    root.position.copy(bakeBase);
    root.quaternion.copy(game.camera.quaternion);
    root.rotateY(Math.PI * 0.5 + x * 0.22 + (frameIdx - frameTotal * 0.5) * 0.04);
    root.rotateZ((idx % 2 === 0 ? 1 : -1) * 0.08);
    root.scale.setScalar(scale);
    root.traverse((o) => {
      o.frustumCulled = false;
      o.visible = true;
      if (o.isMesh && o.userData && typeof o.userData.silhouetteCaster === 'boolean') {
        o.castShadow = o.userData.silhouetteCaster;
      }
    });
    root.updateMatrixWorld(true);
  }

  function makePooledFishBakeTask(lookIds, frameIdx, frameTotal) {
    const held = [];
    return {
      prepare() {
        let idx = 0;
        if (frameIdx === 0) game.liveBakePip = true;
        for (const lookId of lookIds) {
          const fish = acquireFish(lookId);
          if (!fish || !fish.group) continue;
          held.push(fish);
          game.scene.add(fish.group);
          poseMainBakeRoot(fish.group, idx++, Math.max(1, lookIds.length), BIG_FIRST.has(lookId) ? 0.13 : 0.16, 0, frameIdx, frameTotal);
          if (fish.animate) fish.animate(game.time, { speed: 0.32, bend: (idx - 1.5) * 0.12, struggle: 0.06 });
        }
        if (game.reveal && game.reveal.endWarmBake) game.reveal.endWarmBake();
      },
      cleanup() {
        game.liveBakePip = false;
        while (held.length) releaseFish(held.pop());
      }
    };
  }

  function makeStaticBakeTask(entries, frameIdx, frameTotal) {
    const restores = [];
    return {
      prepare() {
        let idx = 0;
        for (const entry of entries) {
          if (!entry || !entry.root) continue;
          restores.push({ root: entry.root, saved: captureObjectState(entry.root) });
          if (entry.root.parent !== game.scene) game.scene.add(entry.root);
          poseMainBakeRoot(entry.root, idx++, Math.max(1, entries.length), entry.scale || 0.16, entry.lift || 0, frameIdx, frameTotal);
          if (entry.animate) entry.animate();
        }
        if (game.reveal && game.reveal.endWarmBake) game.reveal.endWarmBake();
      },
      cleanup() {
        while (restores.length) {
          const { root, saved } = restores.pop();
          restoreObjectState(root, saved);
        }
      }
    };
  }

  function makeRevealBakeTask(lookIds, frameIdx, frameTotal) {
    const held = [];
    return {
      prepare() {
        if (!game.reveal || !game.reveal.acquireWarmFishItem || !game.reveal.beginWarmBake) return;
        for (const lookId of lookIds) {
          const item = game.reveal.acquireWarmFishItem(lookId);
          if (item) held.push(item);
        }
        game.reveal.beginWarmBake(held, frameIdx, frameTotal);
      },
      cleanup() {
        if (game.reveal && game.reveal.endWarmBake) game.reveal.endWarmBake();
        while (held.length) {
          const item = held.pop();
          if (game.reveal && game.reveal.releaseWarmItem) game.reveal.releaseWarmItem(item);
        }
      }
    };
  }

  function makeCleanBakeTask() {
    return {
      prepare() {
        if (game.reveal && game.reveal.endWarmBake) game.reveal.endWarmBake();
      },
      cleanup() {
        if (game.reveal && game.reveal.endWarmBake) game.reveal.endWarmBake();
      }
    };
  }

  function startDrawWarmup() {
    closeDrawSession();

    const tasks = [];
    const pooledLookIds = spotLooks;
    const MAIN_BATCH = 4;
    const REVEAL_BATCH = Math.max(3, warmupProfile().revealBatch * 2);

    for (let i = 0; i < pooledLookIds.length; i += MAIN_BATCH) {
      const slice = pooledLookIds.slice(i, i + MAIN_BATCH);
      tasks.push(makePooledFishBakeTask(slice, tasks.length, Math.max(1, Math.ceil(pooledLookIds.length / MAIN_BATCH))));
    }

    const staticEntries = [];
    if (game.net && game.net.group) staticEntries.push({ root: game.net.group, scale: 0.90, lift: -0.05 });
    if (game.gaff && game.gaff.group) staticEntries.push({ root: game.gaff.group, scale: 0.90, lift: -0.03 });
    if (game.harpoon && game.harpoon.group) staticEntries.push({ root: game.harpoon.group, scale: 0.86, lift: 0.02 });
    const shiba = ensurePooledShiba();
    staticEntries.push({ root: shiba.group, scale: 0.24, lift: -0.04, animate: () => shiba.animate(game.time) });
    for (const jk of ALL_JUNK_KINDS) {
      const junkItem = ensurePooledJunk(jk);
      staticEntries.push({ root: junkItem.group, scale: 0.20, lift: -0.10 });
    }
    for (let i = 0; i < staticEntries.length; i += MAIN_BATCH) {
      tasks.push(makeStaticBakeTask(staticEntries.slice(i, i + MAIN_BATCH), tasks.length, Math.max(1, Math.ceil(staticEntries.length / MAIN_BATCH))));
    }

    const revealLookIds = spotLooks;
    const revStep = Math.max(5, REVEAL_BATCH);
    for (let i = 0; i < revealLookIds.length; i += revStep) {
      const slice = revealLookIds.slice(i, i + revStep);
      tasks.push(makeRevealBakeTask(slice, i / revStep, Math.max(1, Math.ceil(revealLookIds.length / revStep))));
    }

    for (let i = 0; i < 2; i++) tasks.push(makeCleanBakeTask());

    activeDrawSession = { tasks };
    status.bakeTotal = tasks.length;
    status.bakeDone = 0;
    stage = 'live-bake';
    status.stage = stage;
  }

  function* prepareAuxiliaryItems() {
    ensurePooledShiba();
    yield;
    game.reveal?.warmSpotLooks?.([], { includeShiba: true });
    yield;
    for (const id of ALL_JUNK_KINDS) {
      ensurePooledJunk(id);
      game.reveal?.warmSpotLooks?.([], { includeShiba: false, junkKinds: [id] });
      yield;
    }
  }

  function* prepareLook(lookId, forArrival) {
    if (!warmedLooks.has(lookId)) {
      const info = yield* prepareFishLook(lookId);
      warmedLooks.add(lookId);
      status.warmedCount = warmedLooks.size;
      if (forArrival) for (const texture of info.textures) enqueueTex(texture);
      yield;
    }
    if (!forArrival) {
      if (!pooledCountForLook(lookId)) createPooledFish(lookId);
      return;
    }
    const textures = [];
    // A hooked fish can share its look with a tai approacher or two lure followers.
    const poolSize = game.modeId === 'lure' ? 3 : game.modeId === 'tai' ? 2 : 1;
    while (pooledCountForLook(lookId) < poolSize) {
      collectTexturesFromObject(createPooledFish(lookId).group, textures);
      yield;
    }
    const item = game.reveal?.ensureWarmFishItem?.(lookId);
    if (item?.holder) collectTexturesFromObject(item.holder, textures);
    for (const texture of textures) enqueueTex(texture);
  }

  function advanceLooks(queue, forArrival, deadline) {
    while (queue.length && performance.now() < deadline) {
      lookWork ??= prepareLook(queue[0], forArrival);
      if (lookWork.next().done) {
        lookWork = null;
        queue.shift();
        if (forArrival) status.looksDone++;
      }
    }
  }

  function syncDynamicLooks() {
    if (!game.spot || !activeSpotKey) return;
    const targets = looksForSpot(game.spot.id).first;
    if (targets.some(look => !spotLooks.includes(look))) scheduleSpot(game.spot.id, true);
  }

  bus.on('spot-loaded', ({ spot }) => {
    if (spot && spot.id) scheduleSpot(spot.id, false);
  });

  bus.on('bucket-changed', () => {
    syncDynamicLooks();
  });

  bus.on('quality', () => {
    closeDrawSession();
    releaseAnchor(liveMainAnchor); liveMainAnchor = null;
    releaseAnchor(liveShadowAnchor); liveShadowAnchor = null;
    buildRenderTargets();
    if (game.spot && game.spot.id) scheduleSpot(game.spot.id, true);
  });

  function acquireFish(lookId) {
    if (!lookId) return null;
    const list = readyPool.get(lookId);
    const fish = list && list.length ? list.pop() : null;
    if (!fish) return null;
    const meta = pooledFish.get(fish);
    if (!meta) return null;
    meta.busy = true;
    fish.group.visible = true;
    fish.group.position.set(0, 0, 0);
    fish.group.rotation.set(0, 0, 0);
    fish.group.scale.setScalar(1);
    if (fish.group.parent) fish.group.parent.remove(fish.group);
    fish.group.updateMatrixWorld(true);
    return fish;
  }

  function releaseFish(fish) {
    const meta = pooledFish.get(fish);
    if (!meta || !fish || !fish.group) return false;
    meta.busy = false;
    if (meta.stale) {
      if (fish.group.parent) fish.group.parent.remove(fish.group);
      disposeTree(fish.group);
      pooledFish.delete(fish);
      return true;
    }
    stashPooledFish(fish);
    let list = readyPool.get(meta.lookId);
    if (!list) {
      list = [];
      readyPool.set(meta.lookId, list);
    }
    if (!list.includes(fish)) list.push(fish);
    return true;
  }

  return {
    status,
    acquireFish,
    releaseFish,
    acquireShiba() {
      ensurePooledShiba();
      return acquireFish('__shiba');
    },
    releaseShiba(shiba) {
      return releaseFish(shiba);
    },
    acquireJunk(jk) {
      if (!jk) return null;
      ensurePooledJunk(jk);
      return acquireFish(`__junk:${jk}`);
    },
    releaseJunk(item) {
      return releaseFish(item);
    },
    warmLookNow(lookId) {
      if (!lookId || warmedLooks.has(lookId)) return;
      const info = warmFishLook(lookId, 1);
      warmedLooks.add(lookId);
      status.warmedCount = warmedLooks.size;
      for (const t of info.textures) {
        if (!uploadedTex.has(t)) { renderer.initTexture(t); uploadedTex.add(t); }
      }
    },
    update(dt = 0.016, deadline = performance.now() + (game.warmingCurtain ? 7 : 2)) {
      const loadout = `${dev.nextSpecies || ''}|${profile.devTarget?.id || ''}|${profile.bait}|${profile.lure}|${profile.fly}|${profile.liveBait || ''}`;
      if (loadout !== lastLoadout) {
        lastLoadout = loadout;
        syncDynamicLooks();
      }

      if (pendingCompile) { resumeCompilation(); return; }

      if (stage === 'live-bake' && !game.warmingCurtain) {
        closeDrawSession();
        status.bakeDone = status.bakeTotal;
        stage = 'done';
        status.stage = stage;
        status.ready = true;
        return;
      }

      if (stage === 'done') {
        if (game.sightFish?.advancePopulation(deadline)) return;
        advanceLooks(backgroundLooks, false, deadline);
        return;
      }
      if (stage === 'idle' || stage === 'waiting-main' || stage === 'waiting-reveal' || stage === 'live-bake') return;
      if (waitFrames > 0) { waitFrames--; return; }

      if (stage === 'looks') {
        if (texQueue.length > 0) {
          const uploadLimit = game.warmingCurtain ? Math.max(8, warmupProfile().texUploadsPerTick * 3) : warmupProfile().texUploadsPerTick;
          for (let i = 0; i < uploadLimit && texQueue.length && performance.now() < deadline; i++) {
            const t = texQueue.shift();
            if (t && !uploadedTex.has(t)) {
              renderer.initTexture(t);
              uploadedTex.add(t);
            }
          }
          if (texQueue.length > 0) return;
        }
        if (lookQueue.length) {
          advanceLooks(lookQueue, true, deadline);
          return;
        }
        while (auxiliaryWork && performance.now() < deadline) {
          if (auxiliaryWork.next().done) auxiliaryWork = null;
        }
        if (auxiliaryWork) return;
        if (game.sightFish?.advancePopulation(deadline)) return;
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
        return;
      }

      if (stage === 'wait-assets') {
        if (texQueue.length > 0) {
          for (let i = 0; i < warmupProfile().texUploadsPerTick * 2 && texQueue.length > 0 && performance.now() < deadline; i++) {
            const t = texQueue.shift();
            if (t && !uploadedTex.has(t)) {
              renderer.initTexture(t);
              uploadedTex.add(t);
            }
          }
          if (texQueue.length > 0) return;
        }
        if (!game.warmingCurtain) {
          stage = 'done';
          status.stage = stage;
          status.ready = true;
          return;
        }
        if (!spotScansReady() && waitScansT < 1.8) {
          stage = 'wait-scans';
          status.stage = stage;
          return;
        }
        if (!customTexReady() && waitCustomT < 1.8) {
          stage = 'wait-customtex';
          status.stage = stage;
          return;
        }
        startDrawWarmup();
        return;
      }

      if (stage === 'wait-scans') {
        if (!game.warmingCurtain) { stage = 'done'; status.stage = stage; status.ready = true; return; }
        waitScansT = (waitScansT || 0) + (Number.isFinite(dt) ? dt : 0.016);
        if (!spotScansReady() && waitScansT < 1.8) return;
        if (!customTexReady() && waitCustomT < 1.8) {
          stage = 'wait-customtex';
          status.stage = stage;
          return;
        }
        startDrawWarmup();
        return;
      }

      if (stage === 'wait-customtex') {
        if (!game.warmingCurtain) { stage = 'done'; status.stage = stage; status.ready = true; return; }
        waitCustomT = (waitCustomT || 0) + (Number.isFinite(dt) ? dt : 0.016);
        if (!customTexReady() && waitCustomT < 1.8) return;
        startDrawWarmup();
        return;
      }

    },
    beginLiveBakeFrame() {
      if (stage !== 'live-bake') return false;
      if (!activeDrawSession || !activeDrawSession.tasks || activeDrawSession.tasks.length === 0) {
        closeDrawSession();
        status.bakeDone = status.bakeTotal;
        stage = 'done';
        status.stage = stage;
        status.ready = true;
        return false;
      }
      if (liveBakeTask) return false;
      liveBakeTask = activeDrawSession.tasks.shift();
      if (!liveBakeTask || !liveBakeTask.prepare) {
        liveBakeTask = null;
        return false;
      }
      game.liveBakeActive = true;
      liveBakeTask.prepare();
      return true;
    },
    endLiveBakeFrame() {
      if (!liveBakeTask) return false;
      try {
        if (liveBakeTask.cleanup) liveBakeTask.cleanup();
      } finally {
        liveBakeTask = null;
        game.liveBakeActive = false;
      }
      const remaining = activeDrawSession && activeDrawSession.tasks ? activeDrawSession.tasks.length : 0;
      status.bakeDone = Math.max(0, (status.bakeTotal || 0) - remaining);
      if (!activeDrawSession || remaining === 0) {
        closeDrawSession();
        status.bakeDone = status.bakeTotal;
        stage = 'done';
        status.stage = stage;
        status.ready = true;
      }
      return true;
    }
  };
}
