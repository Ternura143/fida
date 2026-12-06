"""Vercel Serverless Function entry for Fida Social API (/api/*).

Works automatically in two modes on Vercel:
  - Without a cloud database attached: /api/ping returns 503 offline so the client runs cleanly
    in pure localStorage single-player mode (zero data loss on cold starts).
  - As soon as you connect Neon Postgres (POSTGRES_URL / DATABASE_URL) or Turso (TURSO_DATABASE_URL)
    in Vercel Dashboard -> Storage, all multiplayer features (accounts, fish leaderboards, ponds,
    stealing, blasting, dining & kinship) come online automatically!
"""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVER_DIR = ROOT / 'server_slimshi'
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

from http_slimshi import Social  # noqa: E402

_SOCIAL = None
_INIT_ERR = None


def _get_social():
    global _SOCIAL, _INIT_ERR
    if _SOCIAL is not None:
        return _SOCIAL
    try:
        s = Social(None)
        if s.store is None:
            return None
        _SOCIAL = s
        return _SOCIAL
    except Exception as e:
        _INIT_ERR = str(e)
        return None


class handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        if os.environ.get('FIDA_SOCIAL_LOG_SLIMSHI'):
            super().log_message(fmt, *args)

    def _dispatch(self, method):
        s = _get_social()
        if s is None:
            body = json.dumps({
                'ok': False,
                'offline': True,
                'msg': 'Social database not configured yet (connect Neon Postgres or Turso in Vercel Storage).'
            }).encode('utf-8')
            self.send_response(503)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            if method != 'HEAD':
                self.wfile.write(body)
            return
        s.handle(self, method)

    def do_GET(self):
        self._dispatch('GET')

    def do_POST(self):
        self._dispatch('POST')
