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
import sys

import rules_slimshi as R
from rules_slimshi import BALANCE as B, dumps, now

RESET_LEGACY_SPECIES = ('blackcarp', 'giant', 'bass')
SESSION_TTL = 30 * 86400
PBKDF2_ITERS = 200000
ONLINE_WINDOW_S = 180
LIVE_REPORT_MIN_KG = 3.0
SAVE_MERGE_RETRIES = 4
STALE_PURGE_INTERVAL_S = 30 * 60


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


def _clone_jsonish(v, dflt=None):
    if v is None:
        return {} if dflt is None else dflt
    try:
        return json.loads(json.dumps(v))
    except (TypeError, ValueError):
        return {} if dflt is None else dflt


def _num_max(*vals):
    out = None
    for v in vals:
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            continue
        f = float(v)
        if not math.isfinite(f):
            continue
        out = f if out is None or f > out else out
    return out


def _int_max(*vals):
    out = None
    for v in vals:
        if isinstance(v, bool) or not isinstance(v, (int, float)):
            continue
        if not math.isfinite(float(v)):
            continue
        i = int(round(float(v)))
        out = i if out is None or i > out else out
    return out


def _iter_enabled(v):
    if isinstance(v, dict):
        for k, enabled in v.items():
            if isinstance(k, str) and enabled:
                yield k
    elif isinstance(v, (list, tuple)):
        for item in v:
            if isinstance(item, str) and item:
                yield item


def _row_get(row, key, dflt=None):
    if row is None:
        return dflt
    if isinstance(row, dict):
        return row.get(key, dflt)
    try:
        return row[key]
    except Exception:
        return dflt


def _row_aliases(*keys):
    seen = []
    for key in keys:
        if not isinstance(key, str) or not key:
            continue
        for cand in (key, key.lower()):
            if cand not in seen:
                seen.append(cand)
    return tuple(seen)


def _row_pick(row, *keys, dflt=None, pop=False):
    if row is None:
        return dflt
    aliases = _row_aliases(*keys)
    if isinstance(row, dict):
        for key in aliases:
            if key in row:
                return row.pop(key) if pop else row.get(key, dflt)
        return dflt
    for key in aliases:
        try:
            return row[key]
        except Exception:
            continue
    return dflt


def _as_bytes(v):
    if isinstance(v, bytes):
        return v
    if isinstance(v, (bytearray, memoryview)):
        return bytes(v)
    if isinstance(v, dict) and v.get('type') == 'Buffer' and isinstance(v.get('data'), list):
        try:
            return bytes(int(x) & 255 for x in v['data'])
        except (TypeError, ValueError):
            return None
    if isinstance(v, str):
        s = v.strip()
        if s.startswith('\\x'):
            try:
                return bytes.fromhex(s[2:])
            except ValueError:
                return None
        if len(s) % 2 == 0 and s and all(ch in '0123456789abcdefABCDEF' for ch in s):
            try:
                return bytes.fromhex(s)
            except ValueError:
                return None
    return None


def _diag_summary(exc, limit=160):
    msg = ' '.join(str(exc).split()) or exc.__class__.__name__
    return msg[:limit]


def _merge_unlocks(a, b, preferred):
    seen, ordered = set(), []
    for src in (a, b):
        for item in _iter_enabled(src):
            if item not in seen:
                seen.add(item)
                ordered.append(item)
    if not ordered and preferred is None and a is None and b is None:
        return None
    if isinstance(preferred, dict) or isinstance(a, dict) or isinstance(b, dict):
        return {k: True for k in ordered}
    return ordered


def _merge_achievements(a, b, preferred):
    if isinstance(preferred, dict) or isinstance(a, dict) or isinstance(b, dict):
        out = {}
        for src in (a, b):
            if isinstance(src, dict):
                for k, v in src.items():
                    if not isinstance(k, str):
                        continue
                    prev = out.get(k)
                    if isinstance(v, bool):
                        out[k] = bool(prev) or v
                    elif isinstance(v, (int, float)) and not isinstance(v, bool):
                        out[k] = max(float(prev or 0), float(v))
                    elif isinstance(v, dict) and isinstance(prev, dict):
                        merged = dict(prev)
                        merged.update(v)
                        out[k] = merged
                    elif isinstance(v, dict):
                        out[k] = _clone_jsonish(v, {})
                    elif prev is None and v:
                        out[k] = v
            elif isinstance(src, (list, tuple)):
                for item in src:
                    if isinstance(item, str) and item:
                        out[item] = True
        return out
    seen, ordered = set(), []
    for src in (a, b):
        for item in _iter_enabled(src):
            if item not in seen:
                seen.add(item)
                ordered.append(item)
    return ordered


def _apply_alias_max(out, a, b, keys, int_like=False):
    best = _int_max(*(a.get(k) for k in keys if isinstance(a, dict)),
                    *(b.get(k) for k in keys if isinstance(b, dict))) if int_like else _num_max(
                        *(a.get(k) for k in keys if isinstance(a, dict)),
                        *(b.get(k) for k in keys if isinstance(b, dict))
                    )
    if best is None:
        return
    val = int(best) if int_like else (round(best, 3) if best >= 1 else round(best, 6))
    touched = False
    for key in keys:
        if key in out:
            out[key] = val
            touched = True
    if not touched:
        out[keys[0]] = val


def _merge_dex_entry(a, b):
    if not isinstance(a, dict):
        return _clone_jsonish(b, {}) if isinstance(b, dict) else None
    if not isinstance(b, dict):
        return _clone_jsonish(a, {})
    a_at = _num_max(a.get('updatedAt'), a.get('savedAt'), a.get('at')) or 0.0
    b_at = _num_max(b.get('updatedAt'), b.get('savedAt'), b.get('at')) or 0.0
    out = _clone_jsonish(b if b_at >= a_at else a, {})
    _apply_alias_max(out, a, b, ('count', 'n', 'caught', 'landed'), int_like=True)
    _apply_alias_max(out, a, b, ('bestKg', 'maxKg', 'kg', 'weightKg'))
    _apply_alias_max(out, a, b, ('bestCm', 'maxCm', 'cm', 'lengthCm'))
    _apply_alias_max(out, a, b, ('bestQ', 'maxQ', 'q'), int_like=True)
    best_a = a.get('best') if isinstance(a.get('best'), dict) else {}
    best_b = b.get('best') if isinstance(b.get('best'), dict) else {}
    if best_a or best_b:
        best_pref = best_b if b_at >= a_at else best_a
        best_out = _clone_jsonish(best_pref, {})
        _apply_alias_max(best_out, best_a, best_b, ('kg', 'weightKg', 'bestKg', 'maxKg'))
        _apply_alias_max(best_out, best_a, best_b, ('cm', 'lengthCm', 'bestCm', 'maxCm'))
        _apply_alias_max(best_out, best_a, best_b, ('q', 'bestQ', 'maxQ'), int_like=True)
        out['best'] = best_out
    return out


def _merge_dex(a, b):
    if not isinstance(a, dict) and not isinstance(b, dict):
        return None
    out = {}
    for sp in set((a or {}).keys()) | set((b or {}).keys()):
        merged = _merge_dex_entry((a or {}).get(sp), (b or {}).get(sp))
        if merged is not None:
            out[sp] = merged
    return out


class Api:
    def __init__(self, store):
        self.store = store
        self.take = R.limiter()
        self._presence_mem = {}
        self._last_stale_purge_at = 0.0
        mode = str(getattr(self.store, 'storage_mode', '') or '')
        pg_mode = mode in ('neon-http', 'postgres')
        needs_schema_fallback = pg_mode or not getattr(self.store, '_evolved', False)
        if needs_schema_fallback:
            try:
                with self.store.tx() as db:
                    db.execute(
                        'CREATE TABLE IF NOT EXISTS presence '
                        '(user_id BIGINT PRIMARY KEY, seen_at DOUBLE PRECISION NOT NULL, '
                        ' spot TEXT, mode TEXT, report_json TEXT, report_at DOUBLE PRECISION NOT NULL DEFAULT 0, '
                        ' is_dev INTEGER NOT NULL DEFAULT 0)'
                    )
            except Exception:
                pass
            alter_stmts = (
                'ALTER TABLE presence ADD COLUMN IF NOT EXISTS is_dev INTEGER NOT NULL DEFAULT 0'
                if pg_mode else
                'ALTER TABLE presence ADD COLUMN is_dev INTEGER NOT NULL DEFAULT 0',
                'ALTER TABLE users ADD COLUMN IF NOT EXISTS is_dev INTEGER NOT NULL DEFAULT 0'
                if pg_mode else
                'ALTER TABLE users ADD COLUMN is_dev INTEGER NOT NULL DEFAULT 0',
            )
            for stmt in alter_stmts:
                try:
                    with self.store.tx() as db:
                        db.execute(stmt)
                except Exception:
                    pass
        if mode in ('neon-http', 'postgres', 'turso', 'blob-sqlite'):
            # Defer cleanup past /api/ping cold-start; first board/ponds/login/session_restore/me triggers it once
            self._last_stale_purge_at = 0.0
        else:
            self._maybe_purge_stale_server_data(force=True)
        # name -> (handler, needs a signed-in user)
        self.routes = {
            'register': (self.register, False), 'login': (self.login, False),
            'session_restore': (self.session_restore, False),
            'me': (self.me, True), 'save_pull': (self.save_pull, True), 'save_push': (self.save_push, True),
            'hook': (self.hook, True), 'land': (self.land, True), 'lost': (self.lost, True),
            'pond': (self.pond, False), 'keep': (self.keep, True), 'guard': (self.guard, True),
            'release': (self.release, True), 'board': (self.board, False), 'ponds': (self.ponds, False),
            'steal': (self.steal, True), 'blast': (self.blast, True), 'carcasses': (self.carcasses, True),
            'sell': (self.sell, True), 'cook': (self.cook, True), 'eat': (self.eat, True),
            'notices': (self.notices, True), 'seen': (self.seen, True),
        }

    def _maybe_purge_stale_server_data(self, force=False):
        t = now()
        if not force and (t - float(self._last_stale_purge_at or 0.0)) < STALE_PURGE_INTERVAL_S:
            return False
        self._last_stale_purge_at = t
        try:
            from db_clean_slimshi import purge_stale_server_data
            purge_stale_server_data(self.store)
            return True
        except Exception:
            return False

    def _load_account_save(self, uid):
        if not uid:
            return None
        row = self.store.one('SELECT data FROM saves WHERE user_id=?', (uid,))
        if not row:
            return None
        try:
            parsed = json.loads(_row_get(row, 'data') or '')
        except (TypeError, ValueError):
            return None
        return parsed if isinstance(parsed, dict) else None

    def _prune_victim_cloud_save_fish(self, db, owner_uid, removed_pond_rows, t):
        if not owner_uid or not removed_pond_rows:
            return False
        row = db.execute('SELECT data, rev, saved_at FROM saves WHERE user_id=?', (owner_uid,)).fetchone()
        if not row:
            return False
        try:
            parsed = json.loads(_row_get(row, 'data') or '')
        except (TypeError, ValueError):
            return False
        aq = parsed.get('aquarium') if isinstance(parsed, dict) else None
        if not isinstance(aq, list):
            return False
        dirty = False
        for removed in removed_pond_rows:
            fid = _row_get(removed, 'id')
            catch_id = _row_get(removed, 'catch_id')
            species = _row_get(removed, 'species')
            try:
                kg = float(_row_get(removed, 'kg', 0) or 0)
            except (TypeError, ValueError):
                kg = 0.0
            idx = None
            for i, item in enumerate(aq):
                if not isinstance(item, dict):
                    continue
                if item.get('pondId') == fid or (catch_id and item.get('serverCatch') == catch_id):
                    idx = i
                    break
            if idx is None:
                for i, item in enumerate(aq):
                    if not isinstance(item, dict) or item.get('guarded'):
                        continue
                    if item.get('id') != species:
                        continue
                    try:
                        item_kg = float(item.get('weightKg') or 0)
                    except (TypeError, ValueError):
                        item_kg = 0.0
                    if abs(item_kg - kg) < 0.05:
                        idx = i
                        break
            if idx is not None:
                aq.pop(idx)
                dirty = True
        if not dirty:
            return False
        new_rev = int(_row_get(row, 'rev', 0) or 0) + 1
        new_saved_at = max(float(_row_get(row, 'saved_at', 0) or 0), float(t or 0))
        parsed['saveRev'] = new_rev
        parsed['savedAt'] = new_saved_at
        db.execute(
            '''UPDATE saves
               SET data=?, updated=?, rev=?, saved_at=?
               WHERE user_id=?''',
            (dumps(parsed), t, new_rev, new_saved_at, owner_uid),
        )
        return True

    def _ensure_catch_for_pond_row(self, db, owner_uid, pond_row, t):
        cid = _id(_row_get(pond_row, 'catch_id'))
        if cid is not None:
            found = db.execute('SELECT id FROM catches WHERE id=?', (cid,)).fetchone()
            if found:
                return cid
        sp_id = _word(_row_get(pond_row, 'species') or 'crucian', 24) or 'crucian'
        sp_def = R.CONTENT.species.get(sp_id) or {}
        kg_val = round(float(_row_get(pond_row, 'kg', 0.72) or 0.72), 2)
        cm_val = _num(_row_get(pond_row, 'cm'), 0.5, 500)
        if cm_val is None:
            lo_l, hi_l = (sp_def.get('len') or [15.0, 38.0])[:2]
            cm_val = round(float(lo_l) + (float(hi_l) - float(lo_l)) * 0.55, 1)
        q_val = _int_max(_row_get(pond_row, 'q'), 80) or 80
        cid = db.execute(
            '''INSERT INTO catches (user_id,ticket,species,kg,cm,q,spot,mode,at,state,used)
               VALUES (?,?,?,?,?,?,?,?,?,'landed','dish')''',
            (owner_uid, 'pond_' + secrets.token_hex(14), sp_id, kg_val, cm_val, q_val, 'villa', 'tai', t),
        ).lastrowid
        db.execute('UPDATE pond SET catch_id=? WHERE id=?', (cid, _row_get(pond_row, 'id')))
        return cid

    def _consume_alive_pond_fish(self, db, uid, t, pond_id=None, catch_id=None):
        row = None
        if pond_id is not None:
            row = db.execute(
                "SELECT * FROM pond WHERE id=? AND owner_id=? AND state='alive'",
                (pond_id, uid),
            ).fetchone()
        elif catch_id is not None:
            row = db.execute(
                "SELECT * FROM pond WHERE owner_id=? AND catch_id=? AND state='alive' ORDER BY id DESC",
                (uid, catch_id),
            ).fetchone()
        if not row:
            return None
        cid = self._ensure_catch_for_pond_row(db, uid, row, t)
        if db.execute(
            "UPDATE pond SET state='eaten', guarded=0, guard_at=0, gone_at=? WHERE id=? AND owner_id=? AND state='alive'",
            (t, _row_get(row, 'id'), uid),
        ).rowcount != 1:
            raise Bad(409, 'gone', 'That fish is not there any more.')
        self._prune_victim_cloud_save_fish(db, uid, [row], t)
        db.execute("UPDATE catches SET used='dish' WHERE id=?", (cid,))
        return {
            'pond': row,
            'catch_id': cid,
            'species': _row_get(row, 'species') or 'crucian',
            'kg': float(_row_get(row, 'kg', 0.72) or 0.72),
        }

    def _own_pond_authority(self, db, uid):
        rows = db.execute(
            '''SELECT id, catch_id, guarded
               FROM pond
               WHERE owner_id=? AND state='alive'
               ORDER BY kept, id''',
            (uid,),
        ).fetchall()
        alive_pond_ids, alive_catch_ids = [], []
        catch_to_pond, pond_to_catch, pond_guarded = {}, {}, {}
        for r in rows:
            fid = _id(_row_get(r, 'id'))
            catch_id = _id(_row_get(r, 'catch_id'))
            if fid is None:
                continue
            alive_pond_ids.append(fid)
            pond_guarded[fid] = bool(_row_get(r, 'guarded', 0))
            if catch_id is not None:
                alive_catch_ids.append(catch_id)
                catch_to_pond[catch_id] = fid
                pond_to_catch[fid] = catch_id
        used_rows = db.execute(
            "SELECT id FROM catches WHERE user_id=? AND state='landed' AND used='pond'",
            (uid,),
        ).fetchall()
        used_pond_catch_ids = {
            cid for cid in (_id(_row_get(r, 'id')) for r in used_rows) if cid is not None
        }
        return {
            'alive_count': len(alive_pond_ids),
            'alive_pond_ids': alive_pond_ids,
            'alive_catch_ids': alive_catch_ids,
            'alive_pond_id_set': set(alive_pond_ids),
            'alive_catch_id_set': set(alive_catch_ids),
            'used_pond_catch_ids': used_pond_catch_ids,
            'catch_to_pond': catch_to_pond,
            'pond_to_catch': pond_to_catch,
            'pond_guarded': pond_guarded,
        }

    def _sanitize_aquarium_against_pond(self, aquarium, authority):
        if not isinstance(aquarium, list):
            return aquarium, {'prunedPondIds': [], 'prunedCatchIds': []}, False
        cleaned, dirty = [], False
        pruned_pond_ids, pruned_catch_ids = [], []
        alive_pond_ids = authority.get('alive_pond_id_set', set())
        alive_catch_ids = authority.get('alive_catch_id_set', set())
        used_pond_catch_ids = authority.get('used_pond_catch_ids', set())
        catch_to_pond = authority.get('catch_to_pond', {})
        pond_to_catch = authority.get('pond_to_catch', {})
        pond_guarded = authority.get('pond_guarded', {})
        for item in aquarium:
            if not isinstance(item, dict) or item.get('kind') != 'fish':
                cleaned.append(item)
                continue
            pond_id = _id(item.get('pondId'))
            catch_id = _id(item.get('serverCatch'))
            keep = True
            next_item = item
            if pond_id is not None:
                if pond_id not in alive_pond_ids:
                    keep = False
                    pruned_pond_ids.append(pond_id)
                    if catch_id is not None:
                        pruned_catch_ids.append(catch_id)
                else:
                    auth_catch_id = pond_to_catch.get(pond_id)
                    auth_guarded = pond_guarded.get(pond_id)
                    if auth_catch_id is not None and auth_catch_id != catch_id:
                        next_item = dict(next_item)
                        next_item['serverCatch'] = auth_catch_id
                        catch_id = auth_catch_id
                        dirty = True
                    if auth_guarded is not None and bool(next_item.get('guarded')) != auth_guarded:
                        if next_item is item:
                            next_item = dict(next_item)
                        next_item['guarded'] = auth_guarded
                        dirty = True
            elif catch_id is not None and catch_id in used_pond_catch_ids:
                auth_pond_id = catch_to_pond.get(catch_id)
                if auth_pond_id is None:
                    keep = False
                    pruned_catch_ids.append(catch_id)
                else:
                    next_item = dict(next_item)
                    next_item['pondId'] = auth_pond_id
                    next_item['guarded'] = pond_guarded.get(auth_pond_id, bool(next_item.get('guarded')))
                    dirty = True
            if keep:
                cleaned.append(next_item)
            else:
                dirty = True
        meta = {
            'prunedPondIds': sorted({x for x in pruned_pond_ids if x is not None}),
            'prunedCatchIds': sorted({x for x in pruned_catch_ids if x is not None}),
        }
        return cleaned, meta, dirty

    def _pond_authority_payload(self, authority, extra=None):
        payload = {
            'authoritativeAliveCount': int(authority.get('alive_count') or 0),
            'authoritativeAlivePondIds': list(authority.get('alive_pond_ids') or []),
            'authoritativeAliveCatchIds': list(authority.get('alive_catch_ids') or []),
        }
        if isinstance(extra, dict):
            payload.update(extra)
        return payload

    def _dex_count_target(self, entry):
        cnt = _int_max(
            entry.get('count') if isinstance(entry, dict) else None,
            entry.get('n') if isinstance(entry, dict) else None,
            entry.get('caught') if isinstance(entry, dict) else None,
            entry.get('landed') if isinstance(entry, dict) else None,
        ) or 0
        return max(0, min(int(cnt), 5000))

    def _public_catch_from_dex(self, species, entry):
        if not isinstance(entry, dict):
            return 0, None
        best = entry.get('best') if isinstance(entry.get('best'), dict) else {}
        payload = {'species': species}
        kg = _num_max(best.get('kg'), best.get('weightKg'), best.get('bestKg'), best.get('maxKg'),
                      entry.get('bestKg'), entry.get('maxKg'), entry.get('kg'), entry.get('weightKg'))
        cm = _num_max(best.get('cm'), best.get('lengthCm'), best.get('bestCm'), best.get('maxCm'),
                      entry.get('bestCm'), entry.get('maxCm'), entry.get('cm'), entry.get('lengthCm'))
        q = _int_max(best.get('q'), best.get('bestQ'), best.get('maxQ'),
                     entry.get('bestQ'), entry.get('maxQ'), entry.get('q'))
        if kg is not None:
            payload['kg'] = round(float(kg), 3)
        if cm is not None:
            payload['cm'] = round(float(cm), 1)
        if q is not None:
            payload['q'] = int(q)
        count_target = self._dex_count_target(entry)
        if count_target <= 0 and not any(k in payload for k in ('kg', 'cm', 'q')):
            return 0, None
        catch = self._valid_restore_fish(payload)
        if count_target <= 0 and catch:
            count_target = 1
        return count_target, catch

    def _sync_public_career_from_save(self, uid, save_obj, db=None):
        if not uid or not isinstance(save_obj, dict):
            return {'inserted': 0, 'updated': 0, 'species': 0}
        if db is None:
            with self.store.tx() as tx_db:
                return self._sync_public_career_from_save(uid, save_obj, db=tx_db)
        dex = save_obj.get('dex')
        if not isinstance(dex, dict) or not dex:
            return {'inserted': 0, 'updated': 0, 'species': 0}
        planned = []
        for species, entry in dex.items():
            if species not in R.CONTENT.species or species in RESET_LEGACY_SPECIES:
                continue
            count_target, catch = self._public_catch_from_dex(species, entry)
            if count_target <= 0 and not catch:
                continue
            planned.append((species, count_target, catch))
        if not planned:
            return {'inserted': 0, 'updated': 0, 'species': 0}

        inserted = updated = 0
        t = round(now(), 3)
        agg_rows = db.execute(
            """SELECT species, COUNT(*) AS cnt, MAX(kg) AS top_kg
               FROM catches
               WHERE user_id=? AND state='landed'
               GROUP BY species""",
            (uid,),
        ).fetchall()
        existing_by_sp = {
            str(_row_get(r, 'species') or ''): (
                int(_row_get(r, 'cnt', 0) or 0),
                float(_row_get(r, 'top_kg', 0.0) or 0.0),
            )
            for r in agg_rows
        }
        batch_rows = []
        for species, count_target, catch in planned:
            current_count, top_kg = existing_by_sp.get(species, (0, 0.0))
            if catch and current_count > 0:
                _, cm, kg, q, spot, mode = catch
                if kg > top_kg + 0.0005:
                    top_row = db.execute(
                        """SELECT id FROM catches
                           WHERE user_id=? AND state='landed' AND species=?
                           ORDER BY kg DESC, id DESC LIMIT 1""",
                        (uid, species),
                    ).fetchone()
                    if top_row:
                        db.execute(
                            """UPDATE catches
                               SET kg=?, cm=?, q=?, spot=?, mode=?, at=CASE WHEN at>0 THEN at ELSE ? END
                               WHERE id=? AND user_id=?""",
                            (kg, cm, q, spot, mode, t, _row_get(top_row, 'id'), uid),
                        )
                        updated += 1
            if not catch or count_target <= current_count:
                continue
            _, cm, kg, q, spot, mode = catch
            for _ in range(count_target - current_count):
                batch_rows.append((uid, 'sync_' + secrets.token_hex(14), species, kg, cm, q, spot, mode, t))
                inserted += 1
        for start_i in range(0, len(batch_rows), 20):
            chunk = batch_rows[start_i:start_i + 20]
            placeholders = ','.join("(?,?,?,?,?,?,?,?,?,'landed')" for _ in chunk)
            flat_args = [val for tup in chunk for val in tup]
            db.execute(
                f'INSERT INTO catches (user_id,ticket,species,kg,cm,q,spot,mode,at,state) VALUES {placeholders}',
                tuple(flat_args),
            )
        return {'inserted': inserted, 'updated': updated, 'species': len(planned)}

    def _save_clock(self, sv, row=None):
        rev = _int_max(
            (sv or {}).get('saveRev') if isinstance(sv, dict) else None,
            (sv or {}).get('rev') if isinstance(sv, dict) else None,
            _row_get(row, 'rev'),
        ) or 0
        saved_at = _num_max(
            (sv or {}).get('savedAt') if isinstance(sv, dict) else None,
            _row_get(row, 'saved_at'),
            _row_get(row, 'updated'),
        ) or 0.0
        return rev, saved_at

    def _merge_save_payload(self, current_save, incoming_save, row, uid):
        base_a = current_save if isinstance(current_save, dict) else {}
        base_b = incoming_save if isinstance(incoming_save, dict) else {}
        a_rev, a_saved = self._save_clock(base_a, row)
        b_rev, b_saved = self._save_clock(base_b)
        newer = base_b if (b_rev, b_saved) >= (a_rev, a_saved) else base_a
        merged = _clone_jsonish(newer, {})

        xp = _num_max(base_a.get('xp'), base_b.get('xp'))
        if xp is not None:
            merged['xp'] = round(xp, 3)

        for key in ('rods', 'baits', 'lures', 'flies', 'spots'):
            merged_coll = _merge_unlocks(base_a.get(key), base_b.get(key), merged.get(key))
            if merged_coll is not None:
                merged[key] = merged_coll

        merged_ach = _merge_achievements(base_a.get('achievements'), base_b.get('achievements'), merged.get('achievements'))
        if merged_ach is not None:
            merged['achievements'] = merged_ach

        merged_dex = _merge_dex(base_a.get('dex'), base_b.get('dex'))
        if merged_dex is not None:
            merged['dex'] = merged_dex

        new_rev = max(a_rev, b_rev, 0) + 1
        saved_at = round(now(), 3)
        merged['saveRev'] = new_rev
        merged['savedAt'] = saved_at
        merged['cloudUid'] = uid
        return merged, new_rev, saved_at

    @staticmethod
    def _parse_dev_flag(val):
        if isinstance(val, bool):
            return val
        if isinstance(val, (int, float)):
            return bool(int(val))
        if isinstance(val, str):
            s = val.strip().lower()
            if s in ('1', 'true', 'yes', 'dev'):
                return True
            if s in ('0', 'false', 'no', 'player'):
                return False
        return None

    def _extract_is_dev(self, ctx=None, body=None):
        if isinstance(ctx, dict):
            if 'is_dev' in ctx and ctx['is_dev'] is not None:
                parsed = self._parse_dev_flag(ctx['is_dev'])
                if parsed is not None:
                    return parsed
            hdrs = ctx.get('headers')
            if hdrs:
                raw_h = hdrs.get('X-Fida-Dev') if hasattr(hdrs, 'get') else None
                if raw_h is None and isinstance(hdrs, dict):
                    for hk, hv in hdrs.items():
                        if isinstance(hk, str) and hk.lower() == 'x-fida-dev':
                            raw_h = hv
                            break
                parsed = self._parse_dev_flag(raw_h)
                if parsed is not None:
                    return parsed
        try:
            for depth in (1, 2, 3, 4):
                frame = sys._getframe(depth)
                h_obj = frame.f_locals.get('h')
                hdrs = getattr(h_obj, 'headers', None) if h_obj is not None else None
                if hdrs is None:
                    continue
                raw_h = hdrs.get('X-Fida-Dev') if hasattr(hdrs, 'get') else None
                if raw_h is None and isinstance(hdrs, dict):
                    for hk, hv in hdrs.items():
                        if isinstance(hk, str) and hk.lower() == 'x-fida-dev':
                            raw_h = hv
                            break
                parsed = self._parse_dev_flag(raw_h)
                if parsed is not None:
                    return parsed
                break
        except Exception:
            pass
        if isinstance(body, dict):
            for key in ('devMode', 'isDev'):
                if key in body and body[key] is not None:
                    parsed = self._parse_dev_flag(body[key])
                    if parsed is not None:
                        return parsed
            pr = body.get('presence')
            if isinstance(pr, dict):
                for key in ('devMode', 'isDev'):
                    if key in pr and pr[key] is not None:
                        parsed = self._parse_dev_flag(pr[key])
                        if parsed is not None:
                            return parsed
        return None

    def _user_is_dev(self, uid, override=None, db=None):
        if override is not None:
            return bool(override)
        if not uid:
            return False
        try:
            if db is not None:
                row = db.execute('SELECT is_dev FROM users WHERE id=?', (uid,)).fetchone()
                if row is not None:
                    return bool(int(_row_get(row, 'is_dev', 0) or 0))
                row = db.execute('SELECT is_dev FROM presence WHERE user_id=?', (uid,)).fetchone()
                if row is not None:
                    return bool(int(_row_get(row, 'is_dev', 0) or 0))
            else:
                row = self.store.one('SELECT is_dev FROM users WHERE id=?', (uid,))
                if row is not None:
                    return bool(int(_row_get(row, 'is_dev', 0) or 0))
                row = self.store.one('SELECT is_dev FROM presence WHERE user_id=?', (uid,))
                if row is not None:
                    return bool(int(_row_get(row, 'is_dev', 0) or 0))
        except Exception:
            pass
        mem = self._presence_mem.get(uid)
        return bool(mem.get('is_dev')) if isinstance(mem, dict) else False

    def _presence_payload(self, body, fallback_spot=None, fallback_mode=None, report=None, ctx=None):
        src = body.get('presence') if isinstance(body, dict) and isinstance(body.get('presence'), dict) else {}
        spot = _word(src.get('spot') or fallback_spot, 24)
        mode = _word(src.get('mode') or fallback_mode, 16)
        out = {}
        if spot:
            out['spot'] = spot
        if mode and mode != 'raid':
            out['mode'] = mode
        dev_flag = self._extract_is_dev(ctx, body)
        if dev_flag is not None:
            out['is_dev'] = bool(dev_flag)
        raw_report = report if isinstance(report, dict) else src.get('report')
        if isinstance(raw_report, dict):
            rep = {}
            species = _word(raw_report.get('species'), 24)
            kg = _num(raw_report.get('kg'), 0.001, 2000)
            if species:
                rep['species'] = species
            if kg is not None:
                rep['kg'] = round(kg, 3)
            rep_spot = _word(raw_report.get('spot') or out.get('spot'), 24)
            rep_mode = _word(raw_report.get('mode') or out.get('mode'), 16)
            if rep_spot:
                rep['spot'] = rep_spot
            if rep_mode and rep_mode != 'raid':
                rep['mode'] = rep_mode
            if rep:
                rep['at'] = round(now(), 3)
                out['report'] = rep
        return out

    def _live_swim(self, uid):
        mine = self.store.one('SELECT spot, mode, report_json, report_at FROM presence WHERE user_id=?', (uid,)) or {}
        spot = mine.get('spot')
        mode = mine.get('mode')
        if not spot:
            return {'spot': None, 'mode': mode, 'count': 0, 'others': [], 'recent': None}
        rows = self.store.all(
            '''SELECT pr.user_id, pr.mode, pr.seen_at, pr.report_json, pr.report_at, u.name
               FROM presence pr JOIN users u ON u.id=pr.user_id
               WHERE pr.spot=? AND pr.seen_at>=? AND pr.user_id<>?
               ORDER BY pr.seen_at DESC, pr.report_at DESC, pr.user_id
               LIMIT 12''',
            (spot, now() - ONLINE_WINDOW_S, uid),
        )
        others, recent = [], None
        for r in rows:
            report = None
            raw_report = r.get('report_json')
            if isinstance(raw_report, str) and raw_report:
                try:
                    report = json.loads(raw_report)
                except ValueError:
                    report = None
            angler = {
                'id': r['user_id'],
                'name': r['name'],
                'mode': r.get('mode') or None,
                'seenAt': round(float(r.get('seen_at') or 0), 1),
                'report': report,
            }
            others.append(angler)
            rep_at = float(r.get('report_at') or 0)
            rep_kg = report.get('kg') if isinstance(report, dict) else None
            if rep_at and isinstance(rep_kg, (int, float)) and rep_kg >= LIVE_REPORT_MIN_KG:
                if recent is None or rep_at > recent['reportAt']:
                    recent = {
                        'userId': r['user_id'],
                        'name': r['name'],
                        'mode': r.get('mode') or None,
                        'species': report.get('species'),
                        'kg': round(float(rep_kg), 3),
                        'reportAt': round(rep_at, 3),
                    }
        return {'spot': spot, 'mode': mode, 'count': 1 + len(others), 'others': others, 'recent': recent}

    def touch_online(self, uid, force=False, presence=None, is_dev=None):
        if not uid:
            return
        t = now()
        presence = presence if isinstance(presence, dict) else {}
        explicit_dev = is_dev
        if explicit_dev is None and 'is_dev' in presence and presence['is_dev'] is not None:
            explicit_dev = bool(presence['is_dev'])
        if explicit_dev is None:
            explicit_dev = self._extract_is_dev()
        prev = self._presence_mem.get(uid) or {}
        dev_changed = explicit_dev is not None and prev.get('is_dev') is not bool(explicit_dev)
        changed = dev_changed or any(prev.get(k) != presence.get(k) for k in ('spot', 'mode'))
        report = presence.get('report') if isinstance(presence.get('report'), dict) else None
        report_at = round(float(report.get('at') or t), 3) if report else float(prev.get('report_at') or 0.0)
        if not force and not changed and not report and (t - float(prev.get('seen_at') or 0.0)) < 15.0:
            return
        effective_dev = bool(explicit_dev) if explicit_dev is not None else bool(prev.get('is_dev', False))
        self._presence_mem[uid] = {
            'seen_at': t,
            'spot': presence.get('spot') if presence.get('spot') is not None else prev.get('spot'),
            'mode': presence.get('mode') if presence.get('mode') is not None else prev.get('mode'),
            'report_at': report_at,
            'is_dev': effective_dev,
        }
        dev_int = 1 if effective_dev else 0
        has_explicit = 1 if explicit_dev is not None else 0
        try:
            with self.store.tx() as db:
                params = (
                    uid, t,
                    presence.get('spot'),
                    presence.get('mode'),
                    dumps(report) if report else None,
                    report_at if report else 0,
                    dev_int,
                )
                if has_explicit:
                    db.execute('UPDATE users SET is_dev=? WHERE id=?', (dev_int, uid))
                    db.execute(
                        '''INSERT INTO presence (user_id, seen_at, spot, mode, report_json, report_at, is_dev)
                           VALUES (?, ?, ?, ?, ?, ?, ?)
                           ON CONFLICT(user_id) DO UPDATE SET
                             seen_at=excluded.seen_at,
                             spot=COALESCE(excluded.spot, presence.spot),
                             mode=COALESCE(excluded.mode, presence.mode),
                             report_json=COALESCE(excluded.report_json, presence.report_json),
                             report_at=CASE WHEN excluded.report_at > 0 THEN excluded.report_at ELSE presence.report_at END,
                             is_dev=excluded.is_dev''',
                        params,
                    )
                else:
                    db.execute(
                        '''INSERT INTO presence (user_id, seen_at, spot, mode, report_json, report_at, is_dev)
                           VALUES (?, ?, ?, ?, ?, ?, ?)
                           ON CONFLICT(user_id) DO UPDATE SET
                             seen_at=excluded.seen_at,
                             spot=COALESCE(excluded.spot, presence.spot),
                             mode=COALESCE(excluded.mode, presence.mode),
                             report_json=COALESCE(excluded.report_json, presence.report_json),
                             report_at=CASE WHEN excluded.report_at > 0 THEN excluded.report_at ELSE presence.report_at END''',
                        params,
                    )
        except Exception:
            pass

    # ------------------------------------------------------------ sessions

    def user(self, uid):
        return self.store.one('SELECT id,name,created,COALESCE(is_dev,0) is_dev FROM users WHERE id=?', (uid,))

    def session_user(self, tok):
        if self._last_stale_purge_at > 0.0:
            self._maybe_purge_stale_server_data()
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
        self._sync_public_career_from_save(uid, self._load_account_save(uid))
        self.touch_online(uid, force=True, presence=self._presence_payload(body, ctx=ctx))
        return {'user': {'id': uid, 'name': name}}

    def login(self, ctx, body):
        raw = body.get('account') if body.get('account') is not None else body.get('name')
        pin = body.get('password') if body.get('password') is not None else body.get('pin')
        if not isinstance(raw, str) or not isinstance(pin, str) or len(raw) > 40 or len(pin) > 64:
            raise Bad(400, 'bad', 'Account and password, please.')
        shown = ' '.join(raw.split())
        key = R.name_key(shown)
        # guessing a password is the only way into an account: slow per address and per name
        if not self.take('login-ip', ctx['ip'], 20 / 900, 20) or not self.take('login-name', key, 8 / 900, 8):
            raise Bad(429, 'slow', 'Too many tries. Wait a few minutes.')
        self._maybe_purge_stale_server_data()
        try:
            row = self.store.one('SELECT id,name,salt,hash,iters FROM users WHERE nkey=?', (key,))
        except Exception as e:
            raise Bad(
                503, 'db_error',
                f'云端数据库查询失败：{_diag_summary(e)} / Cloud database lookup failed: {_diag_summary(e)}'
            )
        if row is None:
            _pbkdf2(pin, b'\0' * 16, PBKDF2_ITERS)
            raise Bad(
                404, 'no_account',
                f'找不到账号「{shown}」——该账号在当前云端数据库中尚未注册（可直接点击「注册」创建并自动同步本地进度） '
                f'/ Account "{shown}" was not found in this cloud database yet. Register it to create the account and sync your local progress.'
            )
        try:
            salt = _as_bytes(row['salt'])
            digest = _as_bytes(row['hash'])
            iters = int(row['iters'])
            if not salt or not digest:
                raise ValueError('salt/hash unavailable')
        except Exception as e:
            raise Bad(
                503, 'db_error',
                f'云端数据库口令校验失败：{_diag_summary(e)} / Cloud credential verification setup failed: {_diag_summary(e)}'
            )
        if not hmac.compare_digest(_pbkdf2(pin, salt, iters), digest):
            raise Bad(
                401, 'wrong_password',
                f'密码不正确（账号「{row["name"]}」已存在，请核对密码大小写或重新输入） '
                f'/ Password is incorrect for existing account "{row["name"]}". Please check case and try again.'
            )
        ctx['token'] = self.issue(row['id'])
        self._sync_public_career_from_save(row['id'], self._load_account_save(row['id']))
        self.touch_online(row['id'], force=True, presence=self._presence_payload(body, ctx=ctx))
        return {'user': {'id': row['id'], 'name': row['name']}}

    def _valid_restore_fish(self, item):
        if not isinstance(item, dict):
            return None
        species = _word(item.get('species'))
        if not species:
            return None
        sp = R.CONTENT.species.get(species)
        if not sp:
            return None
        spot, mode = None, None
        for sp_spot, w in (sp.get('where') or {}).items():
            if (w or 0) > 0:
                st_def = R.CONTENT.spots.get(sp_spot)
                if st_def:
                    valid_modes = [m for m in (st_def.get('modes') or ()) if m != 'raid']
                    if valid_modes:
                        spot, mode = sp_spot, valid_modes[0]
                        break
        if not spot or not mode:
            return None
        cm = _num(item.get('cm'), 0.5, 500)
        kg = _num(item.get('kg'), 0.001, 2000)
        q_raw = item.get('q')
        has_q = isinstance(q_raw, (int, float)) and not isinstance(q_raw, bool)
        q = max(0, min(100, int(round(q_raw)))) if has_q else None
        a_coef = sp.get('a')
        b_coef = sp.get('b')
        len_bounds = sp.get('len') or sp.get('cm')
        if cm is None and kg is not None and a_coef and b_coef:
            cm = round(((kg * 1000.0) / a_coef) ** (1.0 / b_coef), 1)
        if kg is None and cm is not None and a_coef and b_coef:
            kg = round((a_coef * (cm ** b_coef)) / 1000.0, 3)
        if (cm is None or kg is None) and isinstance(len_bounds, (list, tuple)) and len(len_bounds) >= 2 and a_coef and b_coef:
            cm = round((float(len_bounds[0]) + float(len_bounds[1])) * 0.5, 1)
            kg = round((a_coef * (cm ** b_coef)) / 1000.0, 3)
        if cm is None or kg is None:
            return None
        if isinstance(len_bounds, (list, tuple)) and len(len_bounds) >= 2:
            lo_l, hi_l = float(len_bounds[0]), float(len_bounds[1])
            q_est = max(0, min(100, int(round(100.0 * (cm - lo_l) / max(0.1, hi_l - lo_l)))))
        else:
            q_est = 75
        if q is None:
            q = q_est
        ok, _ = R.check_catch(species, cm, kg, q)
        if not ok:
            # Try natural q_est (e.g. dex records that saved bestKg/bestCm without Fida q)
            ok_q, _ = R.check_catch(species, cm, kg, q_est)
            if ok_q:
                q, ok = q_est, True
        if not ok and a_coef and b_coef:
            cm_r = round(cm, 1)
            kg_r = round((a_coef * (cm_r ** b_coef)) / 1000.0, 3)
            for cand_q in (q, q_est):
                ok2, _ = R.check_catch(species, cm_r, kg_r, cand_q)
                if ok2:
                    cm, kg, q, ok = cm_r, kg_r, cand_q, True
                    break
        if not ok:
            return None
        return species, round(cm, 1), round(kg, 3), q, spot, mode

    def _populate_restored_account(self, db, uid, key, body, t):
        sv = body.get('save')
        if isinstance(sv, dict) and not sv.get('__dev'):
            sv_copy = dict(sv)
            sv_copy['cloudUid'] = uid
            sv_copy['cloudAccount'] = key
            sv_copy['saveRev'] = (_int_max(sv_copy.get('saveRev'), sv_copy.get('rev'), 0) or 0) + 1
            sv_copy['savedAt'] = round(_num_max(sv_copy.get('savedAt'), t) or t, 3)
            raw_sv = dumps(sv_copy)
            if len(raw_sv) <= 240000:
                db.execute(
                    '''INSERT INTO saves (user_id, data, updated, rev, saved_at) VALUES (?, ?, ?, ?, ?)
                       ON CONFLICT(user_id) DO UPDATE SET
                         data=excluded.data, updated=excluded.updated, rev=excluded.rev, saved_at=excluded.saved_at''',
                    (uid, raw_sv, t, sv_copy['saveRev'], sv_copy['savedAt']),
                )

        R.CONTENT.reload()
        distinct_species = set()
        species_best_kg = {}
        species_counts = {}
        pond_inserted = []

        raw_pond = body.get('pond')
        if isinstance(raw_pond, list):
            for p_item in raw_pond[:B['pond_max_alive']]:
                vf = self._valid_restore_fish(p_item)
                if not vf:
                    continue
                species, cm, kg, q, spot, mode = vf
                idx_val = p_item.get('idx')
                idx = int(idx_val) if isinstance(idx_val, int) and not isinstance(idx_val, bool) else None
                want_guard = bool(p_item.get('guarded'))
                cid = None
                if species not in RESET_LEGACY_SPECIES:
                    tid = 'rst_' + secrets.token_hex(14)
                    cid = db.execute(
                        '''INSERT INTO catches (user_id,ticket,species,kg,cm,q,spot,mode,at,state,used)
                           VALUES (?,?,?,?,?,?,?,?,?,'landed','pond')''',
                        (uid, tid, species, kg, cm, q, spot, mode, t),
                    ).lastrowid
                    distinct_species.add(species)
                    species_counts[species] = species_counts.get(species, 0) + 1
                    species_best_kg[species] = max(species_best_kg.get(species, 0.0), kg)
                fid = db.execute(
                    '''INSERT INTO pond (owner_id,catcher_id,catch_id,species,kg,cm,q,kept,state,guarded,guard_at)
                       VALUES (?,?,?,?,?,?,?,?,'alive',0,0)''',
                    (uid, uid, cid, species, kg, cm, q, t),
                ).lastrowid
                pond_inserted.append({'idx': idx, 'pondId': fid, 'catchId': cid, 'wantGuard': want_guard})

        total_catches_inserted = sum(1 for pi in pond_inserted if pi['catchId'] is not None)
        max_restore_catches = 120
        raw_catches = body.get('catches')
        valid_catches = []
        if isinstance(raw_catches, list):
            for c_item in raw_catches[:80]:
                vf = self._valid_restore_fish(c_item)
                if not vf or vf[0] in RESET_LEGACY_SPECIES:
                    continue
                cnt_raw = c_item.get('count', 1)
                cnt = int(cnt_raw) if isinstance(cnt_raw, (int, float)) and not isinstance(cnt_raw, bool) else 1
                valid_catches.append((vf, max(1, min(60, cnt))))

        # Pass 1: guarantee every unlocked species & personal best kg is recorded in catches
        restore_batch = []
        for (species, cm, kg, q, spot, mode), cnt in valid_catches:
            if species not in distinct_species or kg > species_best_kg.get(species, 0.0) + 0.005:
                tid = 'rst_' + secrets.token_hex(14)
                restore_batch.append((uid, tid, species, kg, cm, q, spot, mode, t))
                distinct_species.add(species)
                species_counts[species] = species_counts.get(species, 0) + 1
                species_best_kg[species] = max(species_best_kg.get(species, 0.0), kg)
                total_catches_inserted += 1

        # Pass 2: fill additional career landed counts up to cap
        for (species, cm, kg, q, spot, mode), cnt in valid_catches:
            if total_catches_inserted >= max_restore_catches:
                break
            extra = min(cnt - species_counts.get(species, 0), max_restore_catches - total_catches_inserted)
            for _ in range(max(0, extra)):
                tid = 'rst_' + secrets.token_hex(14)
                restore_batch.append((uid, tid, species, kg, cm, q, spot, mode, t))
                species_counts[species] = species_counts.get(species, 0) + 1
                total_catches_inserted += 1

        for start_i in range(0, len(restore_batch), 20):
            chunk = restore_batch[start_i:start_i + 20]
            placeholders = ','.join("(?,?,?,?,?,?,?,?,?,'landed')" for _ in chunk)
            flat_args = [val for tup in chunk for val in tup]
            db.execute(
                f'INSERT INTO catches (user_id,ticket,species,kg,cm,q,spot,mode,at,state) VALUES {placeholders}',
                tuple(flat_args),
            )

        max_slots = int(min(B['protect_max'], B['protect_base'] + len(distinct_species) // B['protect_per_species']))
        guarded_used = 0
        pond_map = []
        for pi in pond_inserted:
            is_g = False
            if pi['wantGuard'] and guarded_used < max_slots:
                db.execute('UPDATE pond SET guarded=1, guard_at=? WHERE id=?', (t, pi['pondId']))
                guarded_used += 1
                is_g = True
            pond_map.append({
                'idx': pi['idx'],
                'pondId': pi['pondId'],
                'catchId': pi['catchId'],
                'guarded': is_g,
            })
        return pond_map, len(distinct_species)

    def session_restore(self, ctx, body):
        """Self-healing session renewal & ephemeral cold-start account/save/pond/leaderboard recovery."""
        raw_name = body.get('account') if body.get('account') is not None else body.get('name')
        raw_pw = body.get('password') if body.get('password') is not None else body.get('pin')
        if not isinstance(raw_name, str) or not isinstance(raw_pw, str) or len(raw_name) > 40 or len(raw_pw) > 64:
            raise Bad(400, 'bad', 'Account and password, please.')
        name, why = R.clean_name(raw_name)
        if not name:
            raise Bad(400, 'name', why)
        key = R.name_key(name)
        if not self.take('restore-ip', ctx['ip'], 30 / 900, 30) or not self.take('restore-name', key, 12 / 900, 12):
            raise Bad(429, 'slow', 'Too many tries. Wait a few minutes.')
        self._maybe_purge_stale_server_data()

        row = self.store.one('SELECT id,name,salt,hash,iters FROM users WHERE nkey=?', (key,))
        if row is not None:
            if not hmac.compare_digest(_pbkdf2(raw_pw, row['salt'], row['iters']), row['hash']):
                raise Bad(401, 'wrong', 'Account or password is wrong.')
            uid = row['id']
            pond_map = []
            restored_empty = False
            has_save = bool(self.store.one('SELECT 1 FROM saves WHERE user_id=?', (uid,)))
            has_catches = int(self.store.val('SELECT COUNT(*) FROM catches WHERE user_id=?', (uid,), 0) or 0) > 0
            has_pond = int(self.store.val('SELECT COUNT(*) FROM pond WHERE owner_id=?', (uid,), 0) or 0) > 0
            if not has_save and not has_catches and not has_pond and (body.get('save') or body.get('pond') or body.get('catches')):
                t = now()
                with self.store.tx() as db:
                    pond_map, _ = self._populate_restored_account(db, uid, key, body, t)
                restored_empty = True
            ctx['token'] = self.issue(uid)
            self.touch_online(uid, force=True, presence=self._presence_payload(body, ctx=ctx))
            return {
                'user': {'id': uid, 'name': row['name']},
                'restored': restored_empty,
                'renewed': not restored_empty,
                'pondMap': pond_map,
            }

        # Account missing (e.g. serverless /tmp reset after git push): recreate account & sync local state
        if key in {R.name_key(x) for x in R.RESERVED}:
            raise Bad(409, 'taken', 'That account name is reserved.')
        pin, why = R.check_pin(raw_pw, name)
        if not pin:
            raise Bad(400, 'pin', why)
        salt = secrets.token_bytes(16)
        digest = _pbkdf2(pin, salt, PBKDF2_ITERS)
        t = now()
        pond_map = []
        restored_species = 0
        renewed_existing = False
        with self.store.tx() as db:
            existing = db.execute('SELECT id,name,salt,hash,iters FROM users WHERE nkey=?', (key,)).fetchone()
            if existing:
                if not hmac.compare_digest(_pbkdf2(pin, existing['salt'], existing['iters']), existing['hash']):
                    raise Bad(401, 'wrong', 'Account or password is wrong.')
                uid = existing['id']
                name = existing['name']
                renewed_existing = True
            else:
                uid = db.execute(
                    'INSERT INTO users (name,nkey,salt,hash,iters,created) VALUES (?,?,?,?,?,?)',
                    (name, key, salt, digest, PBKDF2_ITERS, t),
                ).lastrowid
                pond_map, restored_species = self._populate_restored_account(db, uid, key, body, t)
        ctx['token'] = self.issue(uid)
        self.touch_online(uid, force=True, presence=self._presence_payload(body, ctx=ctx))
        return {
            'user': {'id': uid, 'name': name},
            'restored': not renewed_existing,
            'renewed': renewed_existing,
            'pondMap': pond_map,
            'restoredSpecies': restored_species,
        }

    # ------------------------------------------------------------ what a player is

    def counts(self, uid, since=0):
        r = self.store.one(
            """SELECT SUM(CASE WHEN state='landed' THEN 1 ELSE 0 END) landed,
                      SUM(CASE WHEN state='lost' THEN 1 ELSE 0 END) lost,
                      MAX(CASE WHEN state='landed' THEN kg END) best,
                      COUNT(DISTINCT CASE WHEN state='landed' THEN species END) kinds
               FROM catches WHERE user_id=? AND at>=?""", (uid, since)) or {}
        return {'landed': int(r.get('landed') or 0), 'lost': int(r.get('lost') or 0),
                'best': round(r.get('best') or 0, 2), 'species': int(r.get('kinds') or 0)}

    def slots(self, uid, kinds=None):
        sp_cnt = self.counts(uid)['species'] if kinds is None else int(kinds or 0)
        return int(min(B['protect_max'], B['protect_base'] + sp_cnt // B['protect_per_species']))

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
        self._maybe_purge_stale_server_data()
        uid = ctx['uid']
        self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx))
        u = self.user(uid)
        saved_at = self.store.val('SELECT updated FROM saves WHERE user_id=?', (uid,), None)
        all_counts = self.counts(uid)
        with self.store.tx() as db:
            authority = self._own_pond_authority(db, uid)
        return {'user': {'id': u['id'], 'name': u['name'], 'isDev': self._user_is_dev(uid)}, 'all': all_counts,
                'week': self.counts(uid, R.week_start()), 'luck': self.luck(uid),
                'slots': self.slots(uid, kinds=all_counts['species']),
                'unseen': self.store.val('SELECT COUNT(*) FROM notices WHERE user_id=? AND seen=0', (uid,)),
                'carcasses': self.store.val('SELECT COUNT(*) FROM carcasses WHERE holder_id=? AND sold IS NULL', (uid,)),
                'savedAt': saved_at,
                'live': self._live_swim(uid),
                'storage': getattr(self.store, 'storage_mode', 'sqlite-local'),
                'rules': {k: B[k] for k in ('steal_pair_day', 'steal_raid_day', 'owner_losses_day', 'blast_max_fish',
                                            'blast_share', 'kin_bonus_max', 'meals_pair_day', 'protect_base')},
                **self._pond_authority_payload(authority)}

    # ------------------------------------------------------------ cloud player save

    def save_pull(self, ctx, body):
        uid = ctx['uid']
        self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx))
        with self.store.tx() as db:
            authority = self._own_pond_authority(db, uid)
            row = db.execute('SELECT data, updated, rev, saved_at FROM saves WHERE user_id=?', (uid,)).fetchone()
            if not row:
                return {'save': None, 'updated': None, 'rev': 0, 'savedAt': 0, **self._pond_authority_payload(authority)}
            try:
                parsed = json.loads(_row_get(row, 'data') or '')
            except (TypeError, ValueError):
                parsed = None
            prune_meta = {'prunedPondIds': [], 'prunedCatchIds': []}
            updated_at = _row_get(row, 'updated')
            if isinstance(parsed, dict):
                aquarium = parsed.get('aquarium')
                cleaned, prune_meta, dirty = self._sanitize_aquarium_against_pond(aquarium, authority)
                if dirty:
                    t = round(now(), 3)
                    parsed = _clone_jsonish(parsed, {})
                    parsed['aquarium'] = cleaned
                    new_rev = int(_row_get(row, 'rev', 0) or 0) + 1
                    new_saved_at = max(float(_row_get(row, 'saved_at', 0) or 0), t)
                    parsed['saveRev'] = new_rev
                    parsed['savedAt'] = new_saved_at
                    db.execute(
                        '''UPDATE saves
                           SET data=?, updated=?, rev=?, saved_at=?
                           WHERE user_id=?''',
                        (dumps(parsed), t, new_rev, new_saved_at, uid),
                    )
                    row = {'updated': t, 'rev': new_rev, 'saved_at': new_saved_at}
                    updated_at = t
                rev, saved_at = self._save_clock(parsed, row)
                parsed['saveRev'] = rev
                parsed['savedAt'] = saved_at
            else:
                rev, saved_at = self._save_clock({}, row)
            return {
                'save': parsed,
                'updated': updated_at,
                'rev': rev,
                'savedAt': saved_at,
                **self._pond_authority_payload(authority, prune_meta),
            }

    def save_push(self, ctx, body):
        uid = ctx['uid']
        if not self.take('save', uid, 40 / 60, 40):
            raise Bad(429, 'slow', 'Saving too fast.')
        sv = body.get('save')
        if not isinstance(sv, dict):
            raise Bad(400, 'bad', 'Save payload must be a JSON object.')
        if sv.get('__dev'):
            raise Bad(400, 'dev', 'Developer saves are not stored in player accounts.')
        merged, new_rev, saved_at = None, 0, 0.0
        for _ in range(SAVE_MERGE_RETRIES):
            t = now()
            with self.store.tx() as db:
                user_row = db.execute('SELECT name,nkey FROM users WHERE id=?', (uid,)).fetchone()
                incoming_uid = _id(sv.get('cloudUid'))
                incoming_acct = sv.get('cloudAccount')
                if incoming_uid is not None and incoming_uid != uid:
                    raise Bad(409, 'account_mismatch', 'That save belongs to a different account.')
                if isinstance(incoming_acct, str) and incoming_acct.strip():
                    if R.name_key(incoming_acct) != (_row_get(user_row, 'nkey') or ''):
                        raise Bad(409, 'account_mismatch', 'That save belongs to a different account.')
                authority = self._own_pond_authority(db, uid)
                row = db.execute('SELECT data, updated, rev, saved_at FROM saves WHERE user_id=?', (uid,)).fetchone()
                try:
                    current_save = json.loads(row['data']) if row and _row_get(row, 'data') else {}
                except (TypeError, ValueError):
                    current_save = {}
                cur_prune_meta = {'prunedPondIds': [], 'prunedCatchIds': []}
                if isinstance(current_save, dict):
                    cur_aq, cur_prune_meta, cur_dirty = self._sanitize_aquarium_against_pond(current_save.get('aquarium'), authority)
                    if cur_dirty:
                        current_save = _clone_jsonish(current_save, {})
                        current_save['aquarium'] = cur_aq
                in_save = _clone_jsonish(sv, {})
                in_aq, in_prune_meta, in_dirty = self._sanitize_aquarium_against_pond(in_save.get('aquarium'), authority)
                if in_dirty:
                    in_save['aquarium'] = in_aq
                prune_meta = {
                    'prunedPondIds': sorted(set(cur_prune_meta.get('prunedPondIds', [])) | set(in_prune_meta.get('prunedPondIds', []))),
                    'prunedCatchIds': sorted(set(cur_prune_meta.get('prunedCatchIds', [])) | set(in_prune_meta.get('prunedCatchIds', []))),
                }
                merged, new_rev, saved_at = self._merge_save_payload(current_save, in_save, row or {}, uid)
                raw = dumps(merged)
                if len(raw) > 240000:
                    raise Bad(413, 'size', 'Save data too large.')
                if row:
                    done = db.execute(
                        '''UPDATE saves
                           SET data=?, updated=?, rev=?, saved_at=?
                           WHERE user_id=? AND COALESCE(rev, 0)=?''',
                        (raw, t, new_rev, saved_at, uid, int(_row_get(row, 'rev', 0) or 0)),
                    ).rowcount
                else:
                    done = db.execute(
                        '''INSERT INTO saves (user_id, data, updated, rev, saved_at)
                           VALUES (?, ?, ?, ?, ?)
                           ON CONFLICT(user_id) DO NOTHING''',
                        (uid, raw, t, new_rev, saved_at),
                    ).rowcount
                if done == 1:
                    self._sync_public_career_from_save(uid, merged, db=db)
                    self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx))
                    return {
                        'ok': True,
                        'updated': t,
                        'rev': new_rev,
                        'savedAt': saved_at,
                        'save': merged,
                        **self._pond_authority_payload(authority, prune_meta),
                    }
        raise Bad(409, 'busy', 'Your save changed mid-sync. Try again.')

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
        self.touch_online(uid, presence=self._presence_payload(body, fallback_spot=spot, fallback_mode=mode, ctx=ctx))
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
        self.touch_online(
            uid,
            force=True,
            presence=self._presence_payload(
                body,
                fallback_spot=tk['spot'],
                fallback_mode=tk['mode'],
                report={'species': species, 'kg': tk['kg'], 'spot': tk['spot'], 'mode': tk['mode']},
                ctx=ctx,
            ),
        )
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
        self.touch_online(uid, presence=self._presence_payload(body, fallback_spot=tk['spot'], fallback_mode=tk['mode'], ctx=ctx))
        return {'ok': True}

    # ------------------------------------------------------------ ponds

    def fish_out(self, r, mine):
        sp = R.CONTENT.species.get(r['species'], {})
        out = {'id': r['id'], 'species': r['species'], 'kg': r['kg'], 'cm': r['cm'], 'q': r['q'],
               'guarded': bool(r['guarded']), 'kept': r['kept'],
               'value': R.sell_value('fish', sp.get('rarity', 1), r['kg'], r['q'])}
        if mine and _row_get(r, 'catch_id') is not None:
            out['catchId'] = _row_get(r, 'catch_id')
        if r['stolen_from']:
            u = self.user(r['stolen_from'])
            out['stolenFrom'] = u['name'] if u else '?'
        return out

    def pond(self, ctx, body):
        """A tank: your own when no user is given, otherwise someone's to visit."""
        uid = ctx.get('uid') or 0
        caller_dev_hdr = self._extract_is_dev(ctx, body)
        if uid:
            self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx), is_dev=caller_dev_hdr)
        if not uid and body.get('user') is None:
            raise Bad(401, 'login', 'Sign in first.')
        owner = uid if body.get('user') in (None, uid) and uid else _id(body.get('user'))
        if owner is None:
            raise Bad(400, 'bad', 'Whose pond?')
        u = self.user(owner)
        if not u:
            raise Bad(404, 'none', 'No such player.')
        mine = bool(uid and owner == uid)
        t_now = now()
        owner_pr = self.store.one('SELECT seen_at, spot, mode, is_dev FROM presence WHERE user_id=?', (owner,)) or {}
        owner_is_dev = bool(caller_dev_hdr) if (mine and caller_dev_hdr is not None) else bool(int(_row_get(u, 'is_dev', 0) or _row_get(owner_pr, 'is_dev', 0) or 0))
        owner_seen = float(_row_get(owner_pr, 'seen_at', 0) or 0)
        owner_online = bool(mine or (owner_seen > 0 and (t_now - owner_seen) <= ONLINE_WINDOW_S))
        owner_spot = _row_get(owner_pr, 'spot') if owner_online else None
        owner_mode = _row_get(owner_pr, 'mode') if owner_online else None
        rows = self.store.all("SELECT * FROM pond WHERE owner_id=? AND state='alive' ORDER BY kept", (owner,))
        dishes = self.store.all('''SELECT id,kitchen,stars,species,kg,at FROM dishes
                                   WHERE host_id=? AND eaten_by IS NULL AND at>? ORDER BY at DESC''',
                                (owner, t_now - B['dish_life_s']))
        out = {
            'owner': {
                'id': u['id'],
                'name': u['name'],
                'isDev': owner_is_dev,
                'online': owner_online,
                'spot': owner_spot,
                'mode': owner_mode,
            },
            'mine': mine,
            'fish': [self.fish_out(r, mine) for r in rows], 'dishes': dishes,
            'slots': self.slots(owner), 'guarded': sum(1 for r in rows if r['guarded']),
            'stats': self.counts(owner),
        }
        if mine:
            alive_catch_ids = [cid for cid in (_id(_row_get(r, 'catch_id')) for r in rows) if cid is not None]
            out.update({
                'authoritativeAliveCount': len(rows),
                'authoritativeAlivePondIds': [int(_row_get(r, 'id')) for r in rows if _id(_row_get(r, 'id')) is not None],
                'authoritativeAliveCatchIds': alive_catch_ids,
            })
            guest_rows = self.store.all(
                '''SELECT m.eater_id, u.name, m.hearts, m.at, d.species, d.kitchen,
                          COALESCE((SELECT k.points FROM kin k
                                    WHERE (k.a=m.eater_id AND k.b=m.host_id)
                                       OR (k.b=m.eater_id AND k.a=m.host_id)), 0) AS kinship
                   FROM meals m
                   JOIN users u ON u.id=m.eater_id
                   LEFT JOIN dishes d ON d.id=m.dish_id
                   WHERE m.host_id=?
                   ORDER BY m.at DESC, m.id DESC
                   LIMIT 12''',
                (owner,),
            )
            out['recentGuests'] = [
                {
                    'id': int(_row_get(gr, 'eater_id', 0) or 0),
                    'name': _row_get(gr, 'name') or '?',
                    'hearts': round(float(_row_get(gr, 'hearts', 0) or 0), 2),
                    'at': float(_row_get(gr, 'at', 0) or 0),
                    'species': _row_get(gr, 'species'),
                    'kitchen': _row_get(gr, 'kitchen'),
                    'kinship': round(float(_row_get(gr, 'kinship', 0) or 0), 1),
                }
                for gr in guest_rows
            ]
            kin_rows = self.store.all(
                '''SELECT CASE WHEN k.a=? THEN k.b ELSE k.a END AS friend_id, u.name, k.points
                   FROM kin k
                   JOIN users u ON u.id = (CASE WHEN k.a=? THEN k.b ELSE k.a END)
                   WHERE k.a=? OR k.b=?
                   ORDER BY k.points DESC, u.id ASC
                   LIMIT 16''',
                (owner, owner, owner, owner),
            )
            out['kinFriends'] = [
                {
                    'id': int(_row_get(kr, 'friend_id', 0) or 0),
                    'name': _row_get(kr, 'name') or '?',
                    'kinship': round(float(_row_get(kr, 'points', 0) or 0), 1),
                    'bonus': R.kin_bonus(float(_row_get(kr, 'points', 0) or 0)),
                }
                for kr in kin_rows
            ]
        else:
            if uid:
                caller_is_dev = self._user_is_dev(uid, override=caller_dev_hdr)
                k = self.kinship(uid, owner)
                out['kinship'] = round(k, 1)
                out['bonus'] = R.kin_bonus(k)
                out['raid'] = self.raid_state(uid, owner, caller_is_dev=caller_is_dev, owner_is_dev=owner_is_dev)
                out['mealsHere'] = self.store.val('SELECT COUNT(*) FROM meals WHERE eater_id=? AND host_id=? AND at>=?',
                                                  (uid, owner, R.day_start()))
            else:
                out['kinship'] = 0.0
                out['bonus'] = 0.0
                out['raid'] = {
                    'stealsLeft': 0, 'ownerLossesLeft': B['owner_losses_day'],
                    'stealWait': 0, 'blastWait': 0, 'needCatches': B['raider_min_catches'],
                    'sandboxBlocked': bool(caller_dev_hdr) != owner_is_dev if caller_dev_hdr is not None else owner_is_dev,
                }
                out['mealsHere'] = 0
        return out

    def raid_state(self, uid, owner, caller_is_dev=None, owner_is_dev=None, db=None):
        c_dev = self._user_is_dev(uid, override=caller_is_dev, db=db)
        o_dev = self._user_is_dev(owner, override=owner_is_dev, db=db)
        if c_dev != o_dev:
            return {
                'stealsLeft': 0,
                'ownerLossesLeft': 0,
                'stealWait': 0,
                'blastWait': 0,
                'needCatches': 0,
                'sandboxBlocked': True,
                'sandboxCode': 'dev_sandbox',
                'callerIsDev': c_dev,
                'ownerIsDev': o_dev,
            }
        if c_dev and o_dev:
            return {
                'stealsLeft': 99,
                'ownerLossesLeft': 99,
                'stealWait': 0,
                'blastWait': 0,
                'needCatches': 0,
                'sandboxBlocked': False,
                'callerIsDev': True,
                'ownerIsDev': True,
            }
        t, day = now(), R.day_start()
        if db is not None:
            pair_row = db.execute('''SELECT MAX(CASE WHEN kind='steal' THEN at END) last_steal,
                                            SUM(CASE WHEN kind='steal' AND at>=? THEN 1 ELSE 0 END) steals_today,
                                            MAX(CASE WHEN kind='miss' THEN at END) last_miss,
                                            MAX(CASE WHEN kind='blast' THEN at END) last_blast
                                     FROM raids WHERE raider_id=? AND owner_id=?''', (day, uid, owner)).fetchone()
            pair = dict(pair_row) if pair_row else {}
            mine_today = int(db.execute("SELECT COUNT(*) FROM raids WHERE raider_id=? AND kind='steal' AND at>=?", (uid, day)).fetchone()[0] or 0)
            lost_today = int(db.execute("SELECT COALESCE(SUM(n),0) FROM raids WHERE owner_id=? AND kind IN ('steal','blast') AND at>=?",
                                        (owner, day)).fetchone()[0] or 0)
            last_blast_any = float(db.execute("SELECT COALESCE(MAX(at),0) FROM raids WHERE raider_id=? AND kind='blast'", (uid,)).fetchone()[0] or 0)
            victim_blast = float(db.execute("SELECT COALESCE(MAX(at),0) FROM raids WHERE owner_id=? AND kind='blast'", (owner,)).fetchone()[0] or 0)
            landed = int(db.execute("SELECT COUNT(*) FROM catches WHERE user_id=? AND state='landed'", (uid,)).fetchone()[0] or 0)
        else:
            pair = self.store.one('''SELECT MAX(CASE WHEN kind='steal' THEN at END) last_steal,
                                            SUM(CASE WHEN kind='steal' AND at>=? THEN 1 ELSE 0 END) steals_today,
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
            'sandboxBlocked': False,
            'callerIsDev': False,
            'ownerIsDev': False,
        }

    def keep(self, ctx, body):
        uid, cid = ctx['uid'], _id(body.get('catch'))
        if cid is None:
            raise Bad(400, 'bad', 'Which fish?')
        self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx))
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
        t = now()
        with self.store.tx() as db:
            r = db.execute("SELECT * FROM pond WHERE id=? AND owner_id=? AND state='alive'", (fid, uid)).fetchone()
            if not r:
                raise Bad(404, 'none', 'No such fish in your pond.')
            n = db.execute(
                "UPDATE pond SET state='released', guarded=0, guard_at=0, gone_at=? WHERE id=? AND owner_id=? AND state='alive'",
                (t, fid, uid),
            ).rowcount
            if n:
                self._prune_victim_cloud_save_fish(db, uid, [r], t)
        if not n:
            raise Bad(404, 'none', 'No such fish in your pond.')
        return {'ok': True}

    def ponds(self, ctx, body):
        """Real registered players directory, online anglers & closest friends first."""
        self._maybe_purge_stale_server_data()
        uid = ctx.get('uid') or 0
        caller_dev_hdr = self._extract_is_dev(ctx, body)
        if uid:
            self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx), is_dev=caller_dev_hdr)
        t_now = now()
        include_self = 1 if (isinstance(body, dict) and (body.get('includeSelf') or body.get('all'))) else 0
        rows = self.store.all(
            '''SELECT u.id, u.name, u.created,
                 (SELECT COUNT(*) FROM pond p WHERE p.owner_id=u.id AND p.state='alive') alive,
                 (SELECT COUNT(*) FROM pond p WHERE p.owner_id=u.id AND p.state='alive' AND p.guarded=1) guarded,
                 (SELECT COUNT(*) FROM dishes d WHERE d.host_id=u.id AND d.eaten_by IS NULL AND d.at>?) dishes,
                 COALESCE((SELECT points FROM kin k WHERE (k.a=u.id AND k.b=?) OR (k.b=u.id AND k.a=?)), 0) kin,
                 (SELECT COUNT(*) FROM catches c WHERE c.user_id=u.id AND c.state='landed') landed,
                 COALESCE((SELECT MAX(c.kg) FROM catches c WHERE c.user_id=u.id AND c.state='landed'), 0) AS "bestKg",
                 (SELECT c.species FROM catches c WHERE c.user_id=u.id AND c.state='landed' ORDER BY c.kg DESC, c.id DESC LIMIT 1) AS "bestSpecies",
                 (SELECT COUNT(DISTINCT c.species) FROM catches c WHERE c.user_id=u.id AND c.state='landed') AS "speciesCount",
                 COALESCE((SELECT MAX(c.at) FROM catches c WHERE c.user_id=u.id), 0) AS "lastCatchAt",
                 COALESCE((SELECT MAX(s.updated) FROM saves s WHERE s.user_id=u.id), 0) AS "lastSaveAt",
                 COALESCE((SELECT seen_at FROM presence pr WHERE pr.user_id=u.id), 0) AS "lastSeenAt",
                 COALESCE(u.is_dev, 0) AS "isDev",
                 (SELECT spot FROM presence pr_sp WHERE pr_sp.user_id=u.id) AS "spot",
                 (SELECT mode FROM presence pr_md WHERE pr_md.user_id=u.id) AS "mode"
               FROM users u
               WHERE (? = 1 OR (? = 0 OR u.id <> ?))
               ORDER BY CASE WHEN u.id = ? THEN 0 ELSE 1 END,
                        COALESCE((SELECT seen_at FROM presence pr2 WHERE pr2.user_id=u.id), 0) DESC,
                        kin DESC, alive DESC, landed DESC, u.id
               LIMIT 100''',
            (t_now - B['dish_life_s'], uid, uid, include_self, uid, uid, uid))
        for r in rows:
            is_me = bool(uid and r['id'] == uid)
            last_at = max(
                float(_row_pick(r, 'created', dflt=0, pop=True) or 0),
                float(_row_pick(r, 'lastCatchAt', dflt=0, pop=True) or 0),
                float(_row_pick(r, 'lastSaveAt', dflt=0, pop=True) or 0),
                float(_row_pick(r, 'lastSeenAt', dflt=0, pop=True) or 0),
                t_now if is_me else 0.0,
            )
            raw_is_dev = bool(int(_row_pick(r, 'isDev', dflt=0, pop=True) or 0))
            raw_spot = _row_pick(r, 'spot', dflt=None, pop=True)
            raw_mode = _row_pick(r, 'mode', dflt=None, pop=True)
            r['isMe'] = is_me
            r['isDev'] = bool(caller_dev_hdr) if (is_me and caller_dev_hdr is not None) else raw_is_dev
            r['online'] = bool(is_me or (last_at > 0 and (t_now - last_at) <= ONLINE_WINDOW_S))
            r['spot'] = raw_spot if r['online'] else None
            r['mode'] = raw_mode if r['online'] else None
            r['kin'] = round(float(r['kin'] or 0), 1)
            r['bonus'] = R.kin_bonus(r['kin'])
            r['alive'] = int(r['alive'] or 0)
            r['guarded'] = int(r['guarded'] or 0)
            r['dishes'] = int(r['dishes'] or 0)
            r['landed'] = int(r['landed'] or 0)
            r['bestKg'] = round(float(_row_pick(r, 'bestKg', dflt=0, pop=True) or 0), 2)
            r['bestSpecies'] = _row_pick(r, 'bestSpecies', dflt=None, pop=True) or None
            r['speciesCount'] = int(_row_pick(r, 'speciesCount', dflt=0, pop=True) or 0)
            r['lastAt'] = round(last_at, 1)
        rows.sort(key=lambda x: (0 if x['isMe'] else 1, 0 if x['online'] else 1, -x['kin'], -x['alive'], -x['landed'], x['id']))
        total_users = int(self.store.val('SELECT COUNT(*) FROM users', (), 0) or 0)
        online_db = int(self.store.val('SELECT COUNT(*) FROM presence WHERE seen_at>=?', (t_now - ONLINE_WINDOW_S,), 0) or 0)
        online_rows = sum(1 for x in rows if x['online'])
        online_users = max(online_db, online_rows)
        return {'ponds': rows, 'totalUsers': total_users, 'onlineUsers': online_users, 'serverTime': round(t_now, 1)}

    # ------------------------------------------------------------ boards

    def board(self, ctx, body):
        if ctx.get('uid'):
            self.touch_online(ctx['uid'])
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
        self._maybe_purge_stale_server_data()
        viewer_is_dev = self._user_is_dev(ctx['uid'], override=self._extract_is_dev(ctx, body)) if ctx.get('uid') else bool(self._extract_is_dev(ctx, body))
        viewer_dev_flag = 1 if viewer_is_dev else 0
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
            sql = '''SELECT c.user_id, c.kg v, c.species, c.cm
                     FROM catches c
                     WHERE c.state='landed' AND c.at>=? AND c.species=?
                       AND c.id = (
                           SELECT c2.id FROM catches c2
                           WHERE c2.user_id=c.user_id AND c2.state='landed' AND c2.at>=? AND c2.species=?
                           ORDER BY c2.kg DESC, c2.id DESC LIMIT 1
                       )'''
            args = (since, species, since, species)
        else:
            sql = '''SELECT c.user_id, c.kg v, c.species, c.cm
                     FROM catches c
                     WHERE c.state='landed' AND c.at>=?
                       AND c.id = (
                           SELECT c2.id FROM catches c2
                           WHERE c2.user_id=c.user_id AND c2.state='landed' AND c2.at>=?
                           ORDER BY c2.kg DESC, c2.id DESC LIMIT 1
                       )'''
            args = (since, since)
        rows = self.store.all(
            f'''SELECT s.*, u.name
                FROM ({sql}) s
                JOIN users u ON u.id=s.user_id
                WHERE COALESCE(u.is_dev, 0)=?
                ORDER BY s.v DESC, u.id''',
            (*args, viewer_dev_flag),
        )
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

    def raid_checks(self, db, uid, owner, kind, caller_is_dev=None):
        if owner == uid:
            raise Bad(400, 'self', 'That is your own pond.')
        owner_row = db.execute('SELECT name FROM users WHERE id=?', (owner,)).fetchone()
        if not owner_row:
            raise Bad(404, 'none', 'No such player.')
        c_dev = self._user_is_dev(uid, override=caller_is_dev, db=db)
        o_dev = self._user_is_dev(owner, db=db)
        if c_dev and not o_dev:
            raise Bad(403, 'dev_sandbox', '开发者模式禁止对普通模式玩家鱼塘进行偷鱼或炸鱼操作！')
        if not c_dev and o_dev:
            raise Bad(403, 'dev_sandbox', '普通模式禁止对开发者模式玩家鱼塘进行偷鱼或炸鱼操作！')
        if not (c_dev and o_dev):
            landed = db.execute("SELECT COUNT(*) FROM catches WHERE user_id=? AND state='landed'", (uid,)).fetchone()[0]
            if landed < B['raider_min_catches']:
                raise Bad(403, 'new', f"Land {B['raider_min_catches']} fish of your own before raiding anyone.")
        st = self.raid_state(uid, owner, caller_is_dev=c_dev, owner_is_dev=o_dev, db=db)
        if st['ownerLossesLeft'] <= 0:
            raise Bad(429, 'owner', 'That pond has lost enough today. Leave it be.')
        if kind == 'steal':
            if st['stealsLeft'] <= 0:
                raise Bad(429, 'cap', 'No more steals today.')
            if st['stealWait'] > 0:
                raise Bad(429, 'wait', f"The owner is watching. Wait {st['stealWait']} s.")
        elif st['blastWait'] > 0:
            raise Bad(429, 'wait', f"Too soon for another charge. Wait {st['blastWait']} s.")
        st['ownerName'] = _row_get(owner_row, 'name') or '?'
        return st

    def steal(self, ctx, body):
        uid, owner, fid = ctx['uid'], _id(body.get('owner')), _id(body.get('fish'))
        if owner is None or fid is None:
            raise Bad(400, 'bad', 'Whose fish?')
        req_dev = self._extract_is_dev(ctx, body)
        self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx), is_dev=req_dev)
        t = now()
        with self.store.tx() as db:
            st = self.raid_checks(db, uid, owner, 'steal', caller_is_dev=req_dev)
            owner_name = st.get('ownerName') or '?'
            r = db.execute("SELECT * FROM pond WHERE id=? AND owner_id=? AND state='alive'", (fid, owner)).fetchone()
            if not r:
                raise Bad(409, 'gone', 'That fish is not there any more.')
            if r['guarded']:
                raise Bad(403, 'guarded', 'That fish is protected.')
            if db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive'", (uid,)).fetchone()[0] >= B['pond_max_alive']:
                raise Bad(409, 'full', 'Your own pond is full.')
            if body.get('miss') is True:
                db.execute("INSERT INTO raids (raider_id,owner_id,kind,n,at) VALUES (?,?,'miss',0,?)", (uid, owner, t))
                owner_alive = db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive'", (owner,)).fetchone()[0]
                raider_alive = db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive'", (uid,)).fetchone()[0]
                return {'ok': False, 'miss': True, 'ownerAlive': owner_alive, 'raiderAlive': raider_alive}
            n = db.execute('''UPDATE pond SET owner_id=?, stolen_from=?, kept=?, guarded=0, guard_at=0
                              WHERE id=? AND owner_id=? AND state='alive' AND guarded=0''',
                           (uid, owner, t, fid, owner)).rowcount
            if n != 1:
                raise Bad(409, 'gone', 'That fish is not there any more.')
            self._prune_victim_cloud_save_fish(db, owner, [r], t)
            db.execute("INSERT INTO raids (raider_id,owner_id,kind,n,at) VALUES (?,?,'steal',1,?)", (uid, owner, t))
            db.execute('INSERT INTO notices (user_id,at,kind,data) VALUES (?,?,?,?)',
                       (owner, t, 'stolen', dumps({
                           'by': uid,
                           'species': r['species'],
                           'kg': r['kg'],
                           'pondId': fid,
                           'catchId': _row_get(r, 'catch_id'),
                       })))
            db.execute('INSERT INTO notices (user_id,at,kind,data,seen) VALUES (?,?,?,?,1)',
                       (uid, t, 'my_steal', dumps({
                           'target': owner_name, 'targetId': owner,
                           'species': r['species'], 'kg': r['kg'], 'cm': r['cm'], 'q': r['q'], 'count': 1,
                       })))
            owner_alive = db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive'", (owner,)).fetchone()[0]
            raider_alive = db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive'", (uid,)).fetchone()[0]
        return {'ok': True, 'fish': {'id': fid, 'species': r['species'], 'kg': r['kg'], 'cm': r['cm'], 'q': r['q']}, 'ownerAlive': owner_alive, 'raiderAlive': raider_alive}

    def blast(self, ctx, body):
        uid, owner = ctx['uid'], _id(body.get('owner'))
        if owner is None:
            raise Bad(400, 'bad', 'Whose pond?')
        req_dev = self._extract_is_dev(ctx, body)
        self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx), is_dev=req_dev)
        t = now()
        with self.store.tx() as db:
            st = self.raid_checks(db, uid, owner, 'blast', caller_is_dev=req_dev)
            owner_name = st.get('ownerName') or '?'
            n = min(B['blast_max_fish'], st['ownerLossesLeft'])
            rows = db.execute('''SELECT * FROM pond WHERE owner_id=? AND state='alive' AND guarded=0
                                 ORDER BY kg DESC LIMIT ?''', (owner, n)).fetchall()
            dead = []
            removed_rows = []
            for r in rows:
                if db.execute("UPDATE pond SET state='dead', gone_at=? WHERE id=? AND state='alive' AND guarded=0",
                              (t, r['id'])).rowcount != 1:
                    continue
                sp = R.CONTENT.species.get(r['species'], {})
                price = int(round(R.sell_value('fish', sp.get('rarity', 1), r['kg'], r['q']) * B['blast_share']))
                did = db.execute('''INSERT INTO carcasses (holder_id,victim_id,pond_id,species,kg,q,price,at)
                                    VALUES (?,?,?,?,?,?,?,?)''',
                                 (uid, owner, r['id'], r['species'], r['kg'], r['q'], price, t)).lastrowid
                removed_rows.append(r)
                dead.append({'carcass': did, 'fish': r['id'], 'species': r['species'], 'kg': r['kg'],
                             'cm': r['cm'], 'q': r['q'], 'price': price})
            self._prune_victim_cloud_save_fish(db, owner, removed_rows, t)
            db.execute("INSERT INTO raids (raider_id,owner_id,kind,n,at) VALUES (?,?,'blast',?,?)", (uid, owner, len(dead), t))
            db.execute('INSERT INTO notices (user_id,at,kind,data) VALUES (?,?,?,?)',
                       (owner, t, 'blasted', dumps({
                           'by': uid,
                           'fish': [{
                               'fish': d['fish'],
                               'catchId': _row_get(src, 'catch_id'),
                               'species': d['species'],
                               'kg': d['kg'],
                           } for d, src in zip(dead, removed_rows)],
                       })))
            top_sp = dead[0]['species'] if dead else None
            top_kg = dead[0]['kg'] if dead else 0
            total_coins = sum(int(d.get('price') or 0) for d in dead)
            db.execute('INSERT INTO notices (user_id,at,kind,data,seen) VALUES (?,?,?,?,1)',
                       (uid, t, 'my_blast', dumps({
                           'target': owner_name, 'targetId': owner,
                           'species': top_sp, 'kg': top_kg, 'count': len(dead),
                           'fish': [[d['species'], d['kg']] for d in dead],
                           'coins': total_coins,
                       })))
            owner_alive = db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive'", (owner,)).fetchone()[0]
            raider_alive = db.execute("SELECT COUNT(*) FROM pond WHERE owner_id=? AND state='alive'", (uid,)).fetchone()[0]
        return {'dead': dead, 'ownerAlive': owner_alive, 'raiderAlive': raider_alive}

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
        uid = ctx['uid']
        cid = _id(body.get('catch'))
        pond_id = _id(body.get('pondId') or body.get('fish'))
        hospitality = bool(body.get('hospitality'))
        kitchen = _word(body.get('kitchen') or ('siji' if hospitality else None), 16)
        cooks = R.CONTENT.reload().cooks
        if kitchen not in cooks or (cid is None and pond_id is None and not hospitality):
            raise Bad(400, 'bad', 'Which fish, which kitchen?')
        self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx))
        t = now()
        with self.store.tx() as db:
            if db.execute('SELECT COUNT(*) FROM dishes WHERE host_id=? AND eaten_by IS NULL AND at>?',
                          (uid, t - B['dish_life_s'])).fetchone()[0] >= B['table_max']:
                raise Bad(409, 'full', 'The table is full.')
            pond_cook = None
            if pond_id is not None:
                pond_cook = self._consume_alive_pond_fish(db, uid, t, pond_id=pond_id)
                if pond_cook is None and cid is None:
                    raise Bad(404, 'none', 'No such fish in your pond.')
            if pond_cook is not None:
                cid = pond_cook['catch_id']
                sp_id, kg_val = pond_cook['species'], pond_cook['kg']
            elif cid is not None:
                c = db.execute("SELECT * FROM catches WHERE id=? AND user_id=? AND state='landed'", (cid, uid)).fetchone()
                if c and c['used'] == 'pond':
                    pond_cook = self._consume_alive_pond_fish(db, uid, t, catch_id=cid)
                    if pond_cook is None:
                        raise Bad(409, 'used', 'That fish is no longer alive in your pond.')
                    cid = pond_cook['catch_id']
                    sp_id, kg_val = pond_cook['species'], pond_cook['kg']
                elif c:
                    if c['used']:
                        raise Bad(409, 'used', 'That fish has already gone somewhere.')
                    db.execute("UPDATE catches SET used='dish' WHERE id=?", (cid,))
                    sp_id, kg_val = c['species'], c['kg']
                else:
                    pond_cook = self._consume_alive_pond_fish(db, uid, t, catch_id=cid)
                    if pond_cook is None:
                        raise Bad(404, 'none', 'No such catch.')
                    cid = pond_cook['catch_id']
                    sp_id, kg_val = pond_cook['species'], pond_cook['kg']
            else:
                sp_id = _word(body.get('species') or 'crucian', 24)
                if sp_id not in R.CONTENT.species:
                    sp_id = 'crucian'
                sp_def = R.CONTENT.species.get(sp_id) or {}
                lo_l, hi_l = (sp_def.get('len') or [15.0, 38.0])[:2]
                cm_val = round(float(lo_l) + (float(hi_l) - float(lo_l)) * 0.55, 1)
                kg_val = round(R.weight_kg(sp_def, cm_val), 2) if sp_def.get('a') else 0.72
                cid = db.execute(
                    '''INSERT INTO catches (user_id,ticket,species,kg,cm,q,spot,mode,at,state,used)
                       VALUES (?,?,?,?,?,?,'reservoir','tai',?,'hospitality','dish')''',
                    (uid, 'hosp_' + secrets.token_hex(14), sp_id, kg_val, cm_val, 80, t),
                ).lastrowid
            did = db.execute('INSERT INTO dishes (host_id,catch_id,kitchen,stars,species,kg,at) VALUES (?,?,?,?,?,?,?)',
                             (uid, cid, kitchen, cooks[kitchen], sp_id, kg_val, t)).lastrowid
        return {'dish': did, 'hospitality': hospitality, 'species': sp_id, 'kg': kg_val, 'kitchen': kitchen, 'stars': cooks[kitchen]}

    def eat(self, ctx, body):
        uid, did = ctx['uid'], _id(body.get('dish'))
        if did is None:
            raise Bad(400, 'bad', 'Which dish?')
        self.touch_online(uid, presence=self._presence_payload(body, ctx=ctx))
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
            host_row = db.execute('SELECT name FROM users WHERE id=?', (host,)).fetchone()
            host_name = _row_get(host_row, 'name') or '?'
            a, b = min(uid, host), max(uid, host)
            kin_row = db.execute('SELECT points FROM kin WHERE a=? AND b=?', (a, b)).fetchone()
            if kin_row:
                kin_points = min(B['kin_cap'], float(kin_row[0] or 0) + hearts)
                db.execute('UPDATE kin SET points=? WHERE a=? AND b=?', (kin_points, a, b))
            else:
                kin_points = min(B['kin_cap'], hearts)
                db.execute('INSERT INTO kin (a,b,points) VALUES (?,?,?)', (a, b, kin_points))
            db.execute('INSERT INTO meals (eater_id,host_id,dish_id,hearts,at) VALUES (?,?,?,?,?)', (uid, host, did, hearts, t))
            db.execute('INSERT INTO notices (user_id,at,kind,data) VALUES (?,?,?,?)',
                       (host, t, 'meal', dumps({'by': uid, 'species': d['species'], 'kitchen': d['kitchen'], 'hearts': hearts})))
            pts = kin_points
            db.execute('INSERT INTO notices (user_id,at,kind,data,seen) VALUES (?,?,?,?,1)',
                       (uid, t, 'my_meal', dumps({
                           'target': host_name, 'targetId': host,
                           'species': d['species'], 'kg': d['kg'],
                           'kitchen': d['kitchen'], 'dish': d['kitchen'], 'stars': d['stars'],
                           'hearts': hearts, 'kinship': round(pts, 1),
                       })))
        return {'hearts': hearts, 'kinship': round(pts, 1), 'bonus': R.kin_bonus(pts), 'luck': self.luck(uid)}

    # ------------------------------------------------------------ notices

    def notices(self, ctx, body):
        self.touch_online(ctx['uid'], presence=self._presence_payload(body, ctx=ctx))
        rows = self.store.all('SELECT id,at,kind,data,seen FROM notices WHERE user_id=? ORDER BY id DESC LIMIT 80', (ctx['uid'],))
        names = {}
        for r in rows:
            try:
                r['data'] = json.loads(r['data'])
            except ValueError:
                r['data'] = {}
            by = r['data'].get('by')
            if isinstance(by, int):
                r['data']['byId'] = by
                if by not in names:
                    u = self.user(by)
                    names[by] = u['name'] if u else '?'
                r['data']['by'] = names[by]
        return {'notices': rows, 'live': self._live_swim(ctx['uid'])}

    def seen(self, ctx, body):
        last = _id(body.get('upto'))
        if last is None:
            raise Bad(400, 'bad', 'Up to which notice?')
        with self.store.tx() as db:
            db.execute('UPDATE notices SET seen=1 WHERE user_id=? AND id<=?', (ctx['uid'], last))
        return {'ok': True}
