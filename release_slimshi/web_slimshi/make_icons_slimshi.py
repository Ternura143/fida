"""Draw the app icons (PWA manifest, desktop window, Steam client icon) from the game's favicon design.

python3 make_icons_slimshi.py   -> icons_slimshi/icon_{32,192,256,512}_slimshi.png, icon_maskable_512_slimshi.png,
                                   icon_slimshi.ico (Windows exe / Steam client icon)
The favicon in index.html is a 64-unit SVG: a rounded dark square, a pale fish, an eye and a line.
The same shapes are drawn here at 8x and scaled down, so the icon matches the tab icon.
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent / 'icons_slimshi'
BG, FISH, LINE = (13, 34, 38, 255), (217, 192, 138, 255), (232, 236, 230, 255)
# the fish outline: the favicon's four cubic segments in absolute 64-unit coordinates
SEGS = [((10, 36), (18, 24), (34, 21), (46, 28)), ((46, 28), (50, 30), (53, 33), (56, 32)),
        ((56, 32), (54, 38), (49, 42), (43, 42)), ((43, 42), (31, 44), (18, 41), (10, 36))]


def bez(p0, p1, p2, p3, n=40):
    for i in range(n):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3
        yield (a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1])


def draw(size, pad=0.0, radius=14):
    S = size * 8
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    k = S / 64
    if pad:  # maskable: full-bleed background, art inside the 80 % safe circle
        d.rectangle([0, 0, S, S], fill=BG)
        k = S * (1 - 2 * pad) / 64
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=radius * k, fill=BG)
    o = (S - 64 * k) / 2
    P = lambda x, y: (o + x * k, o + y * k)
    pts = [P(*q) for seg in SEGS for q in bez(*seg)]
    d.polygon(pts, fill=FISH)
    d.ellipse([*P(20, 31), *P(24, 35)], fill=BG)
    d.line([P(32, 8), P(32, 28)], fill=LINE, width=max(1, round(2 * k)))
    return im.resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for s in (32, 192, 256, 512):
        draw(s).save(OUT / f'icon_{s}_slimshi.png', optimize=True)
    draw(512, pad=0.1).save(OUT / 'icon_maskable_512_slimshi.png', optimize=True)
    draw(256).save(OUT / 'icon_slimshi.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print('icons ->', OUT)
