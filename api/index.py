"""Vercel Serverless Function entry for Fida Social & Cloud Save API (/api/*).

Located at `api/index.py` (Vercel's standard Python entrypoint location) so both Static+Functions
mode (`"framework": null`) and Vercel CLI 68+ Python entrypoint detection work seamlessly.
"""
import json
import mimetypes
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


def _get_social():
    global _SOCIAL
    if _SOCIAL is not None:
        return _SOCIAL
    _SOCIAL = Social(None)
    return _SOCIAL


class handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        if os.environ.get('FIDA_SOCIAL_LOG_SLIMSHI'):
            super().log_message(fmt, *args)

    def _is_api_request(self):
        raw_path, _, qs = self.path.partition('?')
        return raw_path.startswith('/api/') or raw_path == '/api' or 'name=' in qs

    def _serve_static_fallback(self):
        """Safety net in case Vercel project settings route a static path to Python."""
        raw_path = self.path.split('?', 1)[0].lstrip('/') or 'index.html'
        target = (ROOT / raw_path).resolve()
        if not str(target).startswith(str(ROOT)) or not target.is_file():
            self.send_response(404)
            self.end_headers()
            return
        data = target.read_bytes()
        ctype = mimetypes.guess_type(str(target))[0] or 'application/octet-stream'
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _dispatch(self, method):
        if not self._is_api_request() and method == 'GET':
            return self._serve_static_fallback()
        try:
            s = _get_social()
            s.handle(self, method)
        except Exception as e:
            body = json.dumps({'ok': False, 'error': 'server', 'msg': str(e)}).encode('utf-8')
            self.send_response(500)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            if method != 'HEAD':
                self.wfile.write(body)

    def do_GET(self):
        self._dispatch('GET')

    def do_POST(self):
        self._dispatch('POST')
