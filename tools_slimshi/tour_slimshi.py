"""Scripted play-test: run steps against the game and save screenshots.

python tour_slimshi.py URL steps.json OUTDIR [--size 1280x720]
steps.json: [{"eval": "js", "wait": 500, "shot": "name.png", "key": "Space", "mouse": [x,y,"down|up|move|click"]}, ...]
Each step can have any of: eval, key (press), keydown, keyup, mouse, wait, shot, print.
"""
import json
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

url, steps_path, outdir = sys.argv[1], sys.argv[2], Path(sys.argv[3])
size = '1280x720'
if '--size' in sys.argv:
    size = sys.argv[sys.argv.index('--size') + 1]
w, h = (int(v) for v in size.split('x'))
outdir.mkdir(parents=True, exist_ok=True)
steps = json.loads(Path(steps_path).read_text())

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': w, 'height': h})
    pg.set_default_timeout(240000)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning', 'log') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    t0 = time.time()
    pg.goto(url)
    for st in steps:
        if 'eval' in st:
            r = pg.evaluate(st['eval'])
            if st.get('print', True) and r is not None:
                print('eval:', json.dumps(r, ensure_ascii=False)[:1500])
        if 'key' in st:
            pg.keyboard.press(st['key'])
        if 'keydown' in st:
            pg.keyboard.down(st['keydown'])
        if 'keyup' in st:
            pg.keyboard.up(st['keyup'])
        if 'mouse' in st:
            x, y, kind = st['mouse']
            pg.mouse.move(x, y)
            if kind == 'down':
                pg.mouse.down(button=st.get('button', 'left'))
            elif kind == 'up':
                pg.mouse.up(button=st.get('button', 'left'))
            elif kind == 'click':
                pg.mouse.click(x, y, button=st.get('button', 'left'))
        if 'click' in st:
            pg.click(st['click'])
        if 'wait' in st:
            pg.wait_for_timeout(st['wait'])
        if 'shot' in st:
            pg.screenshot(path=str(outdir / st['shot']))
            print('shot', st['shot'], '%.1fs' % (time.time() - t0), flush=True)
    for l in logs[-60:]:
        print(l[:500])
    b.close()
