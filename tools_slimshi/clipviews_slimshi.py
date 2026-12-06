"""Interpenetration probe: close cameras on every contact point, many stages, all methods.
python clip_slimshi.py OUTDIR
"""
import sys, re, os
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
URL = os.environ.get('FIDA_URL', 'http://127.0.0.1:8812/?manual&dev=1')
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audit_slimshi.py')).read()
HELP = re.search(r'HELP = r"""(.*?)"""', src, re.S).group(1)
EXTRA = r"""
() => {
  const F = window.__fida, g = F.game, T = F.THREE;
  const A = window.A;
  // camera helpers that look at a world point from a given offset, without moving the game
  A.at = (p, off, fov = 35) => { const c = g.camera, p0 = c.position.clone(), q0 = c.quaternion.clone(), f0 = c.fov;
    c.position.copy(p).add(off); c.lookAt(p); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); g.render();
    c.position.copy(p0); c.quaternion.copy(q0); c.fov = f0; c.updateProjectionMatrix(); c.updateMatrixWorld(); };
  A.rodPts = () => { const r = (g.mode && g.mode.rod) || g.rod; const o = {}; if (!r) return o;
    for (const k of ['base', 'tip', 'axis', 'segments', 'spine']) if (r[k] !== undefined) o[k] = r[k] && r[k].isVector3 ? [r[k].x, r[k].y, r[k].z] : String(r[k]).slice(0, 90);
    return o; };
  A.grip = (t = 0) => { const r = (g.mode && g.mode.rod) || g.rod; if (!r) return; const p = r.base.clone().addScaledVector(r.axis, t); A.at(p, new T.Vector3(0.18, 0.10, 0.22)); };
  A.butt = () => { const r = (g.mode && g.mode.rod) || g.rod; if (!r) return; const p = r.base.clone(); A.at(p, new T.Vector3(0.16, 0.08, 0.18)); };
  A.feet = () => { const L = g.legs; const p = (L && L.feet && L.feet[0] && L.feet[0].world) ? L.feet[0].world.clone() : g.camera.position.clone().add(new T.Vector3(0, -1.4, -0.4));
    A.at(p, new T.Vector3(0.9, 0.4, 0.5), 45); };
  A.lineSag = () => { const m = g.mode; const a = (g.mode && g.mode.rod ? g.mode.rod.tip : null) || (g.rod && g.rod.tip), b = m && (m.lurePos || m.floatPos || m.jigPos || m.bobPos);
    if (!a || !b) return 'no line ends'; A.at(b.clone().lerp(a, 0.5), new T.Vector3(0.0, 0.5, 0.5), 50); };
  return 1;
}
"""


SPOTS = os.environ.get('CLIP_SPOTS', 'reservoir:tai,reservoir:lure,harbor:sea,stream:fly,ice:ice,coast:lure,villa:tai')


def run():
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = b.new_page(viewport={'width': 1280, 'height': 720})
        pg.set_default_timeout(300000)
        pg.on('pageerror', lambda e: print('[pageerror]', e))
        pg.goto(URL); pg.wait_for_timeout(5000)
        pg.evaluate("__fida.sim(4); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
        pg.evaluate(HELP); pg.evaluate(EXTRA)

        def shot(name, js, wait=220):
            r = pg.evaluate("() => { try { " + js + "; return 'ok' } catch (e) { return String(e).slice(0,200) } }")
            if r != 'ok':
                print(name, r, flush=True); return
            pg.wait_for_timeout(wait)
            pg.screenshot(path=str(OUT / f'{name}.png')); print('shot', name, flush=True)

        for spot, mode in [tuple(s.split(':')) for s in SPOTS.split(',')]:
            pg.evaluate(f"() => {{ __fida.ui.go('{spot}','{mode}'); __fida.game.setTime('noon','clear'); A.ticks(40); return 1 }}")
            pg.wait_for_timeout(900)
            tag = f'{spot}_{mode}'
            # grip, butt, feet, rod data
            print(tag, pg.evaluate("() => JSON.stringify(A.rodPts())")[:400], flush=True)
            shot(f'{tag}_a_grip', "A.grip(0.0)")
            shot(f'{tag}_b_gripmid', "A.grip(0.35)")
            shot(f'{tag}_c_butt', "A.butt()")
            shot(f'{tag}_d_feet', "A.feet()")
            shot(f'{tag}_e_side', "A.side()")
            shot(f'{tag}_f_front', "A.front()")
            # charge / cast
            pg.evaluate("() => { __fida.aim(0.08, 0.02); __fida.hold(true); A.ticks(14); return 1 }")
            shot(f'{tag}_g_charge_grip', "A.grip(0.0)")
            shot(f'{tag}_h_charge_side', "A.side()")
            pg.evaluate("() => { __fida.hold(false); A.ticks(4); return 1 }")
            shot(f'{tag}_i_cast_side', "A.side()")
            shot(f'{tag}_j_cast_front', "A.front()")
            shot(f'{tag}_k_cast_eye', "A.eye()")
            shot(f'{tag}_l_line', "A.lineSag()")
            # fight
            r = pg.evaluate("() => { const m=__fida.game.mode; try { m.forceHook(); A.ticks(8); A.fightTick(80); return m.fight ? 'ok' : 'nofight' } catch(e) { return String(e) } }")
            print(tag, 'fight', r, flush=True)
            shot(f'{tag}_m_fight_side', "A.side()")
            shot(f'{tag}_n_fight_front', "A.front()")
            shot(f'{tag}_o_fight_grip', "A.grip(0.0)")
            shot(f'{tag}_p_fight_reel', "A.grip(0.22)")
            shot(f'{tag}_q_fight_line', "A.lineSag()")
            # net
            pg.evaluate("() => { A.land(); A.ticks(30); return 1 }")
            shot(f'{tag}_r_net_eye', "A.eye()")
            shot(f'{tag}_s_net_side', "A.side()")
            shot(f'{tag}_t_netv', "A.netv()")
            shot(f'{tag}_u_land_feet', "A.feet()")
        b.close()


run()
