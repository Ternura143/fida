"""Probe: open the game, go to a place and method, run JS steps, print results, shoot frames.

python probe_slimshi.py SPOT MODE "js step" ["js step" ...] [--shot OUT.png] [--url URL]
Each step runs as a function body (`return` to print a value). The audit's helpers (window.A)
are installed. A step starting with 'shot:' saves the player's view to that path.
"""
import re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
url = "http://127.0.0.1:8812/?manual&dev=1"
if '--url' in args: i = args.index('--url'); url = args[i + 1]; del args[i:i + 2]
spot, mode, steps = args[0], args[1], args[2:]
src = (Path(__file__).parent / 'audit_slimshi.py').read_text()
HELP = re.search(r'HELP = r"""(.*?)"""', src, re.S).group(1)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning', 'log') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(3000)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HELP)
    pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.game.setTime('noon','clear'); A.ticks(40); 1")
    pg.wait_for_timeout(1200)
    for s in steps:
        if s.startswith('shot:'):
            parts = s[5:].split('|')
            pg.evaluate("() => { " + (parts[1] if len(parts) > 1 else "A.eye()") + "; return 1; }")
            pg.wait_for_timeout(300); pg.screenshot(path=parts[0]); print('shot', parts[0]); continue
        try:
            r = pg.evaluate("() => { " + s + " }")
        except Exception as e:
            r = 'ERR ' + str(e)[:400]
        if r is not None: print('>', str(r)[:3000])
    for l in logs[:40]: print('  ', l[:400])
    b.close()
