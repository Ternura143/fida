"""Wave probe: the boat against the sea it floats on, measured, at several wave phases.

python waveprobe_slimshi.py OUTDIR [--url URL] [--shots] [--weather clear,storm] [--phases N]

For the harbour (boat) it samples a grid over the hull in the boat's own frame and reports, per
phase and weather:
  wet     hull grid points where the rendered sea stands above the deck inside the hull (water
          in the cockpit) and the worst height of it
  keel    keel points where the sea has dropped below the keel (the hull floating above it)
  wl      mean and spread of the sea's height at the waterline stations (the hull's heave error)
  cam     the eye's height over the sea under it and the near plane's lowest corner over the sea
For the coast it reports the sea against the rock ledge and the shore.
With --shots it saves the player's view and outside views (beam, quarter, low) at each phase.
"""
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
OUT = Path(args[0]); OUT.mkdir(parents=True, exist_ok=True)
url = "http://127.0.0.1:8844/?manual&dev=1"
if '--url' in args: i = args.index('--url'); url = args[i + 1]; del args[i:i + 2]
SHOTS = '--shots' in args
WEATHERS = args[args.index('--weather') + 1].split(',') if '--weather' in args else ['clear', 'storm']
PHASES = int(args[args.index('--phases') + 1]) if '--phases' in args else 6
CASES = args[args.index('--cases') + 1].split(',') if '--cases' in args else ['harbor', 'coast']

MEASURE = r"""
() => {
  const F = window.__fida, g = F.game, T = F.THREE;
  const W = window.WP = {};
  W.ticks = (n) => { for (let i = 0; i < n; i++) F.tick(); };
  W.view = (from, at, fov = 40) => {
    const c = g.camera, p0 = c.position.clone(), q0 = c.quaternion.clone(), f0 = c.fov;
    c.position.copy(from); c.lookAt(at); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
    g.render();
    c.position.copy(p0); c.quaternion.copy(q0); c.fov = f0; c.updateProjectionMatrix(); c.updateMatrixWorld();
  };
  W.boat = () => g.spot.boat && (g.mode && g.mode.hull || g.spot.root.children[1]);
  // the hull's lines (same as boat_slimshi.js)
  const L = 9.0, Z0 = -5.58, TOE = 0.47;
  const beamAt = (u) => 1.5 * (u < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.55) / 0.45, 2.2))));
  const sheerAt = (u) => 1.05 + Math.pow(Math.max(0, u - 0.45) / 0.55, 2) * 0.45;
  const keelAt = (u) => -0.85 + Math.pow(Math.max(0, u - 0.62) / 0.38, 1.8) * 0.95;
  W.hull = () => {
    const b = W.boat(); if (!b) return null;
    b.updateMatrixWorld(true);
    const inv = b.matrixWorld.clone().invert();
    const t = g.time, water = g.water;
    const local = new T.Vector3(), world = new T.Vector3();
    let wet = 0, wetMax = -9, n = 0, keelDry = 0, keelMax = -9, deckMin = 9;
    const wl = [];
    // the sea's height in the boat's frame at a deck point: walk down the boat's local vertical
    const seaLocalY = (x, z) => {
      // a vertical line in the boat frame through (x, ?, z); find where it meets the sea
      let lo = -3, hi = 3;
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        world.set(x, mid, z).applyMatrix4(b.matrixWorld);
        if (world.y > water.heightAt(world.x, world.z, t)) hi = mid; else lo = mid;
      }
      return (lo + hi) / 2;
    };
    for (let i = 0; i <= 18; i++) {
      const u = 0.02 + i / 18 * 0.93, z = Z0 + u * L, bw = beamAt(u) - 0.15;
      for (let j = -3; j <= 3; j++) {
        const x = bw * j / 3;
        const y = seaLocalY(x, z);
        n++;
        deckMin = Math.min(deckMin, TOE - y);
        if (y > TOE) { wet++; wetMax = Math.max(wetMax, y - TOE); }
      }
      // keel: the sea below the keel line at the centreline means the hull floats over a trough
      const yk = seaLocalY(0, z);
      if (yk < keelAt(u)) { keelDry++; keelMax = Math.max(keelMax, keelAt(u) - yk); }
      // the waterline at the hull side (topsides at ~0 m)
      wl.push(seaLocalY(-(beamAt(u) * 0.9), z), seaLocalY(beamAt(u) * 0.9, z));
    }
    const mean = wl.reduce((a, b) => a + b, 0) / wl.length;
    const sd = Math.sqrt(wl.reduce((a, b) => a + (b - mean) ** 2, 0) / wl.length);
    // the eye over the sea, and the near plane's lowest corner
    const c = g.camera; c.updateMatrixWorld();
    const eyeOver = c.position.y - water.heightAt(c.position.x, c.position.z, t);
    let nearMin = 9;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const p = new T.Vector3(sx, sy, -1).unproject(c);
      nearMin = Math.min(nearMin, p.y - water.heightAt(p.x, p.z, t));
    }
    return { n, wet, wetMax: +wetMax.toFixed(3), deckClear: +deckMin.toFixed(3), keelDry, keelMax: +keelMax.toFixed(3), wlMean: +mean.toFixed(3), wlSd: +sd.toFixed(3), eyeOver: +eyeOver.toFixed(2), nearOver: +nearMin.toFixed(2), amp: +(water.uniforms.uAmp.value).toFixed(2), boatY: +b.position.y.toFixed(3), pitch: +b.rotation.x.toFixed(3), roll: +b.rotation.z.toFixed(3) };
  };
  // the coast: the sea against the rocks the angler stands on and near the shore
  W.coast = () => {
    const sp = g.spot, water = g.water, t = g.time, h = sp.heightFn;
    const c = g.camera;
    const eyeOver = c.position.y - water.heightAt(c.position.x, c.position.z, t);
    // under the ledge: the sea's height vs the ground over a ring 1–6 m out from the eye
    let over = 0, n = 0;
    for (let r = 1; r <= 6; r += 1) for (let a = -1.2; a <= 1.2; a += 0.3) {
      const x = c.position.x - Math.sin(g.camYaw + a) * r, z = c.position.z - Math.cos(g.camYaw + a) * r;
      const wy = water.heightAt(x, z, t), gy = h(x, z);
      n++; if (wy > gy + 0.02 && gy > -0.3) over++;
    }
    return { eyeOver: +eyeOver.toFixed(2), wetGround: over, n, amp: +(water.uniforms.uAmp.value).toFixed(2) };
  };
  return 1;
}
"""

res = {}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    logs = []
    pg.on('pageerror', lambda e: logs.append(str(e)))
    pg.goto(url); pg.wait_for_function('() => !!window.__fida', timeout=180000)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(MEASURE)
    for case in CASES:
        mode = 'sea' if case == 'harbor' else 'lure'
        for wx in WEATHERS:
            pg.evaluate(f"__fida.ui.go('{case}','{mode}'); __fida.game.setTime('noon','{wx}'); WP.ticks(30); 1")
            # let the swell build to the weather (it eases in slowly)
            pg.evaluate("const u = __fida.game.water.uniforms.uAmp; WP.ticks(30); 1")
            pg.evaluate("WP.ticks(600); 1")
            for k in range(PHASES):
                pg.evaluate("WP.ticks(17); 1")
                o = pg.evaluate("WP.hull()" if case == 'harbor' else "WP.coast()")
                key = f'{case}/{wx}/{k}'
                res[key] = o
                print(key, json.dumps(o))
                if SHOTS:
                    pg.evaluate("__fida.step(1); 1"); pg.wait_for_timeout(200)
                    pg.screenshot(path=str(OUT / f'{case}_{wx}_{k}_eye.png'))
                    if case == 'harbor':
                        for nm, js in [('beam', "const B=WP.boat(); const c=B.position.clone(); WP.view(c.clone().add(new __fida.THREE.Vector3(-12, 1.6, 0.5)), c.clone().add(new __fida.THREE.Vector3(0, 0.3, 0)), 45)"),
                                       ('low', "const B=WP.boat(); const c=B.position.clone(); WP.view(c.clone().add(new __fida.THREE.Vector3(-6, 0.5, 7)), c.clone().add(new __fida.THREE.Vector3(0, 0.2, 0)), 50)"),
                                       ('deck', "const B=WP.boat(); B.updateMatrixWorld(); const T=__fida.THREE; const f=new T.Vector3(0.0, 3.2, 3.8).applyMatrix4(B.matrixWorld), a=new T.Vector3(0, 0.4, -2.5).applyMatrix4(B.matrixWorld); WP.view(f, a, 60)")]:
                            pg.evaluate("() => { " + js + "; return 1; }"); pg.wait_for_timeout(150)
                            pg.screenshot(path=str(OUT / f'{case}_{wx}_{k}_{nm}.png'))
    if logs: print('PAGE ERRORS', logs[:5])
    (OUT / 'wave_slimshi.json').write_text(json.dumps(res, indent=1))
    b.close()
