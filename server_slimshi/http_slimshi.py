"""HTTP for the social API: JSON in, JSON out, same origin only.

  POST /api/<name>   body: a JSON object (at most 8 KB), Content-Type: application/json
  GET  /api/ping     is the server online? (the client asks this once at boot)

Auth is a random session token in an HttpOnly, SameSite=Strict cookie; a Bearer header with
the same token also works (for the test script). The token itself is never stored, only its
SHA-256. A POST that carries an Origin header from another host is refused, and no CORS
headers are ever sent, so another site cannot drive a signed-in player's account.
"""
import json
import os
import sys
from http import cookies

from api_slimshi import Api, Bad
from cloud_store_slimshi import create_store
from rules_slimshi import dumps

COOKIE = 'fida_sid_slimshi'
LOG = bool(os.environ.get('FIDA_SOCIAL_LOG_SLIMSHI'))      # print refusals to stderr (debugging)
MAX_BODY = 8192
MAX_SAVE_BODY = 393216


class Social:
    def __init__(self, data_dir=None):
        self.store = create_store(data_dir)
        self.api = Api(self.store) if self.store is not None else None

    def _client_ip(self, h):
        if os.environ.get('VERCEL') or os.environ.get('FIDA_TRUST_PROXY_SLIMSHI'):
            xff = h.headers.get('X-Forwarded-For') or h.headers.get('X-Real-IP')
            if xff:
                return xff.split(',')[0].strip()
        return h.client_address[0] if h.client_address else '127.0.0.1'

    def _route_name(self, h):
        raw_path, _, qs = h.path.partition('?')
        if qs:
            from urllib.parse import parse_qs
            q = parse_qs(qs)
            if 'name' in q and q['name']:
                return q['name'][0].strip('/')
        if raw_path.startswith('/api/'):
            sub = raw_path[len('/api/'):].strip('/')
            if sub and sub not in ('index', 'index_slimshi'):
                return sub
        return raw_path.strip('/')

    def handle(self, h, method):
        """h is the BaseHTTPRequestHandler. Writes the whole response."""
        name = self._route_name(h)
        ip = self._client_ip(h)
        if not self.api.take('ip', ip, 25, 80):
            return self.send(h, 429, {'error': 'slow', 'msg': 'Too many requests.'})
        if method == 'GET' and name == 'ping':
            # tells the client whether it is online, and whether this browser is already signed in
            uid = self.api.session_user(self.token(h))
            if uid:
                self.api.touch_online(uid)
            u = self.api.user(uid) if uid else None
            return self.send(h, 200, {
                'ok': True, 'api': 1,
                'storage': getattr(self.store, 'storage_mode', 'sqlite-local'),
                'user': {'id': u['id'], 'name': u['name']} if u else None
            })
        if method != 'POST':
            return self.send(h, 405, {'error': 'method', 'msg': 'POST only.'}, extra=[('Allow', 'POST')])
        origin = h.headers.get('Origin')
        host = (h.headers.get('X-Forwarded-Host') or h.headers.get('Host') or '').split(',')[0].strip()
        if origin and host and origin.split('://', 1)[-1].rstrip('/') != host.rstrip('/'):
            return self.send(h, 403, {'error': 'origin', 'msg': 'Cross-site requests are not accepted.'})
        if h.headers.get('Sec-Fetch-Site') not in (None, 'same-origin', 'none'):
            return self.send(h, 403, {'error': 'origin', 'msg': 'Cross-site requests are not accepted.'})
        ctype = (h.headers.get('Content-Type') or '').split(';')[0].strip().lower()
        if ctype != 'application/json':
            return self.send(h, 415, {'error': 'type', 'msg': 'JSON only.'})
        if h.headers.get('Transfer-Encoding'):
            return self.send(h, 411, {'error': 'length', 'msg': 'Content-Length required.'})
        try:
            n = int(h.headers.get('Content-Length', ''))
        except ValueError:
            return self.send(h, 411, {'error': 'length', 'msg': 'Content-Length required.'})
        limit = MAX_SAVE_BODY if name in ('save_push', 'session_restore') else MAX_BODY
        if n < 0 or n > limit:
            return self.send(h, 413, {'error': 'size', 'msg': 'Request too large.'})
        raw = h.rfile.read(n) if n else b'{}'
        try:
            body = json.loads(raw.decode('utf-8'))
        except (UnicodeDecodeError, ValueError):
            return self.send(h, 400, {'error': 'json', 'msg': 'Not valid JSON.'})
        if not isinstance(body, dict):
            return self.send(h, 400, {'error': 'json', 'msg': 'A JSON object, please.'})

        tok = self.token(h)
        if name == 'logout':
            self.api.end(tok)
            return self.send(h, 200, {'ok': True}, cookie='')
        route = self.api.routes.get(name)
        if not route:
            return self.send(h, 404, {'error': 'none', 'msg': 'No such endpoint.'})
        fn, needs_user = route
        uid = self.api.session_user(tok)
        if needs_user and not uid:
            return self.send(h, 401, {'error': 'login', 'msg': 'Sign in first.'})
        ctx = {'ip': ip, 'uid': uid}
        try:
            out = fn(ctx, body)
        except Bad as e:
            if LOG:
                print(f'refused {name} uid={uid} {e.status} {e.code}: {e.msg} body={raw[:200]!r}', file=sys.stderr, flush=True)
            return self.send(h, e.status, {'error': e.code, 'msg': e.msg})
        except Exception as e:                       # never leak a stack trace to the client
            import traceback
            traceback.print_exc()
            return self.send(h, 500, {'error': 'server', 'msg': 'Something went wrong on the server.'})
        if LOG:
            print(f'ok {name} uid={uid} body={raw[:160]!r} -> {dumps(out)[:160]}', file=sys.stderr, flush=True)
        return self.send(h, 200, out, cookie=ctx.get('token'))

    def token(self, h):
        auth = (h.headers.get('Authorization') or '').strip()
        if auth[:7].lower() == 'bearer ':
            tok = auth[7:].strip()
            if tok:
                return tok
        raw = h.headers.get('Cookie')
        if raw:
            try:
                c = cookies.SimpleCookie(raw)
            except cookies.CookieError:
                return None
            if COOKIE in c and c[COOKIE].value:
                return c[COOKIE].value
        return None

    def send(self, h, status, obj, cookie=None, extra=()):
        if cookie and isinstance(obj, dict) and 'token' not in obj:
            obj = dict(obj)
            obj['token'] = cookie
        data = dumps(obj).encode('utf-8')
        h.send_response(status)
        h.send_header('Content-Type', 'application/json; charset=utf-8')
        h.send_header('Content-Length', str(len(data)))
        h.send_header('Cache-Control', 'no-store')
        h.send_header('X-Content-Type-Options', 'nosniff')
        h.send_header('Referrer-Policy', 'same-origin')
        for k, v in extra:
            h.send_header(k, v)
        if cookie is not None:
            is_https = (h.headers.get('X-Forwarded-Proto') or '').lower() == 'https' or bool(os.environ.get('VERCEL'))
            sec = '; Secure' if is_https else ''
            if cookie:
                h.send_header('Set-Cookie', f'{COOKIE}={cookie}; Path=/; HttpOnly; SameSite=Lax{sec}; Max-Age={30 * 86400}')
                h.send_header('Set-Cookie', f'{COOKIE}=; Path=/api/; HttpOnly; SameSite=Lax{sec}; Max-Age=0')
            else:
                h.send_header('Set-Cookie', f'{COOKIE}=; Path=/; HttpOnly; SameSite=Lax{sec}; Max-Age=0')
                h.send_header('Set-Cookie', f'{COOKIE}=; Path=/api/; HttpOnly; SameSite=Lax{sec}; Max-Age=0')
        h.end_headers()
        h.wfile.write(data)
