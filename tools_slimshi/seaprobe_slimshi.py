"""Sea probe: like probe_slimshi.py, but drives the sea mode and draws the new sounder
(sonar_slimshi.js) over the HUD's own canvas, so it can be checked before the HUD is rewired.

python seaprobe_slimshi.py "js step" ["shot:/path.png|camera js"] ["sonar:/path.png"] ...
"""
import re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
url = "http://127.0.0.1:8812/?manual&dev=1"
if '--url' in args: i = args.index('--url'); url = args[i + 1]; del args[i:i + 2]
steps = args
src = (Path(__file__).parent / 'audit_slimshi.py').read_text()
HELP = re.search(r'HELP = r"""(.*?)"""', src, re.S).group(1)
SONAR = r"""
async () => {
  const cv = document.querySelector('#sonar canvas');
  if (!cv || window.S2) return 1;
  const m = await import('./js_slimshi/sonar_slimshi.js');
  const c2 = cv.cloneNode(); cv.style.visibility = 'hidden';
  c2.style.position = 'absolute'; c2.style.left = '0'; c2.style.top = '0';
  cv.parentNode.insertBefore(c2, cv);
  window.S2 = m.createSonar(c2);
  const F = window.__fida, g = F.game;
  const t0 = F.tick.bind(F), s0 = F.step.bind(F);
  F.tick = (dt = 1 / 30) => { t0(dt); if (g.modeId === 'sea' && g.mode && g.state === 'play') S2.draw(g.mode, dt); };
  F.step = (n = 1, dt = 1 / 30) => { const r = s0(n, dt); if (g.modeId === 'sea' && g.mode && g.state === 'play') S2.draw(g.mode, dt * n); return r; };
  // what the suggested game.pip change does: a method may place its own inset
  const p0 = g.pip;
  if (!String(p0).includes('info.center')) g.pip = () => { const p = p0(); if (p && g.mode && g.mode.pipInfo) { const i = g.mode.pipInfo(); if (i && i.center) p.center = i.center; } return p; };
  return 1;
}
"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(3000)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HELP)
    pg.evaluate("__fida.ui.go('harbor','sea'); __fida.game.setTime('noon','clear'); A.ticks(40); 1")
    pg.evaluate(SONAR)
    pg.wait_for_timeout(800)
    for s in steps:
        if s.startswith('shot:'):
            parts = s[5:].split('|')
            pg.evaluate("() => { " + (parts[1] if len(parts) > 1 else "A.eye()") + "; return 1; }")
            pg.wait_for_timeout(300); pg.screenshot(path=parts[0]); print('shot', parts[0]); continue
        if s.startswith('sonar:'):
            el = pg.query_selector('#sonar')
            el.screenshot(path=s[6:]); print('sonar', s[6:]); continue
        try:
            r = pg.evaluate("() => { " + s + " }")
        except Exception as e:
            r = 'ERR ' + str(e)[:600]
        if r is not None: print('>', str(r)[:3000])
    for l in logs[:40]: print('  ', l[:500])
    b.close()
