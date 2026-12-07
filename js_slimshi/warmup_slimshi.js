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
import { buildFish, warmFishLook } from './fish_slimshi.js';
import * as customTex from './customtex_slimshi.js';
import { getSeafoodTextures } from './seafood_slimshi.js';
import { buildJunk, buildShiba } from './critters_slimshi.js';
import { disposeTree } from './props_slimshi.js';
import { profile, dev } from './profile_slimshi.js';

const BIG_FIRST = new Set([
  'bluefin', 'giant', 'marlin', 'yellowtail', 'grouper',
  'blackcarp', 'bighead', 'grasscarp', 'pike', 'catfish', 'salmon',
  'mandarin', 'bass', 'seabass', 'seabream', 'skipjack', 'hairtail'
]);
const DOUBLE_POOL_LOOKS = new Set([
  'bluefin', 'giant', 'marlin', 'yellowtail',
  'blackcarp', 'pike', 'grouper', 'catfish'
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

function addBorrowedProxies(targetGroup, sourceRoot, { allowTransmission = true } = {}) {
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
      if ((o.count ?? 0) > 0 && o.instanceMatrix) {
        const im = new THREE.InstancedMesh(o.geometry, o.material, 0);
        im.instanceMatrix = o.instanceMatrix;
        im.instanceColor = o.instanceColor;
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
  const warmedRevealDraws = new Set();
  const uploadedTex = new WeakSet();

  let rtFlat = null, rtMsaa = null, rtPip = null, rtShadow = null;
  let quadGeo = null, unitGeo = null, unitInstMat = null;

  const microCam = new THREE.PerspectiveCamera(50, 1, 0.01, 100);
  microCam.position.set(0, 0, 2);
  microCam.lookAt(0, 0, 0);
  microCam.layers.enableAll();
  microCam.updateProjectionMatrix();
  microCam.updateMatrixWorld();
  const savedViewport = new THREE.Vector4();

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
  let liveRevealAnchor = null;
  let activeDrawSession = null;

  let gen = 0;
  let waitFrames = 0;
  let activeSpotKey = null;
  let spotLooks = [];
  let lookQueue = [];
  let texQueue = [];
  let stage = 'idle';
  let lastDevKey = '';

  const status = {
    spotId: null,
    stage: 'idle',
    ready: false,
    looksTotal: 0,
    looksDone: 0,
    warmedCount: 0,
    compiles: 0
  };
  const fishPoolRoot = new THREE.Group();
  fishPoolRoot.visible = false;
  fishPoolRoot.userData.keepHidden = true;
  game.scene.add(fishPoolRoot);
  const readyPool = new Map();
  const pooledFish = new Map();
  let waitCustomT = 0;

  function warmupProfile() {
    const q = engine.quality || {};
    const gpu = engine.gpuProfile || {};
    return {
      fast: !!q.fastPath,
      includeSpecialPool: true,
      includePoolWarmups: true,
      texUploadsPerTick: gpu.isSoftware ? 1 : q.fastPath ? 3 : 4,
      mainChunk: q.fastPath ? 12 : 6,
      revealBatch: q.fastPath ? 4 : 2,
      settleFrames: q.fastPath ? 1 : 3
    };
  }

  function customTexReady() {
    try {
      if (!customTex.customTexStatus) return true;
      const st = customTex.customTexStatus();
      return !st || st.ready !== false;
    } catch (_) {
      return true;
    }
  }

  function activePoolLookIds() {
    const ids = new Set(spotLooks);
    const profile = warmupProfile();
    if (profile.includeSpecialPool) {
      ids.add('bluefin');
      ids.add('giant');
    }
    return [...ids];
  }

  function poolTargetForLook(lookId) {
    return DOUBLE_POOL_LOOKS.has(lookId) ? 2 : 1;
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
    disableFrustumCull(fish.group);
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

  function ensurePoolForLooks(lookIds) {
    for (const lookId of lookIds) {
      for (let n = pooledCountForLook(lookId); n < poolTargetForLook(lookId); n++) createPooledFish(lookId);
    }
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
    readyPool.clear();
    for (const meta of pooledFish.values()) meta.stale = true;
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
    if (anchor.roots) for (const r of anchor.roots) disposeTree(r);
    if (anchor.mats) for (const m of anchor.mats) m.dispose();
  }

  function closeDrawSession() {
    if (pendingShadowCleanup) { pendingShadowCleanup(); pendingShadowCleanup = null; pendingShadowScene = null; }
    if (!activeDrawSession) return;
    for (const clean of activeDrawSession.cleanups) clean();
    activeDrawSession = null;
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
    return new Promise((resolve) => {
      function poll() {
        if (myGen !== undefined && myGen !== gen) {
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
      }
      setTimeout(poll, 10);
    });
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
    const set = new Set();
    for (const sp of Object.values(SPECIES)) {
      if (sp.where && (sp.where[spotId] || 0) > 0 && sp.look) set.add(sp.look);
    }
    if (SPECIALS.shiba && SPECIALS.shiba.where && SPECIALS.shiba.where[spotId]) set.add('bluefin');
    if (SPECIALS.lurker && SPECIALS.lurker.where && SPECIALS.lurker.where[spotId]) set.add('giant');

    // Live bait bucket & sea live-well species
    for (const [id, lot] of Object.entries(profile.baitBucket || {})) {
      if (lot && lot.n > 0 && SPECIES[id] && SPECIES[id].look) set.add(SPECIES[id].look);
    }
    if (profile.liveBait && SPECIES[profile.liveBait]) set.add(SPECIES[profile.liveBait].look);
    if (spotId === 'harbor' || spotId === 'coast') {
      for (const [id, bf] of Object.entries(BAITFISH)) {
        if ((bf.water === 'sea' || bf.water === 'both') && SPECIES[id]) set.add(SPECIES[id].look);
      }
      for (const c of profile.aquarium || []) {
        const sp = c && SPECIES[c.id];
        if (sp && sp.where && (sp.where.harbor || sp.where.coast)) set.add(sp.look);
      }
    }
    if (spotId === 'neighbor') {
      const aq = (game.spot && game.spot.fishes) || profile.aquarium || [];
      for (const c of aq) if (c && SPECIES[c.id]) set.add(SPECIES[c.id].look);
      set.add('crucian');
      set.add('carp');
    }
    if (dev.nextSpecies && SPECIES[dev.nextSpecies]) set.add(SPECIES[dev.nextSpecies].look);
    if (profile.devTarget && SPECIES[profile.devTarget.id]) set.add(SPECIES[profile.devTarget.id].look);

    const arr = [...set];
    arr.sort((a, b) => (BIG_FIRST.has(b) ? 1 : 0) - (BIG_FIRST.has(a) ? 1 : 0));
    return arr;
  }

  function scheduleSpot(spotId, force = false) {
    const spotKey = `${spotId}|${game.modeId || ''}`;
    if (!force && spotKey === activeSpotKey && stage === 'done' && liveMainAnchor && liveRevealAnchor) {
      // Time-of-day transitions emit spot-loaded on the same swim/method: only warm newly added looks
      syncDynamicLooks();
      return;
    }
    if (spotKey !== activeSpotKey) clearFishPool();
    gen++;
    closeDrawSession();
    activeSpotKey = spotKey;
    waitFrames = warmupProfile().settleFrames;
    spotLooks = looksForSpot(spotId);
    lookQueue = spotLooks.filter((l) => !warmedLooks.has(l));
    texQueue = [];

    if (engine.noTransmissionAll) engine.noTransmissionAll(game.scene);

    const extra = [];
    if (game.net && game.net.group) collectTexturesFromObject(game.net.group, extra);
    if (game.gaff && game.gaff.group) collectTexturesFromObject(game.gaff.group, extra);
    if (game.harpoon && game.harpoon.group) collectTexturesFromObject(game.harpoon.group, extra);
    if (game.reveal && game.reveal.scene) collectTexturesFromObject(game.reveal.scene, extra);
    for (const t of extra) enqueueTex(t);

    stage = 'looks';
    status.spotId = spotId;
    status.stage = stage;
    status.ready = false;
    status.looksTotal = spotLooks.length;
    status.looksDone = spotLooks.length - lookQueue.length;
  }

  let pendingMainDrawItems = [];
  let pendingShadowScene = null;
  let pendingShadowCleanup = null;

  function compileMainAsync(myGen) {
    ensureHelpers();
    if (engine.noTransmissionAll) engine.noTransmissionAll(game.scene);
    const warmProfile = warmupProfile();
    const pooledLookIds = activePoolLookIds();
    ensurePoolForLooks(pooledLookIds);
    const pooledRoots = warmProfile.includePoolWarmups ? pooledFishForLooks(pooledLookIds) : [];

    const warmScene = new THREE.Scene();
    const ownedRoots = [];
    const ownedMats = [];

    for (const lookId of spotLooks) {
      const f = buildFish(lookId);
      disableFrustumCull(f.group);
      warmScene.add(f.group);
      ownedRoots.push(f.group);
    }
    for (const jk of ALL_JUNK_KINDS) {
      const j = disableFrustumCull(buildJunk(jk));
      warmScene.add(j);
      ownedRoots.push(j);
    }
    const shiba = buildShiba();
    disableFrustumCull(shiba.group);
    warmScene.add(shiba.group);
    ownedRoots.push(shiba.group);
    const poolWarmGroups = [];
    for (const fish of pooledRoots) {
      const g = new THREE.Group();
      const proxies = addBorrowedProxies(g, fish.group, {
        allowTransmission: !!(engine.quality && engine.quality.transmission)
      });
      if (proxies.length > 0) {
        warmScene.add(g);
        poolWarmGroups.push(g);
      }
    }
    const landingGearGroups = [];
    for (const root of [game.net && game.net.group, game.gaff && game.gaff.group, game.harpoon && game.harpoon.group]) {
      if (!root) continue;
      const g = new THREE.Group();
      const proxies = addBorrowedProxies(g, root, {
        allowTransmission: !!(engine.quality && engine.quality.transmission)
      });
      if (proxies.length > 0) {
        warmScene.add(g);
        landingGearGroups.push(g);
      }
    }

    // Cover every mesh, InstancedMesh, Points and Line in game.scene (both hidden and off-frustum!)
    const borrowedMain = addBorrowedProxies(warmScene, game.scene, {
      allowTransmission: !!(engine.quality && engine.quality.transmission)
    });

    // Normal pre-pass material matching SoftGTAOPass
    const aoNorm = new THREE.MeshNormalMaterial();
    aoNorm.blending = THREE.NoBlending;
    const aoMesh = new THREE.Mesh(unitGeo, aoNorm);
    aoMesh.frustumCulled = false;
    warmScene.add(aoMesh);
    ownedMats.push(aoNorm);

    // Shadow depth scene matching WebGLShadowMap, including pooled fish materials and game lights
    const { shadowScene, mats: shadowMats, cleanShadowRig } = buildShadowWarmScene(warmScene, game.scene);

    const extraTex = [...getSeafoodTextures()];
    collectTexturesFromObject(warmScene, extraTex);
    collectTexturesFromObject(fishPoolRoot, extraTex);
    collectTexturesFromObject(shadowScene, extraTex);
    for (const t of extraTex) {
      if (!uploadedTex.has(t)) { renderer.initTexture(t); uploadedTex.add(t); }
    }

    stage = 'waiting-main';
    status.stage = stage;
    Promise.all([
      compileAsyncWithRT(warmScene, game.camera, game.scene, rtFlat, myGen),
      compileAsyncWithRT(shadowScene, game.camera, shadowScene, rtShadow, myGen)
    ]).then(() => {
      if (myGen !== gen) {
        cleanShadowRig();
        releaseAnchor({ roots: ownedRoots, mats: ownedMats });
        releaseAnchor({ roots: [], mats: shadowMats });
        return;
      }
      const prevMain = liveMainAnchor;
      const prevShadow = liveShadowAnchor;
      liveMainAnchor = { roots: ownedRoots, mats: ownedMats };
      liveShadowAnchor = { roots: [], mats: shadowMats };
      releaseAnchor(prevMain);
      releaseAnchor(prevShadow);
      purgeStaleFreeFish();

      // Build small chunked draw items for 1x1 VBO + MSAA PSO warmup
      pendingMainDrawItems = [...ownedRoots, ...poolWarmGroups, ...landingGearGroups];
      const CHUNK = warmProfile.mainChunk;
      for (let i = 0; i < borrowedMain.length; i += CHUNK) {
        const g = new THREE.Group();
        for (const p of borrowedMain.slice(i, i + CHUNK)) g.add(p);
        pendingMainDrawItems.push(g);
      }
      pendingShadowScene = shadowScene;
      pendingShadowCleanup = cleanShadowRig;

      status.compiles++;
      stage = 'compile-reveal';
      status.stage = stage;
    }).catch(() => {
      cleanShadowRig();
      releaseAnchor({ roots: ownedRoots, mats: ownedMats });
      releaseAnchor({ roots: [], mats: shadowMats });
      purgeStaleFreeFish();
      if (myGen === gen) { stage = 'compile-reveal'; status.stage = stage; }
    });
  }

  function compileRevealAsync(myGen) {
    ensureHelpers();
    if (!game.reveal || !game.reveal.scene || !game.reveal.camera) {
      startDrawWarmup([], null, null);
      return;
    }

    if (game.reveal.warmSpotLooks) game.reveal.warmSpotLooks(spotLooks, { includeShiba: true, junkKinds: ALL_JUNK_KINDS });
    const revealEnv = game.reveal.studioEnv || game.reveal.scene.environment || game.scene.environment || null;
    game.reveal.scene.environment = revealEnv;
    const warmReveal = new THREE.Scene();
    const ownedRoots = [];

    const borrowedRev = addBorrowedProxies(warmReveal, game.reveal.scene, { allowTransmission: true });

    for (const jk of ALL_JUNK_KINDS) {
      const j = disableFrustumCull(buildJunk(jk));
      warmReveal.add(j);
      ownedRoots.push(j);
    }
    const shiba = buildShiba();
    disableFrustumCull(shiba.group);
    warmReveal.add(shiba.group);
    ownedRoots.push(shiba.group);

    for (const lookId of spotLooks) {
      const f = buildFish(lookId);
      f.group.traverse((o) => {
        o.frustumCulled = false;
        if (!o.isMesh || !o.material || o.material.clearcoat === undefined) return;
        o.material.clearcoat = Math.min(o.material.clearcoat, 0.45);
        o.material.clearcoatRoughness = Math.max(o.material.clearcoatRoughness, 0.3);
        o.material.iridescence = Math.min(o.material.iridescence || 0, 0.12);
        o.material.roughness = Math.min(1, (o.material.roughness || 0.4) + 0.12);
      });
      warmReveal.add(f.group);
      ownedRoots.push(f.group);
    }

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
    const revealCompileTasks = [
      compileAsyncWithRT(warmReveal, game.reveal.camera, game.reveal.scene, rtMsaa, myGen),
      compileAsyncWithRT(postBlurScene, microCam, postBlurScene, rtFlat, myGen),
      compileAsyncWithRT(postMixScene, microCam, postMixScene, rtMsaa, myGen)
    ];
    if (rtMsaa !== rtFlat) {
      revealCompileTasks.push(compileAsyncWithRT(warmReveal, game.reveal.camera, game.reveal.scene, rtFlat, myGen));
      revealCompileTasks.push(compileAsyncWithRT(postMixScene, microCam, postMixScene, rtFlat, myGen));
    }
    Promise.all([
      ...revealCompileTasks
    ]).then(() => {
      if (myGen !== gen) {
        releaseAnchor({ roots: ownedRoots, mats: [] });
        return;
      }
      const prevRev = liveRevealAnchor;
      liveRevealAnchor = { roots: ownedRoots, mats: [] };
      releaseAnchor(prevRev);

      const revItems = [];
      if (!warmedRevealDraws.has('__base__')) {
        warmedRevealDraws.add('__base__');
        if (borrowedRev.length) {
          const g = new THREE.Group();
          for (const p of borrowedRev) g.add(p);
          revItems.push(g);
        }
        for (const r of ownedRoots) {
          if (!r.userData || !r.userData.look) revItems.push(r);
        }
      }
      for (const r of ownedRoots) {
        const lk = r.userData && r.userData.look;
        if (lk && !warmedRevealDraws.has(lk)) {
          warmedRevealDraws.add(lk);
          revItems.push(r);
        }
      }

      status.compiles++;
      startDrawWarmup(revItems, !warmedRevealDraws.has('__post__') ? (warmedRevealDraws.add('__post__'), postBlurScene) : null, postMixScene);
    }).catch(() => {
      releaseAnchor({ roots: ownedRoots, mats: [] });
      if (myGen === gen) startDrawWarmup([], null, null);
    });
  }

  function startDrawWarmup(revealItems, postBlurScene, postMixScene) {
    const sc = pendingShadowScene;
    const scClean = pendingShadowCleanup;
    pendingShadowScene = null;
    pendingShadowCleanup = null;
    closeDrawSession();

    const stageMain = new THREE.Scene();
    const stageRev = new THREE.Scene();
    const cleanups = [
      mirrorSceneEnvAndLights(stageMain, game.scene, game.camera)
    ];
    if (scClean) cleanups.push(scClean);
    if (game.reveal && game.reveal.scene) {
      game.reveal.scene.environment = game.reveal.studioEnv || game.reveal.scene.environment || game.scene.environment || null;
      cleanups.push(mirrorSceneEnvAndLights(stageRev, game.reveal.scene, game.reveal.camera));
    }

    const mainTargets = rtMsaa !== rtFlat ? [rtMsaa, rtPip, rtFlat] : [rtFlat];
    const revealTargets = rtMsaa !== rtFlat ? [rtMsaa, rtFlat] : [rtFlat];
    const tasks = [];

    if (sc) {
      tasks.push(() => {
        microRender(sc, [rtShadow]);
        if (scClean) scClean();
      });
    }
    if (postBlurScene) {
      tasks.push(() => {
        microRender(postBlurScene, [rtFlat]);
        if (postMixScene) microRender(postMixScene, revealTargets);
      });
    }
    for (const item of pendingMainDrawItems) {
      tasks.push(() => {
        stageMain.add(item);
        microRender(stageMain, mainTargets);
        stageMain.remove(item);
      });
    }
    pendingMainDrawItems = [];

    const REV_BATCH = warmupProfile().revealBatch;
    for (let i = 0; i < revealItems.length; i += REV_BATCH) {
      const slice = revealItems.slice(i, i + REV_BATCH);
      tasks.push(() => {
        for (const it of slice) stageRev.add(it);
        microRender(stageRev, revealTargets);
        for (const it of slice) stageRev.remove(it);
      });
    }

    activeDrawSession = { tasks, cleanups };
    stage = 'draw-warm';
    status.stage = stage;
  }

  function syncDynamicLooks() {
    if (!game.spot || !game.spot.id) return;
    const wanted = looksForSpot(game.spot.id);
    let added = false;
    for (const lk of wanted) {
      if (!spotLooks.includes(lk)) {
        spotLooks.push(lk);
        if (!warmedLooks.has(lk)) lookQueue.push(lk);
        added = true;
      }
    }
    if (added) {
      status.looksTotal = spotLooks.length;
      status.looksDone = spotLooks.length - lookQueue.length;
      if (stage === 'done' || stage === 'idle') {
        gen++;
        closeDrawSession();
        stage = 'looks';
        status.stage = stage;
        status.ready = false;
      }
    }
  }

  bus.on('spot-loaded', ({ spot }) => {
    if (spot && spot.id) scheduleSpot(spot.id, false);
  });

  bus.on('bucket-changed', () => {
    syncDynamicLooks();
  });

  bus.on('quality', () => {
    closeDrawSession();
    warmedRevealDraws.clear();
    releaseAnchor(liveMainAnchor); liveMainAnchor = null;
    releaseAnchor(liveShadowAnchor); liveShadowAnchor = null;
    releaseAnchor(liveRevealAnchor); liveRevealAnchor = null;
    buildRenderTargets();
    if (game.spot && game.spot.id) scheduleSpot(game.spot.id, true);
  });

  return {
    status,
    acquireFish(lookId) {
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
    },
    releaseFish(fish) {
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
    update(dt = 0.016) {
      const devKey = `${dev.nextSpecies || ''}|${(profile.devTarget && profile.devTarget.id) || ''}`;
      if (devKey !== lastDevKey) {
        lastDevKey = devKey;
        syncDynamicLooks();
      }

      if (stage === 'idle' || stage === 'done' || stage === 'waiting-main' || stage === 'waiting-reveal') return;
      if (waitFrames > 0) { waitFrames--; return; }
      if (dt > 0.036) return;

      if (stage === 'looks') {
        if (texQueue.length > 0) {
          for (let i = 0; i < warmupProfile().texUploadsPerTick && texQueue.length > 0; i++) {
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
        if (!customTexReady()) {
          waitCustomT = 0;
          stage = 'wait-customtex';
          status.stage = stage;
          return;
        }
        stage = 'compile-main';
        status.stage = stage;
        return;
      }

      if (stage === 'wait-customtex') {
        waitCustomT = (waitCustomT || 0) + (Number.isFinite(dt) ? dt : 0.016);
        if (!customTexReady() && waitCustomT < 0.65) return;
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

      if (stage === 'draw-warm') {
        if (!activeDrawSession || activeDrawSession.tasks.length === 0) {
          closeDrawSession();
          stage = 'done';
          status.stage = stage;
          status.ready = true;
          return;
        }
        const fn = activeDrawSession.tasks.shift();
        fn();
        if (activeDrawSession.tasks.length === 0) {
          closeDrawSession();
          stage = 'done';
          status.stage = stage;
          status.ready = true;
        }
      }
    }
  };
}
