"""Monkey play-test: random but plausible input, per method, looking for stuck states.

python monkey_slimshi.py OUTDIR [URL]   --only tai,lure...
Drives the real input object (hold/release/move/key) at random for a while in each method,
records every distinct game state and the longest time spent in one, and fails if the
method stays in one state for more than 25 s of game time, or if anything errors.
"""
import json, random, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
URL = sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else "http://127.0.0.1:8812/?manual&dev=1"
ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
CASES = [('tai', 'reservoir', 'tai'), ('lure_res', 'reservoir', 'lure'), ('sea', 'harbor', 'sea'),
         ('fly', 'stream', 'fly'), ('ice', 'ice', 'ice'), ('lure_coast', 'coast', 'lure')]

# 1200 frames of plausible play, seeded, different per case
def script(seed):
    rnd = random.Random(seed)
    ops = []
    for _ in range(120):
        r = rnd.random()
        if r < 0.3: ops.append(('hold', rnd.choice([True, True, True, False])))
        elif r < 0.42: ops.append(('aim', round(rnd.uniform(-0.4, 0.4), 2), round(rnd.uniform(-0.3, 0.3), 2)))
        elif r < 0.52: ops.append(('key', rnd.choice(['Space', 'KeyF', 'KeyQ', 'KeyE', 'KeyC', 'KeyR'])))
        elif r < 0.62: ops.append(('wheel', rnd.choice([-1, 1])))
        elif r < 0.72: ops.append(('right',))
        else: ops.append(('ticks', rnd.randint(4, 22)))
    return ops

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(URL); pg.wait_for_timeout(3000)
    pg.evaluate("(typeof __game !== 'undefined' ? __game : __fida).sim(6); 1")
    pg.evaluate("for (const m of ['tai','lure','sea','fly','ice']) (typeof __game !== 'undefined' ? __game : __fida).profile.tutorial[m]=true; 1")
    HANDLE = pg.evaluate("() => (typeof window.__game !== 'undefined') ? '__game' : '__fida'")
    bad = 0
    for name, spot, mode in CASES:
        if ONLY and name not in ONLY: continue
        pg.evaluate(f"{HANDLE}.ui.go('{spot}','{mode}'); {HANDLE}.sim(20); 1")
        pg.wait_for_timeout(600)
        pg.evaluate("() => { const F = (typeof window.__game !== 'undefined') ? window.__game : window.__fida; window.MK = { states: {}, last: null, cur: 0, worst: 0, worstS: '' }; "
                    "window.MKT = () => { const s = F.game.mode ? F.game.mode.state : 'none'; const M = window.MK; "
                    "if (s !== M.last) { M.last = s; M.cur = 0; M.states[s] = (M.states[s] || 0) + 1; } else M.cur += 1/30; "
                    "if (M.cur > M.worst) { M.worst = M.cur; M.worstS = s; } }; return 1; }")
        stuck = None
        for op in script(len(name) * 7 + 3):
            try:
                if op[0] == 'hold': pg.evaluate(f"() => {{ ((typeof window.__game !== 'undefined') ? window.__game : window.__fida).hold({str(op[1]).lower()}); return 1; }}")
                elif op[0] == 'aim': pg.evaluate(f"() => {{ ((typeof window.__game !== 'undefined') ? window.__game : window.__fida).aim({op[1]},{op[2]}); return 1; }}")
                elif op[0] == 'key': pg.evaluate(f"() => {{ ((typeof window.__game !== 'undefined') ? window.__game : window.__fida).key('{op[1]}'); return 1; }}")
                elif op[0] == 'wheel': pg.evaluate(f"() => {{ ((typeof window.__game !== 'undefined') ? window.__game : window.__fida).input.wheel = {op[1]}; return 1; }}")
                elif op[0] == 'right': pg.evaluate("() => { const F = (typeof window.__game !== 'undefined') ? window.__game : window.__fida; F.game.injectTwitch = true; return 1; }")
                pg.evaluate(f"() => {{ const F = (typeof window.__game !== 'undefined') ? window.__game : window.__fida; for (let i = 0; i < {op[1] if op[0]=='ticks' else 6}; i++) {{ F.tick(); window.MKT(); }} return 1; }}")
            except Exception as e:
                logs.append(f'[{name}] op {op} error {str(e)[:200]}')
        st = pg.evaluate("() => window.MK")
        pg.evaluate("() => { const F = (typeof window.__game !== 'undefined') ? window.__game : window.__fida; F.hold(false); return 1; }")
        flag = 'STUCK' if st['worst'] > 25 else 'ok'
        if flag == 'STUCK': bad += 1
        print(f"{flag} {name:11s} states={list(st['states'])} worst={st['worst']:.1f}s in '{st['worstS']}'")
        pg.screenshot(path=str(OUT / f'{name}.png'))
    print('errors:', len(logs))
    for l in logs[:12]: print('  ', l[:220])
    b.close()
sys.exit(1 if bad or logs else 0)
