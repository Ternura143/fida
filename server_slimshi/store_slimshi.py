"""The social server's records in one SQLite file.

One process, one connection, one lock: every write runs inside BEGIN IMMEDIATE while the
lock is held, so a fish can only change hands once even when two raiders press at the same
moment. Reads take the lock too (SQLite connections are not safe to share across threads).
All SQL here and in the API is parameterised; no string ever goes into a statement.
"""
import os
import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, nkey TEXT NOT NULL UNIQUE,
  salt BLOB NOT NULL, hash BLOB NOT NULL, iters INTEGER NOT NULL, created REAL NOT NULL,
  is_dev INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (
  tok TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created REAL NOT NULL, expires REAL NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
-- a hook ticket: what bit, when; redeemed once, as landed or as lost
CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, species TEXT NOT NULL, kg REAL NOT NULL, cm REAL NOT NULL,
  q INTEGER NOT NULL, spot TEXT NOT NULL, mode TEXT NOT NULL, created REAL NOT NULL, state TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS tickets_user ON tickets(user_id, created);
-- every fish that was hooked through a ticket and then landed or lost: the boards come from here
CREATE TABLE IF NOT EXISTS catches (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, ticket TEXT NOT NULL UNIQUE, species TEXT NOT NULL,
  kg REAL NOT NULL, cm REAL NOT NULL, q INTEGER NOT NULL, spot TEXT NOT NULL, mode TEXT NOT NULL,
  at REAL NOT NULL, state TEXT NOT NULL, used TEXT);
CREATE INDEX IF NOT EXISTS catches_user ON catches(user_id, state, at);
CREATE INDEX IF NOT EXISTS catches_at ON catches(state, at);
-- the fish living in someone's pond
CREATE TABLE IF NOT EXISTS pond (
  id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, catcher_id INTEGER NOT NULL, catch_id INTEGER,
  species TEXT NOT NULL, kg REAL NOT NULL, cm REAL NOT NULL, q INTEGER NOT NULL,
  kept REAL NOT NULL, state TEXT NOT NULL, guarded INTEGER NOT NULL DEFAULT 0, guard_at REAL NOT NULL DEFAULT 0,
  stolen_from INTEGER, gone_at REAL);
CREATE INDEX IF NOT EXISTS pond_owner ON pond(owner_id, state);
-- fish killed by a blast, held by the blaster until sold
CREATE TABLE IF NOT EXISTS carcasses (
  id INTEGER PRIMARY KEY, holder_id INTEGER NOT NULL, victim_id INTEGER NOT NULL, pond_id INTEGER NOT NULL UNIQUE,
  species TEXT NOT NULL, kg REAL NOT NULL, q INTEGER NOT NULL, price INTEGER NOT NULL, at REAL NOT NULL, sold REAL);
-- raids, for cooldowns and for the owner's daily loss cap
CREATE TABLE IF NOT EXISTS raids (
  id INTEGER PRIMARY KEY, raider_id INTEGER NOT NULL, owner_id INTEGER NOT NULL, kind TEXT NOT NULL,
  n INTEGER NOT NULL, at REAL NOT NULL);
CREATE INDEX IF NOT EXISTS raids_pair ON raids(raider_id, owner_id, at);
CREATE INDEX IF NOT EXISTS raids_owner ON raids(owner_id, at);
-- cooked dishes waiting on the owner's table
CREATE TABLE IF NOT EXISTS dishes (
  id INTEGER PRIMARY KEY, host_id INTEGER NOT NULL, catch_id INTEGER NOT NULL UNIQUE, kitchen TEXT NOT NULL,
  stars INTEGER NOT NULL, species TEXT NOT NULL, kg REAL NOT NULL, at REAL NOT NULL,
  eaten_by INTEGER, eaten_at REAL);
CREATE INDEX IF NOT EXISTS dishes_host ON dishes(host_id, eaten_by);
-- kinship between two people, stored once per pair with a < b
CREATE TABLE IF NOT EXISTS kin (
  a INTEGER NOT NULL, b INTEGER NOT NULL, points REAL NOT NULL, PRIMARY KEY (a, b));
CREATE TABLE IF NOT EXISTS meals (
  id INTEGER PRIMARY KEY, eater_id INTEGER NOT NULL, host_id INTEGER NOT NULL, dish_id INTEGER NOT NULL,
  hearts REAL NOT NULL, at REAL NOT NULL);
CREATE INDEX IF NOT EXISTS meals_eater ON meals(eater_id, at);
CREATE TABLE IF NOT EXISTS notices (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, at REAL NOT NULL, kind TEXT NOT NULL,
  data TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS notices_user ON notices(user_id, id);
CREATE TABLE IF NOT EXISTS saves (
  user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated REAL NOT NULL,
  rev INTEGER NOT NULL DEFAULT 0, saved_at REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS presence (
  user_id INTEGER PRIMARY KEY, seen_at REAL NOT NULL,
  spot TEXT, mode TEXT, report_json TEXT, report_at REAL NOT NULL DEFAULT 0,
  is_dev INTEGER NOT NULL DEFAULT 0);
"""


class Store:
    storage_mode = 'sqlite-local'

    def __init__(self, folder, mode='sqlite-local'):
        self.storage_mode = mode
        folder = Path(folder)
        folder.mkdir(parents=True, exist_ok=True)
        try:
            os.chmod(folder, 0o700)
        except OSError:
            pass
        self.path = folder / 'social_slimshi.db'
        self.lock = threading.RLock()
        self.db = sqlite3.connect(str(self.path), check_same_thread=False, isolation_level=None, timeout=10)
        self.db.row_factory = sqlite3.Row
        self.db.execute('PRAGMA journal_mode=WAL')
        self.db.execute('PRAGMA synchronous=NORMAL')
        self.db.executescript(SCHEMA)
        for col_ddl in (
            'spot TEXT',
            'mode TEXT',
            'report_json TEXT',
            'report_at REAL NOT NULL DEFAULT 0',
            'is_dev INTEGER NOT NULL DEFAULT 0',
        ):
            try:
                self.db.execute(f'ALTER TABLE presence ADD COLUMN {col_ddl}')
            except sqlite3.OperationalError:
                pass
        for col_ddl in (
            'rev INTEGER NOT NULL DEFAULT 0',
            'saved_at REAL NOT NULL DEFAULT 0',
        ):
            try:
                self.db.execute(f'ALTER TABLE saves ADD COLUMN {col_ddl}')
            except sqlite3.OperationalError:
                pass
        try:
            self.db.execute('ALTER TABLE users ADD COLUMN is_dev INTEGER NOT NULL DEFAULT 0')
        except sqlite3.OperationalError:
            pass
        try:
            os.chmod(self.path, 0o600)
        except OSError:
            pass

    @contextmanager
    def tx(self):
        """A write transaction. Anything raised inside rolls it back."""
        with self.lock:
            self.db.execute('BEGIN IMMEDIATE')
            try:
                yield self.db
            except BaseException:
                self.db.execute('ROLLBACK')
                raise
            else:
                self.db.execute('COMMIT')

    def all(self, sql, args=()):
        with self.lock:
            return [dict(r) for r in self.db.execute(sql, args).fetchall()]

    def one(self, sql, args=()):
        with self.lock:
            r = self.db.execute(sql, args).fetchone()
            return dict(r) if r else None

    def val(self, sql, args=(), dflt=0):
        with self.lock:
            r = self.db.execute(sql, args).fetchone()
            return r[0] if r and r[0] is not None else dflt
