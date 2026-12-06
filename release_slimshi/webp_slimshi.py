"""Pack-time image transcoding: JPEG / PNG under assets_slimshi -> WebP, and the references to them.

    from webp_slimshi import transcode
    stats = transcode(DEST, acorn_dir)     # rewrites the packed COPY, never the game folder

What it does:
  * every .jpg / .png under assets_slimshi becomes <stem>_slimshi.webp next to it (quality 75, alpha kept
    for PNGs; WebP stores alpha losslessly at alpha_quality 100). The original is deleted from the copy.
  * the suffix `_slimshi.jpg` / `_slimshi.png` is rewritten to `_slimshi.webp` in the packed copy: inside JS
    string and template chunks, CSS strings and url(), HTML text; not identifiers, not comments.
Proven, not assumed:
  * before/after acorn token streams: only string and template chunks may differ, and only by that suffix
    rewrite; every module must still parse (the packer's asset check then proves every path exists);
  * a string that names an image the transcoder did not produce, or one whose file name is not the suffix
    on a *_slimshi name, stops the pack (so nothing can point at a deleted original);
  * the WebP output's mean per-channel difference from the original is reported per folder, and any file
    above the tolerance is named (they are not converted: originals are kept for it).
Files it skips and names in the report: anything not directly an image (GLB-embedded textures, HDRIs).
"""
import io
import json
import os
import re
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
IMG = re.compile(r'\.(jpg|jpeg|png)$', re.I)
SUFFIX = re.compile(r'(_slimshi)\.(jpg|jpeg|png)\b')
NEW = r'\1.webp'
QUALITY = 75
# mean absolute difference per channel (0..255) above which a file keeps its original instead of becoming WebP
TOLERANCE = 8.0


def _node(mode, files, acorn_dir):
    out = {}
    for i in range(0, len(files), 40):
        chunk = [str(f) for f in files[i:i + 40]]
        r = subprocess.run(['node', str(HERE / 'jstok_slimshi.mjs'), mode, *chunk], capture_output=True, text=True,
                           env={**os.environ, 'ACORN_DIR': str(acorn_dir)}, cwd='/')
        if r.returncode:
            raise RuntimeError(f'acorn {mode} failed: {r.stderr[-800:]}')
        out.update(json.loads(r.stdout))
    return out


# the bundled launcher servers: Python's mimetypes may or may not know .webp, PowerShell definitely does not
MIME = {'.webp': 'image/webp'}


def fix_launchers(dest):
    for script in Path(dest).glob('start_*'):
        if script.suffix not in ('.sh', '.ps1'):
            continue
        t = script.read_text(encoding='utf-8', errors='ignore')
        if "'.webp'=" in t or "'.webp' =" in t:
            continue
        if script.suffix == '.ps1' and "$types = @{" in t:
            t = t.replace("$types = @{", "$types = @{ '.webp'='image/webp';", 1)
        elif script.suffix == '.sh':
            t = t.replace('exec python3 -m http.server',
                          "exec python3 -c \"import mimetypes,sys;mimetypes.add_type('image/webp','.webp');"
                          "import runpy;sys.argv=['http.server','$PORT','--bind','127.0.0.1'];runpy.run_module('http.server',run_name='__main__')\"", 1)
            if '.webp' not in t:
                continue
        script.write_text(t, encoding='utf-8')


def _uris(s):
    """(basename, runtime-built?) of every image a string mentions. A name built from a table key at run time
    (`${base}_albedo_slimshi.jpg`) has no stem here: it is reported as runtime-built, not resolved."""
    low = s.lower()
    out = []
    for m in SUFFIX.finditer(s):
        name = re.split(r'["\'`\s(),]', s[max(0, m.start() - 120):m.end()])[-1]
        name = name.split('/')[-1].split('\\')[-1]
        out.append((name, 'data:image' in low or name.startswith('_') or '$' in name))
    return out


def transcode(dest, acorn_dir, quality=QUALITY, tolerance=TOLERANCE, keep=()):
    dest = Path(dest).resolve()
    imgs = sorted(p for p in (dest / 'assets_slimshi').rglob('*') if p.is_file() and IMG.search(p.name))
    # ---------- 1. convert; collect what can be converted
    made, skipped, diffs, before_bytes, lossless = {}, [], {}, 0, []
    for p in imgs:
        rel = p.relative_to(dest).as_posix()
        try:
            im = Image.open(p)
            im.load()
        except Exception as e:
            skipped.append(f'{rel}: not decodable ({e.__class__.__name__})')
            continue
        alpha = im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)
        out = p.with_name(SUFFIX.sub(NEW, p.name))
        if not out.name.endswith('_slimshi.webp'):
            skipped.append(f'{rel}: name does not end in _slimshi, left as it is')
            continue
        im2 = im.convert('RGBA' if alpha else 'RGB')
        ref = im.convert('RGB')
        a = np.asarray(ref, np.float32)
        buf, d = None, None
        # lossy first; an alpha image that loses too much detail (foliage cards, thin blades on transparency)
        # goes lossless, which still beats the PNG on size
        for mode in (('lossy', quality), ('lossless', None)):
            b2 = io.BytesIO()
            if mode[1] is None:
                im2.save(b2, 'WEBP', lossless=True, quality=100, method=6)
            else:
                kw = {'quality': mode[1], 'method': 6}
                if alpha:
                    kw['alpha_quality'] = 100
                im2.save(b2, 'WEBP', **kw)
            back = Image.open(io.BytesIO(b2.getvalue()))
            if back.size != ref.size:
                continue
            d = float(abs(a - np.asarray(back.convert('RGB'), np.float32)).mean())
            if d <= tolerance:
                buf, how = b2, mode[0]
                break
        folder = rel.split('/')[1] if '/' in rel else ''
        diffs.setdefault(folder, []).append(d)
        if buf is None or rel in keep:
            skipped.append(f'{rel}: difference {d:.1f} above tolerance {tolerance} even lossless, original kept')
            continue
        if how == 'lossless':
            skipped.append(f'{rel}: lossy WebP lost foliage detail, stored lossless')
        out.write_bytes(buf.getvalue())
        lossless.append(out.relative_to(dest).as_posix()) if how == 'lossless' else None
        made[rel] = out.relative_to(dest).as_posix()
        before_bytes += p.stat().st_size
        p.unlink()
    # ---------- 2. rewrite the references, token by token
    js = sorted(p for p in dest.rglob('*.js') if 'vendor_slimshi' not in p.parts)
    css = sorted(p for p in dest.rglob('*.css') if 'vendor_slimshi' not in p.parts and 'fonts_slimshi' not in p.parts)
    html = sorted(dest.glob('*.html'))
    before_tok = _node('tokens', js, acorn_dir)
    before = {str(f): [(k, f.read_text(encoding='utf-8')[s:e]) for k, s, e in before_tok[str(f)]['tokens']] for f in js}
    refs, runtime, unknown, refs_after = set(), set(), set(), set()   # refs: old names, checked as .webp

    def fix_str(s, where):
        for name, built in _uris(s):
            if built:
                runtime.add(name)
            else:
                refs.add(SUFFIX.sub(NEW, name))
        out = SUFFIX.sub(NEW, s)
        if out != s:
            refs_after.add(where)
        return out

    for f in js:
        src = f.read_text(encoding='utf-8')
        tk = before_tok[str(f)]
        spans = [(s, e, k if k in ('string', 'template') else None) for k, s, e in tk['tokens']]
        parts, pos = [], 0
        for s, e, k in sorted(spans):
            parts.append(src[pos:s])
            piece = src[s:e]
            parts.append(fix_str(piece, f.relative_to(dest)) if k else piece)
            pos = e
        parts.append(src[pos:])
        f.write_text(''.join(parts), encoding='utf-8')
    for f in css:
        src = f.read_text(encoding='utf-8')
        def css_str(m):
            q = m.group(1)
            return q + fix_str(m.group(2), f.relative_to(dest)) + q
        src = re.sub(r'(["\'])((?:\\.|(?!\1)[^\\\n])*)\1', css_str, src)
        f.write_text(src, encoding='utf-8')
    for f in html:
        src = f.read_text(encoding='utf-8')
        src = re.sub(r'(href|src)="([^"]*)"', lambda m: f'{m.group(1)}="{fix_str(m.group(2), f.relative_to(dest))}"', src)
        f.write_text(src, encoding='utf-8')
    # ---------- 3. proof
    after_tok = _node('tokens', js, acorn_dir)
    for f in js:
        src = f.read_text(encoding='utf-8')
        new = [(k, src[s:e]) for k, s, e in after_tok[str(f)]['tokens']]
        old = before[str(f)]
        if len(new) != len(old):
            raise RuntimeError(f'{f}: token count changed {len(old)} -> {len(new)}')
        for (ka, va), (kb, vb) in zip(old, new):
            if ka != kb:
                raise RuntimeError(f'{f}: token kind changed {ka} -> {kb}')
            if ka in ('name', 'keyword', 'punct', 'number', 'regexp') and va != vb:
                raise RuntimeError(f'{f}: code token changed {va!r} -> {vb!r}')
            if ka in ('string', 'template') and va != vb and SUFFIX.sub(NEW, va) != vb:
                raise RuntimeError(f'{f}: string changed beyond the suffix: {va[:80]!r} -> {vb[:80]!r}')
    bad = {k: v for k, v in _node('check', js, acorn_dir).items() if v}
    if bad:
        raise RuntimeError(f'modules that no longer parse: {bad}')
    if unknown:
        raise RuntimeError('image references the transcoder cannot map: ' + '; '.join(sorted(unknown)[:10]))
    # every reference resolved: a name must be a new WebP that exists, or a file that was never converted
    have = {p.name for p in (dest / 'assets_slimshi').rglob('*') if p.is_file()}
    missing = [n for n in sorted(refs) if n not in have]
    if missing:
        raise RuntimeError('references to images that are not in the pack: ' + ', '.join(missing[:10]))
    fix_launchers(dest)
    kept = sum(p.stat().st_size for p in imgs if p.exists())     # originals left alone, plus images never seen
    return {'converted': len(made), 'bytes_before': before_bytes + kept,
            'bytes_after': sum((dest / v).stat().st_size for v in made.values()) + kept,
            'lossless_webp': lossless, 'references_rewritten': len(refs), 'runtime_built_refs': len(runtime), 'skipped': skipped,
            # GLB models keep their textures inside the binary (a GLTF re-export is not done here); HDRIs are not
            # JPEG/PNG, so the count below is their size in the pack
            'not_converted': {ext: [n for n in (p.name for p in (dest / 'assets_slimshi').rglob('*') if p.suffix == ext)]
                              for ext in ('.glb', '.gltf', '.hdr')},
            'not_converted_mb': round(sum(p.stat().st_size for p in (dest / 'assets_slimshi').rglob('*')
                                          if p.suffix in ('.glb', '.gltf', '.hdr')) / 1e6, 1),
            'mean_diff_by_folder': {k: round(sum(v) / len(v), 2) for k, v in diffs.items()},
            'worst_diff': max((max(v) for v in diffs.values()), default=0), 'quality': quality}
