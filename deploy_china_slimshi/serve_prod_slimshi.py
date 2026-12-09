import gzip
import mimetypes
import os
import re
import sys
import threading
from email.utils import parsedate_to_datetime, formatdate
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit, urlunsplit
import io

# Setup path for imports
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT / 'server_slimshi') not in sys.path:
    sys.path.insert(0, str(ROOT / 'server_slimshi'))

from http_slimshi import Social

# Configuration
PORT = int(os.environ.get('PORT', 8812))
BIND = os.environ.get('BIND', '0.0.0.0')
DATA_DIR = Path(os.environ.get('FIDA_DB_PATH', str(ROOT / 'server_slimshi' / 'data_slimshi' / 'fida_social.sqlite3'))).parent

# Ensure data dir exists
DATA_DIR.mkdir(parents=True, exist_ok=True)

# Initialize social/API backend
social = Social(DATA_DIR)

class ProdHTTPRequestHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript',
        '.woff2': 'font/woff2',
        '.glb': 'model/gltf-binary',
    }
    
    timeout = 30
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        # Only log errors/warnings in production to avoid stdout bottleneck
        if 'error' in args[0].lower() or os.environ.get('DEBUG'):
            super().log_message(*args)

    def hidden(self):
        parts = [p for p in unquote(self.path.split('?', 1)[0].split('#', 1)[0]).replace('\\', '/').split('/') if p]
        return any(p.startswith('.') for p in parts) or bool(parts and parts[0].lower() in ('server_slimshi', 'tools_slimshi', 'deploy_china_slimshi'))

    def send_head(self):
        path = self.translate_path(self.path)
        
        # Override to send caching headers
        f = None
        if os.path.isdir(path):
            parts = urlsplit(self.path)
            if not parts.path.endswith('/'):
                self.send_response(301)
                new_parts = (parts[0], parts[1], parts[2] + '/',
                             parts[3], parts[4])
                new_url = urlunsplit(new_parts)
                self.send_header("Location", new_url)
                self.end_headers()
                return None
            for index in "index.html", "index.htm":
                index = os.path.join(path, index)
                if os.path.exists(index):
                    path = index
                    break
            else:
                return self.list_directory(path)
                
        ctype = self.guess_type(path)
        
        try:
            f = open(path, 'rb')
        except OSError:
            self.send_error(404, "File not found")
            return None

        try:
            fs = os.fstat(f.fileno())
            
            # Etag and Cache Control
            mtime = fs.st_mtime
            size = fs.st_size
            etag = f'"{mtime}-{size}"'
            
            # Range Request handling
            if 'Range' in self.headers:
                match = re.search(r'bytes=(\d+)-(\d*)', self.headers['Range'])
                if match:
                    start = int(match.group(1))
                    end = int(match.group(2)) if match.group(2) else size - 1
                    
                    if start >= size:
                        self.send_error(416, "Requested Range Not Satisfiable")
                        f.close()
                        return None
                        
                    length = end - start + 1
                    self.send_response(206)
                    self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
                else:
                    self.send_response(200)
                    length = size
                    start = 0
            else:
                self.send_response(200)
                length = size
                start = 0

            # Headers
            self.send_header("Content-type", ctype)
            self.send_header("ETag", etag)
            
            if 'index.html' in path or 'sw_slimshi.js' in path:
                self.send_header("Cache-Control", "no-cache, must-revalidate")
            elif any(ext in path for ext in ['.woff2', '.glb', '.jpg', '.png', '.css', '.js']):
                self.send_header("Cache-Control", "public, max-age=31536000, immutable")
            
            # Gzip compression for text/js/css (only if no Range)
            if start == 0 and length == size and 'gzip' in self.headers.get('Accept-Encoding', '') and ctype in ['text/html', 'text/css', 'text/javascript', 'application/json']:
                content = f.read()
                compressed = gzip.compress(content)
                self.send_header("Content-Encoding", "gzip")
                self.send_header("Content-Length", str(len(compressed)))
                self.send_header("Last-Modified", self.date_time_string(fs.st_mtime))
                self.end_headers()
                return io.BytesIO(compressed)
            
            self.send_header("Content-Length", str(length))
            self.send_header("Last-Modified", self.date_time_string(fs.st_mtime))
            self.end_headers()
            
            if start > 0:
                f.seek(start)
                # We need a wrapper to only read 'length' bytes
                class RangeFile:
                    def __init__(self, fp, length):
                        self.fp = fp
                        self.remaining = length
                    def read(self, amt=-1):
                        if self.remaining <= 0: return b""
                        if amt < 0 or amt > self.remaining: amt = self.remaining
                        data = self.fp.read(amt)
                        self.remaining -= len(data)
                        return data
                    def close(self):
                        self.fp.close()
                return RangeFile(f, length)
            
            return f
        except:
            f.close()
            raise

    def do_GET(self):
        if self.path == '/api/health':
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(b'{"status":"ok"}')
            return
            
        if self.path.startswith('/api/'):
            return social.handle(self, 'GET')
            
        if self.hidden():
            return self.send_error(404)
            
        f = self.send_head()
        if f:
            try:
                self.copyfile(f, self.wfile)
            finally:
                f.close()

    def do_HEAD(self):
        if self.path == '/api/health':
            self.send_response(200)
            self.end_headers()
            return
            
        if self.hidden():
            return self.send_error(404)
            
        f = self.send_head()
        if f:
            f.close()

    def do_POST(self):
        if self.path.startswith('/api/'):
            return social.handle(self, 'POST')
        return self.send_error(501, 'Unsupported method (POST)')


def run():
    ThreadingHTTPServer.daemon_threads = True
    print(f"Starting Fida Production Server on {BIND}:{PORT}...")
    ThreadingHTTPServer((BIND, PORT), partial(ProdHTTPRequestHandler, directory=str(ROOT))).serve_forever()

if __name__ == '__main__':
    run()
