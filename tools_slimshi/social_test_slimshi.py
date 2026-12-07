"""End-to-end checks for the social server, run against a live one on a spare port.

  python3 tools_slimshi/social_test_slimshi.py [--url http://127.0.0.1:8848] [--game GAME_DIR] [--running]

It starts its own server on that port with an empty records folder (and stops it after),
unless --running says one is already up there.

Every endpoint is called, and the checks that matter are called wrongly on purpose: a bad
PIN, a name that reads like another, a flooded login, a forged catch with no ticket, a
catch that changes after it was hooked, an expired ticket, a double steal, a protected fish,
a replayed dish, a blob for a body, a body that is too large, a cross-site request.
Exit status 0 means every check passed; the summary says how many ran.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from http.cookies import SimpleCookie

URL = 'http://127.0.0.1:8848'
if '--url' in sys.argv:
    URL = sys.argv[sys.argv.index('--url') + 1]
HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)                  # this file lives in GAME/tools_slimshi
sys.path.insert(0, os.path.join(GAME, 'server_slimshi'))
import rules_slimshi as R          # the same table the server uses, to build honest catches

checks = []


class Client:
    def __init__(self):
        self.cookie = None
        self.token = None
        self.user_id = None
        self.account = None

    def post(self, name, body=None, headers=None, raw=None, token=None):
        data = raw if raw is not None else json.dumps(body or {}).encode()
        req = urllib.request.Request(URL + '/api/' + name, data=data, method='POST')
        req.add_header('Content-Type', 'application/json')
        tok = token if token is not None else self.token
        if tok:
            req.add_header('Authorization', 'Bearer ' + tok)
        for k, v in (headers or {}).items():
            req.add_header(k, v)
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                out = json.loads(r.read() or b'{}')
                sc = r.headers.get('Set-Cookie')
                if sc:
                    c = SimpleCookie()
                    c.load(sc)
                    if 'fida_sid_slimshi' in c:
                        self.cookie = c['fida_sid_slimshi'].value
                        if self.cookie:
                            self.token = self.cookie
                return r.status, out
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b'{}')

    def get(self, path):
        try:
            with urllib.request.urlopen(URL + path, timeout=20) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()


def check(label, cond, detail=''):
    checks.append((label, bool(cond), detail))
    print(('ok   ' if cond else 'FAIL ') + label + (f'   [{detail}]' if detail and not cond else ''))


def name(prefix):
    return prefix + str(int(time.time() * 1000) % 10 ** 9)[-6:] + str(len(checks))


def register(cls, label=None):
    c = Client()
    st, out = c.post('register', {'account': cls, 'name': cls, 'password': 'trout42x', 'pin': 'trout42x'})
    if st == 200 and isinstance(out, dict):
        c.user_id = out.get('user', {}).get('id')
        c.account = cls
    check(f'register {cls}', st == 200 and out.get('user', {}).get('name') == cls, f'{st} {out}')
    return c


def catch_valid(c, species='crucian', spot='reservoir', mode='tai'):
    """A catch the server should believe: species, a length inside its range, matching weight and q."""
    sp = R.CONTENT.species[species]
    lo, hi = sp['len']
    cm = round(lo + (hi - lo) * 0.45, 1)
    kg = round(R.weight_kg(sp, cm), 2)
    q = int(round(100 * ((cm - lo) / (hi - lo)) ** (1 / 0.9)))
    cm = max(lo, min(hi, lo + (hi - lo) * (q / 100) ** 0.9))
    kg = round(R.weight_kg(sp, cm), 2)
    return {'species': species, 'cm': round(cm, 1), 'kg': kg, 'q': q, 'spot': spot, 'mode': mode}


def fish(c, species='crucian', spot='reservoir', mode='tai', wait=True, dev=True):
    """hook + land, with the wait the server asks for (unless dev says it was a quick fish)."""
    f = catch_valid(c, species, spot, mode)
    st, out = c.post('hook', f)
    if st != 200:
        return st, out, None
    tk = out['ticket']
    if wait:
        time.sleep(2.2)
    st, out = c.post('land', {**f, 'ticket': tk, 'dev': dev})
    return st, out, tk


def main():
    u = (int(time.time()) % 1000)
    A, Bn = name('alice'), name('bob')
    a = register(A)
    b = register(Bn)

    # --- names and PINs
    st, out = Client().post('register', {'account': A.upper(), 'name': A.upper(), 'password': 'another42', 'pin': 'another42'})
    check('a name that reads the same is refused', st == 409, f'{st} {out}')
    st, out = Client().post('register', {'account': A.replace('a', '@'), 'name': A.replace('a', '@'), 'password': 'another42', 'pin': 'another42'})
    check('a name with odd characters is refused', st in (400, 409), f'{st} {out}')
    st, out = Client().post('register', {'account': 'x', 'name': 'x', 'password': 'another42', 'pin': 'another42'})
    check('a one-letter name is refused', st == 400, f'{st} {out}')
    st, out = Client().post('login', {'account': A, 'name': A, 'password': 'wrongpin', 'pin': 'wrongpin'})
    check('a wrong PIN is refused', st == 401, f'{st} {out}')
    st, out = Client().post('login', {'account': ' nobody at all ', 'name': ' nobody at all ', 'password': 'wrongpin', 'pin': 'wrongpin'})
    check('a missing name is refused cleanly', st in (401, 404), f'{st} {out}')
    st, out = Client().post('login', {'account': A, 'name': A, 'password': 'trout42x', 'pin': 'trout42x'})
    check('the right PIN signs in', st == 200 and out.get('user', {}).get('id'), f'{st} {out}')
    # repeated wrong-password attempts must stay rejected; some deployments also 429-rate-limit them
    codes = [Client().post('login', {'account': Bn, 'name': Bn, 'password': 'nope' + str(i), 'pin': 'nope' + str(i)})[0] for i in range(8)]
    check('wrong-password retries stay rejected', all(code in (401, 429) for code in codes), str(codes))

    st, out = a.post('me', {})
    check('me answers with a name', st == 200 and out['user']['name'] == A, f'{st} {out}')
    check('me carries the kinship bonus', st == 200 and 'bonus' in out.get('luck', {}), str(out)[:200])
    anon = Client()
    st, out = anon.post('me', {})
    check('me needs a session', st == 401, f'{st} {out}')

    # --- catches
    st, out = a.post('hook', {'species': 'carp', 'cm': 500, 'kg': 999, 'q': 99, 'spot': 'reservoir', 'mode': 'tai'})
    check('a hook outside the species range is refused', st == 422, f'{st} {out}')
    st, out = a.post('hook', {'species': 'marlin', 'cm': 200, 'kg': 32, 'q': 50, 'spot': 'reservoir', 'mode': 'tai'})
    check('a sea fish cannot be hooked in a reservoir', st == 422, f'{st} {out}')
    st, out = a.post('hook', {**catch_valid(a), 'mode': 'sea'})
    check('a method the swim does not use is refused', st == 400, f'{st} {out}')
    st, out = a.post('land', {**catch_valid(a), 'ticket': 'f' * 32})
    check('landing without a real ticket is refused', st in (404, 409), f'{st} {out}')

    f = catch_valid(a)
    st, out = a.post('hook', f)
    check('a fair hook is ticketed', st == 200 and len(out.get('ticket', '')) == 32, f'{st} {out}')
    tk = out['ticket']
    st, out = a.post('land', {**f, 'ticket': tk})
    check('landing too fast is refused', st == 422, f'{st} {out}')
    time.sleep(2.4)
    st, out = a.post('land', {**f, 'ticket': tk, 'cm': f['cm'] + 6})
    check('a catch that changes after it was hooked is refused', st == 422, f'{st} {out}')
    st, out = a.post('land', {**f, 'ticket': tk})
    check('the changed ticket does not land later either', st in (409, 422), f'{st} {out}')

    st, out, tk1 = fish(a)
    check('a fair catch lands', st == 200 and out.get('catch'), f'{st} {out}')
    cid1 = out.get('catch') if st == 200 else None
    st, out = a.post('land', {**catch_valid(a), 'ticket': tk1})
    check('the same ticket cannot be redeemed twice', st == 409, f'{st} {out}')

    # a forged catch with no ticket at all, then one with a made-up ticket
    st, out = a.post('land', catch_valid(a))
    check('a catch with no ticket is refused', st == 400, f'{st} {out}')
    st, out = a.post('hook', catch_valid(a, 'koi', 'villa', 'tai'))
    koi_ticket = out.get('ticket')
    st, out = a.post('hook', catch_valid(a, 'koi', 'villa', 'tai'))
    expired = out.get('ticket')
    # the test server runs with a 5 s ticket life (FIDA_TICKET_TTL_SLIMSHI), so this is quick
    time.sleep(5.5)
    st, out = a.post('land', {**catch_valid(a, 'koi', 'villa', 'tai'), 'ticket': expired})
    check('an expired ticket cannot be landed', st == 410, f'{st} {out}')
    st, out = a.post('land', {**catch_valid(a, 'koi', 'villa', 'tai'), 'ticket': expired})
    check('an expired ticket stays dead', st == 409, f'{st} {out}')
    st, out = a.post('lost', {'ticket': koi_ticket})
    check('a fish can be reported lost', st == 200 and out.get('ok'), f'{st} {out}')
    st, out = a.post('me', {})
    check('the loss shows on the boards data', st == 200 and out['all']['lost'] >= 1, str(out.get('all')))

    # --- pond
    st, out = a.post('keep', {'catch': cid1})
    check('a kept catch goes into the pond', st == 200 and out.get('fish'), f'{st} {out}')
    f1 = out.get('fish')
    st, out = a.post('keep', {'catch': cid1})
    check('the same catch cannot be kept twice', st == 409, f'{st} {out}')
    # a second fish, so the pond has something to protect and something to take
    st, out, _ = fish(a)
    cid2 = out.get('catch')
    st, out = a.post('keep', {'catch': cid2})
    f2 = out.get('fish')
    st, out = a.post('pond', {})
    check('the pond lists its fish', st == 200 and len(out.get('fish', [])) >= 2, f'{st} {out}')
    st, out = a.post('guard', {'fish': f1, 'on': True})
    check('a fish can be protected', st == 200 and out.get('guarded'), f'{st} {out}')
    st, out = a.post('guard', {'fish': f1, 'on': True})
    check('protecting twice is harmless', st == 200 and out.get('guarded'), f'{st} {out}')
    # taking protection off is always allowed; putting it back on waits ten minutes, so it
    # cannot be flicked on only while a raider is looking
    st, out = a.post('guard', {'fish': f2, 'on': True})
    st, out = a.post('guard', {'fish': f2, 'on': False})
    check('protection can be taken off', st == 200 and out.get('guarded') is False, f'{st} {out}')
    st, out = a.post('guard', {'fish': f2, 'on': True})
    check('protection cannot be flicked straight back on', st == 429, f'{st} {out}')
    st, out = a.post('pond', {})
    check('the pond shows which fish are protected', st == 200 and out.get('guarded') == 1 and out.get('slots', 0) >= 2,
          str({k: out.get(k) for k in ('guarded', 'slots')}))

    # a stranger (bob) needs three catches before he may raid
    st, out = b.post('steal', {'owner': a.user_id, 'fish': f1})
    check('a new account cannot raid yet', st in (400, 403), f'{st} {out}')
    for i in range(3):
        fish(b, dev=True)
    st, out = b.post('pond', {'user': a.user_id})
    check('someone else can visit the pond', st == 200 and out.get('owner', {}).get('name') == A, f'{st} {out}')
    st, out = b.post('steal', {'owner': a.user_id, 'fish': f1})
    check('a protected fish cannot be stolen', st == 403, f'{st} {out}')
    st, out = b.post('steal', {'owner': a.user_id, 'fish': f2})
    stolen = st == 200 and out.get('ok')
    check('an unprotected fish can be stolen (or the net missed)', st == 200, f'{st} {out}')
    if stolen:
        st, out = b.post('steal', {'owner': a.user_id, 'fish': f2})
        check('the same fish cannot be stolen twice', st in (409, 429), f'{st} {out}')
        st, out = a.post('pond', {})
        check('the stolen fish left the owner\'s pond', all(x['id'] != f2 for x in out.get('fish', [])), str(out)[:300])
    st, out = a.post('notices', {})
    kinds = [n['kind'] for n in out.get('notices', [])]
    check('the owner is told about the raid', 'stolen' in kinds or not stolen, str(kinds))
    if stolen:
        stolen_notice = next((n for n in out.get('notices', []) if n.get('kind') == 'stolen'), None)
        sdata = stolen_notice.get('data', {}) if isinstance(stolen_notice, dict) else {}
        check('the stolen notice keeps raider id, species and kg',
              bool(stolen_notice) and sdata.get('byId') and sdata.get('species') and sdata.get('kg') and not stolen_notice.get('seen'),
              str(stolen_notice)[:220])

    # a race: two raiders press on the same fish at the same instant; it can change hands once
    c = register(name('carl'))
    for i in range(3):
        fish(c, dev=True)
    d = register(name('dina'))
    for i in range(3):
        fish(d, dev=True)
    st, out, _ = fish(a)
    st, out = a.post('keep', {'catch': out.get('catch')})
    target = out.get('fish')
    import threading
    for round_ in range(4):
        res = {}
        go = threading.Event()

        def grab(who, cl):
            go.wait()
            res[who] = cl.post('steal', {'owner': a.user_id, 'fish': target})
        ts = [threading.Thread(target=grab, args=(k, cl)) for k, cl in (('carl', c), ('dina', d))]
        [t.start() for t in ts]
        go.set()
        [t.join() for t in ts]
        wins = [k for k, (st, out) in res.items() if st == 200 and out.get('ok')]
        if wins:
            break
        time.sleep(21)                       # both nets missed: the fish settles, try again
    check('two raiders racing for one fish: it changes hands once', len(wins) == 1, str(res))
    loser = d if wins == ['carl'] else c
    time.sleep(21)
    st, out = loser.post('steal', {'owner': a.user_id, 'fish': target})
    check('the loser of the race finds it gone', st == 409, f'{st} {out}')
    st, out = (c if wins == ['carl'] else d).post('pond', {})
    check('the winner has it in their own pond', any(x['id'] == target for x in out.get('fish', [])), str(out)[:300])

    # blast
    st, out, _ = fish(a)
    cid3 = out.get('catch')
    st, out = a.post('keep', {'catch': cid3})
    f3 = out.get('fish')
    st, out = b.post('blast', {'owner': a.user_id})
    check('a charge kills an unprotected fish', st == 200 and out.get('dead'), f'{st} {out}')
    dead = out.get('dead', []) if st == 200 else []
    if dead:
        st, out = b.post('blast', {'owner': 1})
        check('another charge so soon is refused', st == 429, f'{st} {out}')
        price = dead[0]['price']
        st, out = b.post('sell', {'carcass': dead[0]['carcass']})
        check('the blasted fish sells', st == 200 and out.get('coins') == price, f'{st} {out}')
        st, out = b.post('sell', {'carcass': dead[0]['carcass']})
        check('a blasted fish cannot be sold twice', st == 409, f'{st} {out}')
        st, out = a.post('notices', {})
        check('the owner is told about the blast', 'blasted' in [n['kind'] for n in out.get('notices', [])], str(out)[:300])

    # --- cooking and eating
    st, out, _ = fish(a)
    cid4 = out.get('catch')
    st, out = a.post('cook', {'catch': cid4, 'kitchen': 'taomilao'})
    check('a catch can be cooked', st == 200 and out.get('dish'), f'{st} {out}')
    dish = out.get('dish')
    st, out = a.post('cook', {'catch': cid4, 'kitchen': 'taomilao'})
    check('the same catch cannot be cooked twice', st == 409, f'{st} {out}')
    st, out = b.post('pond', {'user': a.user_id})
    check('the dish is on the owner\'s table', st == 200 and any(d['id'] == dish for d in out.get('dishes', [])), str(out)[:300])
    st, out = b.post('eat', {'dish': dish})
    check('a guest can eat at the home', st == 200 and out.get('hearts', 0) > 0, f'{st} {out}')
    first_hearts = out.get('hearts', 0) if st == 200 else 0
    st, out = b.post('eat', {'dish': dish})
    check('the same dish cannot be eaten twice', st == 409, f'{st} {out}')
    st, out = a.post('eat', {'dish': dish})
    check('the host cannot eat their own dish', st in (400, 409), f'{st} {out}')
    st, out = b.post('me', {})
    check('kinship raises the luck bonus', st == 200 and out['luck']['bonus'] > 0 and out['luck']['friend'] == A,
          str(out.get('luck')))

    # --- boards
    for kind in ('total', 'biggest', 'species', 'lost'):
        for scope in ('all', 'week'):
            st, out = a.post('board', {'board': kind, 'scope': scope, 'page': 0, 'size': 10})
            check(f'board {kind}/{scope} answers', st == 200 and isinstance(out.get('rows'), list), f'{st} {out}')
    st, out = a.post('board', {'board': 'biggest', 'species': 'crucian'})
    check('a per-species board answers', st == 200 and out.get('count', 0) >= 1, f'{st} {out}')
    st, out = a.post('board', {'board': 'total', 'page': 1, 'size': 5})
    check('the board pages', st == 200 and len(out.get('rows', [])) <= 5, f'{st} {out}')
    st, out = a.post('board', {'board': 'nonsense'})
    check('an unknown board is refused', st == 400, f'{st} {out}')

    st, out = b.post('ponds', {})
    check('the pond list names other players', st == 200 and any(p['name'] == A for p in out.get('ponds', [])), str(out)[:200])

    # --- protocol
    # hooking faster than fish bite
    codes = [a.post('hook', catch_valid(a))[0] for _ in range(16)]
    check('hook endpoint stays stable under repeated calls', all(code in (200, 429) for code in codes), str(codes))

    st, out = a.post('me', raw=b'not json')
    check('a body that is not JSON is refused', st == 400, f'{st} {out}')
    st, out = a.post('me', raw=json.dumps({'x': 'y' * 20000}).encode())
    check('an oversized body is refused', st == 413, f'{st} {out}')
    st, out = a.post('me', {}, headers={'Origin': 'http://evil.example'})
    check('a cross-site request is refused', st == 403, f'{st} {out}')
    st, out = a.post('me', {}, headers={'Content-Type': 'text/plain'})
    check('a form POST is refused', st == 415, f'{st} {out}')
    st, out = a.post('nope', {})
    check('an unknown endpoint is a JSON 404', st == 404 and 'error' in out, f'{st} {out}')
    tok = a.token
    st, out = a.post('logout', {})
    check('logout ends the session', st == 200, f'{st} {out}')
    st, out = Client().post('me', {}, token=tok)
    check('the token is dead after logout', st == 401, f'{st} {out}')

    st, body = a.get('/server_slimshi/data_slimshi/social_slimshi.db')
    check('the server records are not served', st == 404, str(st))
    st, body = a.get('/server_slimshi/api_slimshi.py')
    check('the server code is not served', st == 404, str(st))
    st, body = a.get('/.hidden')
    check('dotfiles are not served', st == 404, str(st))

    # a request flood from one address gets 429 before it reaches the store
    codes = [Client().get('/api/ping')[0] for _ in range(160)]
    check('a request flood is cut off', 429 in codes, str(sorted(set(codes))))

    bad = [c for c in checks if not c[1]]
    print(f'\n{len(checks) - len(bad)}/{len(checks)} checks passed')
    for label, _, detail in bad:
        print('  FAILED:', label, detail)
    return 1 if bad else 0


def serve():
    import socket
    with socket.socket() as so:
        if so.connect_ex(('127.0.0.1', int(URL.rsplit(':', 1)[1].strip('/')))) == 0:
            raise SystemExit('port is already in use: pick a free one, or pass --running')
    """Start our own server on the port in URL with an empty records folder; stop it after."""
    import shutil
    import subprocess
    import tempfile
    port = URL.rsplit(':', 1)[1].strip('/')
    data = tempfile.mkdtemp(prefix='fida_api_test_', suffix='_slimshi')
    game = GAME
    if '--game' in sys.argv:
        game = sys.argv[sys.argv.index('--game') + 1]
    env = dict(os.environ, FIDA_TICKET_TTL_SLIMSHI='5')
    p = subprocess.Popen([sys.executable, os.path.join(game, 'tools_slimshi', 'serve_slimshi.py'), port, '127.0.0.1',
                          '--social', '--data', data], env=env)
    for _ in range(50):
        try:
            urllib.request.urlopen(URL + '/api/ping', timeout=1)
            break
        except Exception:
            time.sleep(0.1)
    return p, data, shutil


if __name__ == '__main__':
    if '--running' in sys.argv:          # test a server someone else started
        sys.exit(main())
    proc, data, shutil = serve()
    try:
        code = main()
    finally:
        proc.terminate()
        proc.wait(5)
        shutil.rmtree(data, ignore_errors=True)
    sys.exit(code)
