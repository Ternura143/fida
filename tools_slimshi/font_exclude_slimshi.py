"""Remove code points from a font family's unicode-range in a CSS file (glyphs the font
draws wrongly fall back to the next font). python font_exclude_slimshi.py CSS FAMILY CHARS"""
import re, sys

def subtract(rng, cps):
    out = []
    for part in rng.split(','):
        part = part.strip()
        if not part:
            continue
        p = part.replace('U+', '')
        a, b = (p.split('-') + [p])[:2] if '-' in p else (p, p)
        lo, hi = int(a, 16), int(b, 16)
        cur = lo
        for cp in sorted(c for c in cps if lo <= c <= hi):
            if cur <= cp - 1:
                out.append(f'U+{cur:x}' if cur == cp - 1 else f'U+{cur:x}-{cp - 1:x}')
            cur = cp + 1
        if cur <= hi:
            out.append(f'U+{cur:x}' if cur == hi else f'U+{cur:x}-{hi:x}')
    return ','.join(out)

def exclude(css, family, chars):
    cps = {ord(c) for c in chars}
    def fix(m):
        block = m.group(0)
        if f"'{family}'" not in block:
            return block
        return re.sub(r'unicode-range:\s*([^;]+);', lambda r: f'unicode-range: {subtract(r.group(1), cps)};', block)
    return re.sub(r'@font-face\s*\{[^}]*\}', fix, css)

if __name__ == '__main__':
    path, fam, chars = sys.argv[1:4]
    s = open(path).read()
    open(path, 'w').write(exclude(s, fam, chars))
    print('done')
