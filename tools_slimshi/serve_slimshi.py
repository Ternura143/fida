"""Static server for the game with caching turned off, so a refresh always shows the
latest files. Usage: python3 serve_slimshi.py [port] [bind] [--social] [--data DIR]

Without --social it serves the files as it always has. With --social it also answers the
accounts, boards, ponds and kitchens API under /api/ (see server_slimshi/), keeping its
records in server_slimshi/data_slimshi/ unless --data names another folder.
Either way the server's own folder and any dotfile are never served."""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

root = Path(__file__).resolve().parent.parent
argv = sys.argv[1:]
data = None
if '--data' in argv:
    i = argv.index('--data')
    data = Path(argv[i + 1]).resolve() if i + 1 < len(argv) else None
    del argv[i:i + 2]
social = None
if '--social' in argv:
    argv.remove('--social')
    sys.path.insert(0, str(root / 'server_slimshi'))
    from http_slimshi import Social
    social = Social(data or root / 'server_slimshi' / 'data_slimshi')


class NoCache(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.woff2': 'font/woff2'}
    timeout = 30          # a client that stops sending mid-request does not hold a thread for ever

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()

    def log_message(self, *args):
        pass

    def hidden(self):
        """The server's code and records, and any dotfile, are not part of the game."""
        parts = [p for p in unquote(self.path.split('?', 1)[0].split('#', 1)[0]).replace('\\', '/').split('/') if p]
        return any(p.startswith('.') for p in parts) or bool(parts and parts[0].lower().startswith('server_slimshi'))

    def do_GET(self):
        if social and self.path.startswith('/api/'):
            return social.handle(self, 'GET')
        if self.path.split('?', 1)[0] == '/api/ping':
            # without --social: say so plainly, so the game goes offline without a 404 in the console
            body = b'{"ok":false,"api":0}'
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            return self.wfile.write(body)
        if self.hidden():
            return self.send_error(404)
        return super().do_GET()

    def do_HEAD(self):
        if self.hidden():
            return self.send_error(404)
        return super().do_HEAD()

    def do_POST(self):
        if social and self.path.startswith('/api/'):
            return social.handle(self, 'POST')
        return self.send_error(501, 'Unsupported method (POST)')


port = int(argv[0]) if len(argv) > 0 else 8812
bind = argv[1] if len(argv) > 1 else '0.0.0.0'
ThreadingHTTPServer.daemon_threads = True
ThreadingHTTPServer((bind, port), partial(NoCache, directory=str(root))).serve_forever()
