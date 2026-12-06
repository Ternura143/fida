"""Render one close view several times, each time hiding one class of objects, to find what draws an artefact.
python hidetest_slimshi.py OUTDIR URL"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); URL = sys.argv[2]
TESTS = {
  'a2c_off': "null",
  'all': "() => false",
  'no_cards': "(o) => o.material && o.material.alphaTest > 0",
  'no_inst': "(o) => o.isInstancedMesh",
  'no_ao': "null",
  'no_detail': "(o) => o.layers.mask === 2",
}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.set_default_timeout(600000)
    pg.goto(URL + '?manual&dev=1&q=medium'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(4); __fida.ui.go('reservoir','tai'); __fida.game.setTime('noon','clear'); __fida.sim(30); document.querySelectorAll('#hud,#rail').forEach(e=>e.style.visibility='hidden'); 1")
    for name, fn in TESTS.items():
        pg.evaluate(f"""(() => {{ const F = window.__fida, g = F.game, a = g.spot.angler;
          const hide = typeof {fn} === 'function' ? {fn} : null; const hidden = [];
          const a2c = []; if ('{name}' === 'a2c_off') g.scene.traverse((o) => {{ if (o.material && o.material.alphaToCoverage) {{ a2c.push(o.material); o.material.alphaToCoverage = false; o.material.needsUpdate = true; }} }});
          if (hide) g.scene.traverse((o) => {{ if ((o.isMesh) && o.visible && hide(o)) {{ o.visible = false; hidden.push(o); }} }});
          const aoWas = g.engine.ao && g.engine.ao.enabled; if ('{name}' === 'no_ao' && g.engine.ao) g.engine.ao.enabled = false;
          const c = g.camera, p0 = c.position.clone(), q0 = c.quaternion.clone();
          c.position.set(a.x + 2.2, a.y - 0.6, a.z + 0.8); c.lookAt(a.x + 0.9, a.y - 1.3, a.z + 0.6); c.updateMatrixWorld();
          g.engine.render(g.scene, c, null);
          c.position.copy(p0); c.quaternion.copy(q0); c.updateMatrixWorld();
          hidden.forEach((o) => o.visible = true); a2c.forEach((m) => {{ m.alphaToCoverage = true; m.needsUpdate = true; }}); if (g.engine.ao) g.engine.ao.enabled = aoWas; return hidden.length; }})()""")
        pg.screenshot(path=str(out / f'{name}.png')); print(name)
    b.close()
