"""Serve a packed build the way a static host would, including the rules in its _headers file
(Content-Security-Policy, caching), so the build can be checked before it is uploaded.

python3 serve_build_slimshi.py PORT BUILD_DIR [BIND]     (BIND defaults to 127.0.0.1)

_headers rules are applied like Cloudflare Pages: every rule whose path pattern matches adds its headers
(one * matches any characters). Requests for /api/ get 404, as on a static host.
"""
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

port, root = int(sys.argv[1]), Path(sys.argv[2]).resolve()
bind = sys.argv[3] if len(sys.argv) > 3 else '127.0.0.1'
rules = []
hf = root / '_headers'
if hf.exists():
    cur = None
    for line in hf.read_text().splitlines():
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        if not line[0].isspace():
            cur = (re.compile('^' + re.escape(line.strip()).replace(r'\*', '.*') + '$'), [])
            rules.append(cur)
        elif cur and ':' in line:
            k, v = line.strip().split(':', 1)
            cur[1].append((k.strip(), v.strip()))


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.woff2': 'font/woff2',
                      '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json', '.hdr': 'application/octet-stream',
                      '.webp': 'image/webp'}

    def end_headers(self):
        path = getattr(self, 'path', '').split('?')[0]   # unset when a malformed request is refused
        for rx, hs in rules:
            if rx.match(path):
                for k, v in hs:
                    self.send_header(k, v)
        super().end_headers()

    def do_GET(self):
        if self.path.startswith('/api/'):
            self.send_error(404)
            return
        super().do_GET()

    def log_message(self, *args):
        pass


ThreadingHTTPServer((bind, port), partial(Handler, directory=str(root))).serve_forever()
