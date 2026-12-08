#!/usr/bin/env python3
"""Audit scoped font assets, WOFF2 binaries, weight ranges, and glyph coverage for Fida."""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FONTS_ROOT = ROOT / "fonts_slimshi"
FONT_CSS_FILES = [
    FONTS_ROOT / "fonts_slimshi.css",
    FONTS_ROOT / "text_num_slimshi.css",
]
SCAN_FILES = [
    ROOT / "index.html",
    *sorted((ROOT / "css_slimshi").glob("*.css")),
    *sorted((ROOT / "js_slimshi").glob("*.js")),
    *sorted((ROOT / "server_slimshi").glob("*.py")),
]
SLICE_119_CJK = tuple("、。一中新日月有点的网，：")
TARGET_GLYPHS = tuple("的鲯鳜鰤鳕鲌鳙鲐镩鲂鲴鲈鳟鲑鳗鳅鲫鲤鳊翘嘴鎏篆跋舷锚")

URL_RE = re.compile(r"url\(([^)]+)\)")
FACE_RE = re.compile(r"@font-face\s*{(.*?)}", re.S)
FAMILY_RE = re.compile(r"font-family:\s*(['\"])(.*?)\1\s*;")
WEIGHT_RE = re.compile(r"font-weight:\s*([^;]+);")
UNICODE_RE = re.compile(r"unicode-range:\s*([^;]+);")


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


def main() -> int:
    url_audit = []
    referenced_woffs: set[Path] = set()
    for path in FONT_CSS_FILES:
        rec, refs = audit_urls_and_binaries(path)
        url_audit.append(rec)
        referenced_woffs |= refs

    disk_woffs = {p.resolve() for p in FONTS_ROOT.rglob("*.woff*")}
    orphan_woffs = sorted(str(p.relative_to(ROOT)) for p in (disk_woffs - referenced_woffs))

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

    used_chars = collect_used_chars(SCAN_FILES)
    used_chars_sorted = sorted(used_chars, key=lambda ch: ord(ch))
    cjk_chars = [ch for ch in used_chars_sorted if is_cjk_like(ch)]
    emoji_chars = [ch for ch in used_chars_sorted if is_emoji_like(ch)]

    missing_brush = [ch for ch in cjk_chars if not in_ranges(ord(ch), brush_ranges)]
    missing_text = [ch for ch in cjk_chars if not in_ranges(ord(ch), text_ranges)]
    missing_noto_400 = [ch for ch in cjk_chars if not in_ranges(ord(ch), noto_400_ranges)]
    missing_noto_600 = [ch for ch in cjk_chars if not in_ranges(ord(ch), noto_600_ranges)]
    slice_119_missing_brush = [ch for ch in SLICE_119_CJK if not in_ranges(ord(ch), brush_ranges)]
    formal_punct_hijack = [ch for ch in "“”‘’—–…·、。，：" if in_ranges(ord(ch), formal_ranges)]

    targeted = [char_record(ch, brush_ranges, text_ranges) for ch in TARGET_GLYPHS]
    targeted_used = [item for item in targeted if item["char"] in used_chars]

    summary = {
        "scanned_files_count": len(SCAN_FILES),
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
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
