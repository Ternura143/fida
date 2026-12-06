#!/usr/bin/env python3
"""Draft Steam capsules from the store screenshots.

Usage: python make_capsules_slimshi.py [SCREENS_DIR] [OUT_DIR]
Needs Pillow + fontTools(+brotli). Reads the title from ../public_names_slimshi.json,
the logotype font from the game's fonts_slimshi (Ma Shan Zheng, OFL).
Sizes follow partner.steamgames.com/doc/store/assets (checked 2026-12-05).
These are DRAFTS: an artist should redo the art; the sizes and text rules are right.
"""
import io, json, os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
REL = os.path.dirname(HERE)
GAME = os.path.dirname(REL)
SCREENS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'store_assets_slimshi', 'screens_slimshi')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, 'store_assets_slimshi', 'capsules_slimshi')
ED = json.load(open(os.path.join(REL, 'public_names_slimshi.json'), encoding='utf-8'))['edition']
TITLE_ZH, TITLE_EN = ED['title_zh'], ED['title_en'].upper()

# store + library assets: name -> (w, h, background shot, focus x 0..1, focus y 0..1, text?)
SIZES = {
    'header_capsule_920x430':   (920, 430, 'shot_02_villa_slimshi.png', .55, .45, True),
    'small_capsule_462x174':    (462, 174, 'shot_02_villa_slimshi.png', .55, .40, True),
    'main_capsule_1232x706':    (1232, 706, 'shot_01_reservoir_slimshi.png', .45, .45, True),
    'vertical_capsule_748x896': (748, 896, 'shot_03_stream_slimshi.png', .45, .50, True),
    'library_capsule_600x900':  (600, 900, 'shot_03_stream_slimshi.png', .45, .50, True),
    'library_header_920x430':   (920, 430, 'shot_02_villa_slimshi.png', .55, .45, True),
    'page_background_1438x810': (1438, 810, 'shot_06_coast_slimshi.png', .5, .5, False),
    'library_hero_3840x1240':   (3840, 1240, 'shot_06_coast_slimshi.png', .5, .45, False),  # no text allowed
}


def font(size):
    f = TTFont(os.path.join(GAME, 'fonts_slimshi', 'brush', 'ma-shan-zheng-chinese-simplified-400-normal.woff2'))
    f.flavor = None
    buf = io.BytesIO(); f.save(buf); buf.seek(0)
    return ImageFont.truetype(buf, size)


def cover(img, w, h, fx, fy):
    s = max(w / img.width, h / img.height)
    im = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    x = min(max(0, round(im.width * fx - w / 2)), im.width - w)
    y = min(max(0, round(im.height * fy - h / 2)), im.height - h)
    return im.crop((x, y, x + w, y + h))


def logotype(w, h, stacked=False):
    """Title block on transparent ground, scaled to fit w x h. stacked: the Chinese title on two lines (tall capsules)."""
    big = font(400); small = font(110)
    d = ImageDraw.Draw(Image.new('RGBA', (1, 1)))
    zh_text = TITLE_ZH[:len(TITLE_ZH) // 2] + '\n' + TITLE_ZH[len(TITLE_ZH) // 2:] if stacked else TITLE_ZH
    zb = d.multiline_textbbox((0, 0), zh_text, font=big, spacing=40, align='center')
    eb = d.textbbox((0, 0), TITLE_EN, font=small)
    zw, zh = zb[2] - zb[0], zb[3] - zb[1]
    ew, eh = eb[2] - eb[0] + 14 * (len(TITLE_EN) - 1), eb[3] - eb[1]
    W, H = int(max(zw, ew) + 80), int(zh + eh + 140)
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    dr.multiline_text(((W - zw) / 2 - zb[0], 30 - zb[1]), zh_text, font=big, fill=(248, 244, 232, 255), spacing=40, align='center')
    x = (W - ew) / 2; y = 30 + zh + 70 - eb[1]
    for ch in TITLE_EN:
        dr.text((x, y), ch, font=small, fill=(232, 222, 196, 255))
        x += d.textlength(ch, font=small) + 14
    # soft dark halo so it reads on any background
    a = im.split()[3].filter(ImageFilter.GaussianBlur(18)).point(lambda v: min(255, v * 2))
    halo = Image.new('RGBA', im.size, (12, 16, 14, 0)); halo.putalpha(a.point(lambda v: v * 0.55))
    im = Image.alpha_composite(halo, im)
    s = min(w / W, h / H)
    return im.resize((max(1, round(W * s)), max(1, round(H * s))), Image.LANCZOS)


def main():
    os.makedirs(OUT, exist_ok=True)
    made = []
    for name, (w, h, shot, fx, fy, text) in SIZES.items():
        bg = cover(Image.open(os.path.join(SCREENS, shot)).convert('RGB'), w, h, fx, fy).convert('RGBA')
        if text:
            shade = Image.new('RGBA', (w, h), (0, 0, 0, 0))
            ImageDraw.Draw(shade).rectangle((0, 0, w, h), fill=(10, 14, 12, 70))
            bg = Image.alpha_composite(bg, shade)
            tall = h > w
            fill = 0.92 if name.startswith('small') else (0.80 if tall else 0.72)
            lg = logotype(int(w * fill), int(h * (0.85 if name.startswith('small') else (0.62 if tall else 0.5))), stacked=tall)
            bg.alpha_composite(lg, ((w - lg.width) // 2, (h - lg.height) // 2))
        p = os.path.join(OUT, name + '_slimshi.png')
        bg.convert('RGB').save(p, optimize=True)
        made.append((p, w, h))
    # library logo: transparent PNG, 1280 wide, title only
    lg = logotype(1280, 720)
    canvas = Image.new('RGBA', (1280, lg.height), (0, 0, 0, 0)); canvas.alpha_composite(lg, ((1280 - lg.width) // 2, 0))
    p = os.path.join(OUT, 'library_logo_1280w_slimshi.png'); canvas.save(p, optimize=True)
    made.append((p, 1280, lg.height))
    for p, w, h in made:
        im = Image.open(p); assert im.size == (w, h), (p, im.size)
        print('%-60s %4dx%-4d %7.0f KB' % (os.path.basename(p), w, h, os.path.getsize(p) / 1024))


if __name__ == '__main__':
    main()
