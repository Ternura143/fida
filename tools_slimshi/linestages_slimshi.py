"""Line probe, all methods, every stage, frame by frame.

python linestages_slimshi.py OUTDIR [--url URL] [--only tai,lure_res,...] [--shots]

Each case plays like a player (idle, cast, flight, landing, wait / retrieve / drift, bite, strike,
fight, landing) and, every simulated frame, measures the line:
  jump    the largest move of any line vertex that the ends do not explain (|Δp_i − lerp(Δa,Δb)|),
          i.e. the line's shape popping; reported per stage and at each state change
  endJ    the largest move of the line's far end in one frame (the lure/float/jaw jumping)
  len     |drawn rope − line out| (only while the line is not pulled straight)
  sagErr  in fights: measured mid-span sag vs w·s²/8T from the fight's tension (m)
  hand    deepest penetration of either hand by the rod line path or the fishing line (mm)
  blank   deepest penetration of the blank by the rod line path (mm)
  hull    (sea) line points inside the hull's skin; rod points inside the hull or bow rail
  ground  line points under the bank / bed (spot.heightFn), deepest (mm)
  solid   line points inside a solid top (platforms, rocks), deepest (mm; sampled)
Shots (--shots): the eye view and a side close-up of the line at the end of each stage.
"""
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
OUT = Path(args[0]); OUT.mkdir(parents=True, exist_ok=True)
url = "http://127.0.0.1:8844/?manual&dev=1"
if '--url' in args: i = args.index('--url'); url = args[i + 1]; del args[i:i + 2]
ONLY = args[args.index('--only') + 1].split(',') if '--only' in args else None
SHOTS = '--shots' in args

HARNESS = r"""
() => {
  const F = window.__fida, g = F.game, T = F.THREE;
  const H = window.H = {};
  H.view = (from, at, fov = 40) => {
    const c = g.camera, p0 = c.position.clone(), q0 = c.quaternion.clone(), f0 = c.fov;
    c.position.copy(from); c.lookAt(at); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
    g.render();
    c.position.copy(p0); c.quaternion.copy(q0); c.fov = f0; c.updateProjectionMatrix(); c.updateMatrixWorld();
  };
  const segDist = (p, a, b) => { const u = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(u) / Math.max(1e-12, u.lengthSq()))); return a.clone().addScaledVector(u, t).distanceTo(p); };
  const FING = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
  const JN = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'];
  const JR = [0.0105, 0.0088, 0.0076, 0.0068, 0.006];
  H.handCaps = () => {
    const caps = [];
    for (const side of ['right', 'left']) {
      const a = g.arms[side]; if (!a.group.visible) continue;
      const B = {}; a.hand.group.traverse((o) => { if (o.isBone) B[o.name] = o; });
      a.hand.group.updateMatrixWorld(true);
      const sc = a.hand.group.scale.x || 1;
      for (const f of FING) { let prev = null, pr = 0; JN.forEach((j, k) => { const b = B[f + '-' + j]; if (!b) return; const p = b.getWorldPosition(new T.Vector3()); const r = JR[k] * sc; if (prev) caps.push({ a: prev, b: p, r: Math.max(r, pr) * 0.95, side }); prev = p; pr = r; }); }
    }
    return caps;
  };
  H.line = () => {
    const m = g.mode; if (!m) return null;
    if (m.line && m.line.p) return m.line.p;
    if (m.iceLine && m.iceLine.p) return m.iceLine.p;        // ice: the rope down the bore
    if (m.ropePts) return m.ropePts;                          // fly: the verlet fly line
    return null;
  };
  H.lineObj = () => { const m = g.mode; return (m.line && m.line.p) ? m.line : (m.iceLine || null); };
  H.reset = () => { H.stats = {}; H.info = {}; H.trans = []; };
  H.newCase = () => { H.prev = null; H.lastState = null; H.reset(); };
  H.reset();
  const stat = (k, v, info) => { if (v > (H.stats[k] || 0)) { H.stats[k] = +v.toFixed(4); if (info !== undefined) H.info[k] = info; } };
  H.frame = (i) => {
    const m = g.mode; if (!m) return;
    if (!m.hull && g.spot && g.spot.boat) m.hull = g.spot.root.children.find((o) => o.userData && o.userData.isHull) || g.spot.root.children[1];
    const P = H.line();
    const st = m.state;
    if (P) {
      const N = P.length, a = P[0], b = P[N - 1];
      if (H.prev && H.prev.length === N) {
        const da = a.clone().sub(H.prev[0]), db = b.clone().sub(H.prev[N - 1]);
        let worst = 0;
        for (let k = 1; k < N - 1; k++) {
          const exp = da.clone().lerp(db, k / (N - 1));
          const d = P[k].clone().sub(H.prev[k]).sub(exp).length();
          if (d > worst) worst = d;
        }
        stat('jump', worst, { i, st }); stat('endJ', db.length(), { i, st, b: b.toArray().map((v) => +v.toFixed(2)) });
        if (st !== H.lastState) H.trans.push({ from: H.lastState, to: st, jump: +worst.toFixed(3), endJ: +db.length().toFixed(3) });
      }
      H.prev = P.map((p) => p.clone());
      const L = H.lineObj() || {};
      if (L.length != null && !(L.stretch > 0.001)) {
        let dl = 0; for (let k = 1; k < N; k++) dl += P[k].distanceTo(P[k - 1]);
        stat('len', Math.abs(dl - L.length));
      }
      // sag vs tension in a fight (air leg only, when the end is in the air or the entry known)
      if (m.fight && L && L.loadKg != null && L.sag != null) {
        const span = a.distanceTo(L.entryOnFilm ? L.entry : b);
        const want = Math.min(span * 0.35, L.weight * 1.6 * span * span / (8 * Math.max(0.004, L.loadKg)));
        // the drawn sag over the air leg's chord
        stat('sagErr', Math.abs((L.sag || 0) - want));
      }
      // ground
      const sp = g.spot;
      // (through the ice the bore is cut out of the sheet: heightFn is the ice, not a floor)
      if (sp.heightFn && g.modeId !== 'ice') { let w = 0, we = 0; P.forEach((p, k) => { const gy = sp.heightFn(p.x, p.z); if (p.y < gy - 0.002) { if (k === 0 || k === N - 1) we = Math.max(we, gy - p.y); else w = Math.max(w, gy - p.y); } }); stat('ground', w * 1000); stat('endGround', we * 1000); }
      if (L && L.length != null) { let dl = 0; for (let k = 1; k < N; k++) dl += P[k].distanceTo(P[k - 1]); H.lenEnd = L.stretch > 0.001 ? 0 : +Math.abs(dl - L.length).toFixed(3); }
      // solids, every 6th frame (raycasts)
      if (i % 6 === 0 && g.surfacesBelow && !sp.boat) {
        let w = 0;
        for (let k = 1; k < N - 1; k += 2) { const p = P[k]; const tops = g.surfacesBelow(p.x, p.z, p.y + 0.3, 0.6); for (const t of tops) if (p.y < t - 0.004 && p.y > t - 0.3 && t > sp.heightFn(p.x, p.z) + 0.01) w = Math.max(w, t - p.y); }
        stat('solid', w * 1000);
      }
      // hands vs the fishing line
      const caps = H.handCaps();
      let hw = 0;
      for (const p of P) for (const c of caps) { const d = segDist(p, c.a, c.b); if (d < c.r) hw = Math.max(hw, c.r - d); }
      stat('handLine', hw * 1000);
      // hull
      if (m.hull) {
        const inv = m.hull.matrixWorld.clone().invert();
        const L9 = 9.0, Z0 = -5.58;
        let n = 0;
        for (const p of P) { const q = p.clone().applyMatrix4(inv); const u = (q.z - Z0) / L9; if (u < 0 || u > 1) continue; const sh = 1.05 + Math.pow(Math.max(0, u - 0.45) / 0.55, 2) * 0.45; if (q.y > sh) continue; const hw2 = H.hw(u, q.y); if (Math.abs(q.x) < hw2 - 0.005) n++; }
        stat('hullLine', n);
      }
    }
    // the rod line path (reel → guides → tip)
    const rl = m.rodLine || (m.rod && m.rod.group.children.find((c) => c.isLine && c !== m.rod.guideLine && c.visible));
    if (m.rod && m.rod.reel) {
      const rlo = m.rodLine || null;
      if (rlo && rlo.update) rlo.update();
      // (before this round there was no rod-line object: read the rod's own straight guide line)
      let path = rlo && rlo.path ? rlo.path : null;
      if (!path) { const pa = m.rod.guideLine.geometry.attributes.position; path = []; for (let j = 0; j < pa.count; j++) path.push(new T.Vector3().fromBufferAttribute(pa, j)); }
      if (path) {
        const caps = H.handCaps();
        let hw = 0, bw = 0;
        for (let k = 0; k + 1 < path.length; k++) {
          const a0 = path[k], a1 = path[k + 1];
          for (let s = k === 0 ? 1 : 0; s <= 6; s++) {
            const q = a0.clone().lerp(a1, s / 6);
            for (const c of caps) { if (m.rod.lineVia && q.distanceTo(m.rod.lineVia) < 0.035) continue; const d = segDist(q, c.a, c.b); if (d < c.r && c.r - d > hw) { hw = c.r - d; H.hwInfo = { seg: k, of: path.length, side: c.side, st }; } }
            // blank: nearest axis point and the mesh radius there
            const R2 = m.rod.P; let bi = 0, bd = 1e9; for (let j = 0; j < R2.length; j++) { const d = R2[j].distanceTo(q); if (d < bd) { bd = d; bi = j; } }
            if (bi > 1 && bi < R2.length - 1) {
              const pa = m.rod.mesh.geometry.attributes.position, rad = Math.round(pa.count / R2.length);
              const r = Math.hypot(pa.getX(bi * rad) - R2[bi].x, pa.getY(bi * rad) - R2[bi].y, pa.getZ(bi * rad) - R2[bi].z);
              const d = Math.min(segDist(q, R2[bi - 1], R2[bi]), segDist(q, R2[bi], R2[bi + 1]));
              if (d < r * 0.97) bw = Math.max(bw, r - d);
            }
          }
        }
        stat('handRod', hw * 1000, H.hwInfo); stat('blank', bw * 1000);
      }
    }
    // the rod (butt to tip) vs the hull and the bow rail
    if (m.hull && m.rod) {
      const inv = m.hull.matrixWorld.clone().invert();
      const L9 = 9.0, Z0 = -5.58;
      let worst = 0;
      const butt = m.rod.base.clone().addScaledVector(m.rod.axis, -0.38);
      const pts = [butt, ...m.rod.P.filter((_, j) => j % 3 === 0)];
      for (const p of pts) {
        const q = p.clone().applyMatrix4(inv); const u = (q.z - Z0) / L9; if (u < 0 || u > 1) continue;
        const sh = 1.05 + Math.pow(Math.max(0, u - 0.45) / 0.55, 2) * 0.45;
        if (q.y < sh + 0.02) { const hw2 = H.hw(u, q.y); const inner = hw2 - 0.12; if (Math.abs(q.x) < hw2 && Math.abs(q.x) > inner) { const w = Math.min(hw2 - Math.abs(q.x), Math.abs(q.x) - inner); if (w > worst) { worst = w; H.rhInfo = { what: 'gunwale', q: q.toArray().map((v) => +v.toFixed(2)), st: m.state }; } } }
        // the bow rail tubes (top 0.60 and mid 0.33 over the sheer, at beam − 0.06), u ≥ 0.57
        if (u > 0.57) { const bx = H.beam(u) - 0.06; for (const hh of [0.6, 0.33]) { const d = Math.hypot(Math.abs(q.x) - bx, q.y - (sh + hh)); if (d < 0.0115 + 0.012 && 0.0235 - d > worst) { worst = 0.0235 - d; H.rhInfo = { what: 'rail' + hh, q: q.toArray().map((v) => +v.toFixed(2)), st: m.state }; } } }
      }
      stat('rodHull', worst * 1000, H.rhInfo);
    }
    H.lastState = st;
  };
  H.beam = (u) => 1.5 * (u < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.55) / 0.45, 2.2))));
  H.hw = (u, y) => {
    const b = H.beam(u), sh = 1.05 + Math.pow(Math.max(0, u - 0.45) / 0.55, 2) * 0.45, k = -0.85 + Math.pow(Math.max(0, u - 0.62) / 0.38, 1.8) * 0.95, c = -0.32 + Math.pow(Math.max(0, u - 0.55) / 0.45, 1.6) * 0.55, bc = b * 0.86;
    if (y <= k) return 0; if (y < c) return bc * Math.pow((y - k) / Math.max(1e-4, c - k), 1 / 1.1);
    if (y < sh) { const s = (y - c) / Math.max(1e-4, sh - c); return bc + (b - bc) * s + Math.sin(s * Math.PI) * 0.04 * b; }
    return b + 0.03;
  };
  H.run = (n, fn) => { for (let i = 0; i < n; i++) { if (fn && fn(i) === false) break; F.tick(); H.frame(i); } };
  H.fight = (n) => { const m = g.mode; H.run(n, () => { if (m.state !== 'fight') return false; const f = m.fight; const lim = g.modeId === 'tai' || g.modeId === 'ice' ? f.lineKg * 0.65 : (f.dragKg || f.lineKg) * 0.85; F.hold(f.tension < lim && f.behaviour !== 'jump'); }); };
  H.land = () => { const m = g.mode; let n = 0; H.run(6000, () => { if (m.state !== 'fight' || n++ > 6000) return false; const f = m.fight; const lim = g.modeId === 'tai' || g.modeId === 'ice' ? f.lineKg * 0.65 : (f.dragKg || f.lineKg) * 0.85; F.hold(f.tension < lim && f.behaviour !== 'jump'); if (f.canLand) { g.injectSpace = true; F.key('Space'); } }); F.hold(false); };
  H.side = () => {
    const P = H.line(); const m = g.mode; const c = g.camera;
    const r = new T.Vector3(1, 0, 0).applyQuaternion(c.quaternion); r.y = 0; r.normalize();
    const tip = m.rod ? m.rod.tipPos.clone() : c.position.clone();
    const end = P ? P[P.length - 1] : tip;
    const mid = tip.clone().lerp(end, 0.35);
    const span = tip.distanceTo(end);
    H.view(mid.clone().addScaledVector(r, Math.max(1.2, span * 0.6)).add(new T.Vector3(0, 0.3, 0)), mid, 50);
  };
  H.reelShot = () => {
    const m = g.mode; if (!m.rod) return F.step(1);
    const at = m.rod.reelMount.clone().addScaledVector(m.rod.axis, 0.18);
    const r = new T.Vector3().crossVectors(m.rod.axis, new T.Vector3(0, 1, 0)).normalize();
    H.view(at.clone().addScaledVector(r, -0.32).add(new T.Vector3(0, 0.1, 0)), at, 40);
  };
  return 1;
}
"""

CASES = [('tai', 'reservoir', 'tai'), ('lure_res', 'reservoir', 'lure'), ('lure_surge', 'surge', 'lure'), ('lure_coast', 'coast', 'lure'),
         ('sea_jig', 'harbor', 'sea'), ('sea_top', 'harbor', 'sea'), ('fly', 'stream', 'fly'), ('ice', 'ice', 'ice')]
STAGES = {
  'tai': [('idle', "H.run(20)"), ('lift', "__fida.hold(true); H.run(14)"), ('cast', "__fida.hold(false); H.run(30)"),
          ('settle', "H.run(60)"), ('wait', "H.run(90)"), ('strike', "__fida.game.mode.forceHook(); H.run(10)"),
          ('fight', "H.fight(150)"), ('land', "H.land(); H.run(150)")],
  'lure': [('idle', "H.run(20)"), ('charge', "__fida.aim(0.05,0.05); __fida.hold(true); H.run(25)"), ('flight', "__fida.hold(false); H.run(12)"),
           ('landing', "const m=__fida.game.mode; let n=0; H.run(300, () => !(m.state==='retrieve' || m.state==='snag' || m.state==='nested')); H.run(5)"),
           ('slack', "H.run(30)"),
           ('retrieve', "const m=__fida.game.mode; let n=0; while(m.state==='nested' && n++<10) m.untangle(true); n=0; while(m.state==='snag' && n++<60){ __fida.game.injectTwitch=true; H.run(3);} __fida.hold(true); H.run(40); __fida.hold(false)"),
           ('pause', "H.run(40)"),
           ('strike', "__fida.game.mode.forceHook(); H.run(10)"), ('fight', "H.fight(150)"), ('land', "H.land(); H.run(150)")],
  'sea_jig': [('idle', "H.run(20)"), ('drop', "__fida.hold(true); __fida.tick(); __fida.hold(false); H.run(90)"), ('bottom', "H.run(120)"),
              ('jig', "for (let k=0;k<3;k++){ __fida.hold(true); H.run(15); __fida.hold(false); H.run(10);} "),
              ('strike', "__fida.game.mode.forceHook(); H.run(10)"), ('fight', "H.fight(200)"), ('land', "H.land(); H.run(150)")],
  'sea_top': [('rig', "const m=__fida.game.mode; let n=0; while(m.rig!=='topwater' && n++<4){ m.nextRig ? m.nextRig() : 0; } H.run(20)"),
              ('charge', "__fida.hold(true); H.run(25)"), ('flight', "__fida.hold(false); H.run(15)"),
              ('landing', "const m=__fida.game.mode; H.run(300, () => m.state==='cast'); H.run(5)"),
              ('retrieve', "__fida.hold(true); H.run(40); __fida.hold(false); H.run(20)"),
              ('strike', "const m=__fida.game.mode; if (m.state==='retrieve' || m.state==='strike') m.forceHook(); H.run(10)"), ('fight', "H.fight(200)"), ('land', "H.land(); H.run(150)")],
  'fly': [('idle', "H.run(20)"), ('back', "__fida.hold(true); H.run(12)"),
          ('fwd', "const m=__fida.game.mode; H.run(200, () => m.strokeT < m.strokeLen); __fida.hold(false); H.run(12)"),
          ('settle', "const m=__fida.game.mode; H.run(400, () => m.state!=='drift')"), ('drift', "H.run(90)"),
          ('strike', "__fida.game.mode.forceHook(); H.run(10)"), ('fight', "H.fight(150)"), ('land', "H.land(); H.run(150)")],
  'ice': [('drill', "const m=__fida.game.mode; __fida.hold(true); H.run(500, () => m.state==='drill'); __fida.hold(false); H.run(200, () => m.state!=='ready')"),
          ('drop', "const m=__fida.game.mode; __fida.hold(true); __fida.tick(); __fida.hold(false); H.run(600, () => m.state==='drop')"),
          ('jig', "for (let k=0;k<3;k++){ __fida.hold(true); __fida.tick(); __fida.hold(false); H.run(30);} "),
          ('strike', "__fida.game.mode.forceHook(); H.run(10)"), ('fight', "H.fight(200)"), ('land', "H.land(); H.run(120)")],
}

res = {}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(600000)
    logs = []
    pg.on('pageerror', lambda e: logs.append(str(e)))
    pg.on('console', lambda m: logs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.wait_for_function('() => !!window.__fida', timeout=180000)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HARNESS)
    for name, spot, mode in CASES:
        if ONLY and name not in ONLY: continue
        pg.evaluate("document.querySelectorAll('.modal').forEach((el) => el.remove()); __fida.ui.modalOpen = false; __fida.game.uiBlock = false; 1")
        pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.game.setTime('noon','clear'); for (let i=0;i<40;i++) __fida.tick(); 1")
        pg.evaluate("H.newCase(); 1")
        key = name if name in STAGES else mode
        for stage, js in STAGES[key]:
            pg.evaluate("H.reset(); 1")
            try:
                pg.evaluate("() => { " + js + "; return 1; }")
            except Exception as e:
                print(f'{name}/{stage} ERR {str(e)[:200]}'); continue
            o = pg.evaluate("({ lenEnd: H.lenEnd, s: H.stats, info: H.info, t: H.trans, state: __fida.game.mode.state, out: __fida.game.mode.lineOut, L: __fida.game.mode.line && __fida.game.mode.line.length })")
            res[f'{name}/{stage}'] = o
            st = o['s']
            print(f"{name:10s} {stage:9s} {o['state']:9s} lenEnd={o.get('lenEnd')} " + ' '.join(f'{k}={v}' for k, v in st.items()) + (f"  trans={o['t']}" if o['t'] else ''))
            if '--info' in sys.argv: print('            info', json.dumps(o['info']))
            if SHOTS:
                pg.evaluate("__fida.step(1); 1"); pg.wait_for_timeout(150)
                pg.screenshot(path=str(OUT / f'{name}_{stage}_eye.png'))
                pg.evaluate("H.side(); 1"); pg.wait_for_timeout(150)
                pg.screenshot(path=str(OUT / f'{name}_{stage}_side.png'))
                if stage in ('idle', 'retrieve', 'fight', 'drift', 'jig'):
                    pg.evaluate("H.reelShot(); 1"); pg.wait_for_timeout(150)
                    pg.screenshot(path=str(OUT / f'{name}_{stage}_reel.png'))
    print('errors', len(logs)); [print('  ', l[:300]) for l in logs[:10]]
    (OUT / 'linestages_slimshi.json').write_text(json.dumps(res, indent=1))
    b.close()
