"""The endpoints. Every answer is JSON; every input is checked before it touches the store.

The rules this file keeps:
  * the browser is not trusted: a catch needs a hook ticket this server issued, the fish has
    to fit its species' length-weight curve, it has to have been on the line for a while, and
    it has to be the same fish that was hooked;
  * anything two people can race over (a fish, a dish, a carcass) changes hands inside one
    store transaction with a guarded UPDATE, so it can only happen once;
  * limits are counted per account from the store, so a new session does not reset them.
"""
import hashlib
import hmac
import json
import math
import secrets

import rules_slimshi as R
from rules_slimshi import BALANCE as B, dumps, now

SESSION_TTL = 30 * 86400
PBKDF2_ITERS = 200000


class Bad(Exception):
    """A refusal the player can read. code is a short machine word, msg is for people."""
    def __init__(self, status, code, msg):
        super().__init__(msg)
        self.status, self.code, self.msg = status, code, msg


def _pbkdf2(pin, salt, iters):
    return hashlib.pbkdf2_hmac('sha256', pin.encode('utf-8'), salt, iters, dklen=32)


def _num(v, lo, hi):
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return None
    f = float(v)
    return f if math.isfinite(f) and lo <= f <= hi else None


def _id(v):
    f = _num(v, 1, 2 ** 53)
    return int(f) if f is not None and f == int(f) else None


def _word(v, n=24):
    return v if isinstance(v, str) and 0 < len(v) <= n and v.replace('_', '').isalnum() and v.isascii() else None


def _sid(tok):
    return hashlib.sha256(tok.encode()).hexdigest()


class Api:
    def __init__(self, store):
        self.store = store
        self.take = R.limiter()
        # name -> (handler, needs a signed-in user)
        self.routes = {
            'register': (self.register, False), 'login': (self.login, False),
            'me': (self.me, True), 'save_pull': (self.save_pull, True), 'save_push': (self.save_push, True),
            'hook': (self.hook, True), 'land': (self.land, True), 'lost': (self.lost, True),
            'pond': (self.pond, False), 'keep': (self.keep, True), 'guard': (self.guard, True),
            'release': (self.release, True), 'board': (self.board, False), 'ponds': (self.ponds, False),
            'steal': (self.steal, True), 'blast': (self.blast, True), 'carcasses': (self.carcasses, True),
            'sell': (self.sell, True), 'cook': (self.cook, True), 'eat': (self.eat, True),
            'notices': (self.notices, True), 'seen': (self.seen, True),
        }

    # ------------------------------------------------------------ sessions

    def user(self, uid):
        return self.store.one('SELECT id,name,created FROM users WHERE id=?', (uid,))

    def session_user(self, tok):
        if not isinstance(tok, str) or len(tok) != 64:
            return None
        row = self.store.one('SELECT user_id,expires FROM sessions WHERE tok=?', (_sid(tok),))
        return row['user_id'] if row and row['expires'] > now() else None

    def issue(self, uid):
        tok = secrets.token_hex(32)
        with self.store.tx() as db:
            db.execute('DELETE FROM sessions WHERE expires<?', (now(),))
            # at most ten live sessions per account: the oldest goes first
            db.execute('''DELETE FROM sessions WHERE user_id=? AND tok NOT IN
                          (SELECT tok FROM sessions WHERE user_id=? ORDER BY created DESC LIMIT 9)''', (uid, uid))
            db.execute('INSERT INTO sessions (tok,user_id,created,expires) VALUES (?,?,?,?)',
                       (_sid(tok), uid, now(), now() + SESSION_TTL))
        return tok

    def end(self, tok):
        if isinstance(tok, str) and len(tok) == 64:
            with self.store.tx() as db:
                db.execute('DELETE FROM sessions WHERE tok=?', (_sid(tok),))

    # ------------------------------------------------------------ accounts

    def register(self, ctx, body):
        if not self.take('reg-try', ctx['ip'], 40 / 3600, 40):
            raise Bad(429, 'slow', 'Too many tries from here. Try again later.')
        raw_name = body.get('account') if body.get('account') is not None else body.get('name')
        raw_pw = body.get('password') if body.get('password') is not None else body.get('pin')
        name, why = R.clean_name(raw_name)
        if not name:
            raise Bad(400, 'name', why)
        key = R.name_key(name)
        if key in {R.name_key(x) for x in R.RESERVED}:
            raise Bad(409, 'taken', 'That account name is reserved.')
        pin, why = R.check_pin(raw_pw, name)
        if not pin:
            raise Bad(400, 'pin', why)
        # only accounts actually made count against this one
        if not self.take('reg', ctx['ip'], 10 / 3600, 10):
            raise Bad(429, 'slow', 'Too many new accounts from here. Try again in an hour.')
        salt = secrets.token_bytes(16)
        digest = _pbkdf2(pin, salt, PBKDF2_ITERS)
        with self.store.tx() as db:
            if db.execute('SELECT 1 FROM users WHERE nkey=?', (key,)).fetchone():
                raise Bad(409, 'taken', 'That account name is already taken.')
            uid = db.execute('INSERT INTO users (name,nkey,salt,hash,iters,created) VALUES (?,?,?,?,?,?)',
                             (name, key, salt, digest, PBKDF2_ITERS, now())).lastrowid
        ctx['token'] = self.issue(uid)
        return {'user': {'id': uid, 'name': name}}

    def login(self, ctx, body):
        raw = body.get('account') if body.get('account') is not None else body.get('name')
        pin = body.get('password') if body.get('password') is not None else body.get('pin')
        if not isinstance(raw, str) or not isinstance(pin, str) or len(raw) > 40 or len(pin) > 64:
            raise Bad(400, 'bad', 'Account and password, please.')
        key = R.name_key(' '.join(raw.split()))
        # guessing a password is the only way into an account: slow per address and per name
        if not self.take('login-ip', ctx['ip'], 20 / 900, 20) or not self.take('login-name', key, 8 / 900, 8):
            raise Bad(429, 'slow', 'Too many tries. Wait a few minutes.')
        row = self.store.one('SELECT id,name,salt,hash,iters FROM users WHERE nkey=?', (key,))
        if row is None:
            _pbkdf2(pin, b'\0' * 16, PBKDF2_ITERS)       # same cost, so a missing name is not told apart
            raise Bad(401, 'wrong', 'Account or password is wrong.')
        if not hmac.compare_digest(_pbkdf2(pin, row['salt'], row['iters']), row['hash']):
            raise Bad(401, 'wrong', 'Account or password is wrong.')
        ctx['token'] = self.issue(row['id'])
        return {'user': {'id': row['id'], 'name': row['name']}}

    # ------------------------------------------------------------ what a player is

    def counts(self, uid, since=0):
        r = self.store.one(
            """SELECT SUM(state='landed') landed, SUM(state='lost') lost, MAX(CASE WHEN state='landed' THEN kg END) best,
                      COUNT(DISTINCT CASE WHEN state='landed' THEN species END) kinds
               FROM catches WHERE user_id=? AND at>=?""", (uid, since)) or {}
        return {'landed': int(r.get('landed') or 0), 'lost': int(r.get('lost') or 0),
                'best': round(r.get('best') or 0, 2), 'species': int(r.get('kinds') or 0)}

    def slots(self, uid):
        kinds = self.counts(uid)['species']
        return int(min(B['protect_max'], B['protect_base'] + kinds // B['protect_per_species']))

    def kinship(self, a, b):
        return float(self.store.val('SELECT points FROM kin WHERE a=? AND b=?', (min(a, b), max(a, b)), 0.0))

    def luck(self, uid):
        """The best friend's kinship sets the bonus; several friends do not stack."""
        row = self.store.one('''SELECT CASE WHEN a=? THEN b ELSE a END other, points FROM kin
                                WHERE a=? OR b=? ORDER BY points DESC LIMIT 1''', (uid, uid, uid))
        if not row:
            return {'bonus': 0.0, 'big': 1.0, 'rare': 1.0, 'friend': None, 'kinship': 0}
        bonus = R.kin_bonus(row['points'])
        u = self.user(row['other'])
        return {'bonus': bonus, 'big': round(1 + bonus, 4), 'rare': round(1 + bonus, 4),
                'friend': u['name'] if u else None, 'kinship': round(row['points'], 1)}

    def me(self, ctx, body):
        uid = ctx['uid']
        u = self.user(uid)
        saved_at = self.store.val('SELECT updated FROM saves WHERE user_id=?', (uid,), None)
        return {'user': {'id': u['id'], 'name': u['name']}, 'all': self.counts(uid),
                'week': self.counts(uid, R.week_start()), 'luck': self.luck(uid), 'slots': self.slots(uid),
                'unseen': self.store.val('SELECT COUNT(*) FROM notices WHERE user_id=? AND seen=0', (uid,)),
                'carcasses': self.store.val('SELECT COUNT(*) FROM carcasses WHERE holder_id=? AND sold IS NULL', (uid,)),
                'savedAt': saved_at,
                'storage': getattr(self.store, 'storage_mode', 'sqlite-local'),
                'rules': {k: B[k] for k in ('steal_pair_day', 'steal_raid_day', 'owner_losses_day', 'blast_max_fish',
                                            'blast_share', 'kin_bonus_max', 'meals_pair_day', 'protect_base')}}

    # ------------------------------------------------------------ cloud player save

    def save_pull(self, ctx, body):
        uid = ctx['uid']
        row = self.store.one('SELECT data, updated FROM saves WHERE user_id=?', (uid,))
        if not row:
            return {'save': None, 'updated': None}
        try:
            parsed = json.loads(row['data'])
        except (TypeError, ValueError):
            parsed = None
        return {'save': parsed, 'updated': row['updated']}

    def save_push(self, ctx, body):
        uid = ctx['uid']
        if not self.take('save', uid, 40 / 60, 40):
            raise Bad(429, 'slow', 'Saving too fast.')
        sv = body.get('save')
        if not isinstance(sv, dict):
            raise Bad(400, 'bad', 'Save payload must be a JSON object.')
        if sv.get('__dev'):
            raise Bad(400, 'dev', 'Developer saves are not stored in player accounts.')
        raw = dumps(sv)
        if len(raw) > 240000:
            raise Bad(413, 'size', 'Save data too large.')
        t = now()
        with self.store.tx() as db:
            db.execute('''INSERT INTO saves (user_id, data, updated) VALUES (?, ?, ?)
                          ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, updated=excluded.updated''',
                       (uid, raw, t))
        return {'ok': True, 'updated': t}

    # ------------------------------------------------------------ catches

    def _fish_in(self, body):
        sp = _word(body.get('species'))
        cm = _num(body.get('cm'), 0.5, 500)
        kg = _num(body.get('kg'), 0.001, 2000)
        q = body.get('q')
        if sp is None or cm is None or kg is None or not isinstance(q, int) or isinstance(q, bool):
            raise Bad(400, 'bad', 'A fish needs species, cm, kg and q.')
        return sp, cm, kg, q

    def hook(self, ctx, body):
        uid = ctx['uid']
        if not self.take('hook', uid, B['hook_rate_min'] / 60, B['hook_rate_min']):
            raise Bad(429, 'slow', 'Fish are not biting that fast.')
        species, cm, kg, q = self._fish_in(body)
        spot, mode = _word(body.get('spot'), 16), _word(body.get('mode'), 8)
        st = R.CONTENT.reload().spots.get(spot)
        sp = R.CONTENT.species.get(species)
        if not st or not sp:
            raise Bad(400, 'unknown', 'Unknown swim or fish.')
        if mode not in st['modes'] or mode == 'raid':
            raise Bad(400, 'method', 'That method is not fished here.')
        if (sp['where'].get(spot) or 0) <= 0:
            raise Bad(422, 'water', 'That fish does not live in this water.')
        ok, why = R.check_catch(species, cm, kg, q)
        if not ok:
            raise Bad(422, 'fish', why)
        tid = secrets.token_hex(16)
        with self.store.tx() as db:
            # a ticket left open for too long is expired here so it cannot be redeemed later
            db.execute("UPDATE tickets SET state='expired' WHERE user_id=? AND state='open' AND created<?",
                       (uid, now() - B['ticket_ttl_s']))
            n = db.execute("SELECT COUNT(*) FROM tickets WHERE user_id=? AND state='open'", (uid,)).fetchone()[0]
            if n >= B['tickets_open']:
                raise Bad(429, 'busy', 'Too many fish on at once.')
            db.execute('INSERT INTO tickets (id,user_id,species,kg,cm,q,spot,mode,created,state) VALUES (?,?,?,?,?,?,?,?,?,?)',
                       (tid, uid, species, round(kg, 3), round(cm, 1), q, spot, mode, now(), 'open'))
        return {'ticket': tid, 'ttl': B['ticket_ttl_s']}

    def land(self, ctx, body):
        uid = ctx['uid']
        tid = body.get('ticket')
        species, cm, kg, q = self._fish_in(body)
        if not isinstance(tid, str) or len(tid) != 32:
            raise Bad(400, 'bad', 'No ticket.')
        t = now()
        # a ticket that is too old, or redeemed for a different fish, is closed for good:
        # that is written and committed before the refusal goes out
        refuse = None
        with self.store.tx() as db:
            tk = db.execute('SELECT * FROM tickets WHERE id=? AND user_id=?', (tid, uid)).fetchone()
            if not tk:
                raise Bad(404, 'ticket', 'No such hook.')
            if tk['state'] != 'open':
                raise Bad(409, 'used', 'That fish was already settled.')
            if t - tk['created'] > B['ticket_ttl_s']:
                db.execute("UPDATE tickets SET state='expired' WHERE id=?", (tid,))
                refuse = Bad(410, 'expired', 'That hook is too old to land.')
            elif tk['species'] != species or abs(tk['cm'] - cm) > 0.06 or abs(tk['kg'] - kg) > 0.011 or tk['q'] != q:
                db.execute("UPDATE tickets SET state='void' WHERE id=?", (tid,))
                refuse = Bad(422, 'changed', 'That is not the fish that was hooked.')
        if refuse:
            raise refuse
        with self.store.tx() as db:
            if db.execute("SELECT state FROM tickets WHERE id=?", (tid,)).fetchone()[0] != 'open':
                raise Bad(409, 'used', 'That fish was already settled.')
            fight = min(1.5, 0.35 + 0.02 * tk['kg'])
            if t - tk['created'] < fight:
                raise Bad(422, 'quick', 'Landed faster than that fish can be fought.')
            sp = R.CONTENT.species[species]
            minute = db.execute("SELECT COUNT(*) FROM catches WHERE user_id=? AND state='landed' AND at>?", (uid, t - 60)).fetchone()[0]
            hour = db.execute("SELECT COUNT(*) FROM catches WHERE user_id=? AND state='landed' AND at>?", (uid, t - 3600)).fetchone()[0]
            if minute >= B['land_rate_min'] or hour >= B['land_rate_hour']:
                raise Bad(429, 'rate', 'More fish than anyone lands in that time.')
            if sp['rarity'] >= 3:
                rare_ids = [k for k, v in R.CONTENT.species.items() if v['rarity'] >= 3]
                marks = ','.join('?' * len(rare_ids))
                rare = db.execute(f"SELECT COUNT(*) FROM catches WHERE user_id=? AND state='landed' AND at>? AND species IN ({marks})",
                                  (uid, t - 3600, *rare_ids)).fetchone()[0]
                if rare >= B['rare_rate_hour']:
                    raise Bad(429, 'rare', 'More rare fish than the water holds in an hour.')
            prev_best = float(db.execute(
                "SELECT COALESCE(MAX(kg), 0) FROM catches WHERE user_id=? AND state='landed'",
                (uid,)
            ).fetchone()[0] or 0.0)
            db.execute("UPDATE tickets SET state='landed' WHERE id=? AND state='open'", (tid,))
            cid = db.execute('''INSERT INTO catches (user_id,ticket,species,kg,cm,q,spot,mode,at,state)
                                VALUES (?,?,?,?,?,?,?,?,?,'landed')''',
                             (uid, tid, species, tk['kg'], tk['cm'], q, tk['spot'], tk['mode'], t)).lastrowid
        return {
            'catch': cid,
            'value': R.sell_value('fish', sp['rarity'], tk['kg'], q),
            'newBest': float(tk['kg']) > prev_best,
            'prevBest': round(prev_best, 2),
        }

    def lost(self, ctx, body):
        uid = ctx['uid']
        tid = body.get('ticket')
        if not isinstance(tid, str) or len(tid) != 32:
            raise Bad(400, 'bad', 'No ticket.')
        if not self.take('lost', uid, B['lost_rate_min'] / 60, B['lost_rate_min']):
            raise Bad(429, 'slow', 'Slow down.')
        with self.store.tx() as db:
            tk = db.execute('SELECT * FROM tickets WHERE id=? AND user_id=?', (tid, uid)).fetchone()
            if not tk or tk['state'] not in ('open', 'expired'):
                raise Bad(409, 'used', 'That fish was already settled.')
            db.execute("UPDATE tickets SET state='lost' WHERE id=?", (tid,))
            db.execute('''INSERT INTO catches (user_id,ticket,species,kg,cm,q,spot,mode,at,state)
                          VALUES (?,?,?,?,?,?,?,?,?,'lost')''',
                       (uid, tid, tk['species'], tk['kg'], tk['cm'], tk['q'], tk['spot'], tk['mode'], now()))
        return {'ok': True}

    # ------------------------------------------------------------ ponds

    def fish_out(self, r, mine):
        sp = R.CONTENT.species.get(r['species'], {})
        out = {'id': r['id'], 'species': r['species'], 'kg': r['kg'], 'cm': r['cm'], 'q': r['q'],
               'guarded': bool(r['guarded']), 'kept': r['kept'],
               'value': R.sell_value('fish', sp.get('rarity', 1), r['kg'], r['q'])}
        if r['stolen_from']:
            u = self.user(r['stolen_from'])
            out['stolenFrom'] = u['name'] if u else '?'
        return out

    def pond(self, ctx, body):
        """A tank: your own when no user is given, otherwise someone's to visit."""
        uid = ctx.get('uid') or 0
        if not uid and body.get('user') is None:
            raise Bad(401, 'login', 'Sign in first.')
        owner = uid if body.get('user') in (None, uid) and uid else _id(body.get('user'))
        if owner is None:
            raise Bad(400, 'bad', 'Whose pond?')
        u = self.user(owner)
        if not u:
            raise Bad(404, 'none', 'No such player.')
        mine = bool(uid and owner == uid)
        rows = self.store.all("SELECT * FROM pond WHERE owner_id=? AND state='alive' ORDER BY kept", (owner,))
        dishes = self.store.all('''SELECT id,kitchen,stars,species,kg,at FROM dishes
                                   WHERE host_id=? AND eaten_by IS NULL AND at>? ORDER BY at DESC''',
                                (owner, now() - B['dish_life_s']))
        out = {'owner': {'id': u['id'], 'name': u['name']}, 'mine': mine,
               'fish': [self.fish_out(r, mine) for r in rows], 'dishes': dishes,
               'slots': self.slots(owner), 'guarded': sum(1 for r in rows if r['guarded']),
               'stats': self.counts(owner)}
        if not mine:
            if uid:
                k = self.kinship(uid, owner)
                out['kinship'] = round(k, 1)
                out['bonus'] = R.kin_bonus(k)
                out['raid'] = self.raid_state(uid, owner)
                out['mealsHere'] = self.store.val('SELECT COUNT(*) FROM meals WHERE eater_id=? AND host_id=? AND at>=?',
                                                  (uid, owner, R.day_start()))
            else:
                out['kinship'] = 0.0
                out['bonus'] = 0.0
                out['raid'] = {
                    'stealsLeft': 0, 'ownerLossesLeft': B['owner_losses_day'],
                    'stealWait': 0, 'blastWait': 0, 'needCatches': B['raider_min_catches'],
                }
                out['mealsHere'] = 0
        return out

    def raid_state(self, uid, owner):
        t, day = now(), R.day_start()
        pair = self.store.one('''SELECT MAX(CASE WHEN kind='steal' THEN at END) last_steal,
                                        SUM(kind='steal' AND at>=?) steals_today,
                                        MAX(CASE WHEN kind='miss' THEN at END) last_miss,
                                        MAX(CASE WHEN kind='blast' THEN at END) last_blast
                                 FROM raids WHERE raider_id=? AND owner_id=?''', (day, uid, owner)) or {}
        mine_today = self.store.val("SELECT COUNT(*) FROM raids WHERE raider_id=? AND kind='steal' AND at>=?", (uid, day))
        lost_today = self.store.val("SELECT COALESCE(SUM(n),0) FROM raids WHERE owner_id=? AND kind IN ('steal','blast') AND at>=?",
                                    (owner, day))
        last_blast_any = self.store.val("SELECT MAX(at) FROM raids WHERE raider_id=? AND kind='blast'", (uid,), 0)
        victim_blast = self.store.val("SELECT MAX(at) FROM raids WHERE owner_id=? AND kind='blast'", (owner,), 0)
        landed = self.counts(uid)['landed']
        wait_steal = max(
            (pair.get('last_steal') or 0) + B['steal_pair_gap_s'] - t,
            (pair.get('last_miss') or 0) + 20 - t, 0)
        wait_blast = max(last_blast_any + B['blast_owner_cooldown_s'] - t,
                         victim_blast + B['blast_victim_cooldown_s'] - t, 0)
        return {
            'stealsLeft': max(0, min(B['steal_pair_day'] - int(pair.get('steals_today') or 0),
                                     B['steal_raid_day'] - int(mine_today or 0))),
            'ownerLossesLeft': max(0, B['owner_losses_day'] - int(lost_today or 0)),
            'stealWait': int(wait_steal), 'blastWait': int(wait_blast),
            'needCatches': max(0, B['raider_min_catches'] - landed),
        }

    def keep(self, ctx, body):
        uid, cid = ctx['uid'], _id(body.get('catch'))
        if cid is None:
            raise Bad(400, 'bad', 'Which fish?')
        with self.store.tx() as db:
            c = db.execute("SELECT * FROM catches WHERE id=? AND user_id=? AND state='landed'", (cid, uid)).fetchone()
            if not c:
                raise Bad(404, 'none', 'No such catch.')
            if c['used']:
                raise Bad(409, 'used', 'That fish has already gone somewhere.')
            if db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive'", (uid,)).fetchone()[0] >= B['pond_max_alive']:
                raise Bad(409, 'full', 'The pond is full.')
            db.execute("UPDATE catches SET used='pond' WHERE id=?", (cid,))
            fid = db.execute('''INSERT INTO pond (owner_id,catcher_id,catch_id,species,kg,cm,q,kept,state)
                                VALUES (?,?,?,?,?,?,?,?,'alive')''',
                             (uid, uid, cid, c['species'], c['kg'], c['cm'], c['q'], now())).lastrowid
        return {'fish': fid}

    def guard(self, ctx, body):
        uid, fid = ctx['uid'], _id(body.get('fish'))
        on = body.get('on')
        if fid is None or not isinstance(on, bool):
            raise Bad(400, 'bad', 'Which fish, on or off?')
        with self.store.tx() as db:
            r = db.execute("SELECT * FROM pond WHERE id=? AND owner_id=? AND state='alive'", (fid, uid)).fetchone()
            if not r:
                raise Bad(404, 'none', 'No such fish in your pond.')
            if bool(r['guarded']) == on:
                return {'fish': fid, 'guarded': on}
            if on:
                if r['guard_at'] and now() - r['guard_at'] < B['protect_cooldown_s']:
                    raise Bad(429, 'cool', 'That fish was just moved out of protection. Wait ten minutes.')
                used = db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive' AND guarded=1", (uid,)).fetchone()[0]
                if used >= self.slots(uid):
                    raise Bad(409, 'slots', 'Every protection slot is in use.')
            db.execute('UPDATE pond SET guarded=?, guard_at=? WHERE id=?', (1 if on else 0, now(), fid))
        return {'fish': fid, 'guarded': on}

    def release(self, ctx, body):
        uid, fid = ctx['uid'], _id(body.get('fish'))
        if fid is None:
            raise Bad(400, 'bad', 'Which fish?')
        with self.store.tx() as db:
            n = db.execute("UPDATE pond SET state='released', gone_at=? WHERE id=? AND owner_id=? AND state='alive'",
                           (now(), fid, uid)).rowcount
        if not n:
            raise Bad(404, 'none', 'No such fish in your pond.')
        return {'ok': True}

    def ponds(self, ctx, body):
        """Real registered players directory, closest friends & active anglers first."""
        uid = ctx.get('uid') or 0
        include_self = 1 if (isinstance(body, dict) and (body.get('includeSelf') or body.get('all'))) else 0
        rows = self.store.all(
            '''SELECT u.id, u.name, u.created,
                 (SELECT COUNT(*) FROM pond p WHERE p.owner_id=u.id AND p.state='alive') alive,
                 (SELECT COUNT(*) FROM pond p WHERE p.owner_id=u.id AND p.state='alive' AND p.guarded=1) guarded,
                 (SELECT COUNT(*) FROM dishes d WHERE d.host_id=u.id AND d.eaten_by IS NULL AND d.at>?) dishes,
                 COALESCE((SELECT points FROM kin k WHERE (k.a=u.id AND k.b=?) OR (k.b=u.id AND k.a=?)), 0) kin,
                 (SELECT COUNT(*) FROM catches c WHERE c.user_id=u.id AND c.state='landed') landed,
                 COALESCE((SELECT MAX(c.kg) FROM catches c WHERE c.user_id=u.id AND c.state='landed'), 0) bestKg,
                 (SELECT c.species FROM catches c WHERE c.user_id=u.id AND c.state='landed' ORDER BY c.kg DESC, c.id DESC LIMIT 1) bestSpecies,
                 (SELECT COUNT(DISTINCT c.species) FROM catches c WHERE c.user_id=u.id AND c.state='landed') speciesCount,
                 COALESCE((SELECT MAX(c.at) FROM catches c WHERE c.user_id=u.id), 0) lastCatchAt,
                 COALESCE((SELECT MAX(s.updated) FROM saves s WHERE s.user_id=u.id), 0) lastSaveAt
               FROM users u
               WHERE (? = 1 OR (? = 0 OR u.id <> ?))
               ORDER BY CASE WHEN u.id = ? THEN 0 ELSE 1 END, kin DESC, alive DESC, landed DESC, u.id
               LIMIT 100''',
            (now() - B['dish_life_s'], uid, uid, include_self, uid, uid, uid))
        for r in rows:
            last_at = max(float(r.pop('created', 0) or 0), float(r.pop('lastCatchAt', 0) or 0), float(r.pop('lastSaveAt', 0) or 0))
            r['isMe'] = bool(uid and r['id'] == uid)
            r['kin'] = round(float(r['kin'] or 0), 1)
            r['bonus'] = R.kin_bonus(r['kin'])
            r['alive'] = int(r['alive'] or 0)
            r['guarded'] = int(r['guarded'] or 0)
            r['dishes'] = int(r['dishes'] or 0)
            r['landed'] = int(r['landed'] or 0)
            r['bestKg'] = round(float(r['bestKg'] or 0), 2)
            r['bestSpecies'] = r['bestSpecies'] or None
            r['speciesCount'] = int(r['speciesCount'] or 0)
            r['lastAt'] = round(last_at, 1)
        total_users = int(self.store.val('SELECT COUNT(*) FROM users', (), 0) or 0)
        return {'ponds': rows, 'totalUsers': total_users}

    # ------------------------------------------------------------ boards

    def board(self, ctx, body):
        kind = body.get('board', 'total')
        scope = body.get('scope', 'all')
        species = body.get('species')
        if kind not in ('total', 'biggest', 'species', 'lost') or scope not in ('all', 'week'):
            raise Bad(400, 'bad', 'Unknown board.')
        if species is not None and (kind != 'biggest' or species not in R.CONTENT.species):
            raise Bad(400, 'bad', 'Unknown fish.')
        page = _num(body.get('page', 0), 0, 1000)
        size = _num(body.get('size', 20), 5, 50)
        if page is None or size is None:
            raise Bad(400, 'bad', 'Bad page.')
        page, size = int(page), int(size)
        since = R.week_start() if scope == 'week' else 0
        if kind == 'total':
            sql = "SELECT user_id, COUNT(*) v, NULL species, NULL cm FROM catches WHERE state='landed' AND at>=? GROUP BY user_id"
            args = (since,)
        elif kind == 'lost':
            sql = "SELECT user_id, COUNT(*) v, NULL species, NULL cm FROM catches WHERE state='lost' AND at>=? GROUP BY user_id"
            args = (since,)
        elif kind == 'species':
            sql = "SELECT user_id, COUNT(DISTINCT species) v, NULL species, NULL cm FROM catches WHERE state='landed' AND at>=? GROUP BY user_id"
            args = (since,)
        elif species:
            sql = "SELECT user_id, MAX(kg) v, species, cm FROM catches WHERE state='landed' AND at>=? AND species=? GROUP BY user_id"
            args = (since, species)
        else:
            # SQLite returns the bare columns of the row that holds the MAX
            sql = "SELECT user_id, MAX(kg) v, species, cm FROM catches WHERE state='landed' AND at>=? GROUP BY user_id"
            args = (since,)
        rows = self.store.all(f'''SELECT s.*, u.name FROM ({sql}) s JOIN users u ON u.id=s.user_id
                                  ORDER BY s.v DESC, u.id''', args)
        ranked, prev, rank = [], None, 0
        for i, r in enumerate(rows):
            if r['v'] != prev:
                rank, prev = i + 1, r['v']
            ranked.append({'rank': rank, 'user': r['user_id'], 'name': r['name'],
                           'value': round(r['v'], 2) if isinstance(r['v'], float) else r['v'],
                           'species': r['species'], 'cm': r['cm']})
        me = None
        if ctx.get('uid'):
            me = next((r for r in ranked if r['user'] == ctx['uid']), None)
        return {'board': kind, 'scope': scope, 'species': species, 'page': page, 'size': size,
                'count': len(ranked), 'rows': ranked[page * size:(page + 1) * size], 'me': me,
                'weekStart': R.week_start()}

    # ------------------------------------------------------------ raids

    def raid_checks(self, db, uid, owner, kind):
        if owner == uid:
            raise Bad(400, 'self', 'That is your own pond.')
        if not db.execute('SELECT 1 FROM users WHERE id=?', (owner,)).fetchone():
            raise Bad(404, 'none', 'No such player.')
        landed = db.execute("SELECT COUNT(*) FROM catches WHERE user_id=? AND state='landed'", (uid,)).fetchone()[0]
        if landed < B['raider_min_catches']:
            raise Bad(403, 'new', f"Land {B['raider_min_catches']} fish of your own before raiding anyone.")
        st = self.raid_state(uid, owner)
        if st['ownerLossesLeft'] <= 0:
            raise Bad(429, 'owner', 'That pond has lost enough today. Leave it be.')
        if kind == 'steal':
            if st['stealsLeft'] <= 0:
                raise Bad(429, 'cap', 'No more steals today.')
            if st['stealWait'] > 0:
                raise Bad(429, 'wait', f"The owner is watching. Wait {st['stealWait']} s.")
        elif st['blastWait'] > 0:
            raise Bad(429, 'wait', f"Too soon for another charge. Wait {st['blastWait']} s.")
        return st

    def steal(self, ctx, body):
        uid, owner, fid = ctx['uid'], _id(body.get('owner')), _id(body.get('fish'))
        if owner is None or fid is None:
            raise Bad(400, 'bad', 'Whose fish?')
        t = now()
        with self.store.tx() as db:
            self.raid_checks(db, uid, owner, 'steal')
            r = db.execute("SELECT * FROM pond WHERE id=? AND owner_id=? AND state='alive'", (fid, owner)).fetchone()
            if not r:
                raise Bad(409, 'gone', 'That fish is not there any more.')
            if r['guarded']:
                raise Bad(403, 'guarded', 'That fish is protected.')
            if db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive'", (uid,)).fetchone()[0] >= B['pond_max_alive']:
                raise Bad(409, 'full', 'Your own pond is full.')
            # the net can miss: the server rolls, so a client cannot always win
            if secrets.randbelow(100) >= 66:
                db.execute("INSERT INTO raids (raider_id,owner_id,kind,n,at) VALUES (?,?,'miss',0,?)", (uid, owner, t))
                return {'ok': False, 'miss': True}
            n = db.execute('''UPDATE pond SET owner_id=?, stolen_from=?, kept=?, guarded=0, guard_at=0
                              WHERE id=? AND owner_id=? AND state='alive' AND guarded=0''',
                           (uid, owner, t, fid, owner)).rowcount
            if n != 1:
                raise Bad(409, 'gone', 'That fish is not there any more.')
            db.execute("INSERT INTO raids (raider_id,owner_id,kind,n,at) VALUES (?,?,'steal',1,?)", (uid, owner, t))
            db.execute('INSERT INTO notices (user_id,at,kind,data) VALUES (?,?,?,?)',
                       (owner, t, 'stolen', dumps({'by': uid, 'species': r['species'], 'kg': r['kg']})))
        return {'ok': True, 'fish': {'id': fid, 'species': r['species'], 'kg': r['kg'], 'cm': r['cm'], 'q': r['q']}}

    def blast(self, ctx, body):
        uid, owner = ctx['uid'], _id(body.get('owner'))
        if owner is None:
            raise Bad(400, 'bad', 'Whose pond?')
        t = now()
        with self.store.tx() as db:
            st = self.raid_checks(db, uid, owner, 'blast')
            n = min(B['blast_max_fish'], st['ownerLossesLeft'])
            rows = db.execute('''SELECT * FROM pond WHERE owner_id=? AND state='alive' AND guarded=0
                                 ORDER BY kg DESC LIMIT ?''', (owner, n)).fetchall()
            dead = []
            for r in rows:
                if db.execute("UPDATE pond SET state='dead', gone_at=? WHERE id=? AND state='alive' AND guarded=0",
                              (t, r['id'])).rowcount != 1:
                    continue
                sp = R.CONTENT.species.get(r['species'], {})
                price = int(round(R.sell_value('fish', sp.get('rarity', 1), r['kg'], r['q']) * B['blast_share']))
                did = db.execute('''INSERT INTO carcasses (holder_id,victim_id,pond_id,species,kg,q,price,at)
                                    VALUES (?,?,?,?,?,?,?,?)''',
                                 (uid, owner, r['id'], r['species'], r['kg'], r['q'], price, t)).lastrowid
                dead.append({'carcass': did, 'fish': r['id'], 'species': r['species'], 'kg': r['kg'],
                             'cm': r['cm'], 'q': r['q'], 'price': price})
            db.execute("INSERT INTO raids (raider_id,owner_id,kind,n,at) VALUES (?,?,'blast',?,?)", (uid, owner, len(dead), t))
            db.execute('INSERT INTO notices (user_id,at,kind,data) VALUES (?,?,?,?)',
                       (owner, t, 'blasted', dumps({'by': uid, 'fish': [[d['species'], d['kg']] for d in dead]})))
        return {'dead': dead}

    def carcasses(self, ctx, body):
        return {'carcasses': self.store.all(
            'SELECT id,species,kg,q,price,at FROM carcasses WHERE holder_id=? AND sold IS NULL ORDER BY at DESC LIMIT 40',
            (ctx['uid'],))}

    def sell(self, ctx, body):
        uid, did = ctx['uid'], _id(body.get('carcass'))
        if did is None:
            raise Bad(400, 'bad', 'Which fish?')
        with self.store.tx() as db:
            r = db.execute('SELECT * FROM carcasses WHERE id=? AND holder_id=?', (did, uid)).fetchone()
            if not r:
                raise Bad(404, 'none', 'No such fish.')
            if db.execute('UPDATE carcasses SET sold=? WHERE id=? AND sold IS NULL', (now(), did)).rowcount != 1:
                raise Bad(409, 'sold', 'Already sold.')
            db.execute('INSERT INTO notices (user_id,at,kind,data) VALUES (?,?,?,?)',
                       (r['victim_id'], now(), 'sold', dumps({'by': uid, 'species': r['species'], 'coins': r['price']})))
        return {'coins': r['price']}

    # ------------------------------------------------------------ kitchens and meals

    def cook(self, ctx, body):
        uid, cid, kitchen = ctx['uid'], _id(body.get('catch')), _word(body.get('kitchen'), 16)
        cooks = R.CONTENT.reload().cooks
        if cid is None or kitchen not in cooks:
            raise Bad(400, 'bad', 'Which fish, which kitchen?')
        with self.store.tx() as db:
            c = db.execute("SELECT * FROM catches WHERE id=? AND user_id=? AND state='landed'", (cid, uid)).fetchone()
            if not c:
                raise Bad(404, 'none', 'No such catch.')
            if c['used']:
                raise Bad(409, 'used', 'That fish has already gone somewhere.')
            if db.execute('SELECT COUNT(*) FROM dishes WHERE host_id=? AND eaten_by IS NULL AND at>?',
                          (uid, now() - B['dish_life_s'])).fetchone()[0] >= B['table_max']:
                raise Bad(409, 'full', 'The table is full.')
            db.execute("UPDATE catches SET used='dish' WHERE id=?", (cid,))
            did = db.execute('INSERT INTO dishes (host_id,catch_id,kitchen,stars,species,kg,at) VALUES (?,?,?,?,?,?,?)',
                             (uid, cid, kitchen, cooks[kitchen], c['species'], c['kg'], now())).lastrowid
        return {'dish': did}

    def eat(self, ctx, body):
        uid, did = ctx['uid'], _id(body.get('dish'))
        if did is None:
            raise Bad(400, 'bad', 'Which dish?')
        t, day = now(), R.day_start()
        with self.store.tx() as db:
            d = db.execute('SELECT * FROM dishes WHERE id=?', (did,)).fetchone()
            if not d:
                raise Bad(404, 'none', 'No such dish.')
            host = d['host_id']
            if host == uid:
                raise Bad(400, 'self', 'Eating your own cooking does not make friends.')
            if d['eaten_by'] is not None or t - d['at'] > B['dish_life_s']:
                raise Bad(409, 'gone', 'Someone got there first.')
            here = db.execute('SELECT COUNT(*) FROM meals WHERE eater_id=? AND host_id=? AND at>=?', (uid, host, day)).fetchone()[0]
            if here >= B['meals_pair_day']:
                raise Bad(429, 'full', 'You have eaten there enough today.')
            today = db.execute('SELECT COALESCE(SUM(hearts),0) FROM meals WHERE eater_id=? AND at>=?', (uid, day)).fetchone()[0]
            hearts = min(R.meal_hearts(d['stars'], here), max(0.0, B['hearts_day'] - today))
            if db.execute('UPDATE dishes SET eaten_by=?, eaten_at=? WHERE id=? AND eaten_by IS NULL', (uid, t, did)).rowcount != 1:
                raise Bad(409, 'gone', 'Someone got there first.')
            a, b = min(uid, host), max(uid, host)
            db.execute('''INSERT INTO kin (a,b,points) VALUES (?,?,MIN(?,?))
                          ON CONFLICT(a,b) DO UPDATE SET points=MIN(?, points+excluded.points)''',
                       (a, b, hearts, B['kin_cap'], B['kin_cap']))
            db.execute('INSERT INTO meals (eater_id,host_id,dish_id,hearts,at) VALUES (?,?,?,?,?)', (uid, host, did, hearts, t))
            db.execute('INSERT INTO notices (user_id,at,kind,data) VALUES (?,?,?,?)',
                       (host, t, 'meal', dumps({'by': uid, 'species': d['species'], 'kitchen': d['kitchen'], 'hearts': hearts})))
            pts = db.execute('SELECT points FROM kin WHERE a=? AND b=?', (a, b)).fetchone()[0]
        return {'hearts': hearts, 'kinship': round(pts, 1), 'bonus': R.kin_bonus(pts), 'luck': self.luck(uid)}

    # ------------------------------------------------------------ notices

    def notices(self, ctx, body):
        rows = self.store.all('SELECT id,at,kind,data,seen FROM notices WHERE user_id=? ORDER BY id DESC LIMIT 30', (ctx['uid'],))
        names = {}
        for r in rows:
            try:
                r['data'] = json.loads(r['data'])
            except ValueError:
                r['data'] = {}
            by = r['data'].get('by')
            if isinstance(by, int):
                if by not in names:
                    u = self.user(by)
                    names[by] = u['name'] if u else '?'
                r['data']['by'] = names[by]
        return {'notices': rows}

    def seen(self, ctx, body):
        last = _id(body.get('upto'))
        if last is None:
            raise Bad(400, 'bad', 'Up to which notice?')
        with self.store.tx() as db:
            db.execute('UPDATE notices SET seen=1 WHERE user_id=? AND id<=?', (ctx['uid'], last))
        return {'ok': True}
