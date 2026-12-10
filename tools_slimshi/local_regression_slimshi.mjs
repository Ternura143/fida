// Run with Node 22.15+ using node --test tools_slimshi/local_regression_slimshi.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Match the browser's import map using the vendored Three.js.
registerHooks({
  resolve(specifier, context, next) {
    const vendor = new URL('../vendor_slimshi/three/', import.meta.url);
    if (specifier === 'three') return next(new URL('build/three.module.js', vendor).href, context);
    if (specifier.startsWith('three/addons/')) {
      return next(new URL('examples/jsm/' + specifier.slice('three/addons/'.length), vendor).href, context);
    }
    return next(specifier, context);
  }
});

test('failed saves survive a player/dev switch and retry under their original keys', async () => {
  globalThis.location = new URL('https://game.invalid/');
  globalThis.window = new EventTarget();
  const values = new Map();
  let blocked = true;
  globalThis.localStorage = {
    getItem(key) {
      if (blocked) throw new Error('storage unavailable');
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (blocked) throw new Error('storage unavailable');
      values.set(key, value);
    }
  };
  const { profile, save, setPlayMode } = await import('../js_slimshi/profile_slimshi.js');
  const { bus } = await import('../js_slimshi/core_slimshi.js');
  let localSaves = 0;
  let cloudRequests = 0;
  bus.on('profile-saved', () => localSaves++);
  bus.on('profile-sync-requested', () => cloudRequests++);
  profile.coins = 42;
  save();
  setPlayMode(true, { live: true });
  profile.coins = 1234;
  save();
  setPlayMode(false, { live: true });
  assert.equal(profile.coins, 42);
  assert.equal(localSaves, 0);
  assert.equal(cloudRequests, 2);

  blocked = false;
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(JSON.parse(values.get('fida_profile_slimshi_v1')).coins, 42);
  assert.equal(JSON.parse(values.get('fida_profile_dev_slimshi_v1')).coins, 1234);
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(localSaves, 1);
  assert.equal(cloudRequests, 2);
});

test('forest mask samples can outlive each independently disposable scene texture', async () => {
  // The nature module also declares an image-based caustic map at import time.
  globalThis.document = { createElementNS: () => new EventTarget() };
  const { sampleForestMask, forestMaskTexture } = await import('../js_slimshi/nature_slimshi.js');
  const samples = sampleForestMask((x, z) => 12 + x / 4 + z / 6, [0, 0, 32, 32], { res: 16 });
  const first = forestMaskTexture(samples);
  const second = forestMaskTexture(samples);
  let secondDisposed = false;
  second.texture.addEventListener('dispose', () => { secondDisposed = true; });
  first.texture.dispose();
  assert.equal(secondDisposed, false);
  assert.notEqual(first.texture, second.texture);
  assert.notEqual(first.rect, second.rect);
  assert.equal(first.texture.image.data, second.texture.image.data);
  assert.equal(second.at(1, 1), samples.at(1, 1));
  second.texture.dispose();
  assert.equal(secondDisposed, true);
});

test('frame caps keep their cadence on non-divisible refresh rates and after a stall', async () => {
  const { createFrameGate } = await import('../js_slimshi/core_slimshi.js');
  for (const cap of [30, 60]) {
    for (const hz of [60, 65, 75, 90, 120, 128, 144]) {
      const gate = createFrameGate();
      let accepted = 0;
      for (let i = 0; i < hz * 10; i++) if (gate(i * 1000 / hz, cap)) accepted++;
      assert.ok(Math.abs(accepted - 10 * cap) <= 1, `${hz} Hz, cap ${cap}, accepted ${accepted}`);
      assert.equal(gate(15000, cap), true);
      assert.equal(gate(15001, cap), false);
    }
  }
});

test('disposing a swim cancels late scan fills without invalidating cached models', async () => {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { scanProp } = await import('../js_slimshi/scan_slimshi.js');
  const { disposeTree } = await import('../js_slimshi/props_slimshi.js');
  const load = GLTFLoader.prototype.load;
  let deliver;
  GLTFLoader.prototype.load = (_url, onLoad) => { deliver = onLoad; };
  try {
    const retired = scanProp('test-rock', { ground: false });
    const active = scanProp('test-rock', { ground: false });
    disposeTree(retired);
    const model = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial();
    let released = 0;
    mat.addEventListener('dispose', () => released++);
    model.add(new THREE.Mesh(new THREE.BoxGeometry(), mat));
    deliver({ scene: model });
    await Promise.resolve();
    assert.equal(retired.children.length, 0);
    assert.equal(active.children.length, 1);
    disposeTree(active);
    assert.equal(released, 0);
    assert.equal(scanProp('test-rock', { ground: false }).children.length, 1);
  } finally { GLTFLoader.prototype.load = load; }
});
