"""Grip check: how each hand really holds what it holds, measured from the skinned hand's joints.

python gripcheck_slimshi.py OUTDIR [--only tai,spin,bait,sea,fly,ice] [--noshots] [--orig DIR] [--json OUT.json]

Per method and stage, for every visible hand:
  web    angle (deg) between the knuckle row (little-finger knuckle -> index knuckle) and the
         rod axis toward the tip. A real grip on a rod has the thumb-index web (虎口) facing the
         tip, so the knuckle row runs along the rod: target < 25. A 'trumpet' hand (knuckles
         across the rod, fingers along it) reads ~90.
  idx    angle between the index finger (knuckle -> tip) and the rod axis (only meaningful where
         the index is laid along the blank: spinning, fly).
  thumb  angle between the thumb (first joint -> tip) and the rod axis (thumb on top along the
         grip: target < 35).
  split  spinning: fingers whose knuckle is ahead of the reel stem / behind it ('2/2' = the
         stem between middle and ring fingers). Baitcaster: fingers above / below the blank.
  knob   cranking hand: the nearest finger pad to the crank knob, mm.
  roll   cranking hand: how far the back of the hand turns with the crank over a full turn (deg).
  line   line hand: distance from the index finger's middle segment to the line, mm.
  box    any part of either arm in the lower-centre box (|x|<0.5, -0.9<y<0 NDC).
  still  frames where a crank knob moved (in the reel's own frame, winding direction) with no
         hand on it, over the stage.
Shots: side and front close-ups of every holding hand, plus the eye view.
"""
import os
import re, sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
OUT = Path(args[0]); OUT.mkdir(parents=True, exist_ok=True)
ONLY = args[args.index('--only') + 1].split(',') if '--only' in args else None
SHOTS = '--noshots' not in args
VIEWS = args[args.index('--views') + 1].split(',') if '--views' in args else ['side', 'front']
STAGE_ONLY = args[args.index('--stages') + 1].split(',') if '--stages' in args else None
JSON_OUT = args[args.index('--json') + 1] if '--json' in args else None
src = (Path(__file__).parent / 'audit_slimshi.py').read_text()
HELP = re.search(r'HELP = r"""(.*?)"""', src, re.S).group(1)

MEASURE = r"""
() => {
  const F = window.__fida, g = F.game, T = F.THREE;
  const G = window.G = {};
  const deg = (a) => +(a * 180 / Math.PI).toFixed(0);
  const wp = (o) => o.getWorldPosition(new T.Vector3());
  const bonesOf = (a) => { if (a._bones) return a._bones; const b = {}; a.hand.group.traverse((o) => { if (o.isBone) b[o.name] = o; }); if (Object.keys(b).length) a._bones = b; return b; };
  const angle = (v, ax) => deg(Math.acos(Math.max(-1, Math.min(1, v.clone().normalize().dot(ax)))));
  const segDist = (p, a, b) => { const u = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(u) / Math.max(1e-9, u.lengthSq()))); return a.clone().addScaledVector(u, t).distanceTo(p); };
  G.roles = () => {
    const m = g.mode, rod = m.rod, kind = rod.kind || 'pole';
    const r = { right: null, left: null };
    // the right hand holds the rod or palms the reel in every method; the left hand cranks
    // (or holds the fly line). That is the angler the user asked for: cranks on the LEFT.
    if (kind === 'pole') { r.right = 'rod'; r.left = 'rod2'; }
    else if (kind === 'fly') { r.right = 'rod'; r.left = 'line'; }
    else { r.right = 'rod'; r.left = 'crank'; }
    return r;
  };
  G.knob = () => { const reel = g.mode.rod.reel; if (!reel || !reel.handle) return null; reel.handle.updateWorldMatrix(true, true); return reel.knobLocal.clone().applyMatrix4(reel.handle.matrixWorld); };
  G.hand = (side) => {
    const m = g.mode, rod = m.rod, kind = rod.kind || 'pole', a = g.arms[side];
    if (!a.group.visible) return null;
    const B = bonesOf(a); if (!B['index-finger-phalanx-proximal']) return { loading: true };
    a.hand.group.updateMatrixWorld(true);
    const P = (n) => wp(B[n]);
    const ax = rod.axis.clone().normalize();
    const role = G.roles()[side];
    const o = { role };
    o.web = angle(P('index-finger-phalanx-proximal').sub(P('pinky-finger-phalanx-proximal')), ax);
    o.idx = angle(P('index-finger-tip').sub(P('index-finger-phalanx-proximal')), ax);
    o.thumb = angle(P('thumb-tip').sub(P('thumb-phalanx-proximal')), ax);
    const fingers = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
    if (rod.reelMount && (kind === 'spin' || kind === 'inline' || kind === 'fly')) {
      // fingers ahead of / behind the reel's stem (the stem sits at the reel mount)
      const st = rod.reelMount.clone();
      const sgn = fingers.map((f) => Math.sign(P(f + '-phalanx-intermediate').sub(st).dot(ax)));
      o.split = sgn.filter((s) => s > 0).length + '/' + sgn.filter((s) => s <= 0).length;
    }
    if (kind === 'bait' || kind === 'conv') {
      // fingers above / below the blank (the rod's up, out of the reel's foot)
      const rup = new T.Vector3(0, 1, 0).addScaledVector(ax, -ax.y).normalize();
      // by the knuckle (the finger's base): a pistol grip has the index above the foot and the
      // middle, ring and little below it
      // fingers above / below the reel: the fingertips against the reel's own centre line
      const sgn = [...fingers, 'thumb'].map((f) => Math.sign(P(f + '-tip').sub(rod.reelMount).projectOnPlane(ax).dot(rup)));
      o.split = sgn.map((s) => s > 0 ? 'u' : 'd').join('');
    }
    // the rod hand: how far its fist is from the blank's axis (mm), to catch a hand off the rod
    if (role === 'rod' || role === 'rod2') {
      const c = P('middle-finger-phalanx-proximal').lerp(P('thumb-phalanx-distal'), 0.5);
      const d = c.clone().sub(rod.base); o.offAxis = +(d.sub(ax.clone().multiplyScalar(d.dot(ax))).length() * 1000).toFixed(0);
    }
    if (role === 'crank') {
      const k = G.knob();
      if (k) {
        let best = 1e9;
        for (const f of [...fingers, 'thumb']) for (const p of ['phalanx-intermediate', 'phalanx-distal', 'tip']) { const n = f + '-' + p; if (B[n]) best = Math.min(best, P(n).distanceTo(k)); }
        o.knob = +((best - 0.0115 - 0.009) * 1000).toFixed(0);   // clearance: a finger joint sits its own radius + the knob's off the axis
      }
    }
    if (role === 'line' && rod.lineVia) {
      const pts = rod.guideLine.geometry.attributes.position;
      // the line near the hand: the polyline reel -> via -> first guide
      let best = 1e9;
      for (let i = 0; i + 1 < Math.min(pts.count, 4); i++) {
        const a0 = new T.Vector3().fromBufferAttribute(pts, i).applyMatrix4(rod.guideLine.matrixWorld);
        const a1 = new T.Vector3().fromBufferAttribute(pts, i + 1).applyMatrix4(rod.guideLine.matrixWorld);
        for (const n of ['index-finger-phalanx-intermediate', 'index-finger-phalanx-distal']) best = Math.min(best, segDist(P(n), a0, a1));
      }
      o.line = +(best * 1000).toFixed(0);
      o.via = +(P('index-finger-phalanx-intermediate').distanceTo(rod.lineVia) * 1000).toFixed(0);
    }
    o.box = g.arms.inBox(g.camera, a) ? 1 : 0;
    return o;
  };
  G.measure = () => {
    const m = g.mode; if (!m || !m.rod) return { skip: true };
    return { state: m.state, kind: m.rod.kind || 'pole', right: G.hand('right'), left: G.hand('left') };
  };
  /* run n ticks with fn() before each; record crank roll and 'knob moved with no hand'.
     Also the coupling numbers the hands have to obey:
       couple  the crank hand against the crank: how far the hand went round the axle minus how
               far the crank went, per frame, summed (deg). A hand riding its knob reads 0.
       spool   the spool against the line: how far the spool turned, times the radius the line
               is wound at, minus the line that went out or came in (mm, summed absolute).
               A spool that free-wheels while the line stands still reads large.
       bailH   frames where the bail moved with no hand near it.
       jump    the largest distance any finger joint moved in one frame (mm), and where.
     Every quantity is measured from the objects themselves, not from what the mode intended. */
  G.run = (n, fn) => {
    const m = g.mode, reel = m.rod && m.rod.reel;
    const S = { still: 0, stillOut: 0, turned: 0, rollMin: 1e9, rollMax: -1e9, couple: 0, wound: 0, spool: 0, bailH: 0, jump: 0, jumpAt: '', rodJump: 0 };
    let prev = null, pHand = null, pSpool = null, pOut = null, pBail = null, pJ = null;
    const crankAxle = () => {
      if (!reel || !reel.handle) return null;
      reel.handle.updateWorldMatrix(true, true);
      const o = wp(reel.handle);
      const ax = new T.Vector3(1, 0, 0).applyQuaternion(reel.handle.getWorldQuaternion(new T.Quaternion())).normalize();
      return { o, ax };
    };
    const jointsNow = () => {
      const out = [];
      for (const sd of ['right', 'left']) {
        // a hand that was not drawn last frame cannot have jumped: it was not there
        const a = g.arms[sd]; if (!a.group.visible) { out.push(null); continue; }
        const B = bonesOf(a); if (!B['index-finger-phalanx-proximal']) { out.push(null); continue; }
        const r = {};
        for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger', 'thumb']) for (const j of ['phalanx-proximal', 'phalanx-distal']) { const b = B[f + '-' + j]; if (b) r[sd[0] + f[0] + j[8]] = wp(b); }
        out.push(r);
      }
      return out;
    };
    for (let i = 0; i < n; i++) {
      if (fn) fn(i);
      F.tick();
      // the biggest one-frame move of any finger joint: a pose that pops shows up here
      {
        const J = jointsNow();
        if (pJ) for (let k = 0; k < 2; k++) {
          if (!J[k] || !pJ[k]) continue;
          for (const n2 of Object.keys(J[k])) if (pJ[k][n2]) { const d = J[k][n2].distanceTo(pJ[k][n2]) * 1000; if (d > S.jump) { S.jump = +d.toFixed(1); S.jumpAt = n2; } }
        }
        pJ = J;
      }
      // how far the ROD itself moved this frame: a hand welded to a rod being whipped through a
      // strike or a back-cast moves with it, and that is not a pop. jump is only a fault when it
      // is much larger than rodJump.
      {
        const rp = m.rod.base.clone().addScaledVector(m.rod.axis, 0.3);
        if (S.pRod) { const d = rp.distanceTo(S.pRod) * 1000; if (d > S.rodJump) S.rodJump = +d.toFixed(1); }
        S.pRod = rp;
      }
      if (!reel || !reel.handle) continue;
      const k = G.knob();
      reel.group.updateWorldMatrix(true, true);
      const inv = reel.group.matrixWorld.clone().invert();
      // the crank's own angle (the handle's local rotation), not a position-derived one
      // the thing the hand would turn: the crank of a geared reel, the spool of a fly or inline one
      // what a hand would be turning: the crank the hand holds. Only turn() moves log.crank, so
      // a spool spun by line going out is not counted as 'something moved with no hand on it'.
      const ang = reel.log ? reel.log.crank : (reel.kind === 'fly' || reel.kind === 'inline' ? reel.spool.rotation.x : reel.handle.rotation.x);
      if (prev != null) {
        let d = ang - prev; d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        if (Math.abs(d) > 0.01) {
          // is any hand on the knob?
          let on = false;
          for (const s of ['right', 'left']) {
            const a = g.arms[s]; if (!a.group.visible) continue;
            const B = bonesOf(a); if (!B['index-finger-phalanx-proximal']) continue;
            for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger', 'thumb']) if (wp(B[f + '-phalanx-distal']).distanceTo(k) < 0.045) on = true;
          }
          if (!on) S.still++;
          S.turned += Math.abs(d);
        }
      }
      prev = ang;
      /* The cranking hand against the crank it holds. A hand that rides its knob keeps the SAME
         place relative to that knob while the crank goes round, so what is measured is how far
         (hand - knob) drifts in the crank's own rotating frame, in millimetres, over the frames
         where the crank is being wound: 0 means the knob turns exactly with the hand. (Comparing
         angles about the axle charges a perfectly riding hand for the geometry of its own offset.) */
      {
        const role = G.roles();
        const cs2 = role.right === 'crank' ? 'right' : role.left === 'crank' ? 'left' : null;
        if (cs2 && g.arms[cs2].group.visible && reel.knobLocal) {
          reel.handle.updateWorldMatrix(true, true);
          const k = reel.knobLocal.clone().applyMatrix4(reel.handle.matrixWorld);
          // every knob here turns freely on its own stem, so a hand that holds it keeps its own
          // orientation while the knob goes round: the offset is measured in the rod's frame
          const rq = g.mode.rod.group.getWorldQuaternion(new T.Quaternion()).invert();
          const hp = g.arms[cs2].hand.group.getWorldPosition(new T.Vector3()).sub(k).applyQuaternion(rq);
          const cr = reel.log ? reel.log.crank : ang;
          if (!S.pOff0) S.pOff0 = hp.clone();
          if (S.pCrank != null && Math.abs(cr - S.pCrank) > 0.004) {
            const d = +(hp.distanceTo(S.pOff0) * 1000).toFixed(1);
            if (d > S.couple) S.couple = d;
            S.wound += Math.abs(cr - S.pCrank) * 180 / Math.PI;
          }
          S.pCrank = cr;
        }
        S.pAng = ang;
      }
      // the spool against the line that left it, and the bail against the hand
      if (reel) {
        const sp = reel.spool || reel.drum;
        const lo = (m.lineOut != null ? m.lineOut : (m.line && m.line.length) || 0);
        /* the spool against the line that really left it. With the bail open on a spinning
           reel the line spirals off the lip and the spool is MEANT not to turn, so only the
           reels whose spool must follow the line are counted: the drum of a free-spooling
           conventional reel, a fly or inline spool, a baitcaster's spool on the cast. */
        const follows = !(reel.kind === 'spin' && reel.bailOpen);
        if (follows && sp && pSpool != null && pOut != null) {
          let ds = sp.rotation.x - pSpool; ds = Math.atan2(Math.sin(ds), Math.cos(ds));
          const rL = reel.lineOnSpool ? reel.lineOnSpool() : 0.013;
          const dLine = Math.abs(lo - pOut);
          // what the crank itself wound in this frame does not come off the spool's own turn
          if (dLine > 1e-5 || Math.abs(ds) > 1e-4) S.spool += Math.abs(Math.abs(ds * rL) - dLine) * 1000;
        }
        if (sp) pSpool = sp.rotation.x;
        pOut = lo;
        if (pBail != null && pBail !== !!reel.bailOpen) {
          let near = false;
          const bp = reel.lineExit ? reel.lineExit.clone() : null;
          for (const sd of ['right', 'left']) {
            const a = g.arms[sd]; if (!a.group.visible || !bp) continue;
            const B = bonesOf(a); if (!B['index-finger-phalanx-distal']) continue;
            for (const f of ['index-finger', 'middle-finger', 'thumb']) if (wp(B[f + '-phalanx-distal']).distanceTo(bp) < 0.14) near = true;
          }
          if (!near) S.bailH++;
        }
        pBail = !!reel.bailOpen;
      }
      // the cranking hand's roll about the crank axle (back of hand direction in the reel's frame)
      const role = G.roles();
      const cs = role.right === 'crank' ? 'right' : role.left === 'crank' ? 'left' : null;
      if (cs && g.arms[cs].group.visible) {
        const q = g.arms[cs].hand.group.getWorldQuaternion(new T.Quaternion());
        // the wrist's roll is measured as a continuous angle about the crank axle
        const dorsal = new T.Vector3(0, 1, 0).applyQuaternion(q).transformDirection(inv);
        const k2 = Math.atan2(dorsal.z, dorsal.y);
        if (S.prevK != null) { let dd = k2 - S.prevK; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); S.rollSum = (S.rollSum || 0) + dd * 180 / Math.PI; }
        S.prevK = k2;
      }
    }
    S.turned = +(S.turned * 180 / Math.PI).toFixed(0);
    S.couple = +S.couple.toFixed(1); S.spool = +S.spool.toFixed(0); S.wound = +(S.wound || 0).toFixed(0);
    delete S.pAng; delete S.pCrank; delete S.pOff0; delete S.pRod;
    S.roll = S.rollSum != null ? +S.rollSum.toFixed(0) : null;
    delete S.rollSum; delete S.prevK;
    return S;
  };
  /* a close-up camera on one hand: 'side' from the hand's outside, 'front' from ahead along the rod, 'top' from above */
  G.shot = (side, view) => {
    const a = g.arms[side], rod = g.mode.rod;
    const at = a.hand.group.getWorldPosition(new T.Vector3());
    // the hand's own frame, so the views really are the back of the hand and the finger side
    const q = a.hand.group.getWorldQuaternion(new T.Quaternion());
    const ax = new T.Vector3(0, 0, 1).applyQuaternion(q).normalize();
    const up = new T.Vector3(0, 1, 0);
    const dorsal = new T.Vector3(0, 1, 0).applyQuaternion(q).normalize();
    const across = new T.Vector3(1, 0, 0).applyQuaternion(q).normalize();
    const out = side === 'right' ? 1 : -1;
    let from;
    if (view === 'side') from = at.clone().addScaledVector(dorsal, -0.46).addScaledVector(ax, -0.06).addScaledVector(across, 0.14);  // the palm side
    else if (view === 'front') from = at.clone().addScaledVector(ax, 0.44).addScaledVector(dorsal, 0.10);     // the fingers' side
    else if (view === 'top') from = at.clone().addScaledVector(up, 0.34).addScaledVector(ax, -0.05);
    else from = at.clone().addScaledVector(dorsal, -0.30);                                                     // the palm
    A.view(from, at, 30);
  };
  return 1;
}
"""

TICK = "(n) => G.run(n)"
CASES = {
  'tai': ('reservoir', 'tai', [
      ('idle', "return G.run(20)", ['right']),
      ('lift', "__fida.hold(true); return G.run(14)", ['right', 'left']),
      ('cast', "__fida.hold(false); return G.run(8)", ['right', 'left']),
      ('wait', "return G.run(150)", ['right']),
      ('hook', "__fida.game.mode.forceHook(); return G.run(8)", ['right', 'left']),
      ('fight', "const m=__fida.game.mode; return G.run(60, () => { const f=m.fight; if (f) __fida.hold(f.tension < f.lineKg*0.65); })", ['right', 'left'])]),
  'spin': ('reservoir', 'lure', [
      ('idle', "return G.run(20)", ['right', 'left']),
      ('charge', "__fida.aim(0.05,0.05); __fida.hold(true); return G.run(25)", ['right', 'left']),
      ('flight', "__fida.hold(false); return G.run(20)", ['right', 'left']),
      ('retrieve', "const m=__fida.game.mode; let n=0; while(m.state!=='retrieve' && n++<300) __fida.tick(); __fida.hold(true); return G.run(24)", ['right', 'left']),
      ('fight', "__fida.game.mode.forceHook(); return G.run(60, (i) => { const f=__fida.game.mode.fight; if (f) __fida.hold(f.tension < (f.dragKg||f.lineKg)*0.85); })", ['right', 'left'])]),
  'bait': ('surge', 'lure', [
      ('idle', "return G.run(20)", ['left', 'right']),
      ('charge', "__fida.aim(0.05,0.05); __fida.hold(true); return G.run(20)", ['left', 'right']),
      ('retrieve', "__fida.hold(false); const m=__fida.game.mode; let n=0; while(m.state!=='retrieve' && n++<300) __fida.tick(); __fida.hold(true); return G.run(24)", ['left', 'right']),
      ('fight', "__fida.game.mode.forceHook(); return G.run(60, (i) => { const f=__fida.game.mode.fight; if (f) __fida.hold(f.tension < (f.dragKg||f.lineKg)*0.85); })", ['left', 'right'])]),
  'sea': ('harbor', 'sea', [
      ('idle', "return G.run(20)", ['left', 'right']),
      ('drop', "__fida.hold(true); __fida.tick(); __fida.hold(false); return G.run(60)", ['left', 'right']),
      ('fight', "__fida.game.mode.forceHook(); return G.run(60, (i) => { const f=__fida.game.mode.fight; if (f) __fida.hold(f.tension < (f.dragKg||f.lineKg)*0.85); })", ['left', 'right'])]),
  'fly': ('stream', 'fly', [
      ('idle', "return G.run(20)", ['right', 'left']),
      ('back', "__fida.hold(true); return G.run(12)", ['right', 'left']),
      ('drift', "const m=__fida.game.mode; let n=0; while(m.strokeT<m.strokeLen && n++<200) __fida.tick(); __fida.hold(false); n=0; while(m.state!=='drift' && n++<400) __fida.tick(); return G.run(30)", ['right', 'left']),
      ('fightreel', "__fida.game.mode.forceHook(); __fida.tick(); return G.run(40, () => __fida.hold(true))", ['right', 'left']),
      ('fightstrip', "return G.run(30, () => __fida.hold(false))", ['right', 'left'])]),
  'ice': ('ice', 'ice', [
      ('drop', "const m=__fida.game.mode; __fida.hold(true); let n=0; while(m.state==='drill' && n++<500) __fida.tick(); __fida.hold(false); n=0; while(m.state!=='ready' && n++<200) __fida.tick(); __fida.hold(true); __fida.tick(); __fida.hold(false); return G.run(40)", ['right', 'left']),
      ('jig', "const m=__fida.game.mode; let n=0; while(m.state==='drop' && n++<600) __fida.tick(); return G.run(30, (i) => __fida.hold(i % 10 < 6))", ['right', 'left']),
      ('fight', "__fida.game.mode.forceHook(); return G.run(60, (i) => { const f=__fida.game.mode.fight; if (f) __fida.hold(f.tension < f.lineKg*0.65); })", ['right', 'left'])]),
}

def _stub_if_missing(route, stub):
    resp = route.fetch()
    if resp.status < 400:
        route.fulfill(response=resp)
    else:
        route.fulfill(status=200, content_type='application/javascript', body=stub)

results = {}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    if '--orig' in args:
        od = Path(args[args.index('--orig') + 1])
        for fn in ['body_slimshi.js', 'arms_slimshi.js', 'cloth_slimshi.js', 'lowerbody_slimshi.js']:
            if not (od / fn).exists(): continue
            body = (od / fn).read_text()
            pg.route(f'**/js_slimshi/{fn}*', (lambda b: lambda route, *_: route.fulfill(status=200, content_type='application/javascript', body=b))(body))
    # another session may have imported a module it has not written yet: answer a 404 with a stub
    pg.route('**/js_slimshi/seafood_slimshi.js', lambda route, req: _stub_if_missing(route, "export const SEAFOOD_LOOKS = {}; export function buildSeafood() { return null; }"))
    pg.goto(os.environ.get('FIDA_URL', 'http://127.0.0.1:8812/?manual&dev=1')); pg.wait_for_function('() => !!window.__fida', timeout=180000); pg.wait_for_timeout(1500)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HELP); pg.evaluate(MEASURE)
    for name, (spot, mode, stages) in CASES.items():
        if ONLY and name not in ONLY: continue
        pg.evaluate(f"(() => {{ const F=__fida, g=F.game; F.ui.go('{spot}','{mode}'); g.setTime('noon','clear'); A.ticks(40); if (g.mode.structures) g.mode.structures.items.length = 0; return 1; }})()")
        pg.wait_for_timeout(600)
        for stage, js, hands in stages:
            if STAGE_ONLY and stage not in STAGE_ONLY: continue
            try: run = pg.evaluate("() => { " + js + " }")
            except Exception as e: print(name, stage, 'ERR', str(e)[:200]); continue
            mm = pg.evaluate("G.measure()")
            results[f'{name}/{stage}'] = {'m': mm, 'run': run}
            def fmt(h):
                if not h: return '-'
                return ' '.join(f'{k}={v}' for k, v in h.items())
            r = run or {}
            print(f'{name}/{stage} [{mm.get("state")}] still={r.get("still")} turned={r.get("turned")} roll={r.get("roll")}'
                  f' couple={r.get("couple")}/{r.get("wound")} spool={r.get("spool")} bailH={r.get("bailH")} jump={r.get("jump")}@{r.get("jumpAt")} rod={r.get("rodJump")}', flush=True)
            print('    R:', fmt(mm.get('right')))
            print('    L:', fmt(mm.get('left')))
            if SHOTS:
                pg.evaluate("__fida.step(1)"); pg.screenshot(path=str(OUT / f'{name}_{stage}_eye.png'))
                for hs in hands:
                    vis = pg.evaluate(f"__fida.game.arms['{hs}'].group.visible")
                    if not vis: continue
                    for v in ([] if VIEWS == ['none'] else VIEWS):
                        pg.evaluate(f"(() => {{ G.shot('{hs}', '{v}'); return 1; }})()")
                        pg.screenshot(path=str(OUT / f'{name}_{stage}_{hs}_{v}.png'))
        pg.evaluate("() => { __fida.hold(false); const g=__fida.game; if (g.state === 'reveal') g.closeReveal(); for (let i=0;i<3;i++) __fida.tick(); return 1; }")
    print('console errors:', len(errs), errs[:5])
    b.close()
if JSON_OUT: Path(JSON_OUT).write_text(json.dumps(results, indent=1))
