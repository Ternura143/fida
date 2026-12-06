"""Who draws: per swim, the main-view draws grouped by where they live (spot root vs other scene
children) and by geometry/material, with how many distinct materials each group uses.
python drawwho_slimshi.py URL spot,mode [spot,mode...]"""
import sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1]; CASES = [a.split(',') for a in sys.argv[2:] if not a.startswith('--')]
JS = r"""
(() => {
  const F = window.__fida, r = F.engine.renderer, G = F.game;
  const draws = [];
  const rbd = r.renderBufferDirect;
  let inMain = false;
  r.renderBufferDirect = function (cam, scene, geo, mat, obj, group) { if (inMain) draws.push({ obj, mat, geo }); return rbd.apply(this, arguments); };
  const rr = r.render;
  r.render = function (scene, cam) { inMain = scene === G.scene && cam === G.camera && !scene.overrideMaterial; const out = rr.apply(this, arguments); inMain = false; return out; };
  F.step(1);
  r.renderBufferDirect = rbd; r.render = rr;
  window.__whoHook = false;
  const spotRoot = G.spot.root;
  const top = (o) => { let p = o, prev = o; while (p && p.parent && p.parent !== G.scene) { prev = p; p = p.parent; } return p; };
  const chain = (o) => { const a = []; let p = o; while (p && p !== G.scene && a.length < 5) { a.push(p.name || p.type); p = p.parent; } return a.reverse().join('/'); };
  const groups = new Map();
  for (const d of draws) {
    const t = top(d.obj);
    const where = t === spotRoot ? 'spot' : (t.name || t.type) + '#' + G.scene.children.indexOf(t);
    const k = where + ' | ' + d.geo.type + ' ' + d.mat.type + (d.obj.isInstancedMesh ? ' inst' : '') + (d.mat.transparent ? ' T' : '');
    const g = groups.get(k) || { k, n: 0, mats: new Set(), ex: chain(d.obj), moved: 0 };
    g.n++; g.mats.add(d.mat.uuid); groups.set(k, g);
  }
  // the spot's own single meshes, one line each (what is still unmerged and why)
  const singles = draws.filter((d) => top(d.obj) === spotRoot && !d.obj.isInstancedMesh && d.mat.type !== 'MeshDepthMaterial').map((d) => {
    const p = new F.THREE.Vector3().setFromMatrixPosition(d.obj.matrixWorld);
    const tris = Math.round((d.geo.index ? d.geo.index.count : d.geo.attributes.position.count) / 3);
    const flags = [d.mat.transparent ? 'T' : '', d.mat.alphaTest ? 'A' : '', d.obj.userData.merged ? 'merged' + d.obj.userData.merged.count : '', d.obj.userData.terrain ? 'terrain' : '', d.mat.onBeforeCompile && d.mat.onBeforeCompile.toString().length > 30 ? 'obc' : ''].filter(Boolean).join(',');
    return `${d.geo.type.replace('Geometry','')}/${d.mat.type.replace('Material','')} #${d.mat.color ? d.mat.color.getHexString() : ''} ${d.mat.map ? 'map' : ''} tris ${tris} at ${p.x.toFixed(0)},${p.y.toFixed(1)},${p.z.toFixed(0)} ${flags} ${chain(d.obj)}`;
  });
  const out = [...groups.values()].sort((a, b) => b.n - a.n).slice(0, 40).map((g) => `${String(g.n).padStart(4)} draws ${String(g.mats.size).padStart(3)} mats  ${g.k}   e.g. ${g.ex}`);
  const trans = []; G.scene.traverseVisible((o) => { if (o.material) [].concat(o.material).forEach((m) => { if (m.transmission > 0) trans.push(`${m.type} t=${m.transmission} ${o.name || o.type} ${chain(o)}`); }); });
  return { total: draws.length, perf: G.spot.perfInfo, out, singles, trans };
})()
"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.set_default_timeout(600000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '?manual&dev=1&q=medium'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    for spot, mode in CASES:
        pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.game.setTime('noon','clear'); __fida.sim(30); 1")
        r = pg.evaluate(JS)
        print(f"== {spot}/{mode}: {r['total']} main draws; finish {json.dumps(r['perf'])}")
        for l in r['out']: print('  ', l)
        if '--singles' in sys.argv or True:
            print('   transmissive:', r['trans'])
            print('   spot singles:', len(r['singles']))
            for l in sorted(r['singles']): print('     ', l)
    print('errors', errs[:5])
    b.close()
