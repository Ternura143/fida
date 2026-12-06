"""Cloud database adapters for Fida Social API (Vercel Neon Postgres / Turso libSQL / Local SQLite).

Priority order:
  1. POSTGRES_URL or DATABASE_URL -> PgStore (Vercel Marketplace Neon / Supabase / standard Postgres)
  2. TURSO_DATABASE_URL           -> TursoStore (Turso libSQL HTTP v2 pipeline, zero pip deps)
  3. Local / VPS                  -> Store (local SQLite in server_slimshi/data_slimshi)
  4. On Vercel with no DB env var -> returns None unless FIDA_VERCEL_DEMO_DB=1 (so static mode stays clean
     and never silently loses player accounts on serverless cold starts).
"""
import base64
import json
import os
import re
import urllib.request
from contextlib import contextmanager

from store_slimshi import SCHEMA, Store


class FlexRow:
    """Supports both dict-key access (row['id']), positional index (row[0]), and dict(row)."""
    __slots__ = ('_cols', '_vals', '_map')

    def __init__(self, cols, vals):
        self._cols = tuple(cols)
        self._vals = tuple(vals)
        self._map = dict(zip(self._cols, self._vals))

    def __getitem__(self, key):
        if isinstance(key, int):
            return self._vals[key]
        return self._map[key]

    def get(self, key, default=None):
        return self._map.get(key, default)

    def keys(self):
        return self._cols

    def items(self):
        return self._map.items()

    def __iter__(self):
        return iter(self._cols)

    def __contains__(self, key):
        return key in self._map


class ExecResult:
    __slots__ = ('rows', 'lastrowid', 'rowcount')

    def __init__(self, rows=(), lastrowid=None, rowcount=0):
        self.rows = list(rows)
        self.lastrowid = lastrowid
        self.rowcount = rowcount

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return list(self.rows)


# ====================================================================
# 1. Vercel Postgres / Neon Adapter (psycopg v3)
# ====================================================================

PG_SCHEMA = [
    """CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, nkey TEXT NOT NULL UNIQUE,
      salt BYTEA NOT NULL, hash BYTEA NOT NULL, iters INTEGER NOT NULL, created DOUBLE PRECISION NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS sessions (
      tok TEXT PRIMARY KEY, user_id BIGINT NOT NULL, created DOUBLE PRECISION NOT NULL, expires DOUBLE PRECISION NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)",
    """CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY, user_id BIGINT NOT NULL, species TEXT NOT NULL, kg DOUBLE PRECISION NOT NULL,
      cm DOUBLE PRECISION NOT NULL, q INTEGER NOT NULL, spot TEXT NOT NULL, mode TEXT NOT NULL,
      created DOUBLE PRECISION NOT NULL, state TEXT NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS tickets_user ON tickets(user_id, created)",
    """CREATE TABLE IF NOT EXISTS catches (
      id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL, ticket TEXT NOT NULL UNIQUE, species TEXT NOT NULL,
      kg DOUBLE PRECISION NOT NULL, cm DOUBLE PRECISION NOT NULL, q INTEGER NOT NULL, spot TEXT NOT NULL,
      mode TEXT NOT NULL, at DOUBLE PRECISION NOT NULL, state TEXT NOT NULL, used TEXT)""",
    "CREATE INDEX IF NOT EXISTS catches_user ON catches(user_id, state, at)",
    "CREATE INDEX IF NOT EXISTS catches_at ON catches(state, at)",
    """CREATE TABLE IF NOT EXISTS pond (
      id BIGSERIAL PRIMARY KEY, owner_id BIGINT NOT NULL, catcher_id BIGINT NOT NULL, catch_id BIGINT,
      species TEXT NOT NULL, kg DOUBLE PRECISION NOT NULL, cm DOUBLE PRECISION NOT NULL, q INTEGER NOT NULL,
      kept DOUBLE PRECISION NOT NULL, state TEXT NOT NULL, guarded INTEGER NOT NULL DEFAULT 0,
      guard_at DOUBLE PRECISION NOT NULL DEFAULT 0, stolen_from BIGINT, gone_at DOUBLE PRECISION)""",
    "CREATE INDEX IF NOT EXISTS pond_owner ON pond(owner_id, state)",
    """CREATE TABLE IF NOT EXISTS carcasses (
      id BIGSERIAL PRIMARY KEY, holder_id BIGINT NOT NULL, victim_id BIGINT NOT NULL, pond_id BIGINT NOT NULL UNIQUE,
      species TEXT NOT NULL, kg DOUBLE PRECISION NOT NULL, q INTEGER NOT NULL, price INTEGER NOT NULL,
      at DOUBLE PRECISION NOT NULL, sold DOUBLE PRECISION)""",
    """CREATE TABLE IF NOT EXISTS raids (
      id BIGSERIAL PRIMARY KEY, raider_id BIGINT NOT NULL, owner_id BIGINT NOT NULL, kind TEXT NOT NULL,
      n INTEGER NOT NULL, at DOUBLE PRECISION NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS raids_pair ON raids(raider_id, owner_id, at)",
    "CREATE INDEX IF NOT EXISTS raids_owner ON raids(owner_id, at)",
    """CREATE TABLE IF NOT EXISTS dishes (
      id BIGSERIAL PRIMARY KEY, host_id BIGINT NOT NULL, catch_id BIGINT NOT NULL UNIQUE, kitchen TEXT NOT NULL,
      stars INTEGER NOT NULL, species TEXT NOT NULL, kg DOUBLE PRECISION NOT NULL, at DOUBLE PRECISION NOT NULL,
      eaten_by BIGINT, eaten_at DOUBLE PRECISION)""",
    "CREATE INDEX IF NOT EXISTS dishes_host ON dishes(host_id, eaten_by)",
    """CREATE TABLE IF NOT EXISTS kin (
      a BIGINT NOT NULL, b BIGINT NOT NULL, points DOUBLE PRECISION NOT NULL, PRIMARY KEY (a, b))""",
    """CREATE TABLE IF NOT EXISTS meals (
      id BIGSERIAL PRIMARY KEY, eater_id BIGINT NOT NULL, host_id BIGINT NOT NULL, dish_id BIGINT NOT NULL,
      hearts DOUBLE PRECISION NOT NULL, at DOUBLE PRECISION NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS meals_eater ON meals(eater_id, at)",
    """CREATE TABLE IF NOT EXISTS notices (
      id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL, at DOUBLE PRECISION NOT NULL, kind TEXT NOT NULL,
      data TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0)""",
    "CREATE INDEX IF NOT EXISTS notices_user ON notices(user_id, id)",
]

_AUTO_ID_TABLES = {'users', 'catches', 'pond', 'carcasses', 'raids', 'dishes', 'meals', 'notices'}


def _sqlite_to_pg(sql):
    """Translate api_slimshi.py's SQLite idioms into standard PostgreSQL."""
    s = sql.strip()
    # 1. SQLite bare-column MAX(kg) leaderboard query -> DISTINCT ON (user_id)
    s = re.sub(
        r"SELECT\s+user_id,\s*MAX\(kg\)\s+v,\s*species,\s*cm\s+FROM\s+catches\s+WHERE\s+([^\n]+?)\s+GROUP\s+BY\s+user_id",
        r"SELECT DISTINCT ON (user_id) user_id, kg AS v, species, cm FROM catches WHERE \1 ORDER BY user_id, kg DESC, id ASC",
        s,
        flags=re.I,
    )
    # 2. SQLite boolean SUM(...) expressions -> SUM(CASE WHEN ... THEN 1 ELSE 0 END)
    s = s.replace("SUM(state='landed')", "SUM(CASE WHEN state='landed' THEN 1 ELSE 0 END)")
    s = s.replace("SUM(state='lost')", "SUM(CASE WHEN state='lost' THEN 1 ELSE 0 END)")
    s = s.replace("SUM(kind='steal' AND at>=?)", "SUM(CASE WHEN kind='steal' AND at>=? THEN 1 ELSE 0 END)")
    # 3. Scalar MIN(a, b) in kin upsert -> LEAST(...)
    s = s.replace("VALUES (?,?,MIN(?,?))", "VALUES (?,?,LEAST(?,?))")
    s = s.replace("SET points=MIN(?, points+excluded.points)", "SET points=LEAST(?, kin.points+EXCLUDED.points)")
    # 4. Parameter placeholders: ? -> %s
    s = s.replace('?', '%s')
    # 5. Append RETURNING id on auto-increment INSERTs so .lastrowid works identically
    m = re.match(r'^INSERT\s+INTO\s+(\w+)\b', s, flags=re.I)
    returning_id = False
    if m and m.group(1).lower() in _AUTO_ID_TABLES and 'RETURNING' not in s.upper():
        s = s.rstrip(';') + ' RETURNING id'
        returning_id = True
    return s, returning_id


class _PgTx:
    def __init__(self, conn):
        self.conn = conn

    def execute(self, sql, args=()):
        pg_sql, ret_id = _sqlite_to_pg(sql)
        with self.conn.cursor() as cur:
            cur.execute(pg_sql, tuple(args))
            rowcount = cur.rowcount if cur.rowcount is not None and cur.rowcount >= 0 else 0
            if ret_id:
                r = cur.fetchone()
                return ExecResult((), lastrowid=r[0] if r else None, rowcount=rowcount)
            if cur.description:
                cols = [d.name for d in cur.description]
                raw_rows = cur.fetchall()
                rows = [
                    FlexRow(cols, [bytes(v) if isinstance(v, memoryview) else v for v in rr])
                    for rr in raw_rows
                ]
                return ExecResult(rows, rowcount=rowcount)
            return ExecResult((), rowcount=rowcount)


class PgStore:
    def __init__(self, dsn):
        import psycopg
        self._psycopg = psycopg
        self.dsn = dsn
        self._inited = False
        self._ensure_schema()

    def _connect(self):
        return self._psycopg.connect(self.dsn, autocommit=False)

    def _ensure_schema(self):
        if self._inited:
            return
        with self._connect() as conn:
            with conn.cursor() as cur:
                for stmt in PG_SCHEMA:
                    cur.execute(stmt)
            conn.commit()
        self._inited = True

    @contextmanager
    def tx(self):
        self._ensure_schema()
        with self._connect() as conn:
            try:
                yield _PgTx(conn)
            except BaseException:
                conn.rollback()
                raise
            else:
                conn.commit()

    def all(self, sql, args=()):
        self._ensure_schema()
        with self._connect() as conn:
            res = _PgTx(conn).execute(sql, args)
            conn.commit()
            return [dict(r) for r in res.rows]

    def one(self, sql, args=()):
        self._ensure_schema()
        with self._connect() as conn:
            res = _PgTx(conn).execute(sql, args)
            conn.commit()
            r = res.fetchone()
            return dict(r) if r else None

    def val(self, sql, args=(), dflt=0):
        self._ensure_schema()
        with self._connect() as conn:
            res = _PgTx(conn).execute(sql, args)
            conn.commit()
            r = res.fetchone()
            return r[0] if r and r[0] is not None else dflt


# ====================================================================
# 2. Turso / libSQL HTTPS Pipeline Adapter (100% native SQLite dialect, 0 deps)
# ====================================================================

def _turso_arg(v):
    if v is None:
        return {'type': 'null'}
    if isinstance(v, bool):
        return {'type': 'integer', 'value': '1' if v else '0'}
    if isinstance(v, int):
        return {'type': 'integer', 'value': str(v)}
    if isinstance(v, float):
        return {'type': 'float', 'value': v}
    if isinstance(v, (bytes, bytearray, memoryview)):
        return {'type': 'blob', 'base64': base64.b64encode(bytes(v)).decode('ascii')}
    return {'type': 'text', 'value': str(v)}


def _turso_val(cell):
    t = cell.get('type')
    if t == 'null' or t is None:
        return None
    if t == 'integer':
        return int(cell['value'])
    if t == 'float':
        return float(cell['value'])
    if t == 'blob':
        return base64.b64decode(cell.get('base64', ''))
    return cell.get('value')


class _TursoSession:
    def __init__(self, endpoint, token):
        self.endpoint = endpoint
        self.token = token
        self.baton = None

    def send(self, requests):
        payload = {'requests': requests}
        if self.baton:
            payload['baton'] = self.baton
        req = urllib.request.Request(
            self.endpoint,
            data=json.dumps(payload).encode('utf-8'),
            headers={
                'Content-Type': 'application/json',
                'Authorization': f'Bearer {self.token}' if self.token else '',
            },
            method='POST',
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            out = json.loads(resp.read().decode('utf-8'))
        self.baton = out.get('baton')
        results = out.get('results') or []
        for item in results:
            if item.get('type') == 'error':
                err = item.get('error') or {}
                raise RuntimeError(err.get('message') or 'Turso query error')
        return results

    def execute(self, sql, args=(), close=False):
        reqs = [{'type': 'execute', 'stmt': {'sql': sql, 'args': [_turso_arg(a) for a in args]}}]
        if close:
            reqs.append({'type': 'close'})
        res = self.send(reqs)[0]['response']['result']
        cols = [c['name'] for c in res.get('cols', [])]
        rows = [FlexRow(cols, [_turso_val(c) for c in r]) for r in res.get('rows', [])]
        lid = res.get('last_insert_rowid')
        return ExecResult(rows, lastrowid=int(lid) if lid is not None else None, rowcount=int(res.get('affected_row_count') or 0))


class TursoStore:
    def __init__(self, url, token=''):
        u = url.strip().rstrip('/')
        if u.startswith('libsql://'):
            u = 'https://' + u[len('libsql://'):]
        self.endpoint = u + '/v2/pipeline'
        self.token = token.strip()
        self._inited = False
        self._ensure_schema()

    def _ensure_schema(self):
        if self._inited:
            return
        stmts = [s.strip() for s in re.sub(r'--[^\n]*', '', SCHEMA).split(';') if s.strip()]
        sess = _TursoSession(self.endpoint, self.token)
        reqs = [{'type': 'execute', 'stmt': {'sql': st}} for st in stmts]
        reqs.append({'type': 'close'})
        sess.send(reqs)
        self._inited = True

    @contextmanager
    def tx(self):
        self._ensure_schema()
        sess = _TursoSession(self.endpoint, self.token)
        sess.execute('BEGIN IMMEDIATE')
        try:
            yield sess
        except BaseException:
            try:
                sess.send([{'type': 'execute', 'stmt': {'sql': 'ROLLBACK'}}, {'type': 'close'}])
            except Exception:
                pass
            raise
        else:
            sess.send([{'type': 'execute', 'stmt': {'sql': 'COMMIT'}}, {'type': 'close'}])

    def all(self, sql, args=()):
        self._ensure_schema()
        r = _TursoSession(self.endpoint, self.token).execute(sql, args, close=True)
        return [dict(x) for x in r.rows]

    def one(self, sql, args=()):
        self._ensure_schema()
        r = _TursoSession(self.endpoint, self.token).execute(sql, args, close=True).fetchone()
        return dict(r) if r else None

    def val(self, sql, args=(), dflt=0):
        self._ensure_schema()
        r = _TursoSession(self.endpoint, self.token).execute(sql, args, close=True).fetchone()
        return r[0] if r and r[0] is not None else dflt


# ====================================================================
# Factory
# ====================================================================

def create_store(default_dir=None):
    pg_url = (
        os.environ.get('POSTGRES_URL')
        or os.environ.get('DATABASE_URL')
        or os.environ.get('POSTGRES_PRISMA_URL')
    )
    if pg_url:
        return PgStore(pg_url)

    turso_url = os.environ.get('TURSO_DATABASE_URL')
    if turso_url:
        return TursoStore(turso_url, os.environ.get('TURSO_AUTH_TOKEN', ''))

    # On Vercel Serverless without a cloud DB configured yet: stay cleanly in offline single-player
    # mode unless FIDA_VERCEL_DEMO_DB=1 is explicitly set.
    if os.environ.get('VERCEL') and not os.environ.get('FIDA_VERCEL_DEMO_DB'):
        return None

    target = default_dir or os.environ.get('FIDA_DATA_DIR_SLIMSHI') or '/tmp/fida_social_slimshi'
    return Store(target)
