"""Public-edition edit, applied at pack time to the COPY of the game (never to the live tree).

    from public_edit_slimshi import PublicEdit
    pe = PublicEdit(names_json, acorn_dir)
    pe.edit_tree(dest)          # rewrites .js / .css / .html / .py under dest in place
    pe.leftovers(dest)          # hits of every must_not_remain pattern (should be empty)

What it changes, and nothing else:
  * text pairs, only inside string literals, template text, HTML text / a few attributes and CSS strings;
  * ids and id_stems: whole tokens, renamed the same way everywhere (identifiers, property keys, string
    ids, CSS classes), so a spot id and the table keys that use it stay in step;
  * comments in game code are removed.
How it proves that:
  * acorn tokenises every module before and after; the token kinds must match one for one, every
    punctuator, keyword, number and regex must be byte-identical, and every changed identifier must be
    exactly the mapped name; then acorn parses every edited module;
  * a rename target must not already exist anywhere in the build (no accidental merge of two names);
  * a path or file name inside a string (anything ending in .js/.jpg/.glb/... or starting ./ or /) must
    come out unchanged, so no asset reference can be renamed.
Any failure raises, and the pack stops.
"""
import io
import json
import keyword
import os
import re
import subprocess
import tokenize
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORD = r'A-Za-z0-9_$'
PATHLIKE = re.compile(r"(?:\.{0,2}/)?[A-Za-z0-9_\-./]*\.(?:js|mjs|css|html|json|jpg|jpeg|png|webp|ktx2|glb|gltf|bin|hdr|woff2?|svg|txt|py|db)\b"
                      r"|(?:\./|\.\./)[A-Za-z0-9_\-./]+")
CAMEL = re.compile(r'[A-Z]?[a-z0-9]+|[A-Z]+(?![a-z])|[_$]+')


class EditError(RuntimeError):
    pass


def _bounded(s):
    """Regex for a text pair: ends that are word characters must sit on a word boundary."""
    a = f'(?<![{WORD}])' if re.match(f'[{WORD}]', s[0]) else ''
    b = f'(?![{WORD}])' if re.match(f'[{WORD}]', s[-1]) else ''
    return re.compile(a + re.escape(s) + b)


class PublicEdit:
    def __init__(self, names_path, acorn_dir):
        cfg = json.loads(Path(names_path).read_text(encoding='utf-8'))
        self.cfg = cfg
        self.edition = cfg['edition']
        # '=X' pairs replace a string only when its whole content is X (a label that is also a common word)
        self.exact = {a[1:]: b for a, b in cfg['text'] if a.startswith('=')}
        self.text = [(_bounded(a), a, b) for a, b in cfg['text'] if not a.startswith('=')]
        self.ids = dict(cfg.get('ids', {}))
        self.stems = {k.lower(): v.lower() for k, v in cfg.get('id_stems', {}).items()}
        self.prefixes = dict(cfg.get('id_prefixes', {}))
        self.prefix_rx = (re.compile(f'(?<![{WORD}\\-#])(' + '|'.join(re.escape(k) for k in self.prefixes) + f')(?=[{WORD}])')
                          if self.prefixes else None)
        self.must = [re.compile(p) for p in cfg['must_not_remain']]
        # binary files (models, images, fonts) are searched as bytes for the longer names only: two-letter
        # codes like D0 or QC turn up by chance in compressed data
        # (and as a whole word, since four letters also turn up inside compressed pixels)
        self.must_bin = [re.compile(rb'(?<![A-Za-z0-9])' + re.escape(p.encode()) + rb'(?![A-Za-z0-9])')
                         for p in cfg.get('must_not_remain_binary', [])]
        self.warn = [re.compile(p) for p in cfg.get('warn_only', [])]
        self.acorn_dir = str(acorn_dir)
        self.renamed = {}          # identifier -> new identifier, filled by edit_tree
        self.log = []              # (file, kind, old, new)
        for a, b in cfg['text']:
            for bad in ('`', '${', '\\', '\n'):
                if bad in b:
                    raise EditError(f'text replacement for {a!r} contains {bad!r}')

    # ---------- names ----------
    def rename_ident(self, name):
        if name in self.ids:
            return self.ids[name]
        for a, b in self.prefixes.items():
            if name.startswith(a) and len(name) > len(a):
                return b + name[len(a):]
        parts = CAMEL.findall(name)
        if ''.join(parts) != name:
            return name
        out, hit = [], False
        for p in parts:
            low = p.lower()
            if low in self.stems and (p == low or p == low.capitalize()):
                new = self.stems[low]
                out.append(new if p == low else new.capitalize())
                hit = True
            else:
                out.append(p)
        return ''.join(out) if hit else name

    def _token_re(self):
        keys = sorted(set(self.renamed) | set(self.ids), key=len, reverse=True)
        if not keys:
            return None
        return re.compile(f'(?<![{WORD}\\-#])(' + '|'.join(re.escape(k) for k in keys) + f')(?![{WORD}\\-])')

    def _map_token(self, m):
        k = m.group(1)
        return self.renamed.get(k) or self.ids.get(k) or k

    # ---------- text inside a string ----------
    def edit_text(self, s, where, quote=None):
        orig = s
        if s in self.exact:
            s = self.exact[s]
        for rx, a, b in self.text:
            s = rx.sub(b, s)
        if self.tok_rx is not None:
            s = self.tok_rx.sub(self._map_token, s)
        if self.prefix_rx is not None:
            s = self.prefix_rx.sub(lambda m: self.prefixes[m.group(1)], s)
        if s != orig:
            if quote and quote in s and quote not in orig:
                raise EditError(f'{where}: replacement adds the quote character {quote!r}: {s[:80]!r}')
            if PATHLIKE.findall(orig) != PATHLIKE.findall(s):
                raise EditError(f'{where}: refusing to change a path inside a string: {orig[:120]!r} -> {s[:120]!r}')
            self.log.append((where, 'text', orig[:100], s[:100]))
        return s

    # ---------- whole tree ----------
    def edit_tree(self, dest):
        dest = Path(dest).resolve()
        js = sorted(p for p in dest.rglob('*.js') if 'vendor_slimshi' not in p.parts)
        css = sorted(p for p in dest.rglob('*.css') if 'vendor_slimshi' not in p.parts and 'fonts_slimshi' not in p.parts)
        html = sorted(dest.glob('*.html'))
        py = sorted(dest.rglob('*.py'))
        toks = self._tokens(js)
        # every identifier in the build, before any change: targets must not collide with them
        idents = set()
        for f in js:
            src = f.read_text(encoding='utf-8')
            idents |= {src[s:e] for k, s, e in toks[str(f)]['tokens'] if k == 'name'}
        for f in py:
            idents |= {t.string for t in tokenize.generate_tokens(io.StringIO(f.read_text(encoding='utf-8')).readline)
                       if t.type == tokenize.NAME}
        for f in css:
            code = re.sub(self.CSS_SKIP, ' ', f.read_text(encoding='utf-8'))
            idents |= set(re.findall(r'[A-Za-z_][A-Za-z0-9_-]*', code))
        self.renamed = {n: self.rename_ident(n) for n in idents if self.rename_ident(n) != n}
        for old, new in list(self.renamed.items()) + list(self.ids.items()):
            if new in idents and self.rename_ident(new) == new and new != old:
                raise EditError(f'rename target already exists in the build: {old} -> {new}')
        targets = {}
        for old, new in self.renamed.items():
            if new in targets and targets[new] != old:
                raise EditError(f'two names would merge into {new}: {targets[new]}, {old}')
            targets[new] = old
        self.tok_rx = self._token_re()

        before = {}
        for f in js:
            src = f.read_text(encoding='utf-8')
            before[str(f)] = [(k, src[s:e]) for k, s, e in toks[str(f)]['tokens']]
            f.write_text(self._edit_js(src, toks[str(f)], f.relative_to(dest)), encoding='utf-8')
        # proof: the token stream changed only where the maps say it may
        after = self._tokens(js)
        for f in js:
            src = f.read_text(encoding='utf-8')
            new = [(k, src[s:e]) for k, s, e in after[str(f)]['tokens']]
            old = before[str(f)]
            if len(new) != len(old):
                raise EditError(f'{f}: token count changed {len(old)} -> {len(new)}')
            for (ka, va), (kb, vb) in zip(old, new):
                if ka != kb:
                    raise EditError(f'{f}: token kind changed {ka} {va!r} -> {kb} {vb!r}')
                if ka == 'name' and vb != self.renamed.get(va, va):
                    raise EditError(f'{f}: identifier {va!r} became {vb!r}')
                if ka not in ('name', 'string', 'template') and va != vb:
                    raise EditError(f'{f}: code token changed {va!r} -> {vb!r}')
            if after[str(f)]['comments']:
                raise EditError(f'{f}: comments left after stripping')
        bad = {k: v for k, v in self._node('check', js).items() if v}
        if bad:
            raise EditError(f'modules that no longer parse: {bad}')
        for f in css:
            f.write_text(self._edit_css(f.read_text(encoding='utf-8'), f.relative_to(dest)), encoding='utf-8')
        for f in html:
            f.write_text(self._edit_html(f.read_text(encoding='utf-8'), f.relative_to(dest)), encoding='utf-8')
        for f in py:
            f.write_text(self._edit_py(f.read_text(encoding='utf-8'), f.relative_to(dest)), encoding='utf-8')
            compile(f.read_text(encoding='utf-8'), str(f), 'exec')
        return {'js': len(js), 'css': len(css), 'html': len(html), 'py': len(py),
                'identifiers_renamed': len(self.renamed), 'string_edits': sum(1 for x in self.log if x[1] == 'text')}

    # ---------- node / acorn ----------
    def _node(self, mode, files):
        out = {}
        for i in range(0, len(files), 40):
            chunk = [str(f) for f in files[i:i + 40]]
            r = subprocess.run(['node', str(HERE / 'jstok_slimshi.mjs'), mode, *chunk], capture_output=True, text=True,
                               env={**os.environ, 'ACORN_DIR': self.acorn_dir}, cwd='/')
            if r.returncode:
                raise EditError(f'acorn {mode} failed: {r.stderr[-800:]}')
            out.update(json.loads(r.stdout))
        return out

    def _tokens(self, files):
        return self._node('tokens', files)

    # ---------- JS ----------
    def _edit_js(self, src, tk, where):
        spans = [(s, e, 'comment', blk) for s, e, blk in tk['comments']]
        spans += [(s, e, k, None) for k, s, e in tk['tokens'] if k in ('string', 'template', 'name')]
        spans.sort()
        out, pos = [], 0
        for s, e, kind, blk in spans:
            if s < pos:
                continue
            out.append(src[pos:s])
            piece = src[s:e]
            if kind == 'comment':
                # keep line structure, so automatic semicolon insertion reads the code the same way
                out.append(('\n' if '\n' in piece else ' ') if blk else '')
            elif kind == 'name':
                out.append(self.renamed.get(piece, piece))
            elif kind == 'string':
                q = piece[0]
                out.append(q + self.edit_text(piece[1:-1], f'{where}:{s}', quote=q) + q)
            else:
                out.append(self.edit_text(piece, f'{where}:{s}', quote='`'))
            pos = e
        out.append(src[pos:])
        text = ''.join(out)
        # blank lines left by removed comments
        return re.sub(r'\n[ \t]*\n(?:[ \t]*\n)+', '\n\n', text)

    # ---------- CSS ----------
    CSS_SKIP = re.compile(r'/\*.*?\*/|"(?:[^"\\\n]|\\.)*"|\'(?:[^\'\\\n]|\\.)*\'|url\([^)]*\)', re.S)

    def _edit_css(self, src, where):
        out, i = [], 0
        for m in self.CSS_SKIP.finditer(src):
            out.append(self._css_code(src[i:m.start()]))
            t = m.group(0)
            if t.startswith('/*'):
                out.append('')
            elif t.startswith('url('):
                out.append(t)
            else:
                out.append(t[0] + self.edit_text(t[1:-1], f'{where}:{m.start()}', quote=t[0]) + t[0])
            i = m.end()
        out.append(self._css_code(src[i:]))
        return re.sub(r'\n[ \t]*\n(?:[ \t]*\n)+', '\n\n', ''.join(out))

    def _css_code(self, s):
        return self.tok_rx.sub(self._map_token, s) if self.tok_rx is not None else s

    # ---------- HTML ----------
    def _edit_html(self, src, where):
        out, i = [], 0
        for m in re.finditer(r'<script\b.*?</script>|<style\b.*?</style>|<!--.*?-->|<[^>]+>', src, re.S | re.I):
            out.append(self.edit_text(src[i:m.start()], f'{where}:{i}'))
            tag = m.group(0)
            if tag.lower().startswith(('<script', '<style')):
                out.append(tag)
            elif tag.startswith('<!--'):
                out.append('')
            else:
                out.append(re.sub(r'\b(title|aria-label|alt|content)="([^"]*)"',
                                  lambda a: f'{a.group(1)}="{self.edit_text(a.group(2), where, quote=chr(34))}"', tag))
            i = m.end()
        out.append(self.edit_text(src[i:], f'{where}:{i}'))
        return ''.join(out)

    # ---------- Python (server code, if any is packed) ----------
    def _edit_py(self, src, where):
        lines = src.splitlines(keepends=True)
        starts = [0]
        for ln in lines:
            starts.append(starts[-1] + len(ln))
        at = lambda rc: starts[rc[0] - 1] + rc[1]
        edits = []
        for t in tokenize.generate_tokens(io.StringIO(src).readline):
            s, e = at(t.start), at(t.end)
            if t.type == tokenize.COMMENT:
                edits.append((s, e, ''))
            elif t.type == tokenize.NAME and not keyword.iskeyword(t.string):
                new = self.renamed.get(t.string) or self.rename_ident(t.string)
                if new != t.string:
                    edits.append((s, e, new))
            elif t.type == tokenize.STRING:
                m = re.match(r'([rRbBuUfF]*)(\'\'\'|"""|\'|")(.*)\2$', t.string, re.S)
                if m and 'b' not in m.group(1).lower():
                    body = self.edit_text(m.group(3), f'{where}:{t.start[0]}', quote=m.group(2)[0])
                    edits.append((s, e, m.group(1) + m.group(2) + body + m.group(2)))
            elif getattr(tokenize, 'FSTRING_MIDDLE', None) == t.type:
                edits.append((s, e, self.edit_text(t.string, f'{where}:{t.start[0]}')))
        for s, e, new in sorted(edits, reverse=True):
            src = src[:s] + new + src[e:]
        return src

    # ---------- checks ----------
    def leftovers(self, dest, patterns=None):
        """Every hit of the must_not_remain patterns in the packed folder: text files fully, binaries by bytes."""
        pats = patterns or self.must
        hits = []
        for f in sorted(Path(dest).rglob('*')):
            if not f.is_file():
                continue
            rel = f.relative_to(dest)
            for p in pats:
                if p.search(str(rel)):
                    hits.append(f'{rel}: file name matches {p.pattern}')
            data = f.read_bytes()
            try:
                text = data.decode('utf-8')
            except UnicodeDecodeError:
                if patterns is None:
                    for p in self.must_bin:
                        for m in p.finditer(data):
                            hits.append(f'{rel}: bytes {m.group(0)!r} at offset {m.start()}')
                continue
            pats_here = pats
            if 'vendor_slimshi' in rel.parts:
                # third-party code: two-letter codes and pinyin syllables occur in it by chance
                pats_here = [p for p in pats if 'D0|T3|E2' not in p.pattern and 'QC' not in p.pattern and 'siji' not in p.pattern.lower()]
            for p in pats_here:
                for m in p.finditer(text):
                    line = text.count('\n', 0, m.start()) + 1
                    ctx = text[max(0, m.start() - 40):m.end() + 40].replace('\n', ' ')
                    hits.append(f'{rel}:{line}: {m.group(0)!r} in ...{ctx}...')
        return hits
