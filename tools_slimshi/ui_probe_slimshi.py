"""Interface probe: every screen and every method's HUD at many window sizes, in zh and en,
with an automatic layout check (things off screen, things on top of each other, HUD over the
float / line / fish, text cut off, touch targets under 40 px).

python ui_probe_slimshi.py OUTDIR [--url URL] [--sizes all|WxH,...] [--langs zh,en]
                           [--screens title,map,...|none] [--hud tai,lure,sea,fly,ice|none]
                           [--stages wait,bite,fightHi,fightLo,land]

Writes OUTDIR/<lang>/<screen>_<W>x<H>.png, one contact sheet per screen across sizes
(OUTDIR/sheet_<lang>_<screen>.png) and OUTDIR/report.json; prints every problem found.
Sizes up to 768 px wide run in a touch context (coarse pointer).
"""
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
def opt(name, default):
    if name in args:
        i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return default

OUT_OPT = opt('--out', None)
URL = opt('--url', 'http://127.0.0.1:8843/?manual&dev=1')
if 'manual' not in URL:
    URL = URL + ('&' if '?' in URL else '?') + 'manual&dev=1'
ALL = [(360, 640), (390, 844), (768, 1024), (1024, 600), (1024, 768), (1280, 600), (1280, 720), (1366, 768), (1920, 1080), (2560, 1440), (1600, 500)]
sz = opt('--sizes', 'all')
SIZES = ALL if sz == 'all' else [tuple(int(x) for x in s.split('x')) for s in sz.split(',')]
LANGS = opt('--langs', 'zh,en').split(',')
SCREENS_ALL = ['title', 'identity', 'map', 'swim', 'tackle', 'shop', 'dex', 'settings', 'review', 'untangle', 'aquarium', 'tune', 'tasks', 'tours', 'card', 'cook', 'tutor']
sc = opt('--screens', 'all')
SCREENS = SCREENS_ALL if sc == 'all' else ([] if sc == 'none' else sc.split(','))
hd = opt('--hud', 'tai,lure,sea,fly,ice')
HUD = [] if hd == 'none' else hd.split(',')
STAGES = opt('--stages', 'wait,bite,fightHi,fightLo,land').split(',')
OUT = Path(OUT_OPT if OUT_OPT else (args[0] if args else './tmp_work_slimshi/ui_probe_slimshi'))
OUT.mkdir(parents=True, exist_ok=True)
SWIM = {'tai': 'reservoir', 'lure': 'reservoir', 'sea': 'harbor', 'fly': 'stream', 'ice': 'ice'}
FISH = {'tai': ('crucian', 28), 'lure': ('bass', 45), 'sea': ('seabream', 50), 'fly': ('rainbow', 45), 'ice': ('perch', 30)}

HELP = r"""
() => {
  const F = window.__fida, g = F.game;
  const U = window.U = {};
  U.ticks = (n) => { for (let i = 0; i < n; i++) F.tick(); };
  U.clean = () => {
    document.querySelectorAll('.modal').forEach((el) => el.remove());
    F.ui.modalOpen = false; g.uiBlock = false; g.paused = false;
    if (g.state === 'reveal') g.closeReveal();
    const cu = document.getElementById('cookui'); if (cu && !cu.classList.contains('hidden')) { cu.className = 'hidden'; document.getElementById('hud').classList.remove('cooking'); try { g.closeCook(); } catch (e) {} }
    const card = document.getElementById('card'); if (card) card.classList.remove('on');
    if (g.view === 'aquarium') { try { g.closeAquarium(); } catch (e) {} }
  };
  U.finishAnims = () => document.getAnimations().forEach((a) => { try { const d = a.effect && a.effect.getComputedTiming(); if (d && d.endTime !== Infinity) a.finish(); else a.currentTime = 4000; } catch (e) {} });
  /* drive a method to a stage: wait (rig in the water), bite, fightHi, fightLo, land */
  U.stage = (spot, mode, stage, fish) => {
    U.clean();
    for (const k of ['tai', 'lure', 'sea', 'fly', 'ice', 'raid']) F.profile.tutorial[k] = true;
    F.profile.devTarget = fish ? { id: fish[0], len: fish[1] } : null;
    F.ui.go(spot, mode); U.ticks(40);
    g.setTime && g.setTime('morning', 'clear');
    const m = g.mode;
    if (m.structures) m.structures.items.length = 0;
    if (mode === 'tai') { F.hold(true); U.ticks(14); F.hold(false); U.ticks(160); }
    else if (mode === 'lure') { F.aim(0.05, 0.05); F.hold(true); U.ticks(30); F.hold(false); let n = 0; while (!['retrieve', 'snag', 'nested'].includes(m.state) && n++ < 300) F.tick(); n = 0; while (m.state === 'nested' && n++ < 10) m.untangle(true); F.hold(true); U.ticks(20); F.hold(false); }
    else if (mode === 'sea') { F.hold(true); F.tick(); F.hold(false); U.ticks(90); }
    else if (mode === 'fly') { for (let k = 0; k < 3; k++) { F.hold(true); F.tick(); let n = 0; while (m.strokeT < m.strokeLen && n++ < 200) F.tick(); F.hold(false); F.tick(); n = 0; while (m.strokeT < m.strokeLen * 0.9 && n++ < 200) F.tick(); } let n = 0; while (m.state !== 'drift' && n++ < 300) F.tick(); }
    else if (mode === 'ice') { F.hold(true); let n = 0; while (m.state === 'drill' && n++ < 400) F.tick(); F.hold(false); n = 0; while (m.state !== 'ready' && n++ < 200) F.tick(); F.hold(true); F.tick(); F.hold(false); n = 0; while (m.state === 'drop' && n++ < 600) F.tick(); }
    if (stage === 'wait') return { state: m.state };
    if (stage === 'bite') {
      F.forceBite();
      const biting = () => mode === 'tai' ? !!(m.signal && ['dun', 'hei', 'song'].includes(m.signal.type) && m.t - m.signal.t0 > m.signal.window[0] * 0.6)
        : mode === 'fly' ? !!(m.rise && m.rise.phase === 'sip') : m.state === 'bite';
      let n = 0;
      while (!biting() && n++ < 2400) { if (mode === 'lure' || mode === 'sea') F.hold(n % 40 < 26); if (n % 300 === 0) F.forceBite(); F.tick(); }
      F.hold(false);
      return { state: m.state, sig: m.signal && m.signal.type, biting: biting(), n };
    }
    m.forceHook && m.forceHook(); U.ticks(10);
    if (!m.fight) return { err: 'no fight', state: m.state };
    const play = (n, stop) => { for (let i = 0; i < n && m.state === 'fight' && !(stop && stop()); i++) { const f = m.fight; const limit = mode === 'tai' ? f.lineKg * 0.65 : (f.dragKg || f.lineKg) * 0.85; F.hold(f.tension < limit && f.behaviour !== 'jump'); F.tick(); } };
    if (stage === 'fightHi') { play(45); F.hold(true); U.ticks(4); return { state: m.state, s: m.fight && m.fight.stamina }; }
    m.fight.stamina = Math.min(m.fight.stamina, stage === 'land' ? 0.3 : 0.24);
    if (stage === 'fightLo') { play(40); F.hold(true); U.ticks(3); return { state: m.state, s: m.fight && m.fight.stamina, d: m.fight && m.fight.dist }; }
    play(4000, () => m.fight.canLand); F.hold(false); U.ticks(6);
    return { state: m.state, can: m.fight && m.fight.canLand };
  };

  /* the layout check */
  U.audit = (opts = {}) => {
    const W = innerWidth, H = innerHeight, out = [];
    const vis = (el) => {
      if (!el.getClientRects().length) return false;
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
      }
      return true;
    };
    const R = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
    const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + ((el.textContent || '').trim() ? ` "${(el.textContent || '').trim().slice(0, 18)}"` : '');
    const inter = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y));
    const scroller = (el) => { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)) return e; } return null; };
    const clipBox = (el) => { let box = { x: 0, y: 0, r: W, b: H }; for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (/(auto|scroll|hidden)/.test(cs.overflowY + cs.overflowX)) { const r = R(e); box = { x: Math.max(box.x, r.x), y: Math.max(box.y, r.y), r: Math.min(box.r, r.r), b: Math.min(box.b, r.b) }; } } return box; };
    const touch = matchMedia('(pointer: coarse)').matches;
    // only what the player can actually reach: an open modal covers the screen behind it
    const top = [...document.querySelectorAll('#ui .modal')].pop();
    const reachable = (el) => !top || top.contains(el) || el.closest('#photo, #cookui');
    const ctrls = [...document.querySelectorAll('#ui button, #ui input, #ui select, #ui a[href], #photo button, #cookui button, #devchip')].filter((el) => vis(el) && reachable(el));
    for (const el of ctrls) {
      const r = R(el);
      if (r.w < 2 || r.h < 2) continue;
      const sc = scroller(el);
      if (sc) {
        const s = R(sc);
        if (s.x < -1 || s.y < -1 || s.r > W + 1 || s.b > H + 1) out.push(['scroller-offscreen', name(sc), [s.x, s.y, s.w, s.h].map(Math.round)]);
      } else if (r.x < -1 || r.y < -1 || r.r > W + 1 || r.b > H + 1) out.push(['offscreen', name(el), [r.x, r.y, r.w, r.h].map(Math.round)]);
      else { const cb = clipBox(el); if (r.x < cb.x - 1 || r.y < cb.y - 1 || r.r > cb.r + 1 || r.b > cb.b + 1) out.push(['clipped', name(el), [r.x, r.y, r.w, r.h].map(Math.round)]); }
      if (touch && (r.w < 39.5 || r.h < 39.5) && !el.closest('.tiny-ok')) out.push(['small-touch', name(el), [Math.round(r.w), Math.round(r.h)]]);
    }
    // controls on top of each other (neither inside the other). What counts is what is on
    // screen: a control scrolled out of its own scroller is clipped, so its rect is cut to it.
    const seen = (el) => { const r = R(el), c = clipBox(el); return { x: Math.max(r.x, c.x), y: Math.max(r.y, c.y), r: Math.min(r.r, c.r), b: Math.min(r.b, c.b) }; };
    for (let i = 0; i < ctrls.length; i++) for (let j = i + 1; j < ctrls.length; j++) {
      const a = ctrls[i], b = ctrls[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = seen(a), rb = seen(b); const ov = inter(ra, rb);
      if (ov > 6 && ov > 0.04 * Math.min(ra.w * ra.h, rb.w * rb.h)) out.push(['overlap', name(a), name(b), Math.round(ov)]);
    }
    // HUD blocks: each other, and the play-critical region
    const ids = ['tl', 'so-chip', 'where', 'ledger', 'rail', 'railmore', 'metabar', 'metabarmore', 'cond', 'hint', 'fight', 'fishbar', 'sonar', 'flasher', 'strike', 'strikemeter', 'reelbox', 'chumchip', 'tutor', 'touchbar', 'flymeter', 'tourney', 'card', 'toasts', 'devchip', 'devstats', 'pipLabel'];
    const blocks = ids.map((id) => document.getElementById(id)).filter((el) => el && vis(el) && R(el).w > 2);
    for (let i = 0; i < blocks.length; i++) {
      const ra = R(blocks[i]);
      if (ra.x < -1 || ra.y < -1 || ra.r > W + 1 || ra.b > H + 1) out.push(['block-offscreen', name(blocks[i]).slice(0, 40), [ra.x, ra.y, ra.w, ra.h].map(Math.round)]);
      for (let j = i + 1; j < blocks.length; j++) {
        if (blocks[i].contains(blocks[j]) || blocks[j].contains(blocks[i])) continue;
        const rb = R(blocks[j]); const ov = inter(ra, rb);
        if (ov > 20) out.push(['block-overlap', '#' + blocks[i].id, '#' + blocks[j].id, Math.round(ov)]);
      }
    }
    // the play-critical region: the picture-in-picture inset and where the float / lure / fish is
    const crit = [];
    const pip = g.lastPip;
    if (pip && g.state === 'play') { const cx = pip.center[0] * W, cy = (1 - pip.center[1]) * H, r = pip.radius * H; crit.push({ n: 'pip', x: cx - r, y: cy - r, r: cx + r, b: cy + r }); }
    const m = g.mode;
    if (m && g.state === 'play' && !F.ui.screen) {
      const p = m.fight && m.fishPos ? m.fishPos : (m.floatPos || m.lurePos || (m.baitPos && m.baitPos()));
      if (p && p.clone) { const q = p.clone().project(g.camera); if (q.z < 1 && Math.abs(q.x) < 1.05 && Math.abs(q.y) < 1.05) { const x = (q.x + 1) / 2 * W, y = (1 - q.y) / 2 * H, s = Math.max(40, H * 0.07); crit.push({ n: 'target', x: x - s, y: y - s, r: x + s, b: y + s }); } }
    }
    for (const c of crit) for (const el of blocks) {
      if (['card'].includes(el.id)) continue;
      const ov = inter(R(el), c);
      if (ov > 30) out.push(['covers-' + c.n, '#' + el.id, Math.round(ov)]);
    }
    /* the two docks: every button says what it is, the water dock stays on the right and the
       desk bar in the top-right corner */
    for (const b of document.querySelectorAll('#rail .act, #metabar .act')) {
      if (!vis(b)) continue;
      const l = b.querySelector('.lbl');
      if (!l || !(l.textContent || '').trim() || !vis(l)) { out.push(['no-label', name(b).slice(0, 30)]); continue; }
      if (l.scrollWidth > l.clientWidth + 2) out.push(['label-cut', name(b).slice(0, 30)]);
      const rb = R(b);
      if (touch && (rb.w < 39.5 || rb.h < 39.5)) out.push(['small-dock-button', name(b).slice(0, 30), [Math.round(rb.w), Math.round(rb.h)]]);
    }
    {
      const mb = document.getElementById('metabar'), rl = document.getElementById('rail');
      if (mb && vis(mb) && R(mb).w > 2) { const r = R(mb); if (r.r < W * 0.5 || r.y > H * 0.45) out.push(['desk-out-of-corner', [r.x, r.y, r.w, r.h].map(Math.round)]); }
      if (rl && vis(rl) && R(rl).w > 2) { const r = R(rl); if (r.r < W * 0.72) out.push(['water-dock-not-right', [r.x, r.y, r.w, r.h].map(Math.round)]); }
    }
    // text cut off in one-line labels
    for (const el of document.querySelectorAll('#ui *')) {
      if (!el.childNodes.length || el.children.length > 2 || !vis(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.whiteSpace === 'nowrap' && /(hidden|clip)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2 && cs.textOverflow !== 'ellipsis') out.push(['text-cut', name(el)]);
    }
    return { issues: out, crit: crit.map((c) => [c.n, Math.round(c.x), Math.round(c.y), Math.round(c.r - c.x)]), touch };
  };
}
"""

SCREEN_JS = {
    'title': "U.clean(); F.ui.title()",
    'identity': "U.clean(); F.ui.identity()",
    'map': "U.clean(); F.ui.map()",
    'spots': "U.clean(); F.ui.map()",
    'swim': "U.clean(); F.ui.go('reservoir','tai'); U.ticks(30)",
    'tackle': "U.clean(); if (!F.game.spotDef || F.ui.screen) F.ui.go('reservoir','tai'); F.ui.tackle()",
    'shop': "U.clean(); F.ui.shop()",
    'dex': "U.clean(); F.ui.dex()",
    'settings': "U.clean(); F.ui.settings()",
    'review': "U.clean(); F.ui.review()",
    'untangle': "U.clean(); F.ui.review(null, () => {}, { title: F.profile.settings.lang === 'zh' ? '解线' : 'Untangle', note: F.profile.settings.lang === 'zh' ? '每答对一张卡解开一股。' : 'Each right call clears a strand.' })",
    'aquarium': "U.clean(); F.ui.aquarium()",
    'tune': "U.clean(); F.ui.tune()",
    'tasks': "U.clean(); F.meta.open()",
    'tours': "U.clean(); F.meta.tourList()",
}
PRE = {
    # a catch slip and the kitchen picker need a landed fish
    'card': "U.clean(); U.stage('reservoir','tai','land',['crucian',28]); F.game.injectSpace = true; F.key('Space'); { let k = 0; while (F.game.state !== 'reveal' && k++ < 400) F.tick(); } U.ticks(90); 1",
    'cook': "U.clean(); U.stage('reservoir','tai','land',['crucian',28]); F.game.injectSpace = true; F.key('Space'); { let k = 0; while (F.game.state !== 'reveal' && k++ < 400) F.tick(); } U.ticks(90); { const b = document.querySelector('#card .btn.cook'); b && b.click(); } U.ticks(120); 1",
    'tutor': "U.clean(); F.profile.tutorial.lure = false; F.ui.go('reservoir','lure'); U.ticks(30); 1",
}


def sheet(paths, dst, cols=4, cw=480):
    from PIL import Image, ImageDraw
    ims = [(p, Image.open(p)) for p in paths if Path(p).exists()]
    if not ims: return
    cells = []
    for p, im in ims:
        k = cw / im.width; t = im.resize((cw, max(1, int(im.height * k))))
        cells.append((Path(p).stem, t))
    rows = [cells[i:i + cols] for i in range(0, len(cells), cols)]
    H = sum(max(c[1].height for c in r) + 22 for r in rows)
    S = Image.new('RGB', (cw * cols + 8 * (cols - 1), H), (40, 40, 40))
    y = 0
    for r in rows:
        x = 0
        for nm, t in r:
            S.paste(t, (x, y + 20)); ImageDraw.Draw(S).text((x + 4, y + 4), nm, fill=(255, 255, 160)); x += cw + 8
        y += max(c[1].height for c in r) + 22
    S.save(dst)


def launch_browser(p):
    launch_args = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=metal']
    try:
        b = p.chromium.launch(channel='chrome', args=launch_args)
    except Exception as exc:
        raise RuntimeError(f'Failed to launch Chrome Metal WebGL browser: {exc}') from exc
    pg = b.new_page()
    try:
        ok = pg.evaluate("""() => {
            const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
            if (!gl) return false;
            const dbg = gl.getExtension('WEBGL_debug_renderer_info');
            const renderer = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
            return !/SwiftShader|llvmpipe|Software|Basic Render/i.test(renderer);
        }""")
    finally:
        pg.close()
    if ok:
        return b
    b.close()
    raise RuntimeError('No WebGL-capable Chromium/Chrome browser found')


report = {}
t0 = time.time()
with sync_playwright() as p:
    b = launch_browser(p)
    for lang in LANGS:
        (OUT / lang).mkdir(exist_ok=True)
        is_touch_size = lambda s: s[0] <= 768 or (s[0] <= 960 and s[1] <= 500)
        groups = [('touch', [s for s in SIZES if is_touch_size(s)]), ('mouse', [s for s in SIZES if not is_touch_size(s)])]
        for kind, sizes in groups:
            if not sizes: continue
            ctx = b.new_context(viewport={'width': sizes[0][0], 'height': sizes[0][1]}, has_touch=kind == 'touch', is_mobile=kind == 'touch', device_scale_factor=1)
            pg = ctx.new_page(); pg.set_default_timeout(300000)
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
            pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' else None)
            pg.goto(URL + ('&' if '?' in URL else '?') + 'lang=' + lang)
            pg.wait_for_function('window.__fida && window.__fida.game', timeout=300000)
            pg.evaluate("__fida.sim(6); __fida.engine.setQuality('low'); 1")
            pg.evaluate(HELP)
            pg.evaluate("window.F = window.__fida; 1")
            if kind == 'touch': pg.evaluate("__fida.input.touch = true; 1")

            def shoot(key, setup=None):
                for (w, h) in sizes:
                    pg.set_viewport_size({'width': w, 'height': h})
                    pg.wait_for_timeout(120)
                    if setup: pg.evaluate(f"() => {{ {setup}; return 1 }}")
                    # a moment of play so the HUD settles where it wants to be, then two
                    # frames (the first one into a new scene only compiles its shaders)
                    pg.evaluate("() => { U.ticks(70); __fida.step(1); __fida.step(1); U.finishAnims(); return 1 }")
                    pg.wait_for_timeout(450)
                    # the game never stops running: a few more frames after the fonts and the
                    # async bits have landed, so the HUD is laid out against what is really there
                    pg.evaluate("() => { U.ticks(10); __fida.step(1); U.finishAnims(); return 1 }")
                    a = pg.evaluate("U.audit()")
                    path = OUT / lang / f'{key}_{w}x{h}.png'
                    pg.screenshot(path=str(path))
                    report.setdefault(lang, {}).setdefault(key, {})[f'{w}x{h}'] = a
                    for it in a['issues']: print(lang, key, f'{w}x{h}', json.dumps(it, ensure_ascii=False), flush=True)

            for s in SCREENS:
                if s in PRE:
                    r = pg.evaluate(f"() => {{ {PRE[s]}; return 1 }}")
                    shoot(s)
                    pg.evaluate("U.clean(); 1")
                else:
                    shoot(s, SCREEN_JS[s])
                print('done', lang, kind, s, round(time.time() - t0), flush=True)
            for mode in HUD:
                for st in STAGES:
                    r = pg.evaluate("([s,m,st,f]) => U.stage(s,m,st,f)", [SWIM[mode], mode, st, list(FISH[mode])])
                    print('stage', lang, mode, st, json.dumps(r), flush=True)
                    shoot(f'hud_{mode}_{st}')
            if errs: print('PAGE ERRORS', lang, kind, errs[:8], flush=True)
            report.setdefault('_errors', []).extend(errs[:20])
            ctx.close()
        for key in sorted({k for k in report.get(lang, {})}):
            sheet([OUT / lang / f'{key}_{w}x{h}.png' for (w, h) in SIZES], OUT / f'sheet_{lang}_{key}.png')
    b.close()
(OUT / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1))
n = sum(len(v2['issues']) for l, v in report.items() if l != '_errors' for k, v1 in v.items() for v2 in v1.values())
print('issues total', n, 'secs', round(time.time() - t0))
