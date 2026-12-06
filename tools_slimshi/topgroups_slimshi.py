"""Name the scene's top-level children (which module owns them) and count meshes/materials in each.
python topgroups_slimshi.py URL spot,mode"""
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1]; CASES = [a.split(',') for a in sys.argv[2:]]
JS = r"""
(() => {
  const F = window.__fida, G = F.game;
  const known = new Map();
  const tag = (o, n) => { if (o && o.isObject3D) known.set(o, n); };
  tag(G.spot.root, 'spot.root'); tag(G.net && G.net.group, 'net');
  for (const [k, v] of Object.entries(G.arms || {})) { if (v && v.isObject3D) tag(v, 'arms.' + k); else if (v && v.group && v.group.isObject3D) tag(v.group, 'arms.' + k + '.group'); }
  for (const [k, v] of Object.entries(G.legs || {})) { if (v && v.isObject3D) tag(v, 'legs.' + k); else if (v && v.group && v.group.isObject3D) tag(v.group, 'legs.' + k + '.group'); }
  for (const [k, v] of Object.entries(G.mode || {})) { if (v && v.isObject3D) tag(v, 'mode.' + k); else if (v && v.group && v.group.isObject3D) tag(v.group, 'mode.' + k + '.group'); else if (v && v.mesh && v.mesh.isObject3D) tag(v.mesh, 'mode.' + k + '.mesh'); }
  const out = [];
  G.scene.children.forEach((c, i) => {
    let meshes = 0, vis = 0; const mats = new Set();
    c.traverse((o) => { if (o.isMesh || o.isLine || o.isPoints) { meshes++; let v = true; for (let p = o; p; p = p.parent) if (!p.visible) { v = false; break; } if (v) { vis++; [].concat(o.material).forEach((m) => mats.add(m)); } } });
    let name = known.get(c);
    if (!name) { c.traverse((o) => { if (!name && known.has(o)) name = 'contains ' + known.get(o); }); }
    out.push(`#${i} ${c.type} ${c.name || ''} ${name || '?'} meshes ${meshes} visible ${vis} mats ${mats.size} visible=${c.visible}`);
  });
  return out;
})()
"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.set_default_timeout(600000)
    pg.goto(URL + '?manual&dev=1&q=medium'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    for spot, mode in CASES:
        pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.sim(20); 1")
        print('==', spot, mode)
        for l in pg.evaluate(JS): print('  ', l)
    b.close()
