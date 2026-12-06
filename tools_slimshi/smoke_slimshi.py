"""Smoke: boot on a URL, load each swim/mode, print page errors and the spot's perfInfo.
python smoke_slimshi.py URL [spot,mode ...]"""
import sys
from playwright.sync_api import sync_playwright
URL = sys.argv[1]; CASES = [a.split(',') for a in sys.argv[2:]] or [['reservoir','tai'],['ice','ice'],['coast','lure'],['villa','tai'],['neighbor','raid'],['surge','lure'],['stream','fly'],['harbor','sea'],['ditch','tai']]
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 900, 'height': 500}); pg.set_default_timeout(600000)
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)[:300]))
    pg.on('console', lambda m: errs.append('CONSOLE ' + m.text[:200]) if m.type == 'error' else None)
    pg.goto(URL + '?manual&dev=1&q=medium'); pg.wait_for_timeout(6000)
    print('booted', pg.evaluate("typeof window.__fida"))
    pg.evaluate("__fida.sim(4); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    for spot, mode in CASES:
        errs.clear()
        pg.evaluate(f"window.__fida.ui.go('{spot}','{mode}'); 1"); pg.wait_for_timeout(300)
        r = pg.evaluate("(() => { const F = window.__fida; F.sim(30); F.step(2); const G = F.game; return { spot: G.spotDef.id, info: G.spot.perfInfo, meshes: G.scene.children.length }; })()")
        print(spot, mode, r, errs[:3])
    b.close()
