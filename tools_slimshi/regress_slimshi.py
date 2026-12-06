"""Regression: every swim x method, from arrival to a landed fish, headless.

python regress_slimshi.py OUTDIR [URL]   (ONLY=spot/mode,spot/mode REPEAT=n to narrow it)
Prints one JSON line per swim/method (draw calls, triangles, end state, errors) and saves a
screenshot each; console errors and warnings are listed at the end.
"""
import json, os, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
URL = sys.argv[2] if len(sys.argv) > 2 else "http://127.0.0.1:8812/?manual&dev=1"
PAIRS = [('ditch','tai'),('ditch','lure'),('reservoir','tai'),('reservoir','lure'),('villa','tai'),('surge','tai'),('surge','lure'),('harbor','sea'),('stream','fly'),('stream','lure'),('ice','ice'),('coast','lure'),('neighbor','raid')]
if os.environ.get('ONLY'): PAIRS = [tuple(x.split('/')) for x in os.environ['ONLY'].split(',')]
PAIRS = PAIRS * int(os.environ.get('REPEAT', '1'))
AUTOPLAY = r"""
async ([spot, mode]) => {
  const F = window.__fida, g = F.game;
  const ticks = (n) => { for (let i = 0; i < n; i++) F.tick(); };
  const errs = [];
  try {
    // nothing left open from the last pair (a review modal, a card)
    document.querySelectorAll('.modal').forEach((el) => el.remove()); F.ui.modalOpen = false; g.uiBlock = false; g.paused = false;
    F.profile.tutorial[mode] = true;
    F.ui.go(spot, mode); ticks(40);
    const m = g.mode;
    const t0 = performance.now(); F.step(1); const ms = performance.now() - t0;
    const info = F.engine.renderer.info.render;
    const tri = info.triangles, calls = info.calls;
    if (mode === 'tai') { F.hold(true); ticks(14); F.hold(false); ticks(160); m.forceHook && m.forceHook(); }
    else if (mode === 'lure') {
      F.aim(0.05, 0.05); F.hold(true); ticks(30); F.hold(false);
      let n = 0; while (!['retrieve', 'snag', 'nested'].includes(m.state) && n++ < 300) F.tick();
      // a baitcaster bird's nest or a snag in cover is part of the game: clear it the way a player would
      n = 0; while (m.state === 'nested' && n++ < 10) m.untangle(true);
      n = 0; while (m.state === 'snag' && n++ < 60) { g.injectTwitch = true; ticks(3); }
      F.hold(true); ticks(30); n = 0; while (m.state === 'snag' && n++ < 60) { F.hold(false); g.injectTwitch = true; ticks(3); }
      m.forceHook();
    }
    else if (mode === 'sea') { for (let k = 0; k < 4; k++) { F.hold(true); F.tick(); F.hold(false); ticks(90); } m.forceHook(); }
    else if (mode === 'fly') { for (let k = 0; k < 3; k++) { F.hold(true); F.tick(); let n = 0; while (m.strokeT < m.strokeLen && n++ < 200) F.tick(); F.hold(false); F.tick(); n = 0; while (m.strokeT < m.strokeLen * 0.9 && n++ < 200) F.tick(); } let n = 0; while (m.state !== 'drift' && n++ < 300) F.tick(); m.forceHook(); }
    else if (mode === 'ice') { F.hold(true); let n = 0; while (m.state === 'drill' && n++ < 400) F.tick(); F.hold(false); n = 0; while (m.state !== 'ready' && n++ < 200) F.tick(); F.hold(true); F.tick(); F.hold(false); n = 0; while (m.state === 'drop' && n++ < 600) F.tick(); m.forceHook(); }
    else if (mode === 'raid') { ticks(60); F.step(1); return { spot, mode, ms, tri, calls, state: m.state, errs }; }
    ticks(20); F.step(1);
    const hooked = m.state;
    const fishId = m.fight ? m.fight.c.id + ' ' + m.fight.c.weightKg.toFixed(1) + 'kg peak ' + m.fight.peak.toFixed(1) + ' line ' + m.fight.lineKg : null;
    let lost = null;
    const onRes = (w) => { if (m.state !== 'reveal') lost = w; };
    F.bus.on('result', onRes);
    let n = 0;
    while ((m.state === 'fight') && n++ < 6000) {
      const f = m.fight;
      const limit = mode === 'tai' ? f.lineKg * 0.65 : (f.dragKg || f.lineKg) * 0.85;
      const pull = f.tension < limit && f.behaviour !== 'jump';
      if (pull && !F.input.down) F.hold(true);
      if (!pull && F.input.down) F.hold(false);
      if (f.canLand) { g.injectSpace = true; F.key('Space'); }
      F.tick();
    }
    const why = lost;
    F.hold(false);
    let k = 0; while (g.state !== 'reveal' && k++ < 400) F.tick();
    return { spot, mode, ms: Math.round(ms), tri, calls, hooked, end: m.state, game: g.state, fightTicks: n, why, fish: fishId, errs };
  } catch (e) { errs.push(String(e.stack || e).slice(0, 400)); return { spot, mode, errs }; }
}
"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(URL); pg.wait_for_timeout(2500)
    pg.evaluate("__fida.sim(6)")
    res = []
    for sp, md in PAIRS:
        t = time.time()
        r = pg.evaluate(AUTOPLAY, [sp, md])
        pg.screenshot(path=str(OUT / f"{sp}_{md}.png"))
        r['sec'] = round(time.time() - t, 1)
        print(json.dumps(r, ensure_ascii=False), flush=True)
        res.append(r)
        if pg.evaluate("__fida.game.state") == 'reveal':
            pg.evaluate("__fida.game.closeReveal()")
    (OUT / 'result.json').write_text(json.dumps(res, ensure_ascii=False, indent=1))
    seen = set()
    for l in logs:
        k = l[:160]
        if k in seen: continue
        seen.add(k); print(l[:400])
    b.close()
