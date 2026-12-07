#!/usr/bin/env python3
"""Audit scoped font assets and glyph coverage for Fida."""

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
]
TARGET_GLYPHS = tuple("鳜鰤鳕鲌鳙鲐镩鲂鲴鲈鳟鲑鳗鳅鲫鲤鳊翘嘴鎏篆跋舷锚")

URL_RE = re.compile(r"url\(([^)]+)\)")
FACE_RE = re.compile(r"@font-face\s*{(.*?)}", re.S)
FAMILY_RE = re.compile(r"font-family:\s*(['\"])(.*?)\1\s*;")
UNICODE_RE = re.compile(r"unicode-range:\s*([^;]+);")


def parse_unicode_range(spec: str) -> list[tuple[int, int]]:
    ranges: list[tuple[int, int]] = []
    for raw_part in spec.split(","):
        part = raw_part.strip()
        if not part or not part.startswith("U+"):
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


def parse_font_faces(path: Path) -> dict[str, list[tuple[int, int]]]:
    text = path.read_text(encoding="utf-8")
    out: dict[str, list[tuple[int, int]]] = {}
    for body in FACE_RE.findall(text):
        family_match = FAMILY_RE.search(body)
        unicode_match = UNICODE_RE.search(body)
        if not family_match or not unicode_match:
            continue
        family = family_match.group(2)
        out.setdefault(family, []).extend(parse_unicode_range(unicode_match.group(1)))
    return {family: merge_ranges(ranges) for family, ranges in out.items()}


def audit_urls(path: Path) -> dict[str, object]:
    text = path.read_text(encoding="utf-8")
    missing: list[str] = []
    urls: list[str] = []
    for raw in URL_RE.findall(text):
        url = raw.strip().strip("'\"")
        if url.startswith("data:"):
            continue
        urls.append(url)
        if not (path.parent / url).resolve().exists():
            missing.append(url)
    return {
        "file": str(path.relative_to(ROOT)),
        "total_urls": len(urls),
        "missing_urls": missing,
    }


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


def sample_chars(chars: list[str], limit: int = 80) -> list[str]:
    return chars[:limit]


def char_record(ch: str, brush_ranges: list[tuple[int, int]], text_ranges: list[tuple[int, int]]) -> dict[str, object]:
    return {
        "char": ch,
        "codepoint": f"U+{ord(ch):04X}",
        "name": unicodedata.name(ch, "UNKNOWN"),
        "in_ma_shan_zheng": in_ranges(ord(ch), brush_ranges),
        "in_noto_serif_sc": in_ranges(ord(ch), text_ranges),
    }


def main() -> int:
    url_audit = [audit_urls(path) for path in FONT_CSS_FILES]

    family_ranges: dict[str, list[tuple[int, int]]] = {}
    for path in FONT_CSS_FILES:
        for family, ranges in parse_font_faces(path).items():
            family_ranges.setdefault(family, []).extend(ranges)
    family_ranges = {family: merge_ranges(ranges) for family, ranges in family_ranges.items()}

    brush_ranges = family_ranges.get("Ma Shan Zheng", [])
    text_ranges = family_ranges.get("Noto Serif SC", [])

    used_chars = collect_used_chars(SCAN_FILES)
    used_chars_sorted = sorted(used_chars, key=lambda ch: ord(ch))
    cjk_chars = [ch for ch in used_chars_sorted if is_cjk_like(ch)]
    emoji_chars = [ch for ch in used_chars_sorted if is_emoji_like(ch)]

    missing_brush = [ch for ch in cjk_chars if not in_ranges(ord(ch), brush_ranges)]
    missing_text = [ch for ch in cjk_chars if not in_ranges(ord(ch), text_ranges)]

    targeted = [char_record(ch, brush_ranges, text_ranges) for ch in TARGET_GLYPHS]
    targeted_used = [item for item in targeted if item["char"] in used_chars]

    summary = {
        "scanned_files": [str(path.relative_to(ROOT)) for path in SCAN_FILES],
        "font_css_files": [str(path.relative_to(ROOT)) for path in FONT_CSS_FILES],
        "url_audit": url_audit,
        "unique_chars": len(used_chars_sorted),
        "unique_cjk_chars": len(cjk_chars),
        "unique_emoji_like_chars": len(emoji_chars),
        "missing_brush_cjk_count": len(missing_brush),
        "missing_brush_cjk_sample": sample_chars(missing_brush),
        "missing_noto_cjk_count": len(missing_text),
        "missing_noto_cjk_sample": sample_chars(missing_text),
        "target_glyphs_used": targeted_used,
        "target_glyphs_all": targeted,
        "emoji_like_chars": emoji_chars,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
