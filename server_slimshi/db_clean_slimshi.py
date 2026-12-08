"""Safe stale-data cleanup for the social server.

This module is intentionally standalone so it can be wired into the live API later
without touching the running database during development. The cleanup logic is:

1. Conservative about user deletion: only obvious test accounts or fully blank old
   zombie signups are purged, and any account with real save/pond/catch activity or
   recent presence is protected.
2. Idempotent: running it again yields zero or smaller deltas and never expands data.
3. Portable: every SQL statement issued by this module is checked against a small
   portability deny-list and can be translated by cloud_store_slimshi._sqlite_to_pg().
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import shutil
import tempfile
import time

try:
    from store_slimshi import Store
except ImportError:  # pragma: no cover - import path differs when loaded as a package
    from .store_slimshi import Store  # type: ignore


RESET_LEGACY_SPECIES = ('blackcarp', 'giant', 'bass')
RESET_SPECIES_BEFORE_TS = 1796720376.0
ACTIVE_TEST_GRACE_S = 600.0

_BOT_NAME_EXACT = {
    'test',
    'test1',
    'test2',
    'demo',
    'admin_test',
}

_BOT_NAME_PREFIXES = (
    'raidowner',
    'raidthief',
    'raider_',
    'riveralpha',
    'riverbravo',
    'stealtester',
    'e2e_',
    'smoke_',
    'autotest_',
)

_BOT_NKEY_PREFIXES = (
    'raldowner',
    'raldthlef',
    'raidowner',
    'raidthief',
    'rlveralpha',
    'rlverbravo',
    'riveralpha',
    'riverbravo',
    'stealtester',
    'autotest',
)

_TEST_NKEY_EXACT = {
    'test',
    'test1',
    'test2',
    'demo',
    'admin_test',
}

_TEST_NKEY_PREFIXES = (
    'test_',
    'qa_',
    'e2e_',
    'smoke_',
    'tmp_',
    'bot_',
    'bench_',
    'riveralpha',
    'riverbravo',
    'stealtester',
    'raider_',
    'autotest_',
)

_PROTECTED_CATCH_STATES = ('landed', 'lost')
_ALL_COUNT_TABLES = (
    'users',
    'sessions',
    'tickets',
    'catches',
    'pond',
    'carcasses',
    'raids',
    'dishes',
    'meals',
    'notices',
    'kin',
    'saves',
    'presence',
)

_SQL_DENY_PATTERNS = (
    ' PRAGMA ',
    ' AUTOINCREMENT ',
    ' RETURNING ',
    ' UPSERT ',
    ' LIMIT ',
    ' OFFSET ',
    ' INSERT OR ',
    ' ON CONFLICT ',
    ' WITHOUT ROWID ',
    ' GLOB ',
    ' ILIKE ',
    '::',
)

_RUNTIME_SQL = []


def _zero_counts():
    return {name: 0 for name in _ALL_COUNT_TABLES}


def _merge_counts(dst, src):
    for key, value in src.items():
        dst[key] = int(dst.get(key, 0) or 0) + int(value or 0)
    return dst


def _normalize_sql(sql):
    return ' ' + ' '.join((sql or '').strip().split()).upper() + ' '


def _assert_sql_portable(sql):
    norm = _normalize_sql(sql)
    for token in _SQL_DENY_PATTERNS:
        if token in norm:
            raise ValueError(f'Non-portable SQL token detected: {token.strip()} in {sql!r}')
    return sql


def _exec(db, sql, args=()):
    _assert_sql_portable(sql)
    _RUNTIME_SQL.append(' '.join(sql.strip().split()))
    return db.execute(sql, tuple(args))


def _rowcount(result):
    rc = getattr(result, 'rowcount', None)
    if rc is None or rc < 0:
        return 0
    return int(rc)


def _rows(result):
    if hasattr(result, 'fetchall'):
        return result.fetchall()
    return list(getattr(result, 'rows', ()) or ())


def _fetch_all(db, sql, args=()):
    return [dict(row) for row in _rows(_exec(db, sql, args))]


def _fetch_val(db, sql, args=(), default=0):
    raw_rows = _rows(_exec(db, sql, args))
    if not raw_rows:
        return default
    row = raw_rows[0]
    try:
        return row[0] if row[0] is not None else default
    except Exception:
        drow = dict(row)
        if not drow:
            return default
        first = next(iter(drow.values()))
        return first if first is not None else default


def _query_works(db, sql):
    try:
        _fetch_all(db, sql)
        return True
    except Exception:
        return False


def _table_has_presence(db):
    return _query_works(db, 'SELECT seen_at FROM presence WHERE 1 = 0')


def _presence_has_report_columns(db):
    return _query_works(db, 'SELECT report_at, report_json FROM presence WHERE 1 = 0')


def _looks_like_test_nkey(nkey):
    key = str(nkey or '').strip().lower()
    if not key:
        return False
    if key in _TEST_NKEY_EXACT:
        return True
    return any(key.startswith(prefix) for prefix in _TEST_NKEY_PREFIXES)


def _is_automated_bot_account(name, nkey=None):
    raw_name = str(name or '').strip().lower()
    if raw_name:
        if raw_name in _BOT_NAME_EXACT:
            return True
        if any(raw_name.startswith(prefix) for prefix in _BOT_NAME_PREFIXES):
            return True
    key = str(nkey or '').strip().lower()
    if key and any(key.startswith(prefix) for prefix in _BOT_NKEY_PREFIXES):
        return True
    return False


def _looks_like_test_account(name, nkey):
    return _is_automated_bot_account(name, nkey) or _looks_like_test_nkey(nkey)


def _placeholders(values):
    return ','.join('?' for _ in values)


def _append_in_clause(clauses, args, column, values):
    vals = list(dict.fromkeys(values or ()))
    if not vals:
        return
    clauses.append(f"{column} IN ({_placeholders(vals)})")
    args.extend(vals)


def _delete_by_conditions(db, table, clauses, args):
    if not clauses:
        return 0
    sql = f"DELETE FROM {table} WHERE " + ' OR '.join(clauses)
    return _rowcount(_exec(db, sql, args))


def _select_ids_by_conditions(db, table, clauses, args):
    if not clauses:
        return []
    sql = f"SELECT id FROM {table} WHERE " + ' OR '.join(clauses)
    rows = _fetch_all(db, sql, args)
    out = []
    for row in rows:
        if row.get('id') is not None:
            out.append(int(row['id']))
    return sorted(set(out))


def _load_user_summaries(db, with_presence):
    cols = [
        'u.id',
        'u.name',
        'u.nkey',
        'u.created',
        "COALESCE((SELECT COUNT(*) FROM saves s WHERE s.user_id = u.id), 0) AS save_count",
        "COALESCE((SELECT COUNT(*) FROM catches c WHERE c.user_id = u.id AND c.state IN ('landed', 'lost')), 0) AS catch_count",
        "COALESCE((SELECT COUNT(*) FROM pond p WHERE p.owner_id = u.id AND p.state = 'alive'), 0) AS alive_pond_count",
    ]
    if with_presence:
        cols.append("COALESCE((SELECT MAX(pr.seen_at) FROM presence pr WHERE pr.user_id = u.id), 0) AS seen_at")
    sql = 'SELECT ' + ', '.join(cols) + ' FROM users u'
    rows = _fetch_all(db, sql)
    if not with_presence:
        for row in rows:
            row['seen_at'] = 0
    return rows


def _purge_user_graph(db, user_ids, has_presence):
    counts = _zero_counts()
    if not user_ids:
        return counts

    catch_ids = _select_ids_by_conditions(
        db,
        'catches',
        [f"user_id IN ({_placeholders(user_ids)})"],
        tuple(user_ids),
    )
    pond_clauses, pond_args = [], []
    _append_in_clause(pond_clauses, pond_args, 'owner_id', user_ids)
    _append_in_clause(pond_clauses, pond_args, 'catcher_id', user_ids)
    _append_in_clause(pond_clauses, pond_args, 'catch_id', catch_ids)
    pond_ids = _select_ids_by_conditions(db, 'pond', pond_clauses, tuple(pond_args))

    stolen_clauses, stolen_args = [], []
    _append_in_clause(stolen_clauses, stolen_args, 'stolen_from', user_ids)
    if stolen_clauses:
        _exec(
            db,
            'UPDATE pond SET stolen_from = NULL WHERE ' + ' OR '.join(stolen_clauses),
            tuple(stolen_args),
        )

    dish_clauses, dish_args = [], []
    _append_in_clause(dish_clauses, dish_args, 'host_id', user_ids)
    _append_in_clause(dish_clauses, dish_args, 'eaten_by', user_ids)
    _append_in_clause(dish_clauses, dish_args, 'catch_id', catch_ids)
    dish_ids = _select_ids_by_conditions(db, 'dishes', dish_clauses, tuple(dish_args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'eater_id', user_ids)
    _append_in_clause(clauses, args, 'host_id', user_ids)
    _append_in_clause(clauses, args, 'dish_id', dish_ids)
    counts['meals'] += _delete_by_conditions(db, 'meals', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'host_id', user_ids)
    _append_in_clause(clauses, args, 'eaten_by', user_ids)
    _append_in_clause(clauses, args, 'id', dish_ids)
    counts['dishes'] += _delete_by_conditions(db, 'dishes', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'user_id', user_ids)
    counts['notices'] += _delete_by_conditions(db, 'notices', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'raider_id', user_ids)
    _append_in_clause(clauses, args, 'owner_id', user_ids)
    counts['raids'] += _delete_by_conditions(db, 'raids', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'holder_id', user_ids)
    _append_in_clause(clauses, args, 'victim_id', user_ids)
    _append_in_clause(clauses, args, 'pond_id', pond_ids)
    counts['carcasses'] += _delete_by_conditions(db, 'carcasses', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'id', pond_ids)
    counts['pond'] += _delete_by_conditions(db, 'pond', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'id', catch_ids)
    counts['catches'] += _delete_by_conditions(db, 'catches', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'user_id', user_ids)
    counts['tickets'] += _delete_by_conditions(db, 'tickets', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'user_id', user_ids)
    counts['sessions'] += _delete_by_conditions(db, 'sessions', clauses, tuple(args))

    if has_presence:
        clauses, args = [], []
        _append_in_clause(clauses, args, 'user_id', user_ids)
        counts['presence'] += _delete_by_conditions(db, 'presence', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'user_id', user_ids)
    counts['saves'] += _delete_by_conditions(db, 'saves', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'a', user_ids)
    _append_in_clause(clauses, args, 'b', user_ids)
    counts['kin'] += _delete_by_conditions(db, 'kin', clauses, tuple(args))

    clauses, args = [], []
    _append_in_clause(clauses, args, 'id', user_ids)
    counts['users'] += _delete_by_conditions(db, 'users', clauses, tuple(args))
    return counts


def _purge_stale_rows(db, now_ts, has_presence, has_presence_reports):
    counts = _zero_counts()

    counts['sessions'] += _rowcount(_exec(
        db,
        'DELETE FROM sessions '
        'WHERE expires < ? '
        'OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = sessions.user_id)',
        (now_ts,),
    ))

    counts['tickets'] += _rowcount(_exec(
        db,
        'DELETE FROM tickets '
        'WHERE created < ? '
        'OR state <> ? '
        'OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = tickets.user_id)',
        (now_ts - 7200, 'open'),
    ))

    counts['saves'] += _rowcount(_exec(
        db,
        'DELETE FROM saves '
        'WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = saves.user_id)',
    ))

    counts['kin'] += _rowcount(_exec(
        db,
        'DELETE FROM kin '
        'WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = kin.a) '
        'OR NOT EXISTS (SELECT 1 FROM users u2 WHERE u2.id = kin.b)',
    ))

    counts['notices'] += _rowcount(_exec(
        db,
        'DELETE FROM notices '
        'WHERE (seen = 1 AND at < ?) '
        'OR at < ? '
        'OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = notices.user_id)',
        (now_ts - (3 * 86400), now_ts - (14 * 86400)),
    ))

    counts['raids'] += _rowcount(_exec(
        db,
        'DELETE FROM raids '
        'WHERE at < ? '
        'OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = raids.raider_id) '
        'OR NOT EXISTS (SELECT 1 FROM users u2 WHERE u2.id = raids.owner_id)',
        (now_ts - (7 * 86400),),
    ))

    if has_presence:
        if has_presence_reports:
            counts['presence'] += _rowcount(_exec(
                db,
                'DELETE FROM presence '
                'WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = presence.user_id) '
                "OR (seen_at < ? AND COALESCE(report_at, 0) <= 0 AND COALESCE(report_json, '') = '')",
                (now_ts - (14 * 86400),),
            ))
        else:
            counts['presence'] += _rowcount(_exec(
                db,
                'DELETE FROM presence '
                'WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = presence.user_id) '
                'OR seen_at < ?',
                (now_ts - (14 * 86400),),
            ))

    _exec(
        db,
        'UPDATE pond SET catch_id = NULL '
        'WHERE catch_id IS NOT NULL '
        'AND EXISTS ('
        'SELECT 1 FROM catches c '
        'WHERE c.id = pond.catch_id '
        'AND c.species IN (?, ?, ?) '
        'AND c.at < ?'
        ')',
        (
            RESET_LEGACY_SPECIES[0],
            RESET_LEGACY_SPECIES[1],
            RESET_LEGACY_SPECIES[2],
            RESET_SPECIES_BEFORE_TS,
        ),
    )

    counts['catches'] += _rowcount(_exec(
        db,
        'DELETE FROM catches WHERE species IN (?, ?, ?) AND at < ?',
        (
            RESET_LEGACY_SPECIES[0],
            RESET_LEGACY_SPECIES[1],
            RESET_LEGACY_SPECIES[2],
            RESET_SPECIES_BEFORE_TS,
        ),
    ))

    counts['catches'] += _rowcount(_exec(
        db,
        'DELETE FROM catches '
        'WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = catches.user_id) '
        'OR (at < ? AND state NOT IN (?, ?))',
        (now_ts - 7200, _PROTECTED_CATCH_STATES[0], _PROTECTED_CATCH_STATES[1]),
    ))

    _exec(
        db,
        'UPDATE pond SET stolen_from = NULL '
        'WHERE stolen_from IS NOT NULL '
        'AND NOT EXISTS (SELECT 1 FROM users u3 WHERE u3.id = pond.stolen_from)',
    )

    counts['pond'] += _rowcount(_exec(
        db,
        'DELETE FROM pond '
        "WHERE (state IN (?, ?) AND COALESCE(gone_at, kept) < ?) "
        'OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = pond.owner_id) '
        'OR NOT EXISTS (SELECT 1 FROM users u2 WHERE u2.id = pond.catcher_id) '
        'OR (catch_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM catches c WHERE c.id = pond.catch_id))',
        ('released', 'dead', now_ts - 3600),
    ))

    counts['carcasses'] += _rowcount(_exec(
        db,
        'DELETE FROM carcasses '
        'WHERE sold IS NOT NULL '
        'OR at < ? '
        'OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = carcasses.holder_id) '
        'OR (victim_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u2 WHERE u2.id = carcasses.victim_id))',
        (now_ts - (3 * 86400),),
    ))

    counts['dishes'] += _rowcount(_exec(
        db,
        'DELETE FROM dishes '
        'WHERE (eaten_by IS NOT NULL AND COALESCE(eaten_at, at) < ?) '
        'OR at < ? '
        'OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = dishes.host_id) '
        'OR (eaten_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u2 WHERE u2.id = dishes.eaten_by)) '
        'OR NOT EXISTS (SELECT 1 FROM catches c WHERE c.id = dishes.catch_id)',
        (now_ts - 43200, now_ts - 86400),
    ))

    counts['meals'] += _rowcount(_exec(
        db,
        'DELETE FROM meals '
        'WHERE at < ? '
        'OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = meals.host_id) '
        'OR NOT EXISTS (SELECT 1 FROM users u2 WHERE u2.id = meals.eater_id) '
        'OR NOT EXISTS (SELECT 1 FROM dishes d WHERE d.id = meals.dish_id)',
        (now_ts - (7 * 86400),),
    ))

    return counts


def purge_stale_server_data(store, now_ts=None, aggressive_legacy=True):
    """Purge stale server-side data conservatively and return detailed stats."""
    now_ts = float(time.time() if now_ts is None else now_ts)
    user_cutoff = now_ts - (6 * 3600)
    online_cutoff = now_ts - 3600

    stats = {
        'now_ts': round(now_ts, 3),
        'aggressive_legacy': bool(aggressive_legacy),
        'ghost_users': {
            'deleted': 0,
            'explicit_pattern': 0,
            'stale_empty': 0,
            'protected_pattern_matches': 0,
            'ids': [],
            'nkeys': [],
        },
        'cascade_deleted': _zero_counts(),
        'stale_deleted': _zero_counts(),
        'total_deleted': _zero_counts(),
    }

    with store.tx() as db:
        has_presence = _table_has_presence(db)
        has_presence_reports = has_presence and _presence_has_report_columns(db)
        summaries = _load_user_summaries(db, with_presence=has_presence)

        delete_ids = []
        delete_nkeys = []
        for row in summaries:
            created_at = float(row.get('created') or 0)
            if created_at >= (now_ts - ACTIVE_TEST_GRACE_S):
                continue
            save_count = int(row.get('save_count') or 0)
            catch_count = int(row.get('catch_count') or 0)
            alive_pond_count = int(row.get('alive_pond_count') or 0)
            seen_at = float(row.get('seen_at') or 0)
            protected = (
                save_count > 0
                or catch_count > 0
                or alive_pond_count > 0
                or seen_at >= online_cutoff
            )
            u_name = row.get('name')
            u_nkey = row.get('nkey')
            automated_bot = bool(aggressive_legacy) and _is_automated_bot_account(u_name, u_nkey)
            explicit_pattern = bool(aggressive_legacy) and _looks_like_test_account(u_name, u_nkey)
            stale_empty = (
                created_at < user_cutoff
                and save_count == 0
                and catch_count == 0
                and alive_pond_count == 0
                and seen_at < online_cutoff
            )

            if automated_bot:
                delete_ids.append(int(row['id']))
                delete_nkeys.append(str(u_nkey or ''))
                stats['ghost_users']['explicit_pattern'] += 1
                continue
            if explicit_pattern and protected:
                stats['ghost_users']['protected_pattern_matches'] += 1
                continue
            if explicit_pattern and not protected:
                delete_ids.append(int(row['id']))
                delete_nkeys.append(str(u_nkey or ''))
                stats['ghost_users']['explicit_pattern'] += 1
                continue
            if stale_empty:
                delete_ids.append(int(row['id']))
                delete_nkeys.append(str(u_nkey or ''))
                stats['ghost_users']['stale_empty'] += 1

        if delete_ids:
            dedup_pairs = sorted({(uid, nkey) for uid, nkey in zip(delete_ids, delete_nkeys)})
            delete_ids = [uid for uid, _ in dedup_pairs]
            delete_nkeys = [nkey for _, nkey in dedup_pairs]
            stats['ghost_users']['deleted'] = len(delete_ids)
            stats['ghost_users']['ids'] = list(delete_ids)
            stats['ghost_users']['nkeys'] = list(delete_nkeys)
            stats['cascade_deleted'] = _purge_user_graph(db, delete_ids, has_presence=has_presence)

        stats['stale_deleted'] = _purge_stale_rows(
            db,
            now_ts=now_ts,
            has_presence=has_presence,
            has_presence_reports=has_presence_reports,
        )
        stats['total_deleted'] = _merge_counts(
            _merge_counts(_zero_counts(), stats['cascade_deleted']),
            stats['stale_deleted'],
        )

    return stats


def _assert_equal(actual, expected, message):
    if actual != expected:
        raise AssertionError(f'{message}: expected {expected!r}, got {actual!r}')


def _assert_true(condition, message):
    if not condition:
        raise AssertionError(message)


def _insert_user(db, name, nkey, created):
    res = _exec(
        db,
        'INSERT INTO users (name, nkey, salt, hash, iters, created) VALUES (?, ?, ?, ?, ?, ?)',
        (name, nkey, b'salt', b'hash', 120000, float(created)),
    )
    return int(getattr(res, 'lastrowid', 0) or 0)


def _self_test_store(tmpdir):
    store = Store(tmpdir, mode='sqlite-local')
    with store.tx() as db:
        try:
            _exec(
                db,
                'CREATE TABLE presence ('
                'user_id BIGINT PRIMARY KEY, '
                'seen_at DOUBLE PRECISION NOT NULL, '
                'spot TEXT, mode TEXT, report_json TEXT, '
                'report_at DOUBLE PRECISION NOT NULL DEFAULT 0)'
            )
        except Exception:
            pass
    return store


def _build_self_test_fixture(store, now_ts):
    with store.tx() as db:
        u_real = _insert_user(db, 'Real Player', 'real_player', now_ts - 86400)
        u_test = _insert_user(db, 'Smoke Bot', 'test1', now_ts - 86400)
        u_zombie = _insert_user(db, 'Old Signup', 'old_blank_001', now_ts - 86400)
        u_keep_pattern = _insert_user(db, 'Alice', 'test_keeper', now_ts - 86400)
        u_keep_recent = _insert_user(db, 'Bob', 'qa_recent', now_ts - 86400)

        _exec(
            db,
            'INSERT INTO saves (user_id, data, updated) VALUES (?, ?, ?)',
            (u_real, '{"coins": 99}', now_ts - 30),
        )
        _exec(
            db,
            'INSERT INTO saves (user_id, data, updated) VALUES (?, ?, ?)',
            (u_keep_pattern, '{"coins": 7}', now_ts - 60),
        )

        ticket_names = {
            'r1': 'tk_real_1',
            'r2': 'tk_real_2',
            'r3': 'tk_real_3',
            'r4': 'tk_real_4',
            'r5': 'tk_real_5',
            'r6': 'tk_real_6',
            'kp': 'tk_keep_pattern',
            'orphan': 'tk_orphan',
        }

        def add_catch(user_id, ticket, at_ts, state):
            res = _exec(
                db,
                'INSERT INTO catches (user_id, ticket, species, kg, cm, q, spot, mode, at, state, used) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (user_id, ticket, 'carp', 3.2, 55.0, 2, 'lake', 'float', at_ts, state, None),
            )
            return int(getattr(res, 'lastrowid', 0) or 0)

        c_real_keep = add_catch(u_real, ticket_names['r1'], now_ts - 100, 'landed')
        c_real_fresh_dish = add_catch(u_real, ticket_names['r2'], now_ts - 200, 'landed')
        c_real_old_eaten = add_catch(u_real, ticket_names['r3'], now_ts - 400, 'landed')
        c_real_old_stale = add_catch(u_real, ticket_names['r4'], now_ts - 500, 'landed')
        add_catch(u_real, ticket_names['r5'], now_ts - 600, 'lost')
        add_catch(u_real, ticket_names['r6'], now_ts - 9000, 'pending')
        c_keep_pattern = add_catch(u_keep_pattern, ticket_names['kp'], now_ts - 700, 'landed')
        add_catch(777777, ticket_names['orphan'], now_ts - 10000, 'pending')

        res = _exec(
            db,
            'INSERT INTO pond (owner_id, catcher_id, catch_id, species, kg, cm, q, kept, state, guarded, guard_at, stolen_from, gone_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (u_real, u_real, c_real_keep, 'carp', 3.2, 55.0, 2, now_ts - 90, 'alive', 0, 0, None, None),
        )
        int(getattr(res, 'lastrowid', 0) or 0)
        _exec(
            db,
            'INSERT INTO pond (owner_id, catcher_id, catch_id, species, kg, cm, q, kept, state, guarded, guard_at, stolen_from, gone_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (u_real, u_real, c_real_old_eaten, 'carp', 2.5, 48.0, 1, now_ts - 10000, 'released', 0, 0, None, now_ts - 9000),
        )
        res = _exec(
            db,
            'INSERT INTO pond (owner_id, catcher_id, catch_id, species, kg, cm, q, kept, state, guarded, guard_at, stolen_from, gone_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (u_real, u_real, c_real_old_stale, 'carp', 3.1, 52.0, 2, now_ts - 4000, 'dead', 0, 0, None, now_ts - 1200),
        )
        pond_dead_recent = int(getattr(res, 'lastrowid', 0) or 0)
        res = _exec(
            db,
            'INSERT INTO pond (owner_id, catcher_id, catch_id, species, kg, cm, q, kept, state, guarded, guard_at, stolen_from, gone_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (u_real, u_real, c_keep_pattern, 'trout', 2.1, 44.0, 1, now_ts - 15000, 'dead', 0, 0, None, now_ts - 9000),
        )
        pond_dead_old = int(getattr(res, 'lastrowid', 0) or 0)
        _exec(
            db,
            'INSERT INTO pond (owner_id, catcher_id, catch_id, species, kg, cm, q, kept, state, guarded, guard_at, stolen_from, gone_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (999999, 999999, None, 'ghost', 1.1, 30.0, 1, now_ts - 2000, 'alive', 0, 0, None, None),
        )

        res = _exec(
            db,
            'INSERT INTO dishes (host_id, catch_id, kitchen, stars, species, kg, at, eaten_by, eaten_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (u_real, c_real_fresh_dish, 'pan', 3, 'carp', 3.2, now_ts - 100, None, None),
        )
        dish_fresh = int(getattr(res, 'lastrowid', 0) or 0)
        res = _exec(
            db,
            'INSERT INTO dishes (host_id, catch_id, kitchen, stars, species, kg, at, eaten_by, eaten_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (u_real, c_real_old_eaten, 'soup', 2, 'carp', 2.5, now_ts - 50000, u_real, now_ts - 49000),
        )
        dish_eaten_old = int(getattr(res, 'lastrowid', 0) or 0)
        res = _exec(
            db,
            'INSERT INTO dishes (host_id, catch_id, kitchen, stars, species, kg, at, eaten_by, eaten_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (u_real, c_real_old_stale, 'grill', 1, 'carp', 3.1, now_ts - 90000, None, None),
        )
        int(getattr(res, 'lastrowid', 0) or 0)

        _exec(
            db,
            'INSERT INTO meals (eater_id, host_id, dish_id, hearts, at) VALUES (?, ?, ?, ?, ?)',
            (u_keep_pattern, u_real, dish_fresh, 2.5, now_ts - 500),
        )
        _exec(
            db,
            'INSERT INTO meals (eater_id, host_id, dish_id, hearts, at) VALUES (?, ?, ?, ?, ?)',
            (u_real, u_real, dish_eaten_old, 1.0, now_ts - (8 * 86400)),
        )

        _exec(
            db,
            'INSERT INTO notices (user_id, at, kind, data, seen) VALUES (?, ?, ?, ?, ?)',
            (u_real, now_ts - 100, 'fresh', '{}', 0),
        )
        _exec(
            db,
            'INSERT INTO notices (user_id, at, kind, data, seen) VALUES (?, ?, ?, ?, ?)',
            (u_real, now_ts - (4 * 86400), 'seen-old', '{}', 1),
        )
        _exec(
            db,
            'INSERT INTO notices (user_id, at, kind, data, seen) VALUES (?, ?, ?, ?, ?)',
            (u_real, now_ts - (15 * 86400), 'ancient', '{}', 0),
        )
        _exec(
            db,
            'INSERT INTO notices (user_id, at, kind, data, seen) VALUES (?, ?, ?, ?, ?)',
            (u_test, now_ts - 1000, 'ghost', '{}', 0),
        )
        _exec(
            db,
            'INSERT INTO notices (user_id, at, kind, data, seen) VALUES (?, ?, ?, ?, ?)',
            (u_zombie, now_ts - 1000, 'zombie', '{}', 0),
        )

        _exec(
            db,
            'INSERT INTO sessions (tok, user_id, created, expires) VALUES (?, ?, ?, ?)',
            ('sess-real-keep', u_real, now_ts - 60, now_ts + 3600),
        )
        _exec(
            db,
            'INSERT INTO sessions (tok, user_id, created, expires) VALUES (?, ?, ?, ?)',
            ('sess-real-expired', u_real, now_ts - 7200, now_ts - 1),
        )
        _exec(
            db,
            'INSERT INTO sessions (tok, user_id, created, expires) VALUES (?, ?, ?, ?)',
            ('sess-orphan', 999999, now_ts - 10, now_ts + 3600),
        )
        _exec(
            db,
            'INSERT INTO sessions (tok, user_id, created, expires) VALUES (?, ?, ?, ?)',
            ('sess-test', u_test, now_ts - 10, now_ts + 3600),
        )
        _exec(
            db,
            'INSERT INTO sessions (tok, user_id, created, expires) VALUES (?, ?, ?, ?)',
            ('sess-zombie', u_zombie, now_ts - 10, now_ts + 3600),
        )

        _exec(
            db,
            'INSERT INTO tickets (id, user_id, species, kg, cm, q, spot, mode, created, state) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ('ticket-keep-open', u_real, 'carp', 1.1, 30.0, 1, 'lake', 'float', now_ts - 30, 'open'),
        )
        _exec(
            db,
            'INSERT INTO tickets (id, user_id, species, kg, cm, q, spot, mode, created, state) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ('ticket-old-open', u_real, 'carp', 1.1, 30.0, 1, 'lake', 'float', now_ts - 8000, 'open'),
        )
        _exec(
            db,
            'INSERT INTO tickets (id, user_id, species, kg, cm, q, spot, mode, created, state) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ('ticket-landed', u_real, 'carp', 1.1, 30.0, 1, 'lake', 'float', now_ts - 20, 'landed'),
        )
        _exec(
            db,
            'INSERT INTO tickets (id, user_id, species, kg, cm, q, spot, mode, created, state) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ('ticket-test', u_test, 'carp', 1.1, 30.0, 1, 'lake', 'float', now_ts - 20, 'open'),
        )
        _exec(
            db,
            'INSERT INTO tickets (id, user_id, species, kg, cm, q, spot, mode, created, state) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ('ticket-zombie', u_zombie, 'carp', 1.1, 30.0, 1, 'lake', 'float', now_ts - 20, 'open'),
        )

        _exec(
            db,
            'INSERT INTO raids (raider_id, owner_id, kind, n, at) VALUES (?, ?, ?, ?, ?)',
            (u_keep_pattern, u_real, 'steal', 1, now_ts - 300),
        )
        _exec(
            db,
            'INSERT INTO raids (raider_id, owner_id, kind, n, at) VALUES (?, ?, ?, ?, ?)',
            (u_real, u_keep_pattern, 'steal', 1, now_ts - (8 * 86400)),
        )

        _exec(
            db,
            'INSERT INTO carcasses (holder_id, victim_id, pond_id, species, kg, q, price, at, sold) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (u_real, u_real, pond_dead_recent, 'carp', 3.1, 2, 120, now_ts - 900, None),
        )
        _exec(
            db,
            'INSERT INTO carcasses (holder_id, victim_id, pond_id, species, kg, q, price, at, sold) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            (u_real, u_real, pond_dead_old, 'trout', 2.1, 1, 90, now_ts - 2000, now_ts - 100),
        )

        _exec(
            db,
            'INSERT INTO presence (user_id, seen_at, spot, mode, report_json, report_at) VALUES (?, ?, ?, ?, ?, ?)',
            (u_keep_recent, now_ts - 120, 'lake', 'float', '', 0),
        )
        _exec(
            db,
            'INSERT INTO presence (user_id, seen_at, spot, mode, report_json, report_at) VALUES (?, ?, ?, ?, ?, ?)',
            (u_keep_pattern, now_ts - (15 * 86400), 'lake', 'float', '{"species":"carp"}', now_ts - (15 * 86400)),
        )
        _exec(
            db,
            'INSERT INTO presence (user_id, seen_at, spot, mode, report_json, report_at) VALUES (?, ?, ?, ?, ?, ?)',
            (u_real, now_ts - (15 * 86400), 'lake', 'float', '', 0),
        )
        _exec(
            db,
            'INSERT INTO presence (user_id, seen_at, spot, mode, report_json, report_at) VALUES (?, ?, ?, ?, ?, ?)',
            (999999, now_ts - 10, 'lake', 'float', '', 0),
        )
        _exec(
            db,
            'INSERT INTO presence (user_id, seen_at, spot, mode, report_json, report_at) VALUES (?, ?, ?, ?, ?, ?)',
            (u_test, now_ts - 10000, 'lake', 'float', '', 0),
        )

        _exec(
            db,
            'INSERT INTO kin (a, b, points) VALUES (?, ?, ?)',
            (min(u_real, u_test), max(u_real, u_test), 3.0),
        )
        _exec(
            db,
            'INSERT INTO kin (a, b, points) VALUES (?, ?, ?)',
            (min(u_real, u_keep_pattern), max(u_real, u_keep_pattern), 5.0),
        )

    return {
        'u_real': u_real,
        'u_test': u_test,
        'u_zombie': u_zombie,
        'u_keep_pattern': u_keep_pattern,
        'u_keep_recent': u_keep_recent,
        'dish_fresh': dish_fresh,
    }


def _verify_sql_translation():
    try:
        from cloud_store_slimshi import _sqlite_to_pg
    except ImportError:  # pragma: no cover - import path differs when loaded as a package
        from .cloud_store_slimshi import _sqlite_to_pg  # type: ignore

    _assert_true(bool(_RUNTIME_SQL), 'No cleanup SQL statements were captured')
    for sql in _RUNTIME_SQL:
        _assert_sql_portable(sql)
        translated, _ = _sqlite_to_pg(sql)
        _assert_true(isinstance(translated, str) and translated.strip(), f'Could not translate SQL: {sql}')


def _run_extended_self_test(tmp_root, now_ts):
    tmpdir = tempfile.mkdtemp(prefix='db-clean-ext-slimshi-', dir=str(tmp_root))
    try:
        store = _self_test_store(tmpdir)
        with store.tx() as db:
            u_real = _insert_user(db, 'Real Angler', 'realangler', now_ts - 86400)
            u_raid_bot = _insert_user(db, 'RaidOwner660198', 'raldowner66olgb', now_ts - 86400)
            u_test_bot = _insert_user(db, 'test', 'test', now_ts - 86400)
            u_live_bot = _insert_user(db, 'RiverAlpha', 'rlveralpha', now_ts - 120)

            _exec(db, 'INSERT INTO saves (user_id, data, updated) VALUES (?, ?, ?)', (u_real, '{"xp":10}', now_ts - 20))
            _exec(db, 'INSERT INTO saves (user_id, data, updated) VALUES (?, ?, ?)', (u_raid_bot, '{"xp":5}', now_ts - 20))
            _exec(db, 'INSERT INTO saves (user_id, data, updated) VALUES (?, ?, ?)', (u_test_bot, '{"xp":5}', now_ts - 20))
            _exec(db, 'INSERT INTO saves (user_id, data, updated) VALUES (?, ?, ?)', (888881, '{"xp":1}', now_ts - 20))

            old_ts = RESET_SPECIES_BEFORE_TS - 500.0
            c_old_bc = int(_exec(
                db,
                'INSERT INTO catches (user_id, ticket, species, kg, cm, q, spot, mode, at, state, used) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (u_real, 'tk_old_bc', 'blackcarp', 28.5, 130.0, 75, 'surge', 'tai', old_ts, 'landed', 'pond'),
            ).lastrowid or 0)
            _exec(
                db,
                'INSERT INTO catches (user_id, ticket, species, kg, cm, q, spot, mode, at, state, used) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (u_real, 'tk_old_giant', 'giant', 52.0, 165.0, 88, 'surge', 'tai', old_ts, 'landed', None),
            )
            _exec(
                db,
                'INSERT INTO catches (user_id, ticket, species, kg, cm, q, spot, mode, at, state, used) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (u_real, 'tk_old_bass', 'bass', 4.2, 60.0, 95, 'reservoir', 'lure', old_ts, 'landed', None),
            )
            _exec(
                db,
                'INSERT INTO catches (user_id, ticket, species, kg, cm, q, spot, mode, at, state, used) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (u_real, 'tk_new_bass', 'bass', 2.4, 48.0, 62, 'reservoir', 'lure', now_ts - 40, 'landed', None),
            )
            _exec(
                db,
                'INSERT INTO catches (user_id, ticket, species, kg, cm, q, spot, mode, at, state, used) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (u_raid_bot, 'tk_bot_1', 'carp', 3.3, 57.8, 41, 'reservoir', 'tai', now_ts - 300, 'landed', 'pond'),
            )
            _exec(
                db,
                'INSERT INTO catches (user_id, ticket, species, kg, cm, q, spot, mode, at, state, used) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (u_test_bot, 'tk_bot_2', 'tilapia', 0.3, 22.0, 30, 'ditch', 'tai', now_ts - 300, 'landed', None),
            )
            _exec(
                db,
                'INSERT INTO catches (user_id, ticket, species, kg, cm, q, spot, mode, at, state, used) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (888882, 'tk_orphan_landed', 'carp', 4.1, 61.0, 50, 'reservoir', 'tai', now_ts - 50, 'landed', None),
            )

            p_keep_alive = int(_exec(
                db,
                'INSERT INTO pond (owner_id, catcher_id, catch_id, species, kg, cm, q, kept, state, guarded, guard_at, stolen_from, gone_at) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (u_real, u_real, c_old_bc, 'blackcarp', 28.5, 130.0, 75, old_ts + 5, 'alive', 1, old_ts + 5, 888883, None),
            ).lastrowid or 0)
            _exec(
                db,
                'INSERT INTO pond (owner_id, catcher_id, catch_id, species, kg, cm, q, kept, state, guarded, guard_at, stolen_from, gone_at) '
                'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (u_raid_bot, u_raid_bot, None, 'carp', 3.3, 57.8, 41, now_ts - 200, 'alive', 0, 0, None, None),
            )

            _exec(db, 'INSERT INTO tickets (id, user_id, species, kg, cm, q, spot, mode, created, state) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                  ('tk-orphan-open', 888884, 'carp', 2.0, 45.0, 40, 'reservoir', 'tai', now_ts - 10, 'open'))
            d_orphan = int(_exec(
                db,
                'INSERT INTO dishes (host_id, catch_id, kitchen, stars, species, kg, at, eaten_by, eaten_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                (888885, 999991, 'pan', 4, 'carp', 2.0, now_ts - 10, None, None),
            ).lastrowid or 0)
            _exec(db, 'INSERT INTO meals (eater_id, host_id, dish_id, hearts, at) VALUES (?, ?, ?, ?, ?)',
                  (u_real, 888885, d_orphan, 4.0, now_ts - 5))
            _exec(db, 'INSERT INTO raids (raider_id, owner_id, kind, n, at) VALUES (?, ?, ?, ?, ?)',
                  (888886, u_real, 'steal', 1, now_ts - 5))
            _exec(db, 'INSERT INTO carcasses (holder_id, victim_id, pond_id, species, kg, q, price, at, sold) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                  (888887, u_real, 999992, 'carp', 2.0, 40, 100, now_ts - 5, None))
            _exec(db, 'INSERT INTO notices (user_id, at, kind, data, seen) VALUES (?, ?, ?, ?, ?)',
                  (888888, now_ts - 5, 'stolen', '{}', 0))
            _exec(db, 'INSERT INTO kin (a, b, points) VALUES (?, ?, ?)', (u_real, 888889, 10.0))
            _exec(db, 'INSERT INTO presence (user_id, seen_at, spot, mode, report_json, report_at) VALUES (?, ?, ?, ?, ?, ?)',
                  (u_raid_bot, now_ts - 2, 'reservoir', 'tai', '', 0))

        _RUNTIME_SQL[:] = []
        ext_stats = purge_stale_server_data(store, now_ts=now_ts, aggressive_legacy=True)
        _verify_sql_translation()

        _assert_equal(store.val('SELECT COUNT(*) FROM users WHERE id=?', (u_raid_bot,), 0), 0, 'RaidOwner bot should be purged')
        _assert_equal(store.val('SELECT COUNT(*) FROM users WHERE id=?', (u_test_bot,), 0), 0, 'test bot should be purged')
        _assert_equal(store.val('SELECT COUNT(*) FROM users WHERE id=?', (u_live_bot,), 0), 1, 'active <600s test account should survive')
        _assert_equal(store.val('SELECT COUNT(*) FROM users WHERE id=?', (u_real,), 0), 1, 'real user should survive')
        _assert_equal(store.val('SELECT COUNT(*) FROM catches', (), 0), 1, 'only post-cutoff real catch should remain')
        _assert_equal(store.val("SELECT COUNT(*) FROM catches WHERE species='bass'", (), 0), 1, 'post-cutoff bass should remain')
        _assert_equal(store.val('SELECT COUNT(*) FROM pond', (), 0), 1, 'real alive pond fish should remain')
        pond_row = store.one('SELECT catch_id, stolen_from, state FROM pond WHERE id=?', (p_keep_alive,))
        _assert_equal(pond_row, {'catch_id': None, 'stolen_from': None, 'state': 'alive'}, 'pond catch_id and stolen_from should be nulled cleanly')
        for tbl in ('tickets', 'dishes', 'meals', 'raids', 'carcasses', 'notices', 'kin', 'presence'):
            _assert_equal(store.val(f'SELECT COUNT(*) FROM {tbl}', (), 0), 0, f'orphan rows in {tbl} should be 0')
        _assert_equal(store.val('SELECT COUNT(*) FROM saves', (), 0), 1, 'orphan and bot saves should be cleaned')

        _RUNTIME_SQL[:] = []
        ext_second = purge_stale_server_data(store, now_ts=now_ts, aggressive_legacy=True)
        _verify_sql_translation()
        _assert_true(
            all(int(v or 0) == 0 for v in ext_second['total_deleted'].values()),
            'extended second pass should be idempotent',
        )

        try:
            from api_slimshi import Api
        except ImportError:
            from .api_slimshi import Api  # type: ignore
        api = Api(store)
        sync_out = api._sync_public_career_from_save(
            u_real,
            {
                'dex': {
                    'blackcarp': {'count': 4, 'bestKg': 35.0, 'bestCm': 140.0},
                    'giant': {'count': 2, 'bestKg': 55.0, 'bestCm': 168.0},
                    'bass': {'count': 5, 'bestKg': 4.1, 'bestCm': 59.0},
                    'carp': {'count': 2, 'bestKg': 3.2, 'bestCm': 57.0},
                }
            },
        )
        _assert_equal(sync_out['species'], 1, 'only carp should be synced from legacy save dex')
        _assert_equal(store.val("SELECT COUNT(*) FROM catches WHERE species IN ('blackcarp', 'giant')", (), 0), 0, 'legacy blackcarp/giant must not re-backfill')
        _assert_equal(store.val("SELECT COUNT(*) FROM catches WHERE species='bass'", (), 0), 1, 'legacy bass must not re-backfill extra rows')
        _assert_equal(store.val("SELECT COUNT(*) FROM catches WHERE species='carp'", (), 0), 2, 'carp dex backfill should still work')
        return ext_stats
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


def run_self_test():
    now_ts = 2_000_000_000.0
    tmp_root = Path(__file__).resolve().parent.parent / 'tmp_work_slimshi'
    created_root = not tmp_root.exists()
    tmp_root.mkdir(parents=True, exist_ok=True)
    tmpdir = tempfile.mkdtemp(prefix='db-clean-slimshi-', dir=str(tmp_root))
    try:
        store = _self_test_store(tmpdir)
        ids = _build_self_test_fixture(store, now_ts)

        _RUNTIME_SQL[:] = []
        stats = purge_stale_server_data(store, now_ts=now_ts, aggressive_legacy=True)
        _verify_sql_translation()

        _assert_equal(stats['ghost_users']['deleted'], 2, 'ghost account deletion count mismatch')
        _assert_equal(stats['ghost_users']['explicit_pattern'], 1, 'explicit-pattern deletion count mismatch')
        _assert_equal(stats['ghost_users']['stale_empty'], 1, 'stale-empty deletion count mismatch')
        _assert_equal(stats['ghost_users']['protected_pattern_matches'], 2, 'protected pattern match count mismatch')
        _assert_equal(set(stats['ghost_users']['nkeys']), {'test1', 'old_blank_001'}, 'deleted account keys mismatch')
        _assert_equal(stats['total_deleted']['users'], 2, 'user row deletion count mismatch')

        real_id = ids['u_real']
        keep_pattern_id = ids['u_keep_pattern']
        keep_recent_id = ids['u_keep_recent']
        test_id = ids['u_test']
        zombie_id = ids['u_zombie']

        _assert_equal(store.val('SELECT COUNT(*) FROM users', (), 0), 3, 'remaining user count mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM users WHERE id=?', (test_id,), 0), 0, 'test user still exists')
        _assert_equal(store.val('SELECT COUNT(*) FROM users WHERE id=?', (zombie_id,), 0), 0, 'zombie user still exists')
        _assert_equal(store.val('SELECT COUNT(*) FROM users WHERE id=?', (real_id,), 0), 1, 'real user missing')
        _assert_equal(store.val('SELECT COUNT(*) FROM users WHERE id=?', (keep_pattern_id,), 0), 1, 'protected test-pattern user missing')
        _assert_equal(store.val('SELECT COUNT(*) FROM users WHERE id=?', (keep_recent_id,), 0), 1, 'recent-online user missing')

        _assert_equal(
            store.val("SELECT COUNT(*) FROM catches WHERE user_id=? AND state IN ('landed', 'lost')", (real_id,), 0),
            5,
            'real career catches changed',
        )
        _assert_equal(
            store.val("SELECT COUNT(*) FROM catches WHERE user_id=? AND state IN ('landed', 'lost')", (keep_pattern_id,), 0),
            1,
            'protected pattern user catches changed',
        )
        _assert_equal(
            store.val("SELECT COUNT(*) FROM catches WHERE state NOT IN ('landed', 'lost')", (), 0),
            0,
            'temporary catches were not fully cleaned',
        )

        _assert_equal(store.val("SELECT COUNT(*) FROM pond WHERE state='alive'", (), 0), 1, 'alive pond rows changed')
        _assert_equal(store.val("SELECT COUNT(*) FROM pond WHERE state='dead'", (), 0), 1, 'dead recent pond row changed')
        _assert_equal(store.val('SELECT COUNT(*) FROM dishes', (), 0), 1, 'dish cleanup mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM meals', (), 0), 1, 'meal cleanup mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM notices', (), 0), 1, 'notice cleanup mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM sessions', (), 0), 1, 'session cleanup mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM tickets', (), 0), 1, 'ticket cleanup mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM raids', (), 0), 1, 'raid cleanup mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM carcasses', (), 0), 1, 'carcass cleanup mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM presence', (), 0), 2, 'presence cleanup mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM kin', (), 0), 1, 'kin cleanup mismatch')
        _assert_equal(store.val('SELECT COUNT(*) FROM saves', (), 0), 2, 'save cleanup mismatch')

        _RUNTIME_SQL[:] = []
        stats_second = purge_stale_server_data(store, now_ts=now_ts, aggressive_legacy=True)
        _verify_sql_translation()
        _assert_equal(stats_second['ghost_users']['deleted'], 0, 'second pass should not delete users')
        _assert_true(
            all(int(v or 0) == 0 for v in stats_second['total_deleted'].values()),
            'second pass should be fully idempotent',
        )

        ext_stats = _run_extended_self_test(tmp_root, now_ts)

        return {
            'ok': True,
            'first_run': stats,
            'second_run': stats_second,
            'extended_run': ext_stats,
        }
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)
        if created_root:
            try:
                tmp_root.rmdir()
            except OSError:
                pass


def main(argv=None):
    parser = argparse.ArgumentParser(description='Safe stale-data cleanup self-test')
    parser.add_argument('--self-test', action='store_true', help='run the isolated SQLite self-test')
    args = parser.parse_args(argv)
    if not args.self_test:
        parser.print_help()
        return 0
    result = run_self_test()
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
