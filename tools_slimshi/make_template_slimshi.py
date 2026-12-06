"""Build the skill's game template from the live game.

python3 make_template_slimshi.py <game_dir> <skill_dir>

Copies code, styles, assets, vendor files and only the font pieces the text needs; strips
the _slimshi suffix from names; swaps team-specific names for generic ones; then reports
anything team-specific that is left.
"""
import re
import shutil
import sys
from pathlib import Path

game, skill = Path(sys.argv[1]), Path(sys.argv[2])
out = skill / 'templates' / 'game'
if out.exists():
    shutil.rmtree(out)
out.mkdir(parents=True)

# generic names for the in-jokes (order matters: longer first)
SWAP = [
    ('fida_profile_dev_slimshi_v1', 'angler_profile_dev_v1'), ('fida_profile_slimshi_v1', 'angler_profile_v1'),
    ('fida_mode_slimshi', 'angler_mode'), ('window.__fida', 'window.__game'), ('__fida', '__game'),
    ('Fida 钓场', '数据钓场'), ('Fida Angler', 'Data Angler'), ('Fida 指数', '品质指数'), ('Fida index', 'Quality index'),
    ("'FIDA 台钓'", "'ANGLER 台钓'"), ("'FIDA JIG'", "'ANGLER JIG'"), ("'FIDA'", "'ANGLER'"), ('>Fida<', '>Q<'),
    ("'Fida'", "'Data'"), ('Fida ${', 'Q ${'), ('`Fida ${', '`Q ${'), (' Fida ', ' Q '),
    ('买下 Surge 的鱼塘', '买下私人鱼塘'), ('Bought the Surge pond', 'Bought the private pond'), ('Fida +1', '品质 +1'),
    ('fidaBar', 'qualityBar'), ('cc.fida', 'cc.quality'), (" fida: '", " quality: '"),
    ('boughtSurge', 'boughtPond'), ('buildSurge', 'buildPrivatePond'), ("class: 'fida'", "class: 'latin-in'"), ('.fida', '.latin-in'),
    ('Opus 标准秤', '标准秤'), ('Opus standard scale', 'Standard scale'), ('20号 · Opus 标准', '20号 · 顶级'), ('20 · Opus standard', '20 · top grade'),
    ('Surge 鱼塘', '私人鱼塘'), ('Surge pond', 'Private pond'), ('百斤巨物', '百斤巨物'),
    ('聚源山庄', '山庄'), ('Juyuan Villa', 'Garden villa'),
    ('远海 Harbor', '远海'), ('Open sea (Harbor)', 'Open sea'),
    ('秘密代号 D0', '会员'), ('code name D0', 'members only'),
    ("'D0'", "'VIP'"), ('D0 ', 'VIP '), ('D0。', 'VIP。'),
    ("'T3'", "'Crew'"), ('T3 的', 'Crew 的'), ("T3's", "Crew's"), ("'E2'", "'Club'"), ('E2 的', 'Club 的'), ("E2's", "Club's"),
    ('质检方。', '老钓友。'), ('The QC side.', 'Regulars.'),
    ("'surge'", "'private'"), ('surge: ', 'private: '), ('surge:     ', 'private:   '), ('RINGS.surge', 'RINGS.private'), ("'surge:tai'", "'private:tai'"), ("'surge:lure'", "'private:lure'"),
    ('`fida_${', '`photo_${'), ("'Opus'", "'Pro'"), ("'Opus' is the house standard", "'Pro' is the house standard"), ("n === 'Opus'", "n === 'Pro'"),
]

def rename(name):
    return name.replace('_slimshi', '')

def fix_paths(text):
    text = re.sub(r'([A-Za-z0-9_\-]+)_slimshi(\.[a-z0-9]+)', r'\1\2', text)
    # names built at run time from a stem and a suffix
    text = text.replace("'_slimshi.jpg'", "'.jpg'").replace("'_slimshi.glb'", "'.glb'").replace("'./assets_slimshi/scan/'", "'./assets/scan/'")
    text = text.replace('assets_slimshi', 'assets').replace('fonts_slimshi', 'fonts').replace('vendor_slimshi', 'vendor').replace('js_slimshi', 'js')
    return text

def swap(text):
    for a, b in SWAP:
        text = text.replace(a, b)
    return text

used = set()
for sub in ['js_slimshi']:
    (out / rename(sub)).mkdir()
    for f in sorted((game / sub).glob('*.js')):
        t = swap(fix_paths(f.read_text()))
        used.update(t)
        (out / rename(sub) / rename(f.name)).write_text(t)
for f in ['index.html', 'css_slimshi/game_slimshi.css', 'labs_slimshi/scanview_slimshi.html', 'labs_slimshi/handlab_slimshi.html', 'labs_slimshi/fishlab_slimshi.html', 'labs_slimshi/tacklelab_slimshi.html']:
    t = swap(fix_paths((game / f).read_text()))
    used.update(t)
    (out / rename(f)).write_text(t)
# assets: copy with the suffix stripped from every file name, to match the rewritten references
# scanned files: only the ones the game names (the fetch keeps a few spares for later use)
scan_used = set(re.findall(r"'([a-z0-9_]+_(?:diff|nor|arm))'", (game / 'js_slimshi' / 'core_slimshi.js').read_text()))
# any module may name a scanned map straight from ./assets_slimshi/scan/ (cloth, terrain, ...)
for jf in (game / 'js_slimshi').glob('*.js'):
    scan_used |= set(re.findall(r"scan/([a-z0-9_]+)_slimshi\.jpg", jf.read_text()))
scan_used |= set(re.findall(r"'([a-z0-9_]+)'", re.search(r"const FILES = \[(.*?)\];", (game / 'js_slimshi' / 'scan_slimshi.js').read_text(), re.S).group(1)))
for f in (game / 'assets_slimshi').rglob('*'):
    if f.is_file():
        if f.parent.name == 'scan' and f.suffix in ('.jpg', '.glb') and rename(f.stem) not in scan_used:
            continue
        dst = out / 'assets' / Path(*[rename(part) for part in f.relative_to(game / 'assets_slimshi').parts])
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(f, dst)
shutil.copytree(game / 'vendor_slimshi', out / 'vendor')

# fonts: keep only the pieces whose unicode range covers characters we use
(out / 'fonts').mkdir()
css_out = []
kept = 0
for fam_dir in ['brush', 'serif']:
    src = (game / 'fonts_slimshi' / fam_dir / 'source_400_slimshi.css').read_text()
    (out / 'fonts' / fam_dir).mkdir()
    shutil.copy(game / 'fonts_slimshi' / fam_dir / 'LICENSE_slimshi.txt', out / 'fonts' / fam_dir / 'LICENSE.txt')
    for block in re.findall(r'@font-face\s*\{[^}]*\}', src):
        rng = re.search(r'unicode-range:\s*([^;]+);', block).group(1)
        url = re.search(r'url\(\./files/([^)]+?\.woff2)\)', block).group(1)
        cps = []
        for part in rng.split(','):
            part = part.strip().replace('U+', '')
            if '-' in part:
                a, b = part.split('-'); cps.append((int(a, 16), int(b, 16)))
            elif part:
                cps.append((int(part, 16), int(part, 16)))
        if not any(lo <= ord(ch) <= hi for ch in used for lo, hi in cps):
            continue
        shutil.copy(game / 'fonts_slimshi' / fam_dir / url, out / 'fonts' / fam_dir / url)
        kept += 1
        block = re.sub(r"src: url\(\./files/([^)]+?\.woff2)\) format\('woff2'\), url\(\./files/[^)]+?\.woff\) format\('woff'\);",
                       lambda m: f"src: url(./{fam_dir}/{m.group(1)}) format('woff2');", block)
        css_out.append(block)
sys.path.insert(0, str(Path(__file__).parent))
from font_exclude_slimshi import exclude
(out / 'fonts' / 'fonts.css').write_text(exclude('\n'.join(css_out), 'ZCOOL XiaoWei', '回'))

# the text face and the numerals: same filter, from the game's second stylesheet
num_src = (game / 'fonts_slimshi' / 'text_num_slimshi.css').read_text()
num_out = []
for block in re.findall(r'@font-face\s*\{[^}]*\}', num_src):
    rng = re.search(r'unicode-range:\s*([^;]+);', block).group(1)
    m = re.search(r'url\(\./(num|text)/([^)]+?\.woff2)\)', block)
    cps = []
    for part in rng.split(','):
        part = part.strip().replace('U+', '')
        if '-' in part:
            a, b = part.split('-'); cps.append((int(a, 16), int(b, 16)))
        elif part:
            cps.append((int(part, 16), int(part, 16)))
    # digits, letters and punctuation the HUD prints are always wanted
    always = any(lo <= ord(ch) <= hi for ch in '0123456789.,:/%+- kgm°CN' for lo, hi in cps)
    if not always and not any(lo <= ord(ch) <= hi for ch in used for lo, hi in cps):
        continue
    sub, fn = m.group(1), m.group(2)
    fn_out = rename(fn)
    (out / 'fonts' / sub).mkdir(exist_ok=True)
    shutil.copy(game / 'fonts_slimshi' / sub / fn, out / 'fonts' / sub / fn_out)
    num_out.append(re.sub(r'url\(\./[^)]+?\)', f'url(./{sub}/{fn_out})', block))
(out / 'fonts' / 'text_num.css').write_text('\n'.join(num_out))
print('text faces kept:', len(num_out))
for sub in ('num', 'text'):
    lic = game / 'fonts_slimshi' / sub / 'LICENSE_slimshi.txt'
    if lic.exists(): shutil.copy(lic, out / 'fonts' / sub / 'LICENSE.txt')

(out / 'tools').mkdir()
for t in ['serve_slimshi.py', 'gen_textures_slimshi.py', 'regress_slimshi.py']:
    (out / 'tools' / rename(t)).write_text(swap(fix_paths((game / 'tools_slimshi' / t).read_text())))

README = """# Fishing game template

A complete offline browser fishing game (three.js, ES modules). Serve the folder over HTTP:

    python3 tools/serve.py 8000 127.0.0.1     # then open http://127.0.0.1:8000/

`?dev=1` opens developer mode (everything unlocked, F2 panel), `?manual` stops the frame loop so
a test can drive it (`window.__game.tick()`, `.step()`, `.sim()`), `?q=low|medium|high` forces
quality, `?lang=en|zh`.

## Files

| file | what it holds |
| --- | --- |
| js/main.js | boot, the one frame loop, the test handle `window.__game` |
| js/core.js | helpers, quality presets, the post chain (atmosphere, bloom, inset, grade), input, textures |
| js/sky.js | time-of-day and weather presets, sky, sun, image-based light |
| js/water.js | pond/river water (bed-aware, ripples, current), ocean (Gerstner, shoaling surf), bed baking |
| js/nature.js | terrain, foliage cards and blades, trees, rocks, ridges |
| js/spots.js, spots2.js, spots3.js, spots4.js | the swims: ditch, reservoir, villa, private pond, sea; stream; frozen lake; rocky coast |
| js/places.js, props.js | buildings and props; static merging |
| js/fish.js | parametric fish with painted skins |
| js/scan.js | photo-scanned models (rocks, stumps, logs, ferns, jetty, props): loading, rock kits, wet-band shader |
| js/tackle.js, tackle2.js, reels.js | rods, line, float, hooks, lures and baits; fly gear, ice gear; spinning, baitcasting and conventional reels |
| js/modes.js, modes2.js | float, lure, sea, raid; fly, ice — and the shared fight model |
| js/arms.js | first-person arms; rigged hands posed per grip, legs |
| js/life2.js, fx.js | wildlife (dragonfly, heron, ducks, leaves), particles, rises and jumps |
| js/weather2.js | god rays, lens flare, rain on the lens, storms, flowing time |
| js/music.js, audio.js | generative score; ambience and sound effects |
| js/meta.js, photo.js | daily tasks and tournaments; photo mode |
| js/content.js | every species, swim, method, line, bait, lure, review card and string |
| js/profile.js | the save, bites, catches, ranks |
| js/ui.js, dev.js, reveal.js, aquarium.js, feel.js | interface, developer panel, catch reveal, aquarium, excitement layer |
| tools/regress.py | play every swim × method to a landed fish, headless, with screenshots |
| tools/gen_textures.py | regenerate the textures in assets/tex |
| assets/scan, assets/hands | photo-scanned textures and models (CC0) and rigged hands (MIT); licences inside |
| scanview.html, handlab.html, fishlab.html, tacklelab.html | developer pages: every scan, every hand pose round a bar, every fish, every lure and bait, studio-lit |

## Controls

Left button: cast / strike / reel / lift. Right click: twitch, mend, shimmy. Right drag: look.
Wheel or 1–5: reel speed. Q/E: drag. Space: set the hook (lure), land. C: lure camera.
T: run to the tip-up (ice). R: move to another hole (ice). Hold F: open the bail and let line out
(the lure or jig sinks). P: photo mode. F2: developer panel.
"""
(out / 'README.md').write_text(README)

# every asset the code names must exist in the template
missing = []
for f in (out / 'js').glob('*.js'):
    t = f.read_text()
    for m in re.finditer(r"'([a-z0-9_]+\.(?:jpg|png))'", t):
        if not (out / 'assets' / 'tex' / m.group(1)).exists():
            missing.append(f'{f.name}: {m.group(1)}')
    for m in re.finditer(r"'\./(assets/[a-z0-9_/]+\.(?:glb|jpg))'", t):
        if not (out / m.group(1)).exists():
            missing.append(f'{f.name}: {m.group(1)}')
# scanned files named at run time
scan_js = (out / 'js' / 'scan.js').read_text()
files = re.search(r"const FILES = \[(.*?)\];", scan_js, re.S).group(1)
for n in re.findall(r"'([a-z0-9_]+)'", files):
    if not (out / 'assets' / 'scan' / (n + '.glb')).exists():
        missing.append(f'scan.js: {n}.glb')
core_js = (out / 'js' / 'core.js').read_text()
for n in re.findall(r": '([a-z0-9_]+_(?:diff|nor|arm))'", core_js):
    if not (out / 'assets' / 'scan' / (n + '.jpg')).exists():
        missing.append(f'core.js: {n}.jpg')
print('missing assets:', len(missing))
for l in missing[:20]:
    print('  ', l)

# report anything team-specific that survived
left = []
for f in out.rglob('*'):
    if f.suffix in ('.js', '.html', '.css', '.py') and f.is_file() and 'vendor' not in f.parts:
        t = f.read_text()
        for word in ['_slimshi', 'Surge', 'surge', 'D0', 'T3', 'E2 ', 'Opus', 'Fida', 'fida', 'slimshi', 'Juyuan', '聚源']:
            for m in re.finditer(re.escape(word), t):
                line = t[:m.start()].count('\n') + 1
                left.append(f'{f.relative_to(out)}:{line}: {word}')
print('font pieces kept:', kept)
print('leftovers:', len(left))
for l in left[:60]:
    print('  ', l)
