"""Cook scene probe: boot the game, run the kitchens (and their dishes) through the game's own cook
module, screenshot chosen moments, and measure what can be measured: draw calls and triangles of
the kitchen, and clipping (how far any tool, hand or food goes into a solid it should only touch).
Every call is short (SwiftShader draws a frame in 1-3 s): simulate fast, draw only the shots.

/root/.cache/fishplay_venv_slimshi/bin/python tools_slimshi/cook_probe_slimshi.py [options]

  --cook siji,jiahua,niuti,taomilao   kitchens to run (default all four); 'prep' = the pick screen
  --dish qingzheng,songshu            dishes to run instead (each in its first kitchen, or kitchen:dish)
  --times 1,6,12                      seconds into each cook to shoot ('end' = the dish's last second)
  --out /tmp/fishplay_slimshi         where the shots go (cook_<kitchen>[_<dish>]_<t>.png)
  --fish bass --len 46 --kg 1.4       which catch to cook (an unknown id falls back safely)
  --hud                               keep the game HUD in the shot (default: hidden)
  --checks                            also run the robustness checks and print the result
  --clip 0.1                          clipping scan every 0.1 s through each dish (no drawing); prints
                                      the worst contact per pair and every pair over its tolerance
  --stats                             kitchen draw calls / triangles / meshes / lights at each shot
  --size 1280x720                     viewport
  --url URL                           page to load (default the live server)
  --js "code"                         run in the page after each kitchen is chosen (__cook is the module)
  --each "code"                       run in the page before each shot; `i` is the shot index
  --cam az,el,d,fov[,x,y,z]           freeze the camera there for every shot (debug views)
"""
import sys, time, json
from pathlib import Path
from playwright.sync_api import sync_playwright

argv = sys.argv[1:]
def opt(name, default):
    return argv[argv.index(name) + 1] if name in argv else default

cooks = opt('--cook', 'siji,jiahua,niuti,taomilao').split(',')
dishes = opt('--dish', '').split(',') if '--dish' in argv else []
times_raw = opt('--times', '1,6,12').split(',')
out = Path(opt('--out', '/tmp/fishplay_slimshi'))
fish = opt('--fish', 'bass')
length = float(opt('--len', '0') or 0)
kg = float(opt('--kg', '1.4'))
W, H = (int(v) for v in opt('--size', '1280x720').split('x'))
url = opt('--url', 'http://127.0.0.1:8812/?manual&dev=1')
clip_dt = float(opt('--clip', '0')) if '--clip' in argv else 0
out.mkdir(parents=True, exist_ok=True)
t0 = time.time()

def log(*a):
    print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': W, 'height': H})
    pg.set_default_timeout(400000)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url)
    pg.wait_for_function('() => window.__fida && window.__fida.game', timeout=90000)
    pg.wait_for_timeout(1500)
    pg.evaluate("() => { __fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; return 1; }")
    pg.evaluate("() => { __fida.ui.go('reservoir','tai'); __fida.game.setTime('noon','clear'); for (let i=0;i<20;i++) __fida.tick(1/30); return 1; }")
    if '--hud' not in argv:
        pg.add_style_tag(content='#ui{display:none!important}')
    # the game's own cook module (game.startCook wires it); the probe drives its clock directly
    r = pg.evaluate("""async () => {
      const cook = __fida.game.cook;
      window.__cook = cook;
      const D = await import('./js_slimshi/dishes_slimshi.js');
      window.__dishes = D;
      // the kitchens' scans, light probes and the chef's hands load on demand (not at the title
      // screen): ask for them, then wait, so the shots show the real rooms
      const set = await import('./js_slimshi/cookset_slimshi.js');
      if (cook.prefetch) cook.prefetch();
      const t1 = performance.now();
      const ready = () => (cook.assetsReady ? cook.assetsReady() : set.cookAssetsReady());
      while (!ready() && performance.now() - t1 < 90000) await new Promise((r) => setTimeout(r, 250));
      return { ready: ready(), waited: Math.round(performance.now() - t1), cooks: cook.COOKS.map((c) => c.key) };
    }""")
    log('module', r)

    catch = {'id': fish, 'kind': 'fish', 'weightKg': kg, 'q': 4}
    if length > 0:
        catch['lengthCm'] = length

    def advance(sec):
        n = max(0, int(round(sec * 30)) - 1)
        pg.evaluate("(n) => { for (let i = 0; i < n; i++) __cook.update(1/30, null); __fida.step(1); return 1; }", n)

    runs = []
    if dishes:
        for d in dishes:
            if ':' in d:
                k, dd = d.split(':'); runs.append((k, dd))
            else:
                k = pg.evaluate("(d) => (__dishes.DISH[d] ? __dishes.DISH[d].cooks[0] : 'siji')", d)
                runs.append((k, d))
    else:
        runs = [(k, None) for k in cooks]

    for key, dish in runs:
        pg.evaluate("(c) => { __cook.show(c, () => {}); for (let i = 0; i < 40; i++) __cook.update(1/30, null); return __cook.state; }", catch)
        if key != 'prep':
            info = pg.evaluate("([k, d]) => { __cook.choose(k, null, d); return { state: __cook.state, dish: __cook.dish ? __cook.dish.id : null, recipe: __cook.dish ? __cook.dish.recipe : null, dur: __cook.station.duration, kitchen: __cook.rigKey }; }", [key, dish])
            log('chosen', info)
        else:
            info = {'dur': 6}
        tag = f'{key}' + (f'_{dish}' if dish else '')
        if '--js' in argv:
            log('js', pg.evaluate('() => { ' + opt('--js', '') + ' }'))
        if clip_dt > 0:
            res = pg.evaluate("(dt) => __cook.clipScan ? __cook.clipScan(dt) : 'no clipScan'", clip_dt)
            log('clip', tag, json.dumps(res, ensure_ascii=False)[:8000])
            pg.evaluate("([k, d]) => { __cook.choose(k, null, d); return 1; }", [key, dish])
        if '--cam' in argv:
            pg.evaluate("(c) => { __cook.debugCam = c; return 1; }", [float(v) for v in opt('--cam', '').split(',')])
        times = [(float(info.get('dur', 18)) - 0.05 if t == 'end' else float(t)) for t in times_raw]
        prev = 0.0
        for si, tk in enumerate(times):
            if '--each' in argv:
                log('each', pg.evaluate('(i) => { ' + opt('--each', '') + ' }', si))
            advance(tk - prev)
            prev = tk
            path = out / f'cook_{tag}_{tk:04.1f}.png'
            pg.screenshot(path=str(path))
            st = pg.evaluate("() => ({ s: __cook.state, t: +__cook.t.toFixed(2) })")
            if '--stats' in argv:
                st['stats'] = pg.evaluate("() => __cook.stats ? __cook.stats() : null")
            log('shot', path, st)

    if '--checks' in argv:
        res = pg.evaluate("""() => {
          const c = __cook, out = {};
          const run = (name, f) => { try { f(); out[name] = 'ok'; } catch (e) { out[name] = 'THROW ' + e.message; } };
          run('show twice', () => { c.show({ id: 'carp', kind: 'fish', weightKg: 3, lengthCm: 60 }); c.show({ id: 'carp', kind: 'fish', weightKg: 3, lengthCm: 60 }); for (let i = 0; i < 10; i++) c.update(1/30); });
          run('unknown fish', () => { c.show({ id: 'nope', kind: 'fish', weightKg: 1, lengthCm: 30 }); c.choose('jiahua'); for (let i = 0; i < 30; i++) c.update(1/30); });
          run('seafood not in SPECIES', () => { for (const id of ['prawn', 'crab', 'squid', 'scallop']) { c.show({ id, kind: 'fish', weightKg: 0.2 }); for (const k of ['siji', 'jiahua', 'niuti', 'taomilao']) { c.choose(k); for (let i = 0; i < 12; i++) c.update(0.5); } } });
          run('null catch', () => { c.show(null); c.choose('niuti'); for (let i = 0; i < 10; i++) c.update(1/30); });
          run('hide mid-cook', () => { c.show({ id: 'bass', kind: 'fish', weightKg: 1, lengthCm: 40 }); c.choose('taomilao'); for (let i = 0; i < 90; i++) c.update(1/30); c.hide(); for (let i = 0; i < 60; i++) c.update(1/30); });
          out.afterHide = { state: c.state, enabled: c.pass.enabled };
          run('bad key', () => { c.show({ id: 'bass', kind: 'fish', weightKg: 1, lengthCm: 40 }); c.choose('???'); for (let i = 0; i < 5; i++) c.update(1/30); });
          run('bad dish', () => { c.show({ id: 'bass', kind: 'fish', weightKg: 1, lengthCm: 40 }); c.choose('siji', null, 'nope'); for (let i = 0; i < 5; i++) c.update(1/30); });
          run('every dish, tiny + huge', () => { for (const L of [8, 160]) for (const d of __dishes.DISHES) { const f = d.fam || []; const id = f.includes('prawn') ? 'prawn' : f.includes('crab') ? 'crab' : f.includes('squid') ? 'squid' : f.includes('scallop') ? 'scallop' : 'bass'; c.show({ id, kind: 'fish', weightKg: 9, lengthCm: L }); c.choose(d.cooks[0], null, d.id); for (let i = 0; i < 16; i++) c.update(0.6); } });
          run('full run to done', () => { c.show({ id: 'bass', kind: 'fish', weightKg: 1, lengthCm: 40 }); c.choose('siji'); for (let i = 0; i < 70; i++) c.update(0.4); });
          out.doneState = c.state;
          run('resize', () => c.resize());
          run('hide twice', () => { c.hide(); c.hide(); for (let i = 0; i < 60; i++) c.update(1/30); });
          out.animErr = !!c.animErr;
          __fida.step(1);
          return out;
        }""")
        log('checks', res)

    log('final state', pg.evaluate("() => __cook.state"))
    errs = [l for l in logs if 'error' in l or 'pageerror' in l or 'cook' in l]
    log('console problems:', len(errs))
    for l in errs[:30]:
        print('   ', l[:500])
    b.close()
