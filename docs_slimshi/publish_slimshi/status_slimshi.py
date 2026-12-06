#!/usr/bin/env python3
"""Fida 钓场 — one-line health report you can paste back to me.

python3 status_slimshi.py                    # checks the saved public URL + the local build
python3 status_slimshi.py URL                # check a URL someone sent you
python3 status_slimshi.py --local            # only the build and local server (no network)

Prints one line to stdout (the paste line) and the details above it on stderr when -v is given.
Exit code 0 = everything it could check is fine, 1 = something is broken.
"""
import json
import os
import re
import socket
import ssl
import sys
import urllib.request
from pathlib import Path

STATE = Path(os.environ.get('FIDA_STATE') or Path.home() / '.cache' / 'fida_publish_slimshi')
# Windows state folder (share_helper_slimshi.ps1)
if os.name == 'nt' and os.environ.get('LOCALAPPDATA'):
    STATE = Path(os.environ['LOCALAPPDATA']) / 'fida_publish_slimshi'
BUILD = STATE / 'build_slimshi' / 'fida_slimshi'
URLFILE = STATE / 'url_slimshi.txt'
REPORT = STATE / 'build_slimshi' / 'pack_report_slimshi.json'
UA = 'Mozilla/5.0 (X11; Linux x86_64) fida-status'


def get(url, timeout=25):
    """Return (status, bytes) for a URL; follows redirects; no exceptions."""
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
        ctx = ssl.create_default_context()
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
            return r.status, r.read(64 * 1024)
    except urllib.error.HTTPError as e:
        return e.code, b''
    except Exception as e:
        return 0, str(e).encode()[:120]


def public_check(url):
    """Fetch the page and the two files that matter, so 'HTML 200 but black screen' shows up."""
    st_page, body = get(url.rstrip('/') + '/index.html', 30)
    up = re.match(r'(https?://[^/]+)', url)
    root = up.group(1) if up else url.rstrip('/')
    st_js, _ = get(root + '/js_slimshi/main_slimshi.js', 30)
    st_three, _ = get(root + '/vendor_slimshi/three/build/three.module.js', 30)
    st_api, raw = get(root + '/api/ping', 15)
    online = st_api == 200 and b'"ok":true' in raw.replace(b' ', b'')
    title = ''
    m = re.search(rb'<title>(.*?)</title>', body, re.S)
    if m:
        title = m.group(1).decode('utf-8', 'replace')
    ok = st_page == 200 and st_js == 200 and st_three == 200
    return ok, (f'page {st_page} js {st_js} three {st_three} api {st_api} '
                f'{"online" if online else "offline"} title "{title}"')


def build_check():
    if not (BUILD / 'index.html').exists():
        return None, 'build missing'
    n = sum(1 for _ in BUILD.rglob('*') if _.is_file())
    mb = sum(f.stat().st_size for f in BUILD.rglob('*') if f.is_file()) / 1e6
    note = f'build {n} files {mb:.0f} MB'
    if REPORT.exists():
        try:
            r = json.loads(REPORT.read_text())
            bad = (len(r.get('missing_assets') or []) + len(r.get('problems') or [])
                   + len(r.get('leftover_names') or []))
            note += f' pack-problems {bad}'
        except Exception:
            note += ' pack-report unreadable'
    return True, note


def local_server_check():
    pf = STATE / 'port_slimshi.txt'
    if not pf.exists():
        return None, 'no local server recorded'
    port = pf.read_text().strip()
    s = socket.socket()
    s.settimeout(3)
    try:
        s.connect(('127.0.0.1', int(port)))
        return True, f'local {port} open'
    except Exception:
        return False, f'local {port} closed'
    finally:
        s.close()


def supervisor():
    pf = STATE / 'pids_slimshi.txt'
    if not pf.exists():
        return 'no share process'
    out = []
    for line in pf.read_text().splitlines():
        p = line.split(' ', 2)
        if len(p) < 2:
            continue
        alive = Path(f'/proc/{p[1]}').exists() if os.name != 'nt' else True
        out.append(f'{p[0]} {"up" if alive else "down"}')
    return ' '.join(out) or 'no share process'


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('-')]
    verbose = '-v' in sys.argv
    url = args[0] if args else None
    if not url and URLFILE.exists():
        v = URLFILE.read_text().strip()
        url = v[6:] if v.startswith('local:') else v   # skip-tunnel runs save 'local:http://...'
    bits, ok = [], True

    b_ok, b_note = build_check()
    bits.append(b_note)
    if b_ok is False:
        ok = False
    l_ok, l_note = local_server_check()
    bits.append(l_note)
    if '--local' not in sys.argv:
        if url:
            p_ok, p_note = public_check(url)
            bits.append(f'public {url} {p_note}')
            ok = ok and p_ok
        else:
            bits.append('no public url saved (run share_slimshi.sh first, or pass a URL)')
    bits.append(supervisor())
    line = ('FIDA OK  | ' if ok else 'FIDA BAD | ') + ' | '.join(bits)
    if verbose:
        print('\n'.join(bits), file=sys.stderr)
    print(line)
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
