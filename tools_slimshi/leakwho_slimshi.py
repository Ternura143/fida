"""Leak finder: which geometries and textures stay on the GPU after their swim is gone.
python leakwho_slimshi.py URL [rounds]
Hooks geometry/texture uploads (the 'dispose' listener three adds on first upload) and the
draw call that used each geometry, loads every swim `rounds` times, and prints what is still
alive but no longer in the scene, grouped by the object it was last drawn with."""
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1]; ROUNDS = int(sys.argv[2]) if len(sys.argv) > 2 else 2
CASES = [('ditch', 'tai'), ('reservoir', 'tai'), ('villa', 'tai'), ('surge', 'lure'), ('harbor', 'sea'),
         ('stream', 'fly'), ('ice', 'ice'), ('coast', 'lure'), ('neighbor', 'raid')]
HOOK = r"""
(() => {
  const F = window.__fida, T = F.THREE, r = F.engine.renderer;
  const alive = window.__alive = new Map(), texAlive = window.__texAlive = new Map(), rtAlive = window.__rtAlive = new Map();
  const rdsp = T.WebGLRenderTarget.prototype.dispose;
  T.WebGLRenderTarget.prototype.dispose = function () { rtAlive.delete(this); return rdsp.call(this); };
  const chain = (o) => { const a = []; let p = o; while (p && a.length < 6) { a.push(p.name || p.type); p = p.parent; } return a.reverse().join('/'); };
  const ael = T.EventDispatcher.prototype.addEventListener;
  T.EventDispatcher.prototype.addEventListener = function (type, fn) {
    if (type === 'dispose') {
      if (this.isBufferGeometry && !alive.has(this)) alive.set(this, { born: window.__loadTag || 'boot', who: window.__lastDraw || '' });
      if ((this.isRenderTarget || this.isWebGLRenderTarget) && !rtAlive.has(this)) rtAlive.set(this, { born: window.__loadTag || 'boot', who: this.width + 'x' + this.height + ' ' + (new Error().stack.split('\n').slice(3, 7).map((l) => l.trim().split('/').pop()).join(' < ')) });
      if (this.isTexture && !texAlive.has(this)) texAlive.set(this, { born: window.__loadTag || 'boot', who: (this.name || '') + ' ' + (this.image && (this.image.currentSrc || this.image.src || (this.image.width + 'x' + this.image.height)) || '').toString().split('/').pop() });
    }
    return ael.call(this, type, fn);
  };
  const dsp = T.BufferGeometry.prototype.dispose;
  T.BufferGeometry.prototype.dispose = function () { alive.delete(this); return dsp.call(this); };
  const tdsp = T.Texture.prototype.dispose;
  T.Texture.prototype.dispose = function () { texAlive.delete(this); return tdsp.call(this); };
  // name the scene's top-level children after their owner so the report says who leaked
  window.__nameTops = () => {
    const G = F.game, own = new Map();
    own.set(G.spot.root, 'SPOT');
    for (const [k, v] of Object.entries(G.mode || {})) { const g = v && (v.isObject3D ? v : v.group && v.group.isObject3D ? v.group : v.mesh && v.mesh.isObject3D ? v.mesh : null); if (g) own.set(g, 'mode.' + k); }
    if (G.mode && G.mode.parts) G.mode.parts.forEach((g, i) => own.has(g) || own.set(g, 'mode.parts' + i));
    G.scene.children.forEach((c, i) => { if (!c.name) c.name = own.get(c) || ('top' + i + ':' + c.type); });
  };
  const rbd = r.renderBufferDirect.bind(r);
  r.renderBufferDirect = (cam, scene, geo, mat, obj, group) => {
    window.__lastDraw = chain(obj) + ' [' + mat.type + (mat.map ? ' map' : '') + ']';
    const e = alive.get(geo); if (e && !e.whoSet) { e.who = window.__lastDraw; e.whoSet = true; }
    return rbd(cam, scene, geo, mat, obj, group);
  };
  return 1;
})()
"""
REPORT = r"""
(() => {
  const F = window.__fida, G = F.game;
  const inScene = new Set(), texIn = new Set();
  const scenes = [G.scene]; if (G.aq) scenes.push(G.aq.scene);
  for (const s of scenes) s.traverse((o) => {
    if (o.geometry) inScene.add(o.geometry);
    for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) for (const k in m) { const v = m[k]; if (v && v.isTexture) texIn.add(v); }
  });
  const groups = new Map();
  for (const [g, e] of window.__alive) {
    if (inScene.has(g)) continue;
    const k = e.born + ' | ' + (e.who || '?').slice(0, 140);
    groups.set(k, (groups.get(k) || 0) + 1);
  }
  const tg = new Map();
  for (const [t, e] of window.__texAlive) {
    if (texIn.has(t)) continue;
    if (t.userData && t.userData.shared) { if (!/0$/.test(e.born)) e.who = 'SHARED ' + e.who; else continue; }
    if (t.isRenderTargetTexture) e.who = 'RT ' + e.who;
    const k = e.born + ' | ' + e.who.slice(0, 100);
    tg.set(k, (tg.get(k) || 0) + 1);
  }
  const rg = new Map();
  for (const [t, e] of window.__rtAlive) { const k = e.born + ' | ' + e.who.slice(0, 160); rg.set(k, (rg.get(k) || 0) + 1); }
  return { rts: [...rg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25), rtAlive: window.__rtAlive.size, texInfo: F.engine.renderer.info.memory.textures, alive: window.__alive.size, notInScene: [...groups.values()].reduce((a, b) => a + b, 0), geos: [...groups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40), texAlive: window.__texAlive.size, texs: [...tg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25) };
})()
"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 960, 'height': 540}); pg.set_default_timeout(600000)
    pg.goto(URL + '?manual&dev=1&q=medium'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(4); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HOOK)
    for rnd in range(ROUNDS):
        for spot, mode in CASES:
            pg.evaluate(f"window.__loadTag = '{spot}{rnd}'; __fida.ui.go('{spot}','{mode}'); window.__nameTops(); __fida.sim(10); 1")
    pg.evaluate("window.__loadTag = 'final'; __fida.ui.go('reservoir','tai'); __fida.sim(10); 1")
    r = pg.evaluate(REPORT)
    print('alive geometries', r['alive'], 'not in scene', r['notInScene'])
    for k, n in r['geos']: print(f'  {n:5}  {k}')
    print('alive textures', r['texAlive'])
    for k, n in r['texs']: print(f'  {n:5}  {k}')
    print('render targets alive', r['rtAlive'], 'renderer textures', r['texInfo'])
    for k, n in r['rts']: print(f'  {n:5}  {k}')
    b.close()
