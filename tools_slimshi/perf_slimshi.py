"""Perf and leak probe: per swim, what one real frame costs, pass by pass, and whether memory grows.

python perf_slimshi.py OUTDIR [--url URL] [--q medium] [--revisits 5] [--only reservoir,surge] [--top 12] [--noleak]
Writes OUTDIR/perf_slimshi.json and prints:
  - per swim: draw calls and triangles for the shadow maps, the water mirror, the main view, the
    AO pre-pass and the inset; programs; and a frame-time estimate for an integrated GPU
  - the heaviest visible meshes in the player view (so you know what to cut)
  - leak table: three's geometry/texture counts and JS heap after every load, over all swims and
    then `--revisits` more rounds (flat = no leak)
The estimate model (Intel Iris Xe class, 1280x720): 0.022 ms per draw call (driver + state),
1.1 ms per million triangles, plus a fixed 3.2 ms for the full-screen passes at medium.
SwiftShader's own ms is printed too but is CPU raster time, only useful as a relative number.
"""
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
out = Path(args[0]); out.mkdir(parents=True, exist_ok=True)
def opt(k, d=None):
    return args[args.index(k) + 1] if k in args else d
URL = opt('--url', 'http://127.0.0.1:8812/')
Q = opt('--q', 'medium')
REV = int(opt('--revisits', '5'))
TOP = int(opt('--top', '12'))
CASES = [('ditch', 'tai'), ('reservoir', 'tai'), ('villa', 'tai'), ('surge', 'lure'), ('harbor', 'sea'),
         ('stream', 'fly'), ('ice', 'ice'), ('coast', 'lure'), ('neighbor', 'raid')]
if opt('--only'):
    keep = opt('--only').split(',')
    CASES = [c for c in CASES if c[0] in keep]

HOOK = r"""
(() => {
  const F = window.__fida, r = F.engine.renderer, info = r.info;
  if (window.__perfHooked) return 1;
  window.__perfHooked = true;
  window.__pass = [];
  const sm = r.shadowMap, sr = sm.render.bind(sm);
  sm.render = (lights, scene, cam) => {
    const a = info.render.calls, t = info.render.triangles;
    const will = !(sm.enabled === false || (sm.autoUpdate === false && sm.needsUpdate === false));
    const pp = window.__curPass; window.__curPass = 'shadow';
    sr(lights, scene, cam);
    window.__curPass = pp;
    if (will) window.__pass.push({ k: 'shadow', calls: info.render.calls - a, tris: info.render.triangles - t });
  };
  // every draw of the frame, tagged with the pass it belongs to
  window.__draws = []; window.__curPass = 'x';
  const rbd = r.renderBufferDirect.bind(r);
  r.renderBufferDirect = (cam, scene, geo, mat, obj, group) => {
    const idx = geo.index ? geo.index.count : (geo.attributes.position ? geo.attributes.position.count : 0);
    const n = Math.min(idx, geo.drawRange.count === Infinity ? idx : geo.drawRange.count);
    const inst = obj.isInstancedMesh ? obj.count : 1;
    window.__draws.push({ pass: window.__curPass, obj, mat, tris: obj.isMesh ? Math.round(n / 3) * inst : 0, inst });
    return rbd(cam, scene, geo, mat, obj, group);
  };
  const orig = r.render.bind(r);
  r.render = (scene, cam) => {
    const a = info.render.calls, t = info.render.triangles, n = window.__pass.length;
    const G0 = F.game; const prevPass = window.__curPass;
    window.__curPass = scene === G0.scene ? (cam === G0.camera ? (scene.overrideMaterial ? 'ao' : 'main') : (G0.water && G0.water.mirror && r.getRenderTarget() === G0.water.mirror.rt ? 'mirror' : 'other')) : 'fs';
    orig(scene, cam);
    window.__curPass = prevPass;
    let calls = info.render.calls - a, tris = info.render.triangles - t;
    // a shadow pass nested in this call is reported on its own
    for (let i = n; i < window.__pass.length; i++) { calls -= window.__pass[i].calls; tris -= window.__pass[i].tris; }
    const tgt = r.getRenderTarget();
    let k = 'other';
    const G = F.game;
    if (scene === G.scene) {
      if (cam === G.camera) k = (scene.overrideMaterial ? 'ao-prepass' : (tgt ? 'main' : 'main-direct'));
      else if (G.water && G.water.mirror && tgt === G.water.mirror.rt) k = 'mirror';
      else if (tgt === F.engine.pipTarget) k = 'pip';
      else k = 'scene-other';
    } else if (scene.isScene) k = scene.overrideMaterial ? 'ao-prepass' : 'fullscreen';
    window.__pass.push({ k, calls, tris });
  };
  return 1;
})()
"""

FRAME = r"""
(() => {
  const F = window.__fida, r = F.engine.renderer, G = F.game;
  window.__pass = []; window.__draws = [];
  const t0 = performance.now();
  F.step(1);
  const ms = performance.now() - t0;
  const sum = {};
  for (const p of window.__pass) { const s = sum[p.k] || (sum[p.k] = { calls: 0, tris: 0, n: 0 }); s.calls += p.calls; s.tris += p.tris; s.n++; }
  // GTAO's normal/depth pre-pass draws the scene with an override material through its own
  // render() call: it shows up as main-target draws of G.scene with overrideMaterial set
  const tot = { calls: r.info.render.calls, tris: r.info.render.triangles };
  // what the main view draws, grouped by a readable label
  const label = (o, m) => {
    let nm = ''; let p = o; let d = 0;
    while (p && d < 6 && !nm) { nm = p.name || ''; p = p.parent; d++; }
    const map = m && (m.map || (m.uniforms && m.uniforms.map && m.uniforms.map.value));
    const src = map && map.image && (map.image.currentSrc || map.image.src || '');
    const mapName = src ? src.split('/').pop().replace(/_slimshi\.(jpg|png)$/, '') : (map ? 'canvas' : '');
    const flags = Object.keys(o.userData || {}).filter((k) => o.userData[k] === true).join(',');
    let key = '';
    try { key = m && m.customProgramCacheKey && m.customProgramCacheKey !== F.THREE.Material.prototype.customProgramCacheKey ? String(m.customProgramCacheKey()).slice(0, 28) : ''; } catch (e) {}
    return [nm, o.geometry.type.replace('Geometry', ''), m ? m.type.replace('Material', '') : '', mapName, key, flags].filter(Boolean).join(' ');
  };
  // per pass: draws from the swim itself vs everything else (rig, hands, sky, fx), by owner
  const G2 = F.game, sroot = G2.spot.root;
  const owner = (o) => {
    let p = o; while (p.parent && p.parent !== G2.scene) p = p.parent;
    if (p === sroot) return 'spot';
    const m = G2.mode || {};
    for (const [k, v] of Object.entries(m)) { const g = v && (v.isObject3D ? v : v.group && v.group.isObject3D ? v.group : v.mesh && v.mesh.isObject3D ? v.mesh : null); if (g === p) return 'mode.' + k; }
    for (const [k, v] of Object.entries(G2.arms || {})) { const g = v && (v.isObject3D ? v : v.group); if (g === p) return 'arms'; }
    if (G2.legs) { let hit = false; for (const v of Object.values(G2.legs)) { const g = v && (v.isObject3D ? v : v.group); if (g === p) hit = true; } if (hit) return 'legs'; }
    if (p === G2.sky.sky || p === G2.sky.clouds || p === G2.sky.stars || p === G2.sky.moon) return 'sky';
    return p.type + (p.isInstancedMesh ? '(inst)' : '');
  };
  const byOwner = {};
  for (const d of window.__draws) { const k = d.pass + ':' + owner(d.obj); byOwner[k] = (byOwner[k] || 0) + 1; }
  const perPass = {};
  for (const d of window.__draws) {
    const pm = perPass[d.pass] || (perPass[d.pass] = new Map());
    const k = label(d.obj, d.mat);
    const e = pm.get(k) || { path: k, tris: 0, draws: 0 };
    e.tris += d.tris; e.draws++; pm.set(k, e);
  }
  const passTop = {};
  for (const [k, m] of Object.entries(perPass)) {
    const arr = [...m.values()];
    passTop[k] = { byTris: [...arr].sort((a, b) => b.tris - a.tris).slice(0, 6), byDraws: [...arr].sort((a, b) => b.draws - a.draws).slice(0, 6) };
  }
  const heavyMap = new Map();
  const passCount = {};
  let visMeshes = 0, visTris = 0, shadowCasters = 0;
  const mats = new Set();
  for (const d of window.__draws) {
    passCount[d.pass] = (passCount[d.pass] || 0) + 1;
    if (d.pass !== 'main') continue;
    visMeshes++; visTris += d.tris; if (d.obj.castShadow) shadowCasters++; mats.add(d.mat);
    const k = label(d.obj, d.mat);
    const e = heavyMap.get(k) || { path: k, tris: 0, inst: 0, draws: 0, shadow: false, layer: d.obj.layers.mask, dist: 0 };
    e.tris += d.tris; e.inst += d.inst; e.draws++; e.shadow = e.shadow || d.obj.castShadow;
    heavyMap.set(k, e);
  }
  const heavy = [...heavyMap.values()];
  heavy.sort((a, b) => b.tris - a.tris);
  return { ms: Math.round(ms), sum, tot, programs: r.info.programs.length, geos: r.info.memory.geometries, texs: r.info.memory.textures,
           heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1,
           visMeshes, visTris, shadowCasters, visMats: mats.size, heavy: heavy.slice(0, TOPN), byDraws: [...heavy].sort((a, b) => b.draws - a.draws).slice(0, TOPN), passCount, passTop, byOwner, sceneChildren: G.scene.children.length };
})()
"""

def est(calls, tris):
    return round(0.022 * calls + 1.1 * tris / 1e6 + 3.2, 1)

res = {'swims': {}, 'leak': []}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
                                '--enable-precise-memory-info', '--js-flags=--expose-gc'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(600000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    sep = '&' if '?' in URL else '?'
    pg.goto(URL + sep + f'manual&dev=1&q={Q}'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HOOK)
    def load(spot, mode):
        pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.game.setTime('noon','clear'); __fida.sim(30); window.__draws = []; window.__pass = []; 1")
    def mem():
        # the probe's own per-draw log holds every mesh it saw: empty it before measuring
        pg.evaluate("(() => { window.__draws = []; window.__pass = []; if (window.gc) { gc(); gc(); } return 1; })()")
        return pg.evaluate("(() => { const r = __fida.engine.renderer; return { g: r.info.memory.geometries, t: r.info.memory.textures, p: r.info.programs.length, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1 }; })()")
    print(f"{'swim':10} {'calls':>6} {'tris(M)':>8} {'main':>11} {'mirror':>11} {'shadow':>11} {'ao':>11} {'pip':>9} {'prog':>5} {'est ms':>7} {'ss ms':>6}")
    for spot, mode in CASES:
        load(spot, mode)
        pg.evaluate("__fida.step(2)")
        r = pg.evaluate(FRAME.replace('TOPN', str(TOP)))
        s = r['sum']
        g = lambda k: s.get(k, {'calls': 0, 'tris': 0})
        main = {'calls': g('main')['calls'] + g('main-direct')['calls'], 'tris': g('main')['tris'] + g('main-direct')['tris']}
        r['est'] = est(r['tot']['calls'], r['tot']['tris'])
        res['swims'][spot] = r
        f = lambda d: f"{d['calls']:>4}/{d['tris']/1e6:4.2f}"
        print(f"{spot:10} {r['tot']['calls']:>6} {r['tot']['tris']/1e6:8.2f} {f(main):>11} {f(g('mirror')):>11} {f(g('shadow')):>11} {f(g('ao-prepass')):>11} {f(g('pip')):>9} {r['programs']:>5} {r['est']:>7} {r['ms']:>6}")
    print('\nheaviest visible meshes per swim:')
    for spot, r in res['swims'].items():
        print(f"  {spot}: visible meshes {r['visMeshes']}, materials {r['visMats']}, casters {r['shadowCasters']}, frustum tris {r['visTris']/1e6:.2f} M")
        print('     by triangles:')
        for h in r['heavy']:
            print(f"     {h['tris']:>8}  draws {h['draws']:<3} inst {h['inst']:<5} sh={int(h['shadow'])} L{h['layer']}  {h['path']}")
        print('     by draw calls:')
        for h in r['byDraws']:
            print(f"     {h['tris']:>8}  draws {h['draws']:<3} inst {h['inst']:<5} sh={int(h['shadow'])} L{h['layer']}  {h['path']}")
        if '--owners' in args:
            bo = sorted(r['byOwner'].items(), key=lambda kv: (kv[0].split(':')[0], -kv[1]))
            print('     owners: ' + ', '.join(f"{k}={v}" for k, v in bo))
        if '--passes' in args:
            for pk in ('mirror', 'ao', 'shadow'):
                pt = r['passTop'].get(pk)
                if not pt: continue
                print(f"     [{pk}] by tris: " + ' | '.join(f"{h['tris']//1000}k/{h['draws']} {h['path'][:60]}" for h in pt['byTris']))
                print(f"     [{pk}] by draws: " + ' | '.join(f"{h['draws']} {h['path'][:60]}" for h in pt['byDraws']))
    if '--noleak' not in args:
        print('\nleak: after each load (geometries, textures, programs, heap MB)')
        for rnd in range(1 + REV):
            row = []
            for spot, mode in CASES:
                load(spot, mode); pg.evaluate("__fida.step(1)")
                m = mem(); res['leak'].append({'round': rnd, 'spot': spot, **m}); row.append(m)
            print(f"  round {rnd}: " + ' '.join(f"{m['g']}/{m['t']}/{m['heap']}" for m in row))
    res['errors'] = errs[:20]
    print('errors', errs[:8])
    b.close()
(out / 'perf_slimshi.json').write_text(json.dumps(res, indent=1))
