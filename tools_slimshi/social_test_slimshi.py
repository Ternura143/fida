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
API_SERVER = os.path.join(GAME, 'server_slimshi', 'api_slimshi.py')
sys.path.insert(0, os.path.join(GAME, 'server_slimshi'))
import rules_slimshi as R          # the same table the server uses, to build honest catches

checks = []


class Client:
    def __init__(self, dev=None):
        self.cookie = None
        self.token = None
        self.user_id = None
        self.account = None
        self.dev = dev

    def post(self, name, body=None, headers=None, raw=None, token=None):
        data = raw if raw is not None else json.dumps(body or {}).encode()
        req = urllib.request.Request(URL + '/api/' + name, data=data, method='POST')
        req.add_header('Content-Type', 'application/json')
        tok = token if token is not None else self.token
        if tok:
            req.add_header('Authorization', 'Bearer ' + tok)
        if self.dev is not None:
            req.add_header('X-Fida-Dev', '1' if self.dev else '0')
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


def register(cls, label=None, dev=None):
    c = Client(dev=dev)
    payload = {'account': cls, 'name': cls, 'password': 'trout42x', 'pin': 'trout42x'}
    if dev is not None:
        payload['devMode'] = bool(dev)
    st, out = c.post('register', payload)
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
    with open(API_SERVER, 'r', encoding='utf-8') as fh:
        api_source = fh.read()
    check('api_slimshi no longer uses CASE WHEN ? = 1 in touch_online',
          'CASE WHEN ? = 1' not in api_source, 'legacy presence upsert branch still present')
    check('api_slimshi no longer uses ambiguous kinship upsert SQL',
          '? < ?' not in api_source and 'points+excluded.points' not in api_source,
          'legacy Neon-incompatible kinship SQL still present')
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

    st, out = a.post('pond', {})
    victim_pond_before = {x['id']: x for x in out.get('fish', [])} if st == 200 else {}
    check('victim pond starts with 2 live fish before steal', st == 200 and len(out.get('fish', [])) == 2, f'{st} {out}')
    st, out = a.post('save_push', {'save': {'aquarium': [
        {'kind': 'fish', 'id': victim_pond_before.get(f1, {}).get('species'), 'weightKg': victim_pond_before.get(f1, {}).get('kg'), 'q': victim_pond_before.get(f1, {}).get('q'),
         'serverCatch': cid1, 'pondId': f1, 'guarded': True},
        {'kind': 'fish', 'id': victim_pond_before.get(f2, {}).get('species'), 'weightKg': victim_pond_before.get(f2, {}).get('kg'), 'q': victim_pond_before.get(f2, {}).get('q'),
         'serverCatch': cid2, 'guarded': False},
    ]}})
    check('victim cloud save can hold a fish without pondId', st == 200, f'{st} {out}')
    st, out = a.post('save_pull', {})
    save_before = out.get('save', {}).get('aquarium', []) if st == 200 and isinstance(out.get('save'), dict) else []
    check('victim save_pull shows 2 fish before steal including one without pondId',
          st == 200 and len(save_before) == 2 and any(not ((item.get('pondId') or 0) > 0) for item in save_before if isinstance(item, dict)),
          f'{st} {out}')
    st, out = b.post('ponds', {})
    victim_dir_before = next((p for p in out.get('ponds', []) if p.get('id') == a.user_id), {}) if st == 200 else {}
    check('victim /api/ponds alive count starts at 2', st == 200 and victim_dir_before.get('alive') == 2, f'{st} {out}')
    st, out = b.post('steal', {'owner': a.user_id, 'fish': f2})
    check('an unprotected fish is stolen with live counts',
          st == 200 and out.get('ok') and out.get('ownerAlive') == 1 and out.get('raiderAlive') == 1, f'{st} {out}')
    st, out = b.post('steal', {'owner': a.user_id, 'fish': f2})
    check('the same fish cannot be stolen twice', st in (409, 429), f'{st} {out}')
    st, out = a.post('pond', {})
    check("the stolen fish left the owner's pond immediately", st == 200 and len(out.get('fish', [])) == 1 and all(x['id'] != f2 for x in out.get('fish', [])), str(out)[:300])
    st, out = b.post('ponds', {})
    victim_dir_after = next((p for p in out.get('ponds', []) if p.get('id') == a.user_id), {}) if st == 200 else {}
    check('victim /api/ponds alive count drops to 1 after steal', st == 200 and victim_dir_after.get('alive') == 1, f'{st} {out}')
    st, out = a.post('save_pull', {})
    save_after_steal = out.get('save', {}).get('aquarium', []) if st == 200 and isinstance(out.get('save'), dict) else []
    check('victim cloud save prunes the stolen fish without pondId',
          st == 200 and len(save_after_steal) == 1
          and all(item.get('serverCatch') != cid2 and item.get('pondId') != f2 for item in save_after_steal if isinstance(item, dict)),
          f'{st} {out}')
    st, out = a.post('notices', {})
    kinds = [n['kind'] for n in out.get('notices', [])]
    check('the owner is told about the raid', 'stolen' in kinds, str(kinds))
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
        time.sleep(0.2)
    check('two raiders racing for one fish: it changes hands once', len(wins) == 1, str(res))
    loser = d if wins == ['carl'] else c
    time.sleep(21)
    st, out = loser.post('steal', {'owner': a.user_id, 'fish': target})
    check('the loser of the race finds it gone', st == 409, f'{st} {out}')
    st, out = (c if wins == ['carl'] else d).post('pond', {})
    check('the winner has it in their own pond', any(x['id'] == target for x in out.get('fish', [])), str(out)[:300])

    # blast
    st, out, _ = fish(a, species='koi', spot='villa', mode='tai')
    cid3 = out.get('catch')
    st, out = a.post('keep', {'catch': cid3})
    f3 = out.get('fish')
    st, out = a.post('pond', {})
    victim_after_restock = {x['id']: x for x in out.get('fish', [])} if st == 200 else {}
    check('victim pond returns to 2 live fish before blast', st == 200 and len(out.get('fish', [])) == 2, f'{st} {out}')
    st, out = a.post('save_push', {'save': {'aquarium': [
        {'kind': 'fish', 'id': victim_after_restock.get(f1, {}).get('species'), 'weightKg': victim_after_restock.get(f1, {}).get('kg'), 'q': victim_after_restock.get(f1, {}).get('q'),
         'serverCatch': cid1, 'pondId': f1, 'guarded': True},
        {'kind': 'fish', 'id': victim_after_restock.get(f3, {}).get('species'), 'weightKg': victim_after_restock.get(f3, {}).get('kg'), 'q': victim_after_restock.get(f3, {}).get('q'),
         'guarded': False},
    ]}})
    check('victim cloud save can hold a fish with only species and weight', st == 200, f'{st} {out}')
    st, out = b.post('blast', {'owner': a.user_id})
    check('a charge kills an unprotected fish and returns live counts',
          st == 200 and out.get('dead') and out.get('ownerAlive') == 1 and out.get('raiderAlive') == 1, f'{st} {out}')
    dead = out.get('dead', []) if st == 200 else []
    if dead:
        st, out = a.post('save_pull', {})
        save_after_blast = out.get('save', {}).get('aquarium', []) if st == 200 and isinstance(out.get('save'), dict) else []
        check('victim cloud save prunes a blasted fish by species and weight fallback',
              st == 200 and len(save_after_blast) == 1
              and all(item.get('id') != victim_after_restock.get(f3, {}).get('species') for item in save_after_blast if isinstance(item, dict)),
              f'{st} {out}')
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
    check('/api/eat returns kinship cleanly on success',
          st == 200 and out.get('kinship', 0) >= out.get('hearts', 0) and 'bonus' in out and 'luck' in out,
          f'{st} {out}')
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

    # --- Wave-4: Dev<->Dev zero-wait blast/steal, Strict 403 dev_sandbox isolation,
    #             Normal<->Normal cooldowns, Mutual dining + kinship + bilateral history notices
    time.sleep(0.8)
    dev_a_name, dev_b_name = name('deva'), name('devb')
    norm_e_name, norm_f_name = name('norme'), name('normf')
    dev_a = register(dev_a_name, dev=True)
    dev_b = register(dev_b_name, dev=True)
    norm_e = register(norm_e_name, dev=False)
    norm_f = register(norm_f_name, dev=False)

    # Verify /api/me, /api/ponds & /api/pond expose isDev accurately
    st, out = dev_a.post('me', {'presence': {'spot': 'villa', 'mode': 'tai', 'devMode': True}})
    check('dev account me exposes isDev=True', st == 200 and out.get('user', {}).get('isDev') is True, f'{st} {out}')
    st, out = norm_e.post('me', {'presence': {'spot': 'reservoir', 'mode': 'tai', 'devMode': False}})
    check('normal account me exposes isDev=False', st == 200 and out.get('user', {}).get('isDev') is False, f'{st} {out}')

    st, out = dev_b.post('ponds', {'includeSelf': True})
    ponds_by_id = {p['id']: p for p in out.get('ponds', [])} if st == 200 else {}
    check('/api/ponds marks dev_a as isDev=True and spot=villa',
          st == 200 and ponds_by_id.get(dev_a.user_id, {}).get('isDev') is True
          and ponds_by_id.get(dev_a.user_id, {}).get('spot') == 'villa',
          str(ponds_by_id.get(dev_a.user_id)))
    check('/api/ponds marks norm_e as isDev=False and spot=reservoir',
          st == 200 and ponds_by_id.get(norm_e.user_id, {}).get('isDev') is False
          and ponds_by_id.get(norm_e.user_id, {}).get('spot') == 'reservoir',
          str(ponds_by_id.get(norm_e.user_id)))

    # Stock dev_a's pond with 6 unprotected fish so consecutive Dev<->Dev blasts & steals have targets
    dev_a_pond_ids = []
    for _ in range(6):
        st_f, out_f, _ = fish(dev_a)
        if st_f == 200 and out_f.get('catch'):
            st_k, out_k = dev_a.post('keep', {'catch': out_f['catch']})
            if st_k == 200 and out_k.get('fish'):
                dev_a_pond_ids.append(out_k['fish'])
    check('dev_a stocked 6 fish in pond', len(dev_a_pond_ids) == 6, str(dev_a_pond_ids))

    # Stock norm_e's pond with 3 fish, and give norm_f 3 landed catches so norm_f qualifies for Normal<->Normal raids
    norm_e_pond_ids = []
    for _ in range(3):
        st_f, out_f, _ = fish(norm_e)
        if st_f == 200 and out_f.get('catch'):
            st_k, out_k = norm_e.post('keep', {'catch': out_f['catch']})
            if st_k == 200 and out_k.get('fish'):
                norm_e_pond_ids.append(out_k['fish'])
    check('norm_e stocked 3 fish in pond', len(norm_e_pond_ids) == 3, str(norm_e_pond_ids))

    # Before norm_f lands 3 catches, Normal<->Normal raid is still blocked by needCatches
    st, out = norm_f.post('steal', {'owner': norm_e.user_id, 'fish': norm_e_pond_ids[0]})
    check('normal player with 0 catches still blocked from normal raid (403 new)',
          st == 403 and out.get('error') == 'new', f'{st} {out}')

    # Notice dev_b currently has 0 catches — yet Dev<->Dev sets needCatches == 0!
    st, out = dev_b.post('pond', {'user': dev_a.user_id})
    raid_dd = out.get('raid', {}) if st == 200 else {}
    check('Dev<->Dev pond visit shows owner.isDev=True, needCatches=0, blastWait=0, stealWait=0',
          st == 200 and out.get('owner', {}).get('isDev') is True
          and raid_dd.get('needCatches') == 0 and raid_dd.get('blastWait') == 0
          and raid_dd.get('stealWait') == 0 and raid_dd.get('sandboxBlocked') is False,
          f'{st} {out}')

    # 1) Dev<->Dev zero-wait consecutive blasts succeed!
    st1, out1 = dev_b.post('blast', {'owner': dev_a.user_id})
    check('Dev<->Dev first blast succeeds with 0 prior catches',
          st1 == 200 and len(out1.get('dead', [])) >= 1, f'{st1} {out1}')
    st_mid, out_mid = dev_b.post('pond', {'user': dev_a.user_id})
    check('Dev<->Dev blastWait remains 0 immediately after first blast',
          st_mid == 200 and out_mid.get('raid', {}).get('blastWait') == 0, f'{st_mid} {out_mid}')
    st2, out2 = dev_b.post('blast', {'owner': dev_a.user_id})
    check('Dev<->Dev consecutive back-to-back blast succeeds immediately',
          st2 == 200 and isinstance(out2.get('dead'), list) and len(out2.get('dead', [])) >= 1, f'{st2} {out2}')

    # Restock 2 fish into dev_a's pond to test Dev<->Dev steal + Normal->Dev 403 dev_sandbox
    dev_a_fresh_ids = []
    for _ in range(2):
        st_f, out_f, _ = fish(dev_a)
        st_k, out_k = dev_a.post('keep', {'catch': out_f['catch']})
        dev_a_fresh_ids.append(out_k['fish'])

    # Dev<->Dev steal now succeeds deterministically with zero cooldown
    st_s, out_s = dev_b.post('steal', {'owner': dev_a.user_id, 'fish': dev_a_fresh_ids[0]})
    check('Dev<->Dev steal succeeds with zero cooldown',
          st_s == 200 and out_s.get('ok') and out_s.get('ownerAlive') == 1 and out_s.get('raiderAlive') == 1,
          f'{st_s} {out_s}')

    # 2) Strict Sandbox Isolation: Dev -> Normal MUST return 403 dev_sandbox!
    st, out = dev_b.post('pond', {'user': norm_e.user_id})
    check('Dev visiting Normal pond sees owner.isDev=False and raid.sandboxBlocked=True',
          st == 200 and out.get('owner', {}).get('isDev') is False
          and out.get('raid', {}).get('sandboxBlocked') is True, f'{st} {out}')
    st, out = dev_b.post('steal', {'owner': norm_e.user_id, 'fish': norm_e_pond_ids[0]})
    check('Dev->Normal steal is strictly forbidden with 403 dev_sandbox',
          st == 403 and out.get('error') == 'dev_sandbox', f'{st} {out}')
    st, out = dev_b.post('blast', {'owner': norm_e.user_id})
    check('Dev->Normal blast is strictly forbidden with 403 dev_sandbox',
          st == 403 and out.get('error') == 'dev_sandbox', f'{st} {out}')

    # Give norm_f 3 real catches so norm_f is a full raid-qualified Normal player
    for _ in range(3):
        fish(norm_f)

    # Normal -> Dev MUST ALSO return 403 dev_sandbox!
    st, out = norm_f.post('pond', {'user': dev_a.user_id})
    check('Normal visiting Dev pond sees owner.isDev=True and raid.sandboxBlocked=True',
          st == 200 and out.get('owner', {}).get('isDev') is True
          and out.get('raid', {}).get('sandboxBlocked') is True, f'{st} {out}')
    st, out = norm_f.post('steal', {'owner': dev_a.user_id, 'fish': dev_a_fresh_ids[1]})
    check('Normal->Dev steal is strictly forbidden with 403 dev_sandbox',
          st == 403 and out.get('error') == 'dev_sandbox', f'{st} {out}')
    st, out = norm_f.post('blast', {'owner': dev_a.user_id})
    check('Normal->Dev blast is strictly forbidden with 403 dev_sandbox',
          st == 403 and out.get('error') == 'dev_sandbox', f'{st} {out}')

    # 3) Normal<->Normal preserves normal cooldowns!
    st, out = norm_f.post('pond', {'user': norm_e.user_id})
    check('Normal<->Normal pond visit has sandboxBlocked=False and blastWait=0 initially',
          st == 200 and out.get('raid', {}).get('sandboxBlocked') is False
          and out.get('raid', {}).get('blastWait') == 0, f'{st} {out}')
    st, out = norm_f.post('blast', {'owner': norm_e.user_id})
    check('Normal<->Normal first blast succeeds', st == 200 and len(out.get('dead', [])) >= 1, f'{st} {out}')
    st, out = norm_f.post('pond', {'user': norm_e.user_id})
    check('Normal<->Normal sets positive blastWait cooldown after blast',
          st == 200 and out.get('raid', {}).get('blastWait', 0) > 3600, f'{st} {out}')
    st, out = norm_f.post('blast', {'owner': norm_e.user_id})
    check('Normal<->Normal consecutive blast is refused with 429 wait',
          st == 429 and out.get('error') == 'wait', f'{st} {out}')

    # 4) Mutual cook -> eat kinship gain + 1-click hospitality banquet + bilateral notices!
    time.sleep(0.6)
    st_f, out_f, _ = fish(norm_e)
    st_c, out_c = norm_e.post('cook', {'catch': out_f['catch'], 'kitchen': 'taomilao'})
    check('norm_e cooks a 5-star dish for guests', st_c == 200 and out_c.get('dish'), f'{st_c} {out_c}')
    dish_e1 = out_c.get('dish')

    # 1-click hospitality dish (no catch id needed, must NOT inflate landed leaderboard count!)
    st_me_before, out_me_before = norm_f.post('me', {})
    landed_before = out_me_before.get('all', {}).get('landed', 0)
    st_h, out_h = norm_f.post('cook', {'kitchen': 'siji', 'hospitality': True, 'species': 'crucian'})
    check('1-click hospitality banquet dish succeeds without consuming a landed catch',
          st_h == 200 and out_h.get('dish') and out_h.get('hospitality') is True, f'{st_h} {out_h}')
    dish_f1 = out_h.get('dish')
    st_me_after, out_me_after = norm_f.post('me', {})
    check('hospitality dish does not inflate landed catch count',
          st_me_after == 200 and out_me_after.get('all', {}).get('landed') == landed_before,
          f'{landed_before} vs {out_me_after.get("all")}')

    # Mutual eating: norm_f eats norm_e's dish, and norm_e eats norm_f's hospitality dish!
    st_e1, out_e1 = norm_f.post('eat', {'dish': dish_e1})
    check('norm_f eats norm_e dish and gains kinship',
          st_e1 == 200 and out_e1.get('hearts', 0) > 0 and out_e1.get('kinship', 0) >= 8, f'{st_e1} {out_e1}')
    st_e2, out_e2 = norm_e.post('eat', {'dish': dish_f1})
    check('norm_e mutually eats norm_f hospitality dish and shared kinship compounds',
          st_e2 == 200 and out_e2.get('hearts', 0) > 0 and out_e2.get('kinship', 0) > out_e1.get('kinship', 0),
          f'{st_e2} {out_e2}')

    # Check host pond view exposes recentGuests & kinFriends
    st_p, out_p = norm_e.post('pond', {})
    check('own pond exposes recentGuests with eater name and kinship',
          st_p == 200 and any(g.get('name') == norm_f_name and g.get('kinship', 0) >= 14 for g in out_p.get('recentGuests', [])),
          str(out_p.get('recentGuests')))
    check('own pond exposes kinFriends summary',
          st_p == 200 and any(kf.get('name') == norm_f_name and kf.get('kinship', 0) >= 14 for kf in out_p.get('kinFriends', [])),
          str(out_p.get('kinFriends')))

    # Verify bilateral history notices:
    # - dev_b has my_steal & my_blast (with seen=1 so unseen stays 0!)
    st_me_db, out_me_db = dev_b.post('me', {})
    check('actor outbound notices (my_steal/my_blast) have seen=1 and do not spam unseen count',
          st_me_db == 200 and out_me_db.get('unseen') == 0, f'{st_me_db} {out_me_db}')
    st_nb, out_nb = dev_b.post('notices', {})
    nb_list = out_nb.get('notices', []) if st_nb == 200 else []
    my_steal_n = next((n for n in nb_list if n.get('kind') == 'my_steal'), None)
    my_blast_n = next((n for n in nb_list if n.get('kind') == 'my_blast'), None)
    check('raider receives my_steal actor history notice with target & species & seen=1',
          bool(my_steal_n) and my_steal_n.get('seen') == 1
          and my_steal_n.get('data', {}).get('target') == dev_a_name
          and bool(my_steal_n.get('data', {}).get('species')),
          str(my_steal_n))
    check('blaster receives my_blast actor history notice with target & count & seen=1',
          bool(my_blast_n) and my_blast_n.get('seen') == 1
          and my_blast_n.get('data', {}).get('target') == dev_a_name
          and my_blast_n.get('data', {}).get('count', 0) >= 1,
          str(my_blast_n))

    # - dev_a received victim notices ('stolen' & 'blasted' with seen=0)
    st_na, out_na = dev_a.post('notices', {})
    na_kinds = {n.get('kind') for n in out_na.get('notices', [])} if st_na == 200 else set()
    check('victim dev_a receives stolen and blasted notices',
          'stolen' in na_kinds and 'blasted' in na_kinds, str(na_kinds))

    # - norm_e and norm_f BOTH have 'meal' (host notice, seen=0) AND 'my_meal' (actor history, seen=1)!
    st_ne, out_ne = norm_e.post('notices', {})
    ne_list = out_ne.get('notices', []) if st_ne == 200 else []
    ne_meal = next((n for n in ne_list if n.get('kind') == 'meal'), None)
    ne_my_meal = next((n for n in ne_list if n.get('kind') == 'my_meal'), None)
    check('norm_e receives host meal notice (seen=0) when norm_f eats',
          bool(ne_meal) and ne_meal.get('seen') == 0 and ne_meal.get('data', {}).get('by') == norm_f_name,
          str(ne_meal))
    check('norm_e receives actor my_meal notice (seen=1) when eating at norm_f pond',
          bool(ne_my_meal) and ne_my_meal.get('seen') == 1
          and ne_my_meal.get('data', {}).get('target') == norm_f_name
          and ne_my_meal.get('data', {}).get('hearts', 0) > 0,
          str(ne_my_meal))

    st_nf, out_nf = norm_f.post('notices', {})
    nf_list = out_nf.get('notices', []) if st_nf == 200 else []
    nf_meal = next((n for n in nf_list if n.get('kind') == 'meal'), None)
    nf_my_meal = next((n for n in nf_list if n.get('kind') == 'my_meal'), None)
    nf_my_blast = next((n for n in nf_list if n.get('kind') == 'my_blast'), None)
    check('norm_f receives both host meal (seen=0), actor my_meal (seen=1), and actor my_blast (seen=1)',
          bool(nf_meal) and nf_meal.get('seen') == 0
          and bool(nf_my_meal) and nf_my_meal.get('seen') == 1 and nf_my_meal.get('data', {}).get('target') == norm_e_name
          and bool(nf_my_blast) and nf_my_blast.get('seen') == 1 and nf_my_blast.get('data', {}).get('target') == norm_e_name,
          str([n.get('kind') for n in nf_list]))

    # Verify Postgres / Neon HTTP SQL translation & schema evolutions include presence.is_dev
    import cloud_store_slimshi as CS
    check('PG_EVOLUTIONS includes idempotent presence.is_dev column',
          any('presence' in s and 'is_dev' in s and 'IF NOT EXISTS' in s for s in CS.PG_EVOLUTIONS),
          str(CS.PG_EVOLUTIONS))
    check('SQLITE_EVOLUTIONS includes presence.is_dev column',
          any('ALTER TABLE presence ADD COLUMN is_dev' in s for s in CS.SQLITE_EVOLUTIONS),
          str(CS.SQLITE_EVOLUTIONS))
    pg_q, pg_ret = CS._sqlite_to_pg_numbered(
        "INSERT INTO notices (user_id,at,kind,data,seen) VALUES (?,?,?,?,1)"
    )
    check('Neon HTTP SQL numbered translator handles seen=1 actor notice INSERT RETURNING id',
          pg_ret is True and '$1,$2,$3,$4,1' in pg_q and pg_q.endswith('RETURNING id'),
          f'{pg_q} ret={pg_ret}')
    time.sleep(0.6)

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
    global URL
    import socket
    import shutil
    import subprocess
    import tempfile
    port = int(URL.rsplit(':', 1)[1].strip('/'))
    with socket.socket() as so:
        if so.connect_ex(('127.0.0.1', port)) == 0:
            if '--url' in sys.argv:
                raise SystemExit('port is already in use: pick a free one, or pass --running')
            with socket.socket() as free_so:
                free_so.bind(('127.0.0.1', 0))
                port = free_so.getsockname()[1]
            URL = f'http://127.0.0.1:{port}'
    """Start our own server on the port in URL with an empty records folder; stop it after."""
    game = GAME
    if '--game' in sys.argv:
        game = sys.argv[sys.argv.index('--game') + 1]
    work_root = os.path.join(game, 'tmp_work_slimshi', 'steal_sync_slimshi')
    os.makedirs(work_root, exist_ok=True)
    data = tempfile.mkdtemp(prefix='fida_api_test_', suffix='_slimshi', dir=work_root)
    env = dict(
        os.environ,
        FIDA_TICKET_TTL_SLIMSHI='5',
        PYTHONPYCACHEPREFIX=os.path.join(work_root, 'pycache_slimshi'),
    )
    p = subprocess.Popen([sys.executable, os.path.join(game, 'tools_slimshi', 'serve_slimshi.py'), str(port), '127.0.0.1',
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
