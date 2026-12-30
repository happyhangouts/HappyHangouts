"""Cinematic layer for the series: golden-hour world, virtual camera with parallax and
depth of field, rim light, god rays, bokeh, colour grade, vignette and film grain."""
from functools import lru_cache
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageEnhance

from chars import Pen, OL, YELLOW, SKY, draw_char, CAST
from engine import FW, FH, _cloud, _tree, _tiny_person, acomp

WS = 2                      # world is rendered at 2x so close-ups stay sharp
SUN = (560, 830)            # sun sits between the two characters (backlight)


# ------------------------------------------------------------------ world ---
def _radial(w, h, cx, cy, r, color, power=2.0, alpha=255):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / r
    a = np.clip(1 - d, 0, 1) ** power * alpha
    out = np.zeros((h, w, 4), np.uint8)
    out[..., :3] = color
    out[..., 3] = a.astype(np.uint8)
    return Image.fromarray(out, "RGBA")


@lru_cache(maxsize=1)
def layers():
    """Returns (far, near, fg) RGBA layers at world resolution (FW*WS x FH*WS)."""
    s = 1.5 * WS
    W2, H2 = FW * WS, FH * WS
    # ---- far: golden-hour sky, sun, clouds, hills, trees
    p = Pen(FW, FH, s)
    Hs = int(FH * s)
    sky = np.zeros((Hs, int(FW * s), 4), np.uint8)
    yy = np.linspace(0, 1, Hs)[:, None]
    stops = [(0.0, (58, 104, 178)), (0.30, (132, 150, 200)), (0.45, (246, 170, 128)),
             (0.53, (255, 206, 146)), (1.0, (255, 214, 150))]
    col = np.zeros((Hs, 3))
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        m = ((yy[:, 0] >= a) & (yy[:, 0] <= b))
        u = ((yy[:, 0] - a) / (b - a))[m][:, None]
        col[m] = np.array(ca) + (np.array(cb) - np.array(ca)) * u
    sky[..., :3] = col[:, None, :].astype(np.uint8)
    sky[..., 3] = 255
    p.img = Image.fromarray(sky, "RGBA")
    p.d = ImageDraw.Draw(p.img)
    glow = _radial(p.img.width, p.img.height, SUN[0] * s, SUN[1] * s, 620 * s, (255, 226, 160), 1.6, 230)
    p.img.alpha_composite(glow)
    p.ell((SUN[0] - 92, SUN[1] - 92, SUN[0] + 92, SUN[1] + 92), (255, 238, 190), ow=0)
    p.ell((SUN[0] - 70, SUN[1] - 70, SUN[0] + 70, SUN[1] + 70), (255, 250, 228), ow=0)
    for cx, cy, sc in ((230, 470, 1.0), (850, 600, 0.75), (500, 300, 0.55)):
        _cloud(p, cx, cy, sc)
    # two hill ranges for depth
    p.spoly([(-40, 1010), (-40, 900), (160, 870), (380, 915), (600, 880), (840, 905), (1120, 870),
             (1120, 1010)], (178, 170, 150), n=8)
    p.spoly([(-40, 1010), (-40, 950), (220, 925), (470, 960), (700, 930), (950, 955), (1120, 930),
             (1120, 1010)], (126, 156, 120), n=8)
    for x, h, sc in ((60, 160, 1.0), (300, 120, 0.8), (990, 170, 1.05), (790, 110, 0.75)):
        _tree(p, x, 1012, h, sc, c1=(70, 132, 84), c2=(52, 110, 72))
    far = p.done(W2, H2)
    far = far.resize((int(W2 * 1.12), int(H2 * 1.12)), Image.LANCZOS)   # margin for parallax
    far = far.crop(((far.width - W2) // 2, (far.height - H2) // 2,
                    (far.width - W2) // 2 + W2, (far.height - H2) // 2 + H2))

    # ---- near: grass, path, bench, lamp, people (transparent above horizon)
    p = Pen(FW, FH, s)
    p.d.rectangle(p.B((0, 1000, FW, FH)), fill=(120, 176, 92, 255))
    for i, y in enumerate(range(1000, FH, 90)):
        if i % 2:
            p.d.rectangle(p.B((0, y, FW, y + 90)), fill=(128, 184, 98, 255))
    grad = np.zeros((int(FH * s), int(FW * s), 4), np.uint8)          # haze near horizon
    hy = np.arange(grad.shape[0]) / s
    a = np.clip(1 - (hy - 1000) / 260, 0, 1) * (hy >= 1000) * 120
    grad[..., :3] = (255, 210, 150)
    grad[..., 3] = a[:, None].astype(np.uint8)
    p.img.alpha_composite(Image.fromarray(grad, "RGBA"))
    p.d = ImageDraw.Draw(p.img)
    p.line([(0, 1000), (FW, 1000)], 5, OL, caps=False)
    p.poly([(490, 1000), (590, 1000), (980, FH + 20), (100, FH + 20)], (236, 204, 156))
    p.rrect((40, 1040, 300, 1062), 8, (176, 108, 64))
    p.rrect((40, 1000, 300, 1022), 8, (176, 108, 64))
    for x in (70, 270):
        p.rrect((x - 8, 1022, x + 8, 1110), 4, (80, 80, 96))
    p.rrect((1000, 720, 1016, 1110), 6, (56, 60, 84))
    p.rrect((978, 690, 1038, 740), 14, (255, 236, 170))
    p.rrect((972, 676, 1044, 696), 8, (56, 60, 84))
    _tiny_person(p, 655, 1060, 0.9, (226, 110, 92), (60, 70, 110))
    _tiny_person(p, 700, 1064, 0.85, SKY, (80, 80, 90), skin=(180, 120, 84))
    _tiny_person(p, 150, 1056, 0.8, (150, 110, 200), (50, 50, 70))
    near = p.done(W2, H2)

    # ---- foreground: bushes + overhanging leaves (will be blurred = depth of field)
    p = Pen(FW, FH, 1.0 * WS)
    def blob(cx, cy, parts, c):
        for bx, by, r in parts:
            p.ell((cx + bx - r - 6, cy + by - r - 6, cx + bx + r + 6, cy + by + r + 6), OL[:3], ow=0)
        for i, (bx, by, r) in enumerate(parts):
            p.ell((cx + bx - r, cy + by - r, cx + bx + r, cy + by + r), c if i % 2 else
                  tuple(int(v * 0.86) for v in c), ow=0)
    blob(10, 1800, [(-60, 0, 120), (60, -40, 120), (150, 30, 100)], (60, 120, 70))
    blob(1080, 1830, [(-150, 10, 110), (-40, -40, 125), (60, 10, 110)], (60, 120, 70))
    blob(1060, -40, [(-120, 60, 110), (-10, 120, 120), (40, 10, 120), (-200, -20, 90)], (40, 84, 52))
    blob(-10, 60, [(30, 60, 100), (110, -10, 90)], (40, 84, 52))
    fg = p.done(W2, H2)
    return far, near, fg


# ------------------------------------------------------------------ camera --
def cam_box(cam, pf, W2, H2):
    cx, cy, z = cam
    ze = 1 + (z - 1) * pf
    wx = W2 / 2 + (cx * WS - W2 / 2) * pf
    wy = H2 / 2 + (cy * WS - H2 / 2) * pf
    bw, bh = W2 / ze, H2 / ze
    wx = min(max(wx, bw / 2), W2 - bw / 2)
    wy = min(max(wy, bh / 2), H2 - bh / 2)
    return (wx - bw / 2, wy - bh / 2, wx + bw / 2, wy + bh / 2)


def view(layer, cam, pf=1.0, blur=0.0):
    box = cam_box(cam, pf, layer.width, layer.height)
    im = layer.resize((FW, FH), Image.BICUBIC, box=box)
    if blur > 0.4:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    return im


def world_to_screen(cam, x, y, pf=1.0):
    l, t, r, b = cam_box(cam, pf, FW * WS, FH * WS)
    return ((x * WS - l) / (r - l) * FW, (y * WS - t) / (b - t) * FH)


# ------------------------------------------------------------------ actors --
@lru_cache(maxsize=600)
def lit_char(key, expr, mouth, blink, pose, look, k):
    """Character sprite with a warm backlight rim on its upper edges."""
    spr = draw_char(key, "front", expr, mouth, blink, pose, look, k)
    a = np.asarray(spr.getchannel("A")).astype(np.float32) / 255
    sh = int(9 * k)
    shifted = np.zeros_like(a)
    shifted[sh:, :] = a[:-sh, :]
    rim = np.clip(a - shifted, 0, 1) * a
    rim_img = Image.fromarray((rim * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2 * k))
    rim_a = np.asarray(rim_img).astype(np.float32) * 0.62 * a
    over = np.zeros((spr.height, spr.width, 4), np.uint8)
    over[..., :3] = (255, 214, 150)
    over[..., 3] = rim_a.astype(np.uint8)
    out = spr.copy()
    out.alpha_composite(Image.fromarray(over, "RGBA"))
    return out


@lru_cache(maxsize=8)
def _shadow_tile(w):
    """Long soft shadow cast toward camera (sun is behind the actors)."""
    W, H = int(w * 2.0 * WS), int(190 * WS)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = W / 2
    d.polygon([(c - w * 0.32 * WS, 10 * WS), (c + w * 0.32 * WS, 10 * WS), (c + w * 0.62 * WS, H - 30 * WS),
               (c - w * 0.62 * WS, H - 30 * WS)], fill=(40, 30, 60, 70))
    d.ellipse([c - w * 0.5 * WS, 0, c + w * 0.5 * WS, 40 * WS], fill=(30, 20, 50, 110))
    return im.filter(ImageFilter.GaussianBlur(10 * WS))


def actor(canvas, key, cx, feet, k=0.95, ghost=None, shadow=True, **kw):
    """Draw a lit character onto the world canvas. ghost: list of previous x for motion trail."""
    kk = k * WS
    args = (key, kw.get("expr", "neutral"), kw.get("mouth", 0), kw.get("blink", False),
            kw.get("pose", "down"), kw.get("look", 0), kk)
    spr = lit_char(*args)
    sk = kk * CAST[key]["scale"]
    if shadow:
        tile = _shadow_tile(230 if key == "raj" else 250)
        acomp(canvas, tile, cx * WS - tile.width / 2, feet * WS - 22 * WS)
    if ghost:
        for gx, alpha in ghost:
            g = spr.copy()
            g.putalpha(g.getchannel("A").point(lambda v, a=alpha: int(v * a)))
            acomp(canvas, g, gx * WS - spr.width / 2, feet * WS - 850 * sk)
    acomp(canvas, spr, cx * WS - spr.width / 2, feet * WS - 850 * sk)


# ------------------------------------------------------------------ light ---
@lru_cache(maxsize=1)
def ray_sprite():
    R = 1500
    im = Image.new("RGBA", (2 * R, 2 * R), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    rng = np.random.default_rng(11)
    for i in range(16):
        a = i * (360 / 16) + rng.uniform(-6, 6)
        wdt = rng.uniform(3, 7)
        p1 = (R + R * math.cos(math.radians(a - wdt)), R + R * math.sin(math.radians(a - wdt)))
        p2 = (R + R * math.cos(math.radians(a + wdt)), R + R * math.sin(math.radians(a + wdt)))
        d.polygon([(R, R), p1, p2], fill=(255, 226, 170, int(rng.uniform(16, 34))))
    im = im.filter(ImageFilter.GaussianBlur(14))
    fade = _radial(2 * R, 2 * R, R, R, R, (0, 0, 0), 1.0, 255).getchannel("A")
    im.putalpha(ImageChops.multiply(im.getchannel("A"), fade))
    return im


@lru_cache(maxsize=2)
def bokeh_sprite(r):
    return _radial(2 * r, 2 * r, r, r, r, (255, 232, 180), 0.6, 120)


_rng = np.random.default_rng(5)
MOTES = [(_rng.uniform(0, FW), _rng.uniform(0, FH), _rng.uniform(-14, 14), _rng.uniform(-30, -8),
          _rng.uniform(0, 6.28), int(_rng.choice([4, 6, 9, 22, 34]))) for _ in range(46)]


def light_pass(frame, cam, t):
    sx, sy = world_to_screen(cam, *SUN, pf=0.6)
    rays = ray_sprite()
    acomp(frame, rays, sx - rays.width / 2, sy - rays.height / 2)
    # lens flare ghosts along the sun -> centre axis
    ov = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    cx, cy = FW / 2, FH / 2
    for f, r, a in ((0.55, 34, 34), (1.25, 70, 22), (1.6, 22, 40), (2.05, 110, 14)):
        x, y = sx + (cx - sx) * f, sy + (cy - sy) * f
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 220, 170, a))
    frame.alpha_composite(ov)
    # floating dust / bokeh
    for x0, y0, vx, vy, ph, r in MOTES:
        x = (x0 + vx * t + 10 * math.sin(t * 0.9 + ph)) % FW
        y = (y0 + vy * t) % FH
        acomp(frame, bokeh_sprite(r), x - r, y - r)


# ------------------------------------------------------------------ grade ---
@lru_cache(maxsize=1)
def grade_lut():
    x = np.arange(256, dtype=np.float32)
    def sc(v):   # soft S-curve for contrast
        v = v / 255
        return 255 * (v + 0.16 * v * (1 - v) * (2 * v - 1))
    r = np.clip(sc(x) * 1.04 + 4, 0, 255)
    g = np.clip(sc(x) * 0.99 + 2, 0, 255)
    b = np.clip(sc(x) * 0.92 + 8, 0, 255)      # teal shadows, warm highlights
    return [int(v) for v in np.concatenate([r, g, b])]


@lru_cache(maxsize=1)
def vignette():
    yy, xx = np.mgrid[0:FH, 0:FW].astype(np.float32)
    d = np.sqrt(((xx - FW / 2) / (FW * 0.62)) ** 2 + ((yy - FH * 0.46) / (FH * 0.6)) ** 2)
    v = np.clip(1 - 0.38 * np.clip(d - 0.6, 0, 1) ** 1.5, 0, 1) * 255
    return Image.fromarray(np.dstack([v, v, v]).astype(np.uint8), "RGB")


@lru_cache(maxsize=1)
def grain_frames():
    rng = np.random.default_rng(9)
    out = []
    for _ in range(6):
        n = np.clip(128 + rng.normal(0, 6, (FH // 2, FW // 2)), 0, 255).astype(np.uint8)
        im = Image.fromarray(n).resize((FW, FH), Image.BILINEAR)
        out.append(Image.merge("RGB", (im, im, im)))
    return out


def grade(frame_rgb):
    out = ImageEnhance.Color(frame_rgb.point(grade_lut())).enhance(1.22)
    return ImageChops.multiply(out, vignette())


def grain(frame_rgb, i):
    return ImageChops.overlay(frame_rgb, grain_frames()[i % 6])
