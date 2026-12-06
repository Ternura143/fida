"""Screenshot a developer lab page once it sets window.done; print window.info and console problems.

/root/.cache/fishplay_venv_slimshi/bin/python tools_slimshi/labshot_slimshi.py PAGE_QUERY OUT.png [WxH]
"""
import json, sys
from playwright.sync_api import sync_playwright
page, out = sys.argv[1], sys.argv[2]
W, H = (int(v) for v in (sys.argv[3] if len(sys.argv) > 3 else '1500x900').split('x'))
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': W, 'height': H})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto('http://127.0.0.1:8812/' + page)
    try:
        pg.wait_for_function('() => window.done', timeout=240000)
    except Exception as e:
        print('timeout', e)
    pg.wait_for_timeout(300)
    pg.screenshot(path=out)
    print(json.dumps(pg.evaluate('() => window.info || null'))[:4000])
    print('console problems:', len(logs))
    for l in logs[:20]:
        print('  ', l[:600])
    b.close()
