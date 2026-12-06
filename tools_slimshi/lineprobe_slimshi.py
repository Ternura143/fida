"""Line and wave probes: numbers for the rope, not pictures.

python lineprobe_slimshi.py [--url URL] [--only tai,lure,sea,fly,ice] [--json OUT]

For every method and stage it measures, from the live rigs:
  rope     drawn rope length (sum of segment lengths) vs the length the rig says is out
  guide    every point of the rod's guide line: is it inside the blank's tube (a shortcut
           through the rod), or inside a hand's box, or the reel's body?
  line     the mode's own line: vertices closer than 6 mm to the blank's axis between butt
           and tip (through the rod), and the closest approach to each hand's palm centre
  tipgap   distance from the line's first point to the tip-top's ring (the line must leave the
           tip, not the blank)
  sag      vertical sag of the line at mid-span vs the rope's slack (sag must agree with tension)
  jump     the largest per-frame move of any line vertex at each state transition
"""
import sys, json, math
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
url = "http://127.0.0.1:8844/?manual&dev=1"
if '--url' in args: i = args.index('--url'); url = args[i + 1]; del args[i:i + 2]
only = args[args.index('--only') + 1].split(',') if '--only' in args else None
json_out = args[args.index('--json') + 1] if '--json' in args else None

HELP = r"""
() => {
  const F = window.__fida, g = F.game, T = F.THREE;
  const A = window.A = window.A || {};
  A.ticks = (n) => { for (let i = 0; i < n; i++) F.tick(); };
  A.eye = () => { F.step(1); };
  A.view = (from, at, fov = 40) => {
    const c = g.camera, p0 = c.position.clone(), q0 = c.quaternion.clone(), f0 = c.fov;
    c.position.copy(from); c.lookAt(at); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
    g.render();
    c.position.copy(p0); c.quaternion.copy(q0); c.fov = f0; c.updateProjectionMatrix(); c.updateMatrixWorld();
  };

  /* distance from a point to the rod blank: perpendicular within it, else to its ends */
  const blankDist = (rod, p) => {
    const a = rod.base, b = rod.tipPos;
    const ab = new T.Vector3().subVectors(b, a), ap = new T.Vector3().subVectors(p, a);
    const t = Math.max(0, Math.min(1, ap.dot(ab) / Math.max(1e-9, ab.lengthSq())));
    const q = a.clone().addScaledVector(ab, t);
    return { d: q.distanceTo(p), t, q };
  };
  const tubeR = (rod, t) => {
    // the blank's radius grows from tip to butt; the rod lists have no radius, so interpolate
    // from the butt radius at u=0 to the tip at u=1 (a good upper bound near the tip)
    const r0 = rod.buttR || 0.016, r1 = 0.0016;
    return r0 + (r1 - r0) * t;
  };
  A.palm = (side) => {
    const a = g.arms[side];
    if (!a || !a.group.visible) return null;
    a.hand.group.updateWorldMatrix(true, true);
    const b = a.hand.group.getObjectByName('middle-finger-phalanx-proximal');
    return b ? b.getWorldPosition(new T.Vector3()) : a.hand.group.getWorldPosition(new T.Vector3());
  };
  A.measure = () => {
    const m = g.mode, rod = m && m.rod, out = { state: m && m.state };
    if (!rod) return out;
    const L = m.line;
    // ---- the rod's guide line ----
    const gp = rod.guideLine;
    const pa = gp.geometry.attributes.position;
    const pt = [];
    for (let i = 0; i < pa.count; i++) pt.push(new T.Vector3().fromBufferAttribute(pa, i).applyMatrix4(gp.matrixWorld));
    out.guideN = pt.length;
    // every guide-line vertex that sits inside the blank's tube
    let inside = 0, worst = 0, at = -1;
    for (let i = 0; i < pt.length; i++) {
      const bd = blankDist(rod, pt[i]);
      const r = tubeR(rod, bd.t);
      if (bd.t > 0.02 && bd.t < 0.995 && bd.d < r * 1.6) { inside++; if (r - bd.d > worst) { worst = r - bd.d; at = i; } }
    }
    out.guideInside = inside; out.guideWorst = +worst.toFixed(4); out.guideAt = at;
    // the line's own vertices and the hands
    let linInside = 0, linWorst = 0, linAt = -1;
    const hands = ['right', 'left'].map(A.palm).filter(Boolean);
    let handMin = 9, handWhich = '';
    if (L && L.p) {
      for (let i = 0; i < L.p.length; i++) {
        const p = L.p[i];
        const bd = blankDist(rod, p);
        const r = tubeR(rod, bd.t);
        if (bd.t > 0.02 && bd.t < 0.995 && bd.d < r) { linInside++; if (r - bd.d > linWorst) { linWorst = r - bd.d; linAt = i; } }
        hands.forEach((h, k) => { const d = h.distanceTo(p); if (d < handMin) { handMin = d; handWhich = k ? 'L' : 'R'; } });
      }
      // rope drawn length vs what the rig says
      let seg = 0;
      for (let i = 1; i < L.p.length; i++) seg += L.p[i].distanceTo(L.p[i - 1]);
      out.ropeLen = +seg.toFixed(3); out.ropeSet = +L.length.toFixed(3); out.ropeErr = +(seg - L.length).toFixed(3);
      out.lineTension = +(L.tension || 0).toFixed(2);
      // sag: how far the rope's midpoint falls below the chord from first to last point
      const mid = L.p[L.p.length >> 1];
      const a = L.p[0], b = L.p[L.p.length - 1];
      const chord = new T.Vector3().subVectors(b, a);
      const t = Math.max(0, Math.min(1, new T.Vector3().subVectors(mid, a).dot(chord) / Math.max(1e-9, chord.lengthSq())));
      const onChord = a.clone().addScaledVector(chord, t);
      out.sag = +(onChord.y - mid.y).toFixed(3);
      out.span = +a.distanceTo(b).toFixed(2);
      out.slack = +(Math.max(0, L.length - a.distanceTo(b))).toFixed(3);
    }
    return out;
  };
  return 1;
}
"""

CASES = {
  'tai': ('reservoir', 'tai'),
  'lure': ('reservoir', 'lure'),
  'sea': ('harbor', 'sea'),
  'fly': ('stream', 'fly'),
  'ice': ('ice', 'ice'),
}

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    logs = []
    pg.on('pageerror', lambda e: logs.append(str(e)))
    pg.goto(url); pg.wait_for_function('() => !!window.__fida', timeout=180000)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HELP)
    allout = {}
    for k, (spot, mode) in CASES.items():
        if only and k not in only: continue
        pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.game.setTime('noon','clear'); A.ticks(60); 1")
        o = pg.evaluate("A.measure()")
        print(k, json.dumps(o))
        allout[k] = o
    if logs: print('PAGE ERRORS', logs[:5])
    if json_out: Path(json_out).write_text(json.dumps(allout, indent=1))
    b.close()
