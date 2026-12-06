"""Start a packaged desktop build with no display and check it through Chromium's debugging port:
the page loads from app://game/, the game boots with zero page errors, nothing is fetched from the
network, the title and one swim are drawn (screenshots), and the main process quits cleanly.

/root/.cache/fishplay_venv_slimshi/bin/python check_desktop_slimshi.py EXECUTABLE OUTDIR [HANDLE]
Linux only (Ozone's headless platform with ANGLE on SwiftShader; --no-sandbox because the check runs as root).
The drawn frame is read back from the WebGL buffer (readPixels): it must hold at least 24 distinct colours.
A DOM screenshot cannot show this: the title text and buttons live in the DOM and draw over a blank canvas
too, so a crashed GPU otherwise passes while showing nothing.
"""
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

exe, out = sys.argv[1], Path(sys.argv[2])
handle = sys.argv[3] if len(sys.argv) > 3 else '__game'
out.mkdir(parents=True, exist_ok=True)
PORT = 9851
# --use-gl=angle matters: without it the headless platform picks a GPU path that renders nothing here
proc = subprocess.Popen([exe, '--no-sandbox', '--ozone-platform=headless', '--use-gl=angle', '--use-angle=swiftshader',
                         '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
                         f'--remote-debugging-port={PORT}', '--remote-allow-origins=*'],
                        stdout=open(out / 'electron_stdout_slimshi.log', 'w'), stderr=subprocess.STDOUT)
res = {'errors': [], 'console_errors': [], 'urls': {}, 'blocked': []}
try:
    for _ in range(120):
        try:
            urllib.request.urlopen(f'http://127.0.0.1:{PORT}/json/version', timeout=2)
            break
        except Exception:
            time.sleep(1)
    with sync_playwright() as p:
        b = p.chromium.connect_over_cdp(f'http://127.0.0.1:{PORT}')
        pg = None
        for _ in range(60):
            pages = [q for c in b.contexts for q in c.pages]
            if pages:
                pg = pages[0]
                break
            time.sleep(1)
        pg.on('pageerror', lambda e: res['errors'].append(str(e)[:300]))
        pg.on('console', lambda m: m.type == 'error' and res['console_errors'].append(m.text[:300]))
        def seen(r):
            scheme = r.url.split(':', 1)[0]
            res['urls'][scheme] = res['urls'].get(scheme, 0) + 1
        pg.on('request', seen)
        pg.on('requestfailed', lambda r: res['blocked'].append(r.url[:120]))
        # reload so every request of a full boot is seen, with this harness attached
        pg.reload(wait_until='load', timeout=240000)
        res['url'] = pg.url
        pg.wait_for_function(f'() => window.{handle} && window.{handle}.game', timeout=240000)
        # the real frame loop runs here (no ?manual); give it time to finish loading, then draw
        pg.wait_for_timeout(15000)
        pg.screenshot(path=str(out / 'desktop_title_slimshi.png'), timeout=240000)
        res['title'] = pg.title()
        res['probe_external'] = pg.evaluate("() => fetch('https://example.com/').then(() => 'reached', () => 'blocked')")
        pg.evaluate(f"""() => {{ const F = window.{handle}; F.profile.tutorial.tai = true; F.ui.go('reservoir', 'tai'); }}""")
        pg.wait_for_timeout(15000)
        pg.screenshot(path=str(out / 'desktop_swim_slimshi.png'), timeout=240000)
        pg.screenshot(path=str(out / 'desktop_swim_title_slimshi.png'), timeout=240000)   # what the player sees
        # did the GPU draw? hide the interface, render one frame of the scene alone and count its colours
        res['drawing'] = pg.evaluate("""() => { const F = window.%s;
            document.querySelectorAll('#ui > *').forEach((e) => { e.style.display = 'none'; });
            F.game.paused = false; F.step(2);
            const gl = F.engine.renderer.getContext();
            const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);   // the drawn frame itself
            const set = new Set(); let sum = 0;
            for (let i = 0; i < px.length; i += 4 * 97) { sum += px[i] + px[i + 1] + px[i + 2];
              set.add((px[i] >> 3) + '.' + (px[i + 1] >> 3) + '.' + (px[i + 2] >> 3)); }
            return { colours: set.size, mean: Math.round(sum / (px.length / (4 * 97)) / 3) }; }""" % handle)
        res['state'] = pg.evaluate(f'() => window.{handle}.state()')
        res['storage_origin'] = pg.evaluate('() => location.origin')
        b.close()
finally:
    proc.terminate()
    try:
        res['exit_code'] = proc.wait(timeout=20)
    except subprocess.TimeoutExpired:
        proc.kill()
        res['exit_code'] = 'killed'
(out / 'desktop_check_slimshi.json').write_text(json.dumps(res, indent=1, ensure_ascii=False))
print(json.dumps({k: v for k, v in res.items() if k != 'console_errors'}, indent=1, ensure_ascii=False))
print('console errors:', len(res['console_errors']))
dr = res.get('drawing') or {}
sys.exit(1 if res['errors'] or res.get('probe_external') != 'blocked' or dr.get('colours', 0) < 24 else 0)
