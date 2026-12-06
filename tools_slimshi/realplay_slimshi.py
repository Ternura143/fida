"""Real-input smoke test: normal frame loop, real mouse and keyboard events.
python realplay_slimshi.py URL OUTDIR [--size WxH]"""
import sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], Path(sys.argv[2])
size = sys.argv[sys.argv.index('--size') + 1] if '--size' in sys.argv else '1280x720'
w, h = (int(v) for v in size.split('x'))
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=('--touch' in sys.argv))
    pg = ctx.new_page()
    pg.set_default_timeout(240000)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url)
    pg.wait_for_timeout(15000)
    pg.screenshot(path=str(out / 'r0_title.png'))
    # click the main title button like a player
    pg.click('#title .btn.seal')
    pg.wait_for_timeout(3000)
    pg.screenshot(path=str(out / 'r1_after_start.png'))
    st = pg.evaluate("() => window.__fida.state()")
    print('after start:', st)
    if st.get('screen') == 'map':
        pg.click('#map .side .btn.seal')
        pg.wait_for_timeout(8000)
    print('in swim:', pg.evaluate("() => window.__fida.state()"))
    # cast with the real mouse: hold, then release
    cx, cy = w * 0.45, h * 0.6
    pg.mouse.move(cx, cy)
    pg.mouse.down()
    pg.wait_for_timeout(1500)
    pg.mouse.up()
    pg.wait_for_timeout(6000)
    pg.screenshot(path=str(out / 'r2_cast.png'))
    print('after cast:', pg.evaluate("() => window.__fida.state()"))
    pg.mouse.wheel(0, -200)
    pg.keyboard.press('Digit5')
    pg.wait_for_timeout(500)
    print('gear:', pg.evaluate("() => window.__fida.game.reelGear"))
    fps = pg.evaluate("() => { const s = window.__fida.engine.stats; return {frames: s.frames, avg: (s.ms / Math.max(1, s.frames)).toFixed(1)}; }")
    print('frames:', fps)
    for l in logs[:30]:
        print(l[:300])
    b.close()
