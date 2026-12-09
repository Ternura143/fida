#!/usr/bin/env python3
"""Audit scoped font assets, WOFF2 binaries, weight ranges, and glyph coverage for Fida.

Also builds the two atomic unified Noto Serif SC WOFF2 bundles:

    python3 fonts_slimshi/font_audit_slimshi.py --build
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FONTS_ROOT = ROOT / "fonts_slimshi"
TEXT_DIR = FONTS_ROOT / "text"
UNIFIED_DIR = FONTS_ROOT / "unified_slimshi"
FONT_CSS_FILES = [
    FONTS_ROOT / "fonts_slimshi.css",
    FONTS_ROOT / "text_num_slimshi.css",
]
SCAN_GLOBS = [
    ROOT / "index.html",
    *sorted((ROOT / "css_slimshi").glob("*.css")),
    *sorted((ROOT / "js_slimshi").glob("*.js")),
    *sorted((ROOT / "server_slimshi").glob("*.py")),
    *sorted((ROOT / "docs_slimshi").rglob("*.md")),
]
SLICE_119_CJK = tuple("、。一中新日月有点的网，：")
TARGET_GLYPHS = tuple("的鲯鳜鰤鳕鲌鳙鲐镩鲂鲴鲈鳟鲑鳗鳅鲫鲤鳊翘嘴鎏篆跋舷锚")
UNIFIED_400 = UNIFIED_DIR / "fida-cjk-400-normal_slimshi.woff2"
UNIFIED_600 = UNIFIED_DIR / "fida-cjk-600-normal_slimshi.woff2"
WORK_TMP = ROOT / "tmp_work_slimshi" / "font_fix_slimshi" / "merge_slimshi"

URL_RE = re.compile(r"url\(([^)]+)\)")
FACE_RE = re.compile(r"@font-face\s*{(.*?)}", re.S)
FAMILY_RE = re.compile(r"font-family:\s*(['\"])(.*?)\1\s*;")
WEIGHT_RE = re.compile(r"font-weight:\s*([^;]+);")
UNICODE_RE = re.compile(r"unicode-range:\s*([^;]+);")
SRC_RE = re.compile(r"src:\s*url\(([^)]+)\)")
SLICE_400_RE = re.compile(r"noto-serif-sc-(?:ext)?(\d+)-400-normal_slimshi\.woff2$")
SLICE_600_RE = re.compile(r"noto-serif-sc-(?:ext)?(\d+)-600-normal_slimshi\.woff2$")
NUM_SLICE_RE = re.compile(r"noto-serif-sc-(\d+)-(\d+)-normal_slimshi\.woff2$")
EXT_SLICE_RE = re.compile(r"noto-serif-sc-ext(\d+)-(\d+)-normal_slimshi\.woff2$")

FISH_RADICAL_RANGES = ((0x9B5A, 0x9C7B), (0x9C7C, 0x9CFF))
# Keep punctuation that actually participates in mixed Chinese labels.
# Arrows / dingbats (U+2190-27BF) are included only when the repo uses them —
# pulling every geometric glyph from 128 slices bloats the atomic WOFF2 past a
# single-file budget without helping fish names.
PUNCT_SYMBOL_RANGES = (
    (0x0020, 0x007E),
    (0x00A0, 0x00FF),
    (0x2000, 0x206F),
    (0x3000, 0x303F),
    (0xFF00, 0xFFEF),
)
LEVEL1_SLICE_LO = 75
LEVEL1_SLICE_HI = 119

UNIFIED_STACK = "'Noto Serif SC', 'Songti SC', 'STSong', 'PMingLiU', serif"


def parse_unicode_range(spec: str) -> list[tuple[int, int]]:
    ranges: list[tuple[int, int]] = []
    for raw_part in spec.split(","):
        part = raw_part.strip()
        if not part or not part.upper().startswith("U+"):
            continue
        body = part[2:]
        if "-" in body:
            lo_hex, hi_hex = body.split("-", 1)
        else:
            lo_hex = hi_hex = body
        lo = int(lo_hex, 16)
        hi = int(hi_hex, 16)
        ranges.append((lo, hi))
    return ranges


def merge_ranges(ranges: list[tuple[int, int]]) -> list[tuple[int, int]]:
    if not ranges:
        return []
    ranges = sorted(ranges)
    merged = [ranges[0]]
    for lo, hi in ranges[1:]:
        prev_lo, prev_hi = merged[-1]
        if lo <= prev_hi + 1:
            merged[-1] = (prev_lo, max(prev_hi, hi))
        else:
            merged.append((lo, hi))
    return merged


def in_ranges(cp: int, ranges: list[tuple[int, int]]) -> bool:
    for lo, hi in ranges:
        if lo <= cp <= hi:
            return True
        if cp < lo:
            return False
    return False


def expand_ranges(ranges: list[tuple[int, int]]) -> set[int]:
    out: set[int] = set()
    for lo, hi in ranges:
        out.update(range(lo, hi + 1))
    return out


def format_unicode_range(cps: set[int]) -> str:
    ranges = merge_ranges([(c, c) for c in sorted(cps)])
    parts: list[str] = []
    for lo, hi in ranges:
        if lo == hi:
            parts.append(f"U+{lo:X}")
        else:
            parts.append(f"U+{lo:X}-{hi:X}")
    return ",".join(parts)


def parse_font_faces(path: Path) -> tuple[dict[str, list[tuple[int, int]]], dict[str, list[tuple[int, int]]]]:
    text = path.read_text(encoding="utf-8")
    out_family: dict[str, list[tuple[int, int]]] = {}
    out_fw: dict[str, list[tuple[int, int]]] = {}
    for body in FACE_RE.findall(text):
        family_match = FAMILY_RE.search(body)
        unicode_match = UNICODE_RE.search(body)
        weight_match = WEIGHT_RE.search(body)
        if not family_match or not unicode_match:
            continue
        family = family_match.group(2)
        weight = weight_match.group(1).strip() if weight_match else "400"
        rng = parse_unicode_range(unicode_match.group(1))
        out_family.setdefault(family, []).extend(rng)
        out_fw.setdefault(f"{family}::{weight}", []).extend(rng)
    return (
        {k: merge_ranges(v) for k, v in out_family.items()},
        {k: merge_ranges(v) for k, v in out_fw.items()},
    )


def iter_face_blocks(path: Path) -> list[dict[str, str]]:
    text = path.read_text(encoding="utf-8")
    blocks: list[dict[str, str]] = []
    for match in re.finditer(r"(?:/\*[^*]*\*/\s*)?@font-face\s*{[^}]*}", text):
        raw = match.group(0)
        body_match = FACE_RE.search(raw)
        if not body_match:
            continue
        body = body_match.group(1)
        family_match = FAMILY_RE.search(body)
        unicode_match = UNICODE_RE.search(body)
        weight_match = WEIGHT_RE.search(body)
        src_match = SRC_RE.search(body)
        blocks.append(
            {
                "raw": raw,
                "family": family_match.group(2) if family_match else "",
                "weight": weight_match.group(1).strip() if weight_match else "400",
                "unicode": unicode_match.group(1).strip() if unicode_match else "",
                "src": src_match.group(1).strip().strip("'\"") if src_match else "",
            }
        )
    return blocks


def audit_urls_and_binaries(path: Path) -> tuple[dict[str, object], set[Path]]:
    text = path.read_text(encoding="utf-8")
    missing: list[str] = []
    invalid_magic: list[str] = []
    non_slimshi: list[str] = []
    urls: list[str] = []
    resolved_files: set[Path] = set()
    for raw in URL_RE.findall(text):
        url = raw.strip().strip("'\"")
        if url.startswith("data:"):
            continue
        urls.append(url)
        fp = (path.parent / url).resolve()
        if not fp.exists() or fp.stat().st_size == 0:
            missing.append(url)
            continue
        resolved_files.add(fp)
        if not fp.name.endswith("_slimshi.woff2"):
            non_slimshi.append(url)
        magic = fp.read_bytes()[:4]
        if magic not in (b"wOF2", b"wOFF"):
            invalid_magic.append(f"{url} ({magic!r})")
    return (
        {
            "file": str(path.relative_to(ROOT)),
            "total_urls": len(urls),
            "missing_urls": missing,
            "invalid_magic_urls": invalid_magic,
            "non_slimshi_urls": non_slimshi,
        },
        resolved_files,
    )


def collect_used_chars(paths: list[Path]) -> set[str]:
    chars: set[str] = set()
    for path in paths:
        if not path.exists():
            continue
        text = path.read_text(encoding="utf-8")
        for ch in text:
            if ch in {"\n", "\r", "\t"}:
                continue
            if unicodedata.category(ch).startswith("C"):
                continue
            chars.add(ch)
    return chars


def is_cjk_like(ch: str) -> bool:
    cp = ord(ch)
    return any(
        lo <= cp <= hi
        for lo, hi in (
            (0x2E80, 0x2EFF),
            (0x2F00, 0x2FDF),
            (0x3000, 0x303F),
            (0x31C0, 0x31EF),
            (0x3400, 0x4DBF),
            (0x4E00, 0x9FFF),
            (0xF900, 0xFAFF),
            (0x20000, 0x2A6DF),
            (0x2A700, 0x2B73F),
            (0x2B740, 0x2B81F),
            (0x2B820, 0x2CEAF),
            (0x2CEB0, 0x2EBEF),
            (0xFE30, 0xFE4F),
            (0xFF00, 0xFFEF),
        )
    )


def is_emoji_like(ch: str) -> bool:
    cp = ord(ch)
    return any(
        lo <= cp <= hi
        for lo, hi in (
            (0x1F000, 0x1FAFF),
            (0x2600, 0x27BF),
        )
    )


def char_record(ch: str, brush_ranges: list[tuple[int, int]], text_ranges: list[tuple[int, int]]) -> dict[str, object]:
    return {
        "char": ch,
        "codepoint": f"U+{ord(ch):04X}",
        "name": unicodedata.name(ch, "UNKNOWN"),
        "in_ma_shan_zheng": in_ranges(ord(ch), brush_ranges),
        "in_noto_serif_sc": in_ranges(ord(ch), text_ranges),
    }


def try_import_fonttools():
    try:
        from fontTools.ttLib import TTFont  # noqa: F401

        return True
    except Exception:
        return False


def font_cmap_codepoints(path: Path) -> set[int]:
    from fontTools.ttLib import TTFont

    font = TTFont(str(path), lazy=True)
    try:
        cmap = font.getBestCmap() or {}
        return set(cmap)
    finally:
        font.close()


def slice_index(path: Path) -> tuple[str, int, int] | None:
    name = path.name
    num = NUM_SLICE_RE.search(name)
    if num:
        return ("num", int(num.group(1)), int(num.group(2)))
    ext = EXT_SLICE_RE.search(name)
    if ext:
        return ("ext", int(ext.group(1)), int(ext.group(2)))
    return None


def list_weight_slices(weight: int) -> list[Path]:
    needle = f"-{weight}-normal_slimshi.woff2"
    return sorted(p for p in TEXT_DIR.glob("noto-serif-sc-*_slimshi.woff2") if p.name.endswith(needle))


def in_band(cp: int, bands: tuple[tuple[int, int], ...]) -> bool:
    return any(lo <= cp <= hi for lo, hi in bands)


def collect_needed_codepoints(used_chars: set[str]) -> tuple[set[int], dict[str, int]]:
    needed: set[int] = {ord(ch) for ch in used_chars}
    stats = {
        "used_repo_chars": len(needed),
        "level1_cjk_from_75_119": 0,
        "fish_radicals": 0,
        "punct_symbol": 0,
        "ascii": 0,
    }
    needed.update(range(0x20, 0x7F))
    stats["ascii"] = 0x7F - 0x20

    for path in list_weight_slices(400):
        meta = slice_index(path)
        if meta is None:
            continue
        kind, idx, _weight = meta
        cmap = font_cmap_codepoints(path)
        if kind == "num" and LEVEL1_SLICE_LO <= idx <= LEVEL1_SLICE_HI:
            cjk = {cp for cp in cmap if 0x4E00 <= cp <= 0x9FFF or 0x3400 <= cp <= 0x4DBF or 0xF900 <= cp <= 0xFAFF}
            before = len(needed)
            needed.update(cjk)
            stats["level1_cjk_from_75_119"] += len(needed) - before
        fish = {cp for cp in cmap if in_band(cp, FISH_RADICAL_RANGES)}
        before = len(needed)
        needed.update(fish)
        stats["fish_radicals"] += len(needed) - before
        punct = {cp for cp in cmap if in_band(cp, PUNCT_SYMBOL_RANGES)}
        before = len(needed)
        needed.update(punct)
        stats["punct_symbol"] += len(needed) - before
    return needed, stats


def subset_slice(src: Path, unicodes: set[int], dest: Path) -> int:
    from fontTools.subset import Options, Subsetter
    from fontTools.ttLib import TTFont

    font = TTFont(str(src))
    cmap = set((font.getBestCmap() or {}).keys())
    keep = unicodes & cmap
    if not keep:
        font.close()
        return 0
    opt = Options()
    opt.desubroutinize = True
    opt.hinting = False
    opt.ignore_missing_unicodes = True
    opt.ignore_missing_glyphs = True
    opt.flavor = None
    opt.layout_features = ["*"]
    subsetter = Subsetter(options=opt)
    subsetter.populate(unicodes=keep)
    subsetter.subset(font)
    for tag in ("STAT", "DSIG", "meta", "prep", "gasp"):
        if tag in font:
            del font[tag]
    font.flavor = None
    dest.parent.mkdir(parents=True, exist_ok=True)
    font.save(str(dest))
    n = len(font.getBestCmap() or {})
    font.close()
    return n


def merge_subset_paths(paths: list[Path]):
    from fontTools.merge import Merger

    merger = Merger()
    return merger.merge([str(p) for p in paths])


def maybe_drop_layout(font) -> None:
    for tag in ("GPOS", "GDEF", "BASE", "GSUB", "vhea", "vmtx"):
        if tag in font:
            del font[tag]


def save_woff2(font, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    font.flavor = "woff2"
    font.save(str(dest))


def build_one_weight(weight: int, needed: set[int], dest: Path, work: Path) -> dict[str, object]:
    from fontTools.ttLib import TTFont

    slice_dir = work / f"w{weight}_slimshi"
    if slice_dir.exists():
        shutil.rmtree(slice_dir)
    slice_dir.mkdir(parents=True, exist_ok=True)
    kept: list[Path] = []
    slice_counts: list[tuple[str, int]] = []
    for src in list_weight_slices(weight):
        out = slice_dir / (src.stem + ".ttf")
        n = subset_slice(src, needed, out)
        if n:
            kept.append(out)
            slice_counts.append((src.name, n))
    if not kept:
        raise SystemExit(f"no overlapping slices for weight {weight}")
    print(f"[build] merging {len(kept)} subset slices for weight {weight}…", flush=True)
    merged = merge_subset_paths(kept)
    cmap = set((merged.getBestCmap() or {}).keys())
    missing_needed = sorted(cp for cp in needed if cp not in cmap and is_cjk_like(chr(cp)))
    # Prefer a compact WOFF2: drop bulky layout tables that do not affect glyph identity.
    maybe_drop_layout(merged)
    save_woff2(merged, dest)
    size = dest.stat().st_size
    verify = TTFont(str(dest))
    verify_cmap = set((verify.getBestCmap() or {}).keys())
    verify.close()
    return {
        "weight": weight,
        "dest": str(dest.relative_to(ROOT)),
        "bytes": size,
        "glyphs": len(verify_cmap),
        "slices_merged": len(kept),
        "missing_needed_cjk_in_local_slices": len(missing_needed),
        "missing_needed_cjk_sample": [chr(cp) for cp in missing_needed[:40]],
    }


def render_face(family: str, weight: str, src: str, unicode_range: str, comment: str) -> str:
    return (
        f"/* {comment} */\n"
        "@font-face {\n"
        f"  font-family: '{family}';\n"
        "  font-style: normal;\n"
        "  font-display: swap;\n"
        f"  font-weight: {weight};\n"
        f"  src: url({src}) format('woff2');\n"
        f"  unicode-range: {unicode_range};\n"
        "}\n"
    )


def rewrite_fonts_css(unified_cps: set[int]) -> None:
    ur = format_unicode_range(unified_cps)
    parts = [
        "/* Unified Song-serif family aliases.",
        "   'Fida Formal Serif' and 'Ma Shan Zheng' both resolve to the SAME atomic",
        "   Noto Serif SC WOFF2 so mixed-token Chinese labels never ransom-note",
        "   between cursive brush, Western Times, and printed Songti.",
        "   Rare glyphs outside this cmap fall through to 'Noto Serif SC' ext slices. */",
        "",
        render_face(
            "Fida Formal Serif",
            "100 549",
            "./unified_slimshi/fida-cjk-400-normal_slimshi.woff2",
            ur,
            "fida-formal-serif-400-unified",
        ),
        render_face(
            "Fida Formal Serif",
            "550 900",
            "./unified_slimshi/fida-cjk-600-normal_slimshi.woff2",
            ur,
            "fida-formal-serif-600-unified",
        ),
        render_face(
            "Ma Shan Zheng",
            "100 900",
            "./unified_slimshi/fida-cjk-600-normal_slimshi.woff2",
            ur,
            "ma-shan-zheng-retired-alias-of-unified-600",
        ),
    ]
    (FONTS_ROOT / "fonts_slimshi.css").write_text("\n".join(parts).rstrip() + "\n", encoding="utf-8")


def rewrite_text_num_css(unified_cps: set[int]) -> dict[str, int]:
    text_css = FONTS_ROOT / "text_num_slimshi.css"
    blocks = iter_face_blocks(text_css)
    inter = [b for b in blocks if b["family"] == "Inter"]
    noto = [
        b
        for b in blocks
        if b["family"] == "Noto Serif SC" and "./text/noto-serif-sc-" in b["src"] and "unified_slimshi" not in b["src"]
    ]
    ur = format_unicode_range(unified_cps)
    out: list[str] = [
        "/* Inter stays the tabular numeric HUD face. CJK + mixed-token body/title",
        "   text resolve from TWO atomic unified Noto Serif SC WOFF2 files first;",
        "   leftover unicode-range on original slices covers only ultra-rare Extension",
        "   characters a player might type that sit outside the unified cmap. */",
        "",
    ]
    for b in inter:
        out.append(b["raw"].strip())
        out.append("")
    out.append(
        render_face(
            "Noto Serif SC",
            "100 549",
            "./unified_slimshi/fida-cjk-400-normal_slimshi.woff2",
            ur,
            "noto-serif-sc-unified-400",
        )
    )
    out.append(
        render_face(
            "Noto Serif SC",
            "550 900",
            "./unified_slimshi/fida-cjk-600-normal_slimshi.woff2",
            ur,
            "noto-serif-sc-unified-600",
        )
    )
    kept_slices = 0
    dropped_slices = 0
    for b in noto:
        if not b["unicode"]:
            dropped_slices += 1
            continue
        remaining = {cp for cp in expand_ranges(parse_unicode_range(b["unicode"])) if cp not in unified_cps}
        if not remaining:
            dropped_slices += 1
            continue
        kept_slices += 1
        comment = Path(b["src"]).stem.replace("_slimshi", "")
        out.append(render_face("Noto Serif SC", b["weight"], b["src"], format_unicode_range(remaining), comment))
    text_css.write_text("\n".join(out).rstrip() + "\n", encoding="utf-8")
    return {"kept_rare_slices": kept_slices, "absorbed_slices": dropped_slices}


def cmd_build() -> int:
    if not try_import_fonttools():
        raise SystemExit("fontTools is required for --build (install fonttools brotli)")
    used = collect_used_chars(SCAN_GLOBS)
    needed, stats = collect_needed_codepoints(used)
    print(json.dumps({"phase": "needed", **stats, "needed_total": len(needed)}, ensure_ascii=False), flush=True)
    if WORK_TMP.exists():
        shutil.rmtree(WORK_TMP)
    WORK_TMP.mkdir(parents=True, exist_ok=True)
    rec400 = build_one_weight(400, needed, UNIFIED_400, WORK_TMP)
    rec600 = build_one_weight(600, needed, UNIFIED_600, WORK_TMP)
    cmap400 = font_cmap_codepoints(UNIFIED_400)
    cmap600 = font_cmap_codepoints(UNIFIED_600)
    # Faces share one unicode-range: intersection is what both weights can paint.
    unified_cps = cmap400 & cmap600
    rewrite_fonts_css(unified_cps)
    css_stats = rewrite_text_num_css(unified_cps)
    game_cjk = {ord(ch) for ch in used if is_cjk_like(ch)}
    missing400 = sorted(ch for ch in used if is_cjk_like(ch) and ord(ch) not in cmap400)
    missing600 = sorted(ch for ch in used if is_cjk_like(ch) and ord(ch) not in cmap600)
    summary = {
        "phase": "built",
        "needed_stats": stats,
        "needed_total": len(needed),
        "unified_400": rec400,
        "unified_600": rec600,
        "unified_shared_cps": len(unified_cps),
        "css": css_stats,
        "missing_game_cjk_in_unified_400": len(missing400),
        "missing_game_cjk_in_unified_600": len(missing600),
        "missing_game_cjk_sample_400": missing400[:40],
        "missing_game_cjk_sample_600": missing600[:40],
        "game_cjk_total": len(game_cjk),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)
    if rec400["bytes"] < 80_000 or rec600["bytes"] < 80_000:
        print("WARNING: unified WOFF2 unexpectedly small", flush=True)
    if missing400 or missing600:
        return 1
    return 0


WOFF2_MAGIC = b"wOF2"
UNIFIED_MIN_BYTES = 500_000


def unified_woff2_ok(path: Path) -> bool:
    """Binary sanity for the two atomic unified CJK WOFF2 files (no fontTools)."""
    try:
        if not path.exists() or path.stat().st_size <= UNIFIED_MIN_BYTES:
            return False
        return path.read_bytes()[:4] == WOFF2_MAGIC
    except OSError:
        return False


def load_unified_css_cps(woff2_name: str) -> set[int] | None:
    """Parse unicode-range from the @font-face whose src points at a unified WOFF2."""
    ranges: list[tuple[int, int]] = []
    for css_path in FONT_CSS_FILES:
        if not css_path.exists():
            continue
        for block in iter_face_blocks(css_path):
            src = (block.get("src") or "").strip().strip("'\"")
            if woff2_name in src:
                ranges.extend(parse_unicode_range(block.get("unicode") or ""))
    if not ranges:
        return None
    return expand_ranges(merge_ranges(ranges))


def load_unified_cmap(path: Path) -> set[int] | None:
    """Prefer a real fontTools cmap; fall back to the CSS unicode-range of that file."""
    if not path.exists():
        return None
    if try_import_fonttools():
        try:
            return font_cmap_codepoints(path)
        except Exception:
            pass
    return load_unified_css_cps(path.name)


def cmd_audit() -> int:
    url_audit = []
    referenced_woffs: set[Path] = set()
    for path in FONT_CSS_FILES:
        rec, refs = audit_urls_and_binaries(path)
        url_audit.append(rec)
        referenced_woffs |= refs

    disk_woffs = {p.resolve() for p in FONTS_ROOT.rglob("*.woff*")}
    absorbed_ok = set()
    for p in disk_woffs:
        rel = p.relative_to(ROOT)
        parts = rel.parts
        if len(parts) >= 3 and parts[1] in {"text", "brush"}:
            absorbed_ok.add(p)
    orphan_woffs = sorted(
        str(p.relative_to(ROOT))
        for p in (disk_woffs - referenced_woffs)
        if p not in absorbed_ok
    )

    family_ranges: dict[str, list[tuple[int, int]]] = {}
    fw_ranges: dict[str, list[tuple[int, int]]] = {}
    for path in FONT_CSS_FILES:
        fam_r, fw_r = parse_font_faces(path)
        for family, ranges in fam_r.items():
            family_ranges.setdefault(family, []).extend(ranges)
        for fw, ranges in fw_r.items():
            fw_ranges.setdefault(fw, []).extend(ranges)
    family_ranges = {family: merge_ranges(ranges) for family, ranges in family_ranges.items()}
    fw_ranges = {fw: merge_ranges(ranges) for fw, ranges in fw_ranges.items()}

    brush_ranges = family_ranges.get("Ma Shan Zheng", [])
    text_ranges = family_ranges.get("Noto Serif SC", [])
    noto_400_ranges = fw_ranges.get("Noto Serif SC::100 549", fw_ranges.get("Noto Serif SC::400", []))
    noto_600_ranges = fw_ranges.get("Noto Serif SC::550 900", fw_ranges.get("Noto Serif SC::600", []))
    formal_ranges = family_ranges.get("Fida Formal Serif", [])

    used_chars = collect_used_chars(SCAN_GLOBS)
    used_chars_sorted = sorted(used_chars, key=lambda ch: ord(ch))
    cjk_chars = [ch for ch in used_chars_sorted if is_cjk_like(ch)]
    emoji_chars = [ch for ch in used_chars_sorted if is_emoji_like(ch)]

    missing_brush = [ch for ch in cjk_chars if not in_ranges(ord(ch), brush_ranges)]
    missing_text = [ch for ch in cjk_chars if not in_ranges(ord(ch), text_ranges)]
    missing_noto_400 = [ch for ch in cjk_chars if not in_ranges(ord(ch), noto_400_ranges)]
    missing_noto_600 = [ch for ch in cjk_chars if not in_ranges(ord(ch), noto_600_ranges)]
    slice_119_missing_brush = [ch for ch in SLICE_119_CJK if not in_ranges(ord(ch), brush_ranges)]
    formal_srcs = []
    for path in FONT_CSS_FILES:
        for block in iter_face_blocks(path):
            if block["family"] == "Fida Formal Serif":
                formal_srcs.append(block["src"])
    formal_is_unified = bool(formal_srcs) and all("unified_slimshi" in src for src in formal_srcs)
    # Hijack only matters when Formal Serif is a different Western local face.
    formal_punct_hijack = (
        []
        if formal_is_unified
        else [ch for ch in "“”‘’—–…·、。，：" if in_ranges(ord(ch), formal_ranges)]
    )

    targeted = [char_record(ch, brush_ranges, text_ranges) for ch in TARGET_GLYPHS]
    targeted_used = [item for item in targeted if item["char"] in used_chars]

    fonttools_available = try_import_fonttools()
    woff400_ok = unified_woff2_ok(UNIFIED_400)
    woff600_ok = unified_woff2_ok(UNIFIED_600)
    cmap400 = load_unified_cmap(UNIFIED_400) if woff400_ok else None
    cmap600 = load_unified_cmap(UNIFIED_600) if woff600_ok else None
    if cmap400 is None:
        # Missing/invalid WOFF2 → None (file absent) or -1 (present but unreadable).
        missing_game_cjk_in_unified_400 = None if not UNIFIED_400.exists() else -1
        missing400_chars: list[str] = []
    else:
        missing400_chars = [ch for ch in cjk_chars if ord(ch) not in cmap400]
        missing_game_cjk_in_unified_400 = len(missing400_chars)
    if cmap600 is None:
        missing_game_cjk_in_unified_600 = None if not UNIFIED_600.exists() else -1
        missing600_chars: list[str] = []
    else:
        missing600_chars = [ch for ch in cjk_chars if ord(ch) not in cmap600]
        missing_game_cjk_in_unified_600 = len(missing600_chars)

    broken_font_urls = sum(
        len(rec["missing_urls"]) + len(rec["invalid_magic_urls"]) + len(rec["non_slimshi_urls"])  # type: ignore[arg-type]
        for rec in url_audit
    )

    summary = {
        "scanned_files_count": len([p for p in SCAN_GLOBS if p.exists()]),
        "font_css_files": [str(path.relative_to(ROOT)) for path in FONT_CSS_FILES],
        "url_audit": url_audit,
        "disk_woff2_count": len(disk_woffs),
        "orphan_woff2_files": orphan_woffs,
        "unique_chars": len(used_chars_sorted),
        "unique_cjk_chars": len(cjk_chars),
        "unique_emoji_like_chars": len(emoji_chars),
        "noto_400_cjk_coverage_pct": round(100.0 * (len(cjk_chars) - len(missing_noto_400)) / max(1, len(cjk_chars)), 4),
        "noto_600_cjk_coverage_pct": round(100.0 * (len(cjk_chars) - len(missing_noto_600)) / max(1, len(cjk_chars)), 4),
        "brush_cjk_coverage_pct": round(100.0 * (len(cjk_chars) - len(missing_brush)) / max(1, len(cjk_chars)), 4),
        "missing_noto_cjk_count": len(missing_text),
        "missing_noto_400_cjk_count": len(missing_noto_400),
        "missing_noto_600_cjk_count": len(missing_noto_600),
        "missing_noto_cjk_sample": missing_text[:80],
        "missing_brush_cjk_count": len(missing_brush),
        "missing_brush_cjk_sample": missing_brush[:80],
        "slice_119_missing_brush": slice_119_missing_brush,
        "formal_serif_punct_hijack": formal_punct_hijack,
        "target_glyphs_used": targeted_used,
        "target_glyphs_all": targeted,
        "fonttools_available": fonttools_available,
        "unified_400_exists": UNIFIED_400.exists(),
        "unified_600_exists": UNIFIED_600.exists(),
        "unified_400_ok": woff400_ok,
        "unified_600_ok": woff600_ok,
        "unified_400_bytes": UNIFIED_400.stat().st_size if UNIFIED_400.exists() else 0,
        "unified_600_bytes": UNIFIED_600.stat().st_size if UNIFIED_600.exists() else 0,
        "missing_game_cjk_in_unified_400": missing_game_cjk_in_unified_400,
        "missing_game_cjk_in_unified_600": missing_game_cjk_in_unified_600,
        "missing_game_cjk_in_unified_400_sample": missing400_chars[:40],
        "missing_game_cjk_in_unified_600_sample": missing600_chars[:40],
        "broken_font_urls": broken_font_urls,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    failed = False
    if broken_font_urls != 0:
        failed = True
    if missing_game_cjk_in_unified_400 not in (0, None):
        failed = True
    if missing_game_cjk_in_unified_600 not in (0, None):
        failed = True
    if UNIFIED_400.exists() and UNIFIED_600.exists() and fonttools_available:
        if missing_game_cjk_in_unified_400 != 0 or missing_game_cjk_in_unified_600 != 0:
            failed = True
    return 1 if failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", action="store_true", help="Rebuild unified WOFF2 bundles and rewrite font CSS")
    args = parser.parse_args()
    if args.build:
        rc = cmd_build()
        if rc != 0:
            return rc
    return cmd_audit()


if __name__ == "__main__":
    raise SystemExit(main())
