"""Screenshot helper for play-testing.

python shot_slimshi.py URL OUT.png [--wait 6000] [--size 1280x720] [--eval "js"] [--after 1500]
Prints console errors and page errors. Uses software WebGL (SwiftShader).
"""
import argparse
import sys
import time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('url')
ap.add_argument('out')
ap.add_argument('--wait', type=int, default=6000)
ap.add_argument('--size', default='1280x720')
ap.add_argument('--eval', action='append', default=[])
ap.add_argument('--after', type=int, default=1500)
a = ap.parse_args()
w, h = (int(v) for v in a.size.split('x'))

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': w, 'height': h})
    errors = []
    pg.on('console', lambda m: errors.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: errors.append(f'[pageerror] {e}'))
    t0 = time.time()
    pg.goto(a.url)
    pg.wait_for_timeout(a.wait)
    for js in a.eval:
        r = pg.evaluate(js)
        if r is not None:
            print('eval:', str(r)[:2000])
        pg.wait_for_timeout(a.after)
    pg.screenshot(path=a.out)
    stats = pg.evaluate("() => window.__fida ? (() => { const s = window.__fida.engine.stats; const l = s.last.slice().sort((x,y)=>x-y); return {frames: s.frames, avg: (s.ms/Math.max(1,s.frames)).toFixed(1), p95: l.length ? l[Math.floor(l.length*0.95)].toFixed(1) : 0, calls: window.__fida.engine.renderer.info.render.calls, tris: window.__fida.engine.renderer.info.render.triangles}; })() : null")
    print('stats:', stats, 'elapsed %.1fs' % (time.time() - t0))
    for e in errors[:40]:
        print(e[:600])
    b.close()
