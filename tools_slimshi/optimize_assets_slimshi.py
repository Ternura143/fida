#!/usr/bin/env python3
from __future__ import annotations

import io
import sys
from pathlib import Path

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parents[1]
RESAMPLE = Image.Resampling.LANCZOS if hasattr(Image, "Resampling") else Image.LANCZOS
TARGET_DIRS = [
    ROOT / "assets_slimshi" / "custom_slimshi",
    ROOT / "assets_slimshi" / "scan",
]

SMALL_UI_PREFIXES = ("dex_", "ach_", "rank_", "dish_card_")


def target_max_dim(path: Path) -> int:
    name = path.name.lower()
    if name.startswith("spot_"):
        return 1024
    if name.startswith("gear_card_"):
        return 832
    if name.startswith(SMALL_UI_PREFIXES):
        return 512
    return 1024


def resize_if_needed(img: Image.Image, limit: int) -> Image.Image:
    w, h = img.size
    longest = max(w, h)
    if longest <= limit:
        return img
    scale = limit / float(longest)
    out = img.resize((max(1, round(w * scale)), max(1, round(h * scale))), RESAMPLE)
    return out


def encode_jpeg_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    save_kwargs = {
        "format": "JPEG",
        "quality": 81,
        "optimize": True,
        "progressive": True,
    }
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    elif img.mode == "L":
        img = img.convert("RGB")
    icc = img.info.get("icc_profile")
    if icc:
        save_kwargs["icc_profile"] = icc
    img.save(buf, **save_kwargs)
    return buf.getvalue()


def optimize_file(path: Path) -> tuple[int, int, bool, tuple[int, int], tuple[int, int]]:
    before_bytes = path.stat().st_size
    with Image.open(path) as src:
        src.load()
        src = ImageOps.exif_transpose(src)
        before_size = src.size
        out = resize_if_needed(src, target_max_dim(path))
        after_size = out.size
        payload = encode_jpeg_bytes(out)
    after_bytes = len(payload)
    changed = before_size != after_size or after_bytes < before_bytes
    if changed:
        path.write_bytes(payload)
    return before_bytes, after_bytes if changed else before_bytes, changed, before_size, after_size


def iter_targets() -> list[Path]:
    files = []
    for base in TARGET_DIRS:
        if not base.exists():
            continue
        files.extend(sorted(base.glob("*.jpg")))
    return files


def human_mb(n: int) -> str:
    return f"{n / (1024 * 1024):.2f} MB"


def main() -> int:
    targets = iter_targets()
    if not targets:
        print("No target JPG files found.")
        return 0

    total_before = 0
    total_after = 0
    changed = 0
    resized = 0

    for path in targets:
        before_bytes, after_bytes, did_change, before_size, after_size = optimize_file(path)
        total_before += before_bytes
        total_after += after_bytes
        if did_change:
            changed += 1
            if before_size != after_size:
                resized += 1
            print(
                f"{path.relative_to(ROOT)} | {before_size[0]}x{before_size[1]} -> "
                f"{after_size[0]}x{after_size[1]} | {human_mb(before_bytes)} -> {human_mb(after_bytes)}"
            )

    saved = total_before - total_after
    ratio = (saved / total_before * 100.0) if total_before else 0.0
    print(
        f"optimized {changed}/{len(targets)} jpgs, resized {resized}, "
        f"saved {human_mb(saved)} ({ratio:.1f}%), total {human_mb(total_before)} -> {human_mb(total_after)}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
