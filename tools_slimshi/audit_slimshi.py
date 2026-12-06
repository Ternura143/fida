"""Visual audit: every method at every stage, from the player's eye and from outside.

python audit_slimshi.py OUTDIR [URL] [--only tai,lure_res,...]
For each case it plays the method like a player (cast, wait, retrieve, bite, fight, land),
and at each stage saves the player's view plus a side view of the hands, rod and reel
(camera 0.9 m to the right of the head, looking at the hands) and, in fights, a view of the
fish and line from above. Names: <case>_<nn>_<stage>_{eye,side,fish}.png
"""
import os
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

def _stub_missing(route, req):
    """Another session sometimes imports a module it has not written yet: answer with a stub,
    so the harness still runs. A real file is served untouched."""
    r = route.fetch()
    if r.status < 400:
        route.fulfill(response=r)
    else:
        route.fulfill(status=200, content_type='application/javascript',
                      body="export const SEAFOOD_LOOKS = {}; export function buildSeafood() { return null; }")


OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
URL = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else os.environ.get('FIDA_URL', 'http://127.0.0.1:8812/?manual&dev=1')
ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
CASES = [('tai', 'reservoir', 'tai'), ('lure_res', 'reservoir', 'lure'), ('lure_surge', 'surge', 'lure'), ('lure_coast', 'coast', 'lure'),
         ('sea', 'harbor', 'sea'), ('fly', 'stream', 'fly'), ('ice', 'ice', 'ice')]

HELP = r"""
() => {
  const F = window.__fida, g = F.game, T = F.THREE;
  const A = window.A = {};
  A.ticks = (n) => { for (let i = 0; i < n; i++) F.tick(); };
  A.eye = () => { F.step(1); };
  // a camera outside the player, looking at a point: render once with the game's camera moved, then restore
  A.view = (from, at, fov = 40) => {
    const c = g.camera, p0 = c.position.clone(), q0 = c.quaternion.clone(), f0 = c.fov;
    c.position.copy(from); c.lookAt(at); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
    g.render();
    c.position.copy(p0); c.quaternion.copy(q0); c.fov = f0; c.updateProjectionMatrix(); c.updateMatrixWorld();
  };
  A.handsAt = () => { const p = new T.Vector3(), q = new T.Vector3(); g.arms.right.group.children[0].getWorldPosition(p); g.arms.left.group.children[0].getWorldPosition(q); return p.add(q).multiplyScalar(0.5); };
  A.side = () => {
    const c = g.camera, r = new T.Vector3(1, 0, 0).applyQuaternion(c.quaternion); r.y = 0; r.normalize();
    const f = new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion); f.y = 0; f.normalize();
    const at = A.handsAt();
    A.view(at.clone().addScaledVector(r, 0.75).addScaledVector(f, 0.35).add(new T.Vector3(0, 0.15, 0)), at, 45);
  };
  A.front = () => {
    const c = g.camera, f = new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion); f.y = 0; f.normalize();
    const at = A.handsAt();
    A.view(at.clone().addScaledVector(f, 0.8).add(new T.Vector3(0.0, 0.1, 0)), at, 45);
  };
  A.fish = () => {
    const m = g.mode; const p = (m.fishPos || m.lurePos || m.floatPos); if (!p) return F.step(1);
    const c = g.camera; const d = p.clone().sub(c.position); d.y = 0; const L = d.length(); d.normalize();
    // beside a boat the usual spot (back toward the angler) is inside the hull: look back from beyond the fish
    if (g.spot && g.spot.boat) return A.view(p.clone().addScaledVector(d, 2.5).add(new T.Vector3(0, 1.2, 0)), p, 50);
    A.view(p.clone().addScaledVector(d, -Math.min(4, L * 0.4)).add(new T.Vector3(0.8, 1.6, 0)), p, 50);
  };
  A.netv = () => {
    const h = g.netHoop; if (!g.netAnim) return F.step(1);
    const c = g.camera, f = h.clone().sub(c.position); f.y = 0; f.normalize();
    const r = new T.Vector3(-f.z, 0, f.x);
    A.view(h.clone().addScaledVector(r, 1.5).addScaledVector(f, 0.4).add(new T.Vector3(0, 0.7, 0)), h.clone().addScaledVector(f, -0.5).add(new T.Vector3(0, 0.1, 0)), 50);
  };
  A.fightTick = (n) => { const m = g.mode; for (let i = 0; i < n && m.state === 'fight'; i++) { const f = m.fight; const lim = g.modeId === 'tai' || g.modeId === 'ice' ? f.lineKg * 0.65 : (f.dragKg || f.lineKg) * 0.85; const pull = f.tension < lim && f.behaviour !== 'jump'; F.hold(pull); F.tick(); } };
  A.land = () => { const m = g.mode; let n = 0; while (m.state === 'fight' && n++ < 6000) { const f = m.fight; const lim = g.modeId === 'tai' || g.modeId === 'ice' ? f.lineKg * 0.65 : (f.dragKg || f.lineKg) * 0.85; F.hold(f.tension < lim && f.behaviour !== 'jump'); if (f.canLand) { g.injectSpace = true; F.key('Space'); } F.tick(); } F.hold(false); };
  return 1;
}
"""

# per method: a list of (stage, js to reach it, views)
NET = [('land1', "A.land(); A.ticks(20)", 'eye,side,net'), ('land2', "A.ticks(26)", 'eye,net'), ('land3', "A.ticks(24)", 'eye,net'), ('land4', "A.ticks(24)", 'eye,side,net')]
def plan(mode):
    if mode == 'tai':
        return [('idle', "A.ticks(10)", 'eye,side'),
                ('charge', "__fida.hold(true); A.ticks(10)", 'eye,side'),
                ('cast', "__fida.hold(false); A.ticks(6)", 'eye,side'),
                ('wait', "A.ticks(160)", 'eye,side,fish'),
                ('fight1', "__fida.game.mode.forceHook(); A.ticks(10); A.fightTick(60)", 'eye,side,fish'),
                ('fight2', "A.fightTick(150)", 'eye,side,fish'),
                ] + NET + [('reveal', "A.ticks(120)", 'eye')]
    if mode == 'lure':
        return [('idle', "A.ticks(10)", 'eye,side,front'),
                ('charge', "__fida.aim(0.05,0.05); __fida.hold(true); A.ticks(25)", 'eye,side'),
                ('cast', "__fida.hold(false); A.ticks(8)", 'eye,side'),
                ('flight', "A.ticks(25)", 'eye'),
                ('retrieve1', "let n=0; while(__fida.game.mode.state!=='retrieve' && n++<300) __fida.tick(); __fida.hold(true); A.ticks(20)", 'eye,side,front,fish'),
                ('retrieve2', "A.ticks(7)", 'eye,side,front'),
                ('letout', "__fida.hold(false); __fida.game.holdLetOut=true; A.ticks(40)", 'eye,side,fish'),
                ('fight1', "__fida.game.holdLetOut=false; A.ticks(2); __fida.hold(true); A.ticks(10); __fida.game.mode.forceHook(); A.ticks(5); A.fightTick(60)", 'eye,side,fish'),
                ('fight2', "A.fightTick(200)", 'eye,side,fish'),
                ] + NET + [('reveal', "A.ticks(120)", 'eye')]
    if mode == 'sea':
        return [('idle', "A.ticks(10)", 'eye,side,front'),
                ('drop', "__fida.hold(true); __fida.tick(); __fida.hold(false); A.ticks(90)", 'eye,side'),
                ('jig', "for (let k=0;k<3;k++){ __fida.hold(true); __fida.tick(); __fida.hold(false); A.ticks(30);} ", 'eye,side'),
                ('fight1', "__fida.game.mode.forceHook(); A.ticks(5); A.fightTick(80)", 'eye,side'),
                ('fight2', "A.fightTick(300)", 'eye,side,fish'),
                ] + NET + [('reveal', "A.ticks(120)", 'eye')]
    if mode == 'fly':
        return [('idle', "A.ticks(10)", 'eye,side'),
                ('back', "__fida.hold(true); A.ticks(12)", 'eye,side'),
                ('fwd', "const m=__fida.game.mode; let n=0; while(m.strokeT<m.strokeLen && n++<200) __fida.tick(); __fida.hold(false); A.ticks(10)", 'eye,side'),
                ('drift', "const m=__fida.game.mode; for(let k=0;k<2;k++){ __fida.hold(true); __fida.tick(); let n=0; while(m.strokeT<m.strokeLen && n++<200) __fida.tick(); __fida.hold(false); __fida.tick(); n=0; while(m.strokeT<m.strokeLen*0.9 && n++<200) __fida.tick(); } let n=0; while(m.state!=='drift' && n++<300) __fida.tick(); A.ticks(40)", 'eye,side,fish'),
                ('fight1', "__fida.game.mode.forceHook(); A.ticks(5); A.fightTick(80)", 'eye,side,fish'),
                ] + NET + [('reveal', "A.ticks(120)", 'eye')]
    if mode == 'ice':
        return [('idle', "A.ticks(10)", 'eye'),
                ('drill', "__fida.hold(true); A.ticks(60)", 'eye,side'),
                ('drilled', "const m=__fida.game.mode; let n=0; while(m.state==='drill' && n++<400) __fida.tick(); __fida.hold(false); n=0; while(m.state!=='ready' && n++<200) __fida.tick(); A.ticks(10)", 'eye,side'),
                ('drop', "__fida.hold(true); __fida.tick(); __fida.hold(false); A.ticks(60)", 'eye,side,fish'),
                ('jig', "const m=__fida.game.mode; let n=0; while(m.state==='drop' && n++<600) __fida.tick(); A.ticks(20)", 'eye,side'),
                ('fight1', "__fida.game.mode.forceHook(); A.ticks(5); A.fightTick(60)", 'eye,side'),
                ('landing', "A.land(); A.ticks(30)", 'eye,side'),
                ('reveal', "A.ticks(120)", 'eye')]

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.route('**/js_slimshi/seafood_slimshi.js', _stub_missing)
    pg.goto(URL); pg.wait_for_function('() => !!window.__fida', timeout=180000); pg.wait_for_timeout(1500)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HELP)
    for name, spot, mode in CASES:
        if ONLY and name not in ONLY: continue
        t0 = time.time()
        pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.game.setTime('noon','clear'); A.ticks(40); 1")
        pg.wait_for_timeout(1500)
        for i, (stage, js, views) in enumerate(plan(mode)):
            try:
                pg.evaluate("() => { " + js + "; return 1; }")
            except Exception as e:
                print(name, stage, 'ERR', str(e)[:300]); continue
            st = pg.evaluate("() => ({ s: __fida.game.mode && __fida.game.mode.state, g: __fida.game.state })")
            for v in views.split(','):
                pg.evaluate({'eye': "A.eye()", 'side': "A.side()", 'front': "A.front()", 'fish': "A.fish()", 'net': "A.netv()"}[v])
                pg.wait_for_timeout(250 if stage != 'reveal' else 900)
                pg.screenshot(path=str(OUT / f'{name}_{i:02d}_{stage}_{v}.png'))
            print(name, stage, st, flush=True)
        # put the catch away before the next case
        pg.evaluate("() => { const c = document.getElementById('card'); if (c) c.classList.remove('on'); if (__fida.game.state === 'reveal') __fida.game.closeReveal(); A.ticks(5); return 1; }")
        print(name, 'done', round(time.time() - t0), 's', flush=True)
    print('console:', len(logs))
    for l in logs[:30]: print('  ', l[:300])
    b.close()
