"""Check that every named import between the game's modules is exported by its source.

python check_imports_slimshi.py [game_dir_or_js_dir]   (defaults to the game's js_slimshi)
"""
import re
import sys
from pathlib import Path

root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
if (root / 'js_slimshi').is_dir():
    root = root / 'js_slimshi'
files = {p.name: p.read_text() for p in root.glob('*.js')}
if not files:
    sys.exit(f'no .js files under {root}')
print(f'{len(files)} modules in {root}')
exports = {}
for name, src in files.items():
    ex = set()
    for m in re.finditer(r'export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)', src):
        ex.add(m.group(1))
    for m in re.finditer(r'export\s*\{([^}]*)\}', src):
        for part in m.group(1).split(','):
            part = part.strip()
            if not part:
                continue
            ex.add(part.split(' as ')[-1].strip())
    exports[name] = ex

bad = 0
for name, src in files.items():
    for m in re.finditer(r'import\s*\{([^}]*)\}\s*from\s*[\'"]\./([^\'"]+)[\'"]', src):
        names = [n.strip().split(' as ')[0].strip() for n in m.group(1).split(',') if n.strip()]
        target = m.group(2)
        if target not in exports:
            print(f'{name}: imports from missing file {target}')
            bad += 1
            continue
        for n in names:
            if n not in exports[target]:
                print(f'{name}: {n} is not exported by {target}')
                bad += 1
# a name another module exports, called here, but neither imported nor declared here: the
# module loads fine and throws ReferenceError only when that line runs (e.g. a fight at sea)
import_re = re.compile(r'import\s*\{([^}]*)\}\s*from')
def code_only(src):
    # drop comments and template strings (shader and CSS source live there) before matching calls
    src = re.sub(r'/\*.*?\*/', ' ', src, flags=re.S)
    src = re.sub(r"(?<![:'\"\\])//[^\n]*", ' ', src)
    return re.sub(r'`(?:\\.|[^`\\])*`', '``', src, flags=re.S)

for name, raw in files.items():
    src = code_only(raw)
    known = set()
    for m in import_re.finditer(src):
        known |= {n.strip().split(' as ')[-1].strip() for n in m.group(1).split(',') if n.strip()}
    for m in re.finditer(r'import\s+\*\s+as\s+([\w$]+)|import\s+([\w$]+)\s+from', src):
        known.add(m.group(1) or m.group(2))
    declared = set(re.findall(r'(?:function\s*\*?\s*|(?:const|let|var|class)\s+)([A-Za-z_$][\w$]*)', src))
    declared |= set(re.findall(r'(?:const|let|var)\s*\{([^}]*)\}', src) and
                    [x.strip().split(':')[-1].split('=')[0].strip() for g in re.findall(r'(?:const|let|var)\s*\{([^}]*)\}', src) for x in g.split(',')])
    # destructured parameters ({ a, b = 1 }) and object-literal / class methods  name(args) {
    for g in re.findall(r'\(\s*\{([^}]*)\}', src):
        declared |= {x.strip().split(':')[-1].split('=')[0].strip() for x in g.split(',')}
    methods = set(re.findall(r'^\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{', src, re.M))
    declared |= methods
    for other, ex in exports.items():
        if other == name:
            continue
        for fn in ex:
            if fn in known or fn in declared or len(fn) < 4:
                continue
            if re.search(r'(?<![\w$.])' + re.escape(fn) + r'\s*\(', src):
                print(f'{name}: calls {fn}() (exported by {other}) without importing it')
                bad += 1
print('problems:', bad)
