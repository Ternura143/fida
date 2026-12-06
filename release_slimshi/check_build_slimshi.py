"""Boot check for a packed build: cold first load, page errors, CSP violations, title and one swim drawn.

/root/.cache/fishplay_venv_slimshi/bin/python check_build_slimshi.py URL OUTDIR [HANDLE] [SPOT/MODE]
  URL      the build's index, e.g. http://127.0.0.1:8850/  (?manual&dev=0 is added)
  HANDLE   the test handle's name: __fida in a private build, __game in the public edition
  SPOT/MODE  swim to open after the title (default reservoir/tai)
Writes OUTDIR/boot_slimshi.json and title/swim screenshots; exits 1 on any page error, CSP violation or
HTTP response of 400 or above (a 404 counts).
One headless Chromium, SwiftShader; frames are simulated and only the two shots are drawn.
"""
import json
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], Path(sys.argv[2])
handle = sys.argv[3] if len(sys.argv) > 3 else '__fida'
spot, mode = (sys.argv[4] if len(sys.argv) > 4 else 'reservoir/tai').split('/')
out.mkdir(parents=True, exist_ok=True)
sep = '&' if '?' in url else '?'
page_url = f'{url}{sep}manual&dev=0'
res = {'url': page_url, 'errors': [], 'console_errors': [], 'csp': [], 'requests': 0, 'bytes': 0, 'failed': [], 'not_ok': [],
       'image_types': {}}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 720})
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: res['errors'].append(str(e)[:300]))
    def con(m):
        if m.type == 'error':
            (res['csp'] if 'Content Security Policy' in m.text else res['console_errors']).append(m.text[:300])
    pg.on('console', con)
    sizes = []
    def done(r):
        try:
            s = r.sizes()
            sizes.append((r.url, s.get('responseBodySize', 0) + s.get('responseHeadersSize', 0)))
        except Exception:
            pass
    pg.on('requestfinished', done)
    pg.on('requestfailed', lambda r: res['failed'].append(r.url[-120:]))
    # a 404 is not a failed request in Playwright: collect every response that is not 2xx/304
    pg.on('response', lambda r: res['not_ok'].append(f'{r.status} {r.url[-100:]}') if r.status >= 400 else None)
    t0 = time.time()
    pg.goto(page_url, wait_until='load', timeout=240000)
    pg.wait_for_function(f'() => window.{handle} && window.{handle}.game', timeout=240000)
    pg.evaluate(f'() => window.{handle}.sim(8)')
    pg.wait_for_load_state('networkidle', timeout=240000)
    res['boot_s'] = round(time.time() - t0, 1)
    pg.evaluate(f'() => window.{handle}.step(1)')
    pg.wait_for_timeout(1500)
    pg.screenshot(path=str(out / 'title_slimshi.png'), timeout=240000)
    res['title_requests'] = len(sizes)
    res['title_bytes'] = sum(s for _, s in sizes)
    res['title_text'] = pg.evaluate("() => (document.querySelector('#ui') || document.body).innerText.slice(0, 400)")
    res['doc_title'] = pg.title()
    res['service_worker'] = pg.evaluate("() => navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then(r => !!r) : false")
    # biggest groups of the first load
    groups = {}
    for u, s in sizes:
        path = u.split('://', 1)[-1].split('/', 1)[-1]
        key = '/'.join(path.split('/')[:2]) if '/' in path else path
        groups[key] = groups.get(key, 0) + s
    res['title_groups_mb'] = {k: round(v / 1e6, 2) for k, v in sorted(groups.items(), key=lambda kv: -kv[1])[:10]}
    pg.evaluate(f"""() => {{ const F = window.{handle}; F.profile.tutorial['{mode}'] = true; F.ui.go('{spot}', '{mode}');
                     for (let i = 0; i < 60; i++) F.tick(); F.step(1); }}""")
    pg.wait_for_load_state('networkidle', timeout=240000)
    pg.evaluate(f'() => window.{handle}.step(1)')
    pg.screenshot(path=str(out / f'swim_{spot}_{mode}_slimshi.png'), timeout=240000)
    res['state'] = pg.evaluate(f'() => window.{handle}.state()')
    res['requests'] = len(sizes)
    res['bytes'] = sum(s for _, s in sizes)
    res['image_types'] = pg.evaluate("""() => { const out = {};
      for (const e of performance.getEntriesByType('resource')) {
        if (!/\\.(webp|jpg|jpeg|png|glb|hdr)(\\?|$)/.test(e.name)) continue;
        const k = e.name.split('.').pop().split('?')[0]; out[k] = (out[k] || 0) + 1;
      } return out; }""")
    b.close()
(out / 'boot_slimshi.json').write_text(json.dumps(res, ensure_ascii=False, indent=1))
print(json.dumps({k: v for k, v in res.items() if k != 'title_text'}, ensure_ascii=False, indent=1))
sys.exit(1 if res['errors'] or res['csp'] or res['not_ok'] else 0)
