"""Probe: render the chart of the swims (js_slimshi/map_slimshi.js) on its own and shoot it.

python map_probe_slimshi.py [--lang zh|en] [--out PATH] [--w 1440] [--h 900] [--sel ID] [--locked]
                            [--dpr 2] [--wait 4500] [--frames 0.2,0.6,1.0,1.5,2.0,2.6] [--depart]
python map_probe_slimshi.py --title [--lang zh|en] [--frames 0.3,0.8,1.3,2.0,3.0] [--out PATH]
  (--title shoots the real title screen's hero; on an old build it wires createTitleArt in the way the integration snippet
   does, and seeks the CSS animations to each frame time for deterministic captures)

Opens the dev server's manual mode, swaps the body for a fresh createMapArt() call (twice,
to prove a second call is harmless), clicks a pin, exercises select() and refresh(), and
screenshots the result. --locked renders with a fresh profile's locks (only the swims with
no lock are open), so the grey locked stamps can be checked. Prints console errors, node
count and serialised size.
"""
import sys, json
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
def opt(name, default):
    if name in args:
        i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return default

lang = opt('--lang', 'zh')
out = opt('--out', '/tmp/fishplay_slimshi/map_new.png')
w = int(opt('--w', '1440')); h = int(opt('--h', '900'))
sel = opt('--sel', 'reservoir')
url = opt('--url', 'http://127.0.0.1:8812/?manual&dev=1')
locked = '--locked' in args
dpr = float(opt('--dpr', '2'))
wait = int(opt('--wait', '4500'))
frames = [float(x) for x in opt('--frames', '').split(',') if x]
depart = '--depart' in args
title = '--title' in args

JS = r"""
async (cfg) => {
  const m = await import('./js_slimshi/map_slimshi.js');
  let SPOTS = window.__fida && window.__fida.SPOTS;
  let spotOpen = window.__fida && window.__fida.spotOpen;
  if (!SPOTS) SPOTS = (await import('./js_slimshi/content_slimshi.js')).SPOTS;
  if (!spotOpen) spotOpen = (await import('./js_slimshi/profile_slimshi.js')).spotOpen;
  // a fresh profile: only swims without a lock are open; refresh() later opens them all
  let unlockAll = false;
  const open = cfg.locked ? (s) => unlockAll || !s.lock : spotOpen;
  const t0 = performance.now();
  document.body.innerHTML = '';
  document.body.style.cssText = 'margin:0;background:#12181a;height:100vh;overflow:hidden;';
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;inset:24px;display:flex;';
  document.body.append(wrap);
  const art = m.createMapArt({ SPOTS, spotOpen: open, lang: cfg.lang, onPick: (id) => { window.__picked = id; } });
  art.svg.style.cssText = 'width:100%;height:100%;display:block;';
  wrap.append(art.svg);
  const ms = Math.round(performance.now() - t0);
  window.__art = art;
  // long tasks while the intro plays
  window.__long = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
  await new Promise((r) => setTimeout(r, 700));
  // click a pin through the DOM, then select one and check the classes
  window.__picked = null;
  const pin = art.svg.querySelector('.pin[data-id="villa"]');
  pin.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  art.select(cfg.sel);
  const onCount = art.svg.querySelectorAll('.pin.on').length;
  const lockedBefore = art.svg.querySelectorAll('.pin.locked').length;
  // refresh with everything opened must clear the locked state
  unlockAll = true; art.refresh();
  const lockedAfterUnlock = art.svg.querySelectorAll('.pin.locked').length;
  unlockAll = false; art.refresh();
  const lockedAfter = art.svg.querySelectorAll('.pin.locked').length;
  // hit targets in screen pixels
  const hits = [...art.svg.querySelectorAll('.mp-hit')].map((c) => Math.round(c.getBoundingClientRect().width));
  const ids = [...art.svg.querySelectorAll('[id]')].map((e) => e.id);
  return {
    buildMs: ms, nodes: art.svg.querySelectorAll('*').length, bytes: art.svg.outerHTML.length,
    pins: art.svg.querySelectorAll('.pin').length, picked: window.__picked, selected: onCount,
    lockedBefore, lockedAfterUnlock, lockedAfter, minHitPx: Math.min(...hits),
    dupIds: ids.length - new Set(ids).size, sampleId: ids[0],
  };
}
"""

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=dpr)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e} @ {(e.stack or "").splitlines()[1:2]}'))
    pg.goto(url)
    pg.wait_for_timeout(2500)
    boot = list(logs); del logs[:]   # errors from the game's own boot, before the chart is made
    if title:
        pg.evaluate('''async (lang) => {
          __fida.profile.settings.lang = lang;
          __fida.sim(4);
          __fida.ui.title();
          // the title screen builds the hero itself now; only an old build has an <h1> to swap
          const h1 = document.querySelector('#title h1'), tag = document.querySelector('#title .tag');
          if (h1 && !document.querySelector('#title .mp-hero')) {
            const m = await import('./js_slimshi/map_slimshi.js');
            const art = m.createTitleArt({ lang });
            h1.replaceWith(art.el); if (tag) tag.remove();
          }
          __fida.sim(2);
        }''', lang)
        stem = out.rsplit('.', 1)[0]
        for t in (frames or [0.3, 0.8, 1.3, 2.0, 3.2]):
            pg.evaluate(f"document.getAnimations().forEach((a) => {{ a.pause(); a.currentTime = {t * 1000}; }})")
            pg.wait_for_timeout(200)
            path = f'{stem}_t{t:.1f}.png'
            pg.screenshot(path=path, timeout=150000)
            print('title frame', t, path)
        print('boot errors:', len(boot), '| title console:', 'clean' if not logs else logs[:5])
        b.close(); sys.exit(0)
    cfg = {'lang': lang, 'sel': sel, 'locked': locked}
    r1 = pg.evaluate(JS, cfg)
    r2 = pg.evaluate(JS, cfg)   # a second call must be harmless
    print('first ', json.dumps(r1, ensure_ascii=False))
    print('second', json.dumps(r2, ensure_ascii=False))
    stem = out.rsplit('.', 1)[0]
    if frames:
        for t in frames:
            pg.evaluate(f'window.__mpClock = {t}')
            pg.wait_for_timeout(250)
            path = f'{stem}_t{t:.1f}.png'
            pg.screenshot(path=path, timeout=150000)
            print('frame', t, path)
        pg.evaluate('delete window.__mpClock')
    pg.wait_for_timeout(wait)
    print('long tasks during intro (ms):', pg.evaluate('window.__long'))
    print('plate in use:', pg.evaluate("!!__art.svg.querySelector('.mp-cam > image')"))
    pg.mouse.move(w * 0.62, h * 0.4)
    pg.wait_for_timeout(600)
    pg.screenshot(path=out, timeout=150000)
    print('shot', out)
    if depart:
        pg.evaluate("__art.depart('reservoir')")
        pg.wait_for_timeout(420)
        pg.screenshot(path=f'{stem}_depart.png', timeout=150000)
        print('depart frame', f'{stem}_depart.png')
    print('boot errors (game, not the chart):', len(boot))
    for l in boot[:10]: print('  ', l[:400])
    print('chart console:', 'clean' if not logs else '')
    for l in logs[:30]: print('  ', l[:400])
    b.close()
