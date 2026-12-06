"""Generate tileable textures and foliage cards for the fishing game.

Everything is synthesised with numpy so the game ships with no third-party art.
Run:  python3 gen_textures_slimshi.py <out_dir> [--size 1024]
"""
import argparse
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RNG = np.random.default_rng(20261202)


# ---------- noise ----------

def spectral(n, beta=2.0, seed=None, aniso=(1.0, 1.0)):
    """Tileable fractal noise by filtering white noise in frequency space."""
    rng = np.random.default_rng(seed) if seed is not None else RNG
    white = rng.standard_normal((n, n))
    f = np.fft.fft2(white)
    ky = np.fft.fftfreq(n)[:, None] * aniso[1]
    kx = np.fft.fftfreq(n)[None, :] * aniso[0]
    k = np.sqrt(kx * kx + ky * ky)
    k[0, 0] = 1.0
    f *= 1.0 / np.power(k, beta / 2.0)
    f[0, 0] = 0
    out = np.real(np.fft.ifft2(f))
    out -= out.min()
    out /= out.max() + 1e-9
    return out


def band(n, lo, hi, seed=None):
    """Tileable noise containing only frequencies between lo and hi cycles per tile."""
    rng = np.random.default_rng(seed) if seed is not None else RNG
    white = rng.standard_normal((n, n))
    f = np.fft.fft2(white)
    ky = np.fft.fftfreq(n)[:, None] * n
    kx = np.fft.fftfreq(n)[None, :] * n
    k = np.sqrt(kx * kx + ky * ky)
    mask = np.exp(-((np.log(k + 1e-6) - np.log((lo + hi) / 2)) ** 2) / (2 * (np.log(hi / lo) / 2) ** 2))
    out = np.real(np.fft.ifft2(f * mask))
    out = (out - out.min()) / (out.max() - out.min() + 1e-9)
    return out


def voronoi(n, cells, seed=None):
    """Tileable F1, F2 distance fields and cell ids (wrapped)."""
    rng = np.random.default_rng(seed) if seed is not None else RNG
    pts = rng.random((cells, 2)) * n
    ids = np.arange(cells)
    # tile points 3x3 for wrap-around
    offs = [(-n, -n), (-n, 0), (-n, n), (0, -n), (0, 0), (0, n), (n, -n), (n, 0), (n, n)]
    allp = np.concatenate([pts + np.array(o) for o in offs])
    allid = np.concatenate([ids for _ in offs])
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    f1 = np.full((n, n), 1e9, np.float32)
    f2 = np.full((n, n), 1e9, np.float32)
    cid = np.zeros((n, n), np.int32)
    for p, i in zip(allp, allid):
        # cheap cull: skip points far outside the tile
        if p[0] < -n * 0.35 or p[0] > n * 1.35 or p[1] < -n * 0.35 or p[1] > n * 1.35:
            continue
        d = np.sqrt((xx - p[0]) ** 2 + (yy - p[1]) ** 2)
        closer = d < f1
        f2 = np.where(closer, f1, np.minimum(f2, d))
        cid = np.where(closer, i, cid)
        f1 = np.where(closer, d, f1)
    return f1, f2, cid


def blur(a, r):
    """Wrapped box blur repeated (close to gaussian), keeps tiling."""
    out = a.copy()
    for _ in range(3):
        acc = np.zeros_like(out)
        for d in range(-r, r + 1):
            acc += np.roll(out, d, axis=0)
        out = acc / (2 * r + 1)
        acc = np.zeros_like(out)
        for d in range(-r, r + 1):
            acc += np.roll(out, d, axis=1)
        out = acc / (2 * r + 1)
    return out


def normal_from_height(h, strength=4.0):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5
    nx = -dx * strength
    ny = dy * strength          # OpenGL convention (green up)
    nz = np.ones_like(h)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / l, ny / l, nz / l], axis=-1)
    return ((n * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8)


def lerp(a, b, t):
    return a + (b - a) * t


def colour_ramp(t, stops):
    """stops: list of (pos, (r,g,b)) with rgb 0..255"""
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,), np.float32)
    for (p0, c0), (p1, c1) in zip(stops[:-1], stops[1:]):
        m = (t >= p0) & (t <= p1)
        u = ((t - p0) / max(1e-6, p1 - p0))[..., None]
        out = np.where(m[..., None], lerp(np.array(c0, np.float32), np.array(c1, np.float32), u), out)
    return out


def save_rgb(arr, path, q=88):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB').save(path, quality=q, optimize=True)


def save_gray(arr01, path, q=88):
    Image.fromarray((np.clip(arr01, 0, 1) * 255).astype(np.uint8), 'L').save(path, quality=q, optimize=True)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- ground textures ----------

def grass(n, out):
    base = spectral(n, 2.2, seed=1)
    patch = spectral(n, 3.2, seed=2)
    col = colour_ramp(base, [(0, (54, 72, 30)), (0.45, (82, 104, 44)), (0.75, (112, 124, 58)), (1, (138, 136, 76))])
    dry = smoothstep(0.62, 0.8, patch)[..., None]
    col = lerp(col, np.array([150, 136, 86], np.float32), dry * 0.55)
    img = Image.fromarray(col.clip(0, 255).astype(np.uint8))
    hmap = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(img)
    dh = ImageDraw.Draw(hmap)
    rng = np.random.default_rng(3)
    for _ in range(int(n * n / 55)):
        x, y = rng.random(2) * n
        L = rng.uniform(n / 90, n / 32)
        a = rng.uniform(-math.pi, math.pi)
        x2, y2 = x + math.cos(a) * L, y + math.sin(a) * L
        g = rng.uniform(0, 1)
        c = (int(lerp(46, 150, g)), int(lerp(70, 160, g)), int(lerp(24, 70, g)))
        w = 1 if rng.random() < 0.8 else 2
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                d.line([(x + ox, y + oy), (x2 + ox, y2 + oy)], fill=c, width=w)
                dh.line([(x + ox, y + oy), (x2 + ox, y2 + oy)], fill=int(90 + 160 * g), width=w)
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    arr = np.asarray(img).astype(np.float32)
    h = np.asarray(hmap.filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32) / 255
    h = h * 0.7 + base * 0.3
    save_rgb(arr, out / 'grass_albedo_slimshi.jpg')
    Image.fromarray(normal_from_height(h, 6)).save(out / 'grass_normal_slimshi.jpg', quality=88)


def mud(n, out):
    big = spectral(n, 2.4, seed=11)
    fine = spectral(n, 1.4, seed=12)
    f1, f2, cid = voronoi(n, 900, seed=13)
    jitter = spectral(n, 1.0, seed=15) * n / 160
    pebble = smoothstep(n / 110, n / 260, f1 + jitter) * (RNG.random(cid.max() + 1)[cid] > 0.72) * RNG.uniform(0.3, 1.0, cid.max() + 1)[cid]
    wet = smoothstep(0.45, 0.7, spectral(n, 3.0, seed=14))
    col = colour_ramp(big * 0.7 + fine * 0.3, [(0, (58, 46, 34)), (0.5, (92, 76, 56)), (1, (128, 110, 84))])
    col = lerp(col, np.array([118, 108, 94], np.float32), pebble[..., None] * 0.45)
    col *= (1 - wet[..., None] * 0.38)
    h = big * 0.4 + fine * 0.3 + pebble * 0.5
    rough = 0.92 - wet * 0.55 - pebble * 0.1
    save_rgb(col, out / 'mud_albedo_slimshi.jpg')
    Image.fromarray(normal_from_height(h, 5)).save(out / 'mud_normal_slimshi.jpg', quality=88)
    save_gray(rough, out / 'mud_rough_slimshi.jpg')


def rock(n, out):
    base = spectral(n, 2.0, seed=21)
    ridged = 1 - np.abs(spectral(n, 2.6, seed=22) * 2 - 1)
    warpv = spectral(n, 2.2, seed=25) * n / 30
    f1, f2, _ = voronoi(n, 40, seed=23)
    crack = smoothstep(3.0, 0.0, f2 - f1 + warpv * 0.2) * smoothstep(0.35, 0.65, spectral(n, 2.4, seed=26))
    lichen = smoothstep(0.66, 0.8, spectral(n, 2.8, seed=24)) * smoothstep(0.2, 0.6, base)
    g = base * 0.45 + ridged * 0.55
    col = colour_ramp(g, [(0, (70, 70, 66)), (0.5, (118, 116, 108)), (1, (168, 164, 152))])
    col *= (1 - crack[..., None] * 0.35)
    col = lerp(col, np.array([150, 150, 92], np.float32), lichen[..., None] * 0.55)
    h = g - crack * 0.35
    save_rgb(col, out / 'rock_albedo_slimshi.jpg')
    Image.fromarray(normal_from_height(h, 7)).save(out / 'rock_normal_slimshi.jpg', quality=88)


def concrete(n, out):
    base = spectral(n, 2.2, seed=31)
    fine = spectral(n, 0.8, seed=32)
    pores = (RNG.random((n, n)) > 0.9965).astype(np.float32)
    pores = np.clip(blur(pores, 1) * 9, 0, 1)
    streak = spectral(n, 2.6, seed=33, aniso=(0.4, 6.0))
    col = colour_ramp(base * 0.6 + fine * 0.4, [(0, (112, 110, 104)), (0.55, (150, 148, 140)), (1, (180, 178, 170))])
    col *= (1 - smoothstep(0.55, 0.85, streak)[..., None] * 0.28)
    col *= (1 - pores[..., None] * 0.5)
    h = fine * 0.5 + base * 0.2 - pores * 0.4
    save_rgb(col, out / 'concrete_albedo_slimshi.jpg')
    Image.fromarray(normal_from_height(h, 9)).save(out / 'concrete_normal_slimshi.jpg', quality=88)


def wood(n, out):
    planks = 6
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    plank_id = (yy / (n / planks)).astype(int)
    rng = np.random.default_rng(41)
    shift = rng.random(planks + 1)
    tone = rng.uniform(0.85, 1.15, planks + 1)
    warp = spectral(n, 2.6, seed=42, aniso=(3.0, 0.3))
    grain = np.sin((yy / n * planks * 18 + warp * 9 + shift[plank_id] * 50) * math.pi) * 0.5 + 0.5
    grain = grain ** 3
    fine = spectral(n, 1.2, seed=43, aniso=(4.0, 0.15))
    local = (yy % (n / planks)) / (n / planks)
    gap = smoothstep(0.035, 0.0, local) + smoothstep(0.965, 1.0, local)
    # end joints at different x per plank
    joint_x = (shift[plank_id] * n).astype(np.float32)
    jd = np.abs(((xx - joint_x + n / 2) % n) - n / 2)
    gap = np.maximum(gap, smoothstep(3, 0, jd) * 1.0)
    weather = spectral(n, 2.4, seed=44)
    t = grain * 0.35 + fine * 0.35 + weather * 0.3
    col = colour_ramp(t, [(0, (78, 60, 42)), (0.5, (120, 94, 66)), (1, (158, 132, 98))])
    col *= tone[plank_id][..., None]
    grey = col.mean(axis=-1, keepdims=True)
    col = lerp(col, grey * np.array([1.0, 1.0, 1.02]), 0.35 * smoothstep(0.4, 0.8, weather)[..., None])
    col *= (1 - gap[..., None] * 0.8)
    h = fine * 0.3 + grain * 0.25 - gap * 0.8
    rough = 0.78 + grain * 0.12
    save_rgb(col, out / 'wood_albedo_slimshi.jpg')
    Image.fromarray(normal_from_height(h, 4)).save(out / 'wood_normal_slimshi.jpg', quality=88)
    save_gray(rough, out / 'wood_rough_slimshi.jpg')


def bark(n, out):
    fiss = spectral(n, 2.4, seed=51, aniso=(0.25, 5.0))
    ridged = 1 - np.abs(fiss * 2 - 1)
    fine = spectral(n, 1.4, seed=52)
    moss = smoothstep(0.6, 0.78, spectral(n, 2.8, seed=53))
    h = ridged ** 1.6 * 0.8 + fine * 0.2
    col = colour_ramp(h, [(0, (34, 28, 22)), (0.5, (78, 66, 54)), (1, (122, 110, 96))])
    col = lerp(col, np.array([74, 92, 46], np.float32), moss[..., None] * 0.5)
    save_rgb(col, out / 'bark_albedo_slimshi.jpg')
    Image.fromarray(normal_from_height(h, 8)).save(out / 'bark_normal_slimshi.jpg', quality=88)


def sand(n, out):
    fine = spectral(n, 0.6, seed=61)
    big = spectral(n, 2.6, seed=62)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    warp = spectral(n, 2.8, seed=63)
    ripple = np.sin((xx / n * 22 + warp * 6) * 2 * math.pi) * 0.5 + 0.5
    col = colour_ramp(big * 0.6 + fine * 0.4, [(0, (120, 106, 80)), (0.5, (162, 146, 112)), (1, (196, 182, 146))])
    col *= (0.92 + ripple[..., None] * 0.08)
    h = ripple * 0.5 + fine * 0.3
    save_rgb(col, out / 'sand_albedo_slimshi.jpg')
    Image.fromarray(normal_from_height(h, 3)).save(out / 'sand_normal_slimshi.jpg', quality=88)


def lakebed(n, out):
    big = spectral(n, 2.4, seed=71)
    fine = spectral(n, 1.3, seed=72)
    f1, f2, cid = voronoi(n, 700, seed=73)
    jitter = spectral(n, 1.0, seed=74) * n / 150
    stones = smoothstep(n / 90, n / 200, f1 + jitter) * (RNG.random(cid.max() + 1)[cid] > 0.75) * RNG.uniform(0.3, 1.0, cid.max() + 1)[cid]
    col = colour_ramp(big * 0.6 + fine * 0.4, [(0, (44, 46, 34)), (0.5, (74, 72, 52)), (1, (104, 98, 72))])
    col = lerp(col, np.array([90, 88, 76], np.float32), stones[..., None] * 0.4)
    h = big * 0.3 + fine * 0.3 + stones * 0.5
    save_rgb(col, out / 'lakebed_albedo_slimshi.jpg')
    Image.fromarray(normal_from_height(h, 4)).save(out / 'lakebed_normal_slimshi.jpg', quality=88)


# ---------- water ----------

def water_normal(n, out):
    """Small wind ripples: several band-limited layers, slightly anisotropic."""
    h = band(n, 6, 14, seed=81) * 0.5 + band(n, 14, 34, seed=82) * 0.3 + band(n, 30, 80, seed=83) * 0.2
    Image.fromarray(normal_from_height(h, 9)).save(out / 'water_normal_slimshi.jpg', quality=92)


def caustics(n, out):
    acc = np.zeros((n, n), np.float32)
    for s, cells in ((91, 38), (92, 64)):
        f1, f2, _ = voronoi(n, cells, seed=s)
        edge = f2 - f1
        acc += np.exp(-edge / (n / 140.0))
    acc = acc / acc.max()
    acc = blur(acc, 1)
    save_gray(acc ** 1.2, out / 'caustics_slimshi.jpg')


def foam(n, out):
    f1, f2, _ = voronoi(n, 160, seed=101)
    cells = smoothstep(0, n / 60, f2 - f1)
    noise = spectral(n, 1.8, seed=102)
    f = (1 - cells) * smoothstep(0.35, 0.7, noise)
    f = np.clip(f + smoothstep(0.75, 0.95, spectral(n, 1.2, seed=103)) * 0.5, 0, 1)
    save_gray(f, out / 'foam_slimshi.jpg')


# ---------- foliage cards (RGBA) ----------

def leaf_shape(draw, cx, cy, length, width, angle, fill):
    pts = []
    for i in range(13):
        t = i / 12
        w = math.sin(t * math.pi) ** 0.8 * width
        pts.append((t * length, w))
    for i in range(12, -1, -1):
        t = i / 12
        w = math.sin(t * math.pi) ** 0.8 * width
        pts.append((t * length, -w))
    ca, sa = math.cos(angle), math.sin(angle)
    draw.polygon([(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts], fill=fill)


def willow_card(out, w=384, h=1024):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rng = np.random.default_rng(111)
    for strand in range(12):
        x0 = rng.uniform(w * 0.2, w * 0.8)
        sway = rng.uniform(-18, 18)
        length = rng.uniform(h * 0.7, h * 0.98)
        prev = (x0, 0)
        steps = 60
        for i in range(1, steps + 1):
            t = i / steps
            x = x0 + sway * t * t
            y = t * length
            d.line([prev, (x, y)], fill=(86, 92, 44, 255), width=2)
            prev = (x, y)
            if i % 2 == 0:
                for side in (-1, 1):
                    g = rng.uniform(0.7, 1.15)
                    c = (int(96 * g), int(132 * g), int(52 * g), 255)
                    a = math.pi / 2 + side * rng.uniform(0.25, 0.6)
                    leaf_shape(d, x, y, rng.uniform(30, 46), rng.uniform(4, 6.5), a, c)
    img.save(out / 'willow_card_slimshi.png', optimize=True)


def leaf_cluster_card(out, n=512, palette=((62, 96, 40), (92, 128, 52)), name='leaves_card_slimshi.png', seed=121):
    img = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rng = np.random.default_rng(seed)
    c0, c1 = np.array(palette[0]), np.array(palette[1])
    # twigs
    for _ in range(9):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(n * 0.2, n * 0.45)
        d.line([(n / 2, n / 2), (n / 2 + math.cos(a) * r, n / 2 + math.sin(a) * r)], fill=(70, 56, 40, 255), width=3)
    for _ in range(420):
        r = abs(rng.normal(0, n * 0.2))
        if r > n * 0.44:
            continue
        a = rng.uniform(0, 2 * math.pi)
        x, y = n / 2 + math.cos(a) * r, n / 2 + math.sin(a) * r
        shade = rng.uniform(0, 1) * (1 - r / (n * 0.5)) * 0.6 + rng.uniform(0, 0.4)
        c = (c0 + (c1 - c0) * shade).astype(int)
        leaf_shape(d, x, y, rng.uniform(22, 38), rng.uniform(7, 12), rng.uniform(0, 2 * math.pi), (int(c[0]), int(c[1]), int(c[2]), 255))
    img.save(out / name, optimize=True)


def pine_card(out, w=512, h=512):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rng = np.random.default_rng(131)
    # a horizontal branch with drooping needle tufts
    d.line([(0, h / 2), (w, h / 2 + 30)], fill=(64, 50, 38, 255), width=6)
    for i in range(160):
        t = rng.random()
        x = t * w
        y = h / 2 + 30 * t
        for _ in range(5):
            a = rng.uniform(-math.pi, math.pi)
            L = rng.uniform(30, 70) * (1 - abs(t - 0.5))
            g = rng.uniform(0.7, 1.1)
            d.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L * 0.7 + 10)], fill=(int(40 * g), int(70 * g), int(44 * g), 255), width=2)
    img.save(out / 'pine_card_slimshi.png', optimize=True)


def reed_card(out, w=512, h=1024):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rng = np.random.default_rng(141)
    for _ in range(26):
        x0 = rng.uniform(w * 0.1, w * 0.9)
        bend = rng.uniform(-70, 70)
        top = rng.uniform(h * 0.05, h * 0.35)
        wid = rng.uniform(5, 11)
        g = rng.uniform(0.75, 1.15)
        dry = rng.random() < 0.3
        base_c = (118, 120, 70) if dry else (78, 112, 52)
        c = tuple(int(v * g) for v in base_c) + (255,)
        pts_l, pts_r = [], []
        steps = 30
        for i in range(steps + 1):
            t = i / steps
            y = h - t * (h - top)
            x = x0 + bend * t * t
            ww = wid * (1 - t) ** 0.7 + 0.6
            pts_l.append((x - ww, y))
            pts_r.append((x + ww, y))
        d.polygon(pts_l + pts_r[::-1], fill=c)
        if rng.random() < 0.45:
            # seed head (plume)
            hx, hy = x0 + bend, top
            for k in range(40):
                a = rng.uniform(-0.6, 0.6) + math.pi / 2 + (0.4 if bend > 0 else -0.4)
                L = rng.uniform(20, 60)
                d.line([(hx, hy + k * 1.5), (hx + math.cos(a) * L * 0.5, hy + k * 1.5 + math.sin(a) * L)], fill=(150, 128, 96, 255), width=2)
    img.save(out / 'reed_card_slimshi.png', optimize=True)


def grass_card(out, w=512, h=256):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rng = np.random.default_rng(151)
    for _ in range(140):
        x0 = rng.uniform(0, w)
        bend = rng.uniform(-50, 50)
        top = rng.uniform(h * 0.05, h * 0.6)
        wid = rng.uniform(2, 4.5)
        g = rng.uniform(0.6, 1.2)
        c = (int(70 * g), int(104 * g), int(40 * g), 255)
        pts_l, pts_r = [], []
        for i in range(13):
            t = i / 12
            y = h - t * (h - top)
            x = x0 + bend * t * t
            ww = wid * (1 - t) + 0.4
            pts_l.append((x - ww, y))
            pts_r.append((x + ww, y))
        d.polygon(pts_l + pts_r[::-1], fill=c)
    img.save(out / 'grass_card_slimshi.png', optimize=True)


def lotus_leaf(out, n=512):
    img = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = cy = n / 2
    r = n * 0.48
    d.pieslice([cx - r, cy - r, cx + r, cy + r], start=8, end=352, fill=(70, 116, 58, 255))
    arr = np.asarray(img).astype(np.float32)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    dx, dy = xx - cx, yy - cy
    rad = np.sqrt(dx * dx + dy * dy) / r
    ang = np.arctan2(dy, dx)
    veins = np.exp(-((np.sin(ang * 11) ** 2) * 200)) * (rad > 0.06)
    tone = spectral(n, 2.4, seed=161)
    shade = 0.82 + tone * 0.25 + veins * 0.18 - rad * 0.1
    arr[..., :3] *= shade[..., None]
    arr[..., 1] += veins * 10
    edge = smoothstep(0.92, 1.0, rad) * (arr[..., 3] > 0)
    arr[..., :3] = lerp(arr[..., :3], np.array([128, 118, 60], np.float32), edge[..., None] * 0.5)
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA').save(out / 'lotus_leaf_slimshi.png', optimize=True)


def cloud_noise(n, out):
    a = spectral(n, 2.4, seed=171)
    b = spectral(n, 1.8, seed=172)
    save_gray(a * 0.7 + b * 0.3, out / 'cloudnoise_slimshi.jpg', q=90)


def snow(n, out):
    """Wind-packed snow: long sastrugi ridges across the wind, soft drifts, fine grain."""
    drift = spectral(n, 2.8, seed=301)
    sast = spectral(n, 2.2, seed=302, aniso=(0.25, 1.0))        # stretched across x
    grain = spectral(n, 0.4, seed=303)
    h = drift * 0.5 + sast * 0.4 + grain * 0.1
    shade = 0.9 + (h - 0.5) * 0.12
    col = np.stack([shade * 236, shade * 241, shade * 248], -1)
    col = col * (0.97 + grain[..., None] * 0.05)
    save_rgb(np.clip(col, 0, 255), out / 'snow_albedo_slimshi.jpg')
    Image.fromarray(normal_from_height(h, 3.5)).save(out / 'snow_normal_slimshi.jpg', quality=88)


def ice(n, out):
    """Clear lake ice seen from above: near-black water under it, white crack sheets,
    trapped bubble trails, cloudy patches; alpha-free, the shader mixes it with snow."""
    f1, f2, _ = voronoi(n, 26, seed=311)
    warp = spectral(n, 2.4, seed=312) * n / 18
    crack = smoothstep(2.2, 0.0, (f2 - f1) + warp * 0.12)
    g1, g2, _ = voronoi(n, 90, seed=313)
    fine = smoothstep(1.2, 0.0, (g2 - g1)) * smoothstep(0.45, 0.7, spectral(n, 2.6, seed=314)) * 0.6
    cloud = smoothstep(0.5, 0.85, spectral(n, 2.6, seed=315))
    rng = np.random.default_rng(316)
    bubbles = np.zeros((n, n), np.float32)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    for _ in range(int(n * 0.45)):
        cx, cy, r = rng.random() * n, rng.random() * n, 0.6 + rng.random() * 2.4
        x0, x1, y0, y1 = int(max(0, cx - r - 2)), int(min(n, cx + r + 3)), int(max(0, cy - r - 2)), int(min(n, cy + r + 3))
        d = np.sqrt((xx[y0:y1, x0:x1] - cx) ** 2 + (yy[y0:y1, x0:x1] - cy) ** 2)
        bubbles[y0:y1, x0:x1] = np.maximum(bubbles[y0:y1, x0:x1], smoothstep(r, r * 0.4, d))
    bubbles *= smoothstep(0.4, 0.75, spectral(n, 2.4, seed=317))
    deep = spectral(n, 2.8, seed=318)
    base = colour_ramp(deep, [(0, (10, 22, 30)), (0.6, (18, 40, 52)), (1, (34, 62, 74))])
    col = base
    col = lerp(col, np.array([150, 176, 186], np.float32), cloud[..., None] * 0.35)
    col = lerp(col, np.array([226, 236, 240], np.float32), np.clip(crack + fine, 0, 1)[..., None] * 0.85)
    col = lerp(col, np.array([200, 218, 226], np.float32), bubbles[..., None] * 0.8)
    save_rgb(col, out / 'ice_albedo_slimshi.jpg')
    h = 1 - crack * 0.6 - fine * 0.3
    Image.fromarray(normal_from_height(h, 2.0)).save(out / 'ice_normal_slimshi.jpg', quality=88)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--size', type=int, default=1024)
    ap.add_argument('--only', default='')
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    n = a.size
    steps = [
        ('grass', lambda: grass(n, out)), ('mud', lambda: mud(n, out)), ('rock', lambda: rock(n, out)),
        ('concrete', lambda: concrete(n, out)), ('wood', lambda: wood(n, out)), ('bark', lambda: bark(n // 2, out)),
        ('sand', lambda: sand(n, out)), ('lakebed', lambda: lakebed(n, out)), ('water', lambda: water_normal(n, out)),
        ('caustics', lambda: caustics(n // 2, out)), ('foam', lambda: foam(n // 2, out)),
        ('willow', lambda: willow_card(out)), ('leaves', lambda: leaf_cluster_card(out)),
        ('leaves_autumn', lambda: leaf_cluster_card(out, palette=((140, 70, 30), (210, 150, 60)), name='leaves_autumn_card_slimshi.png', seed=122)),
        ('pine', lambda: pine_card(out)), ('reed', lambda: reed_card(out)), ('grasscard', lambda: grass_card(out)),
        ('lotus', lambda: lotus_leaf(out)), ('cloud', lambda: cloud_noise(n // 2, out)),
        ('snow', lambda: snow(n, out)), ('ice', lambda: ice(n, out)),
    ]
    if a.only:
        keep = set(a.only.split(','))
        steps = [st for st in steps if st[0] in keep]
    for name, fn in steps:
        fn()
        print('made', name, flush=True)


if __name__ == '__main__':
    main()
