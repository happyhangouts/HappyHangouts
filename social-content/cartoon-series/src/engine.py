"""Shared scene engine for the Happy Hangouts cartoon series (1080x1920, 30fps)."""
from functools import lru_cache
import math
import os
import subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from chars import Pen, OL, NAVY, BLUE, YELLOW, SKY, GREEN, draw_char, CAST, smooth

FW, FH, FPS = 1080, 1920, 30
FONT = "/usr/share/fonts/opentype/inter/Inter-{}.otf"
WHITE = (255, 255, 255)
CHAR_COLORS = {"hw": BLUE, "raj": (226, 150, 20), "paheli": (16, 150, 96)}


@lru_cache(maxsize=64)
def font(w, size):
    return ImageFont.truetype(FONT.format(w), size)


# ------------------------------------------------------------------ easing --
def clamp01(u):
    return max(0.0, min(1.0, u))


def ease_out_back(u, s=1.9):
    u = clamp01(u) - 1
    return u * u * ((s + 1) * u + s) + 1


def ease_out_cubic(u):
    u = clamp01(u)
    return 1 - (1 - u) ** 3


def ease_in_out(u):
    u = clamp01(u)
    return u * u * (3 - 2 * u)


def talk_mouth(t):
    return [1, 2, 1, 0, 2, 1, 2, 0, 1, 2][int(t * FPS / 3) % 10]


def blinking(t, phase=0.0):
    return ((t + phase) % 3.3) < 0.1


# ------------------------------------------------------------------ paste ---
def paste(frame, img, x, y):
    if frame.mode == "RGBA":
        acomp(frame, img, x, y)
    else:
        frame.paste(img, (int(round(x)), int(round(y))), img)


def acomp(canvas, img, x, y):
    """Correct alpha compositing of img onto an RGBA canvas, clipped to bounds."""
    x, y = int(round(x)), int(round(y))
    l, t = max(0, -x), max(0, -y)
    r, b = min(img.width, canvas.width - x), min(img.height, canvas.height - y)
    if r <= l or b <= t:
        return
    src = img if (l, t, r, b) == (0, 0, img.width, img.height) else img.crop((l, t, r, b))
    canvas.alpha_composite(src, (x + l, y + t))


def place_char(frame, key, cx, feet_y, k=0.95, **kw):
    spr = draw_char(key, k=k, **kw)
    sk = k * CAST[key]["scale"]
    paste(frame, spr, cx - spr.width / 2, feet_y - 850 * sk)


def shadow(frame, cx, y, w):
    ov = Image.new("RGBA", (int(w) + 4, 44), (0, 0, 0, 0))
    ImageDraw.Draw(ov).ellipse([2, 2, w, 40], fill=(20, 60, 30, 70))
    paste(frame, ov, cx - w / 2, y - 22)


# ------------------------------------------------------------------ backgrounds
def _cloud(p, cx, cy, s=1.0):
    blobs = [(-70, 10, 55), (-20, -20, 70), (45, -5, 60), (90, 18, 42), (10, 25, 55)]
    for bx, by, r in blobs:     # outline pass
        r2 = (r + 5) * s
        p.ell((cx + bx * s - r2, cy + by * s - r2, cx + bx * s + r2, cy + by * s + r2), OL[:3], ow=0)
    for bx, by, r in blobs:
        r2 = r * s
        p.ell((cx + bx * s - r2, cy + by * s - r2, cx + bx * s + r2, cy + by * s + r2), WHITE, ow=0)


def _tree(p, x, base, h, s=1.0, c1=(64, 168, 98), c2=(44, 138, 80)):
    p.rrect((x - 16 * s, base - h, x + 16 * s, base), 8, (130, 84, 52))
    blobs = [(0, -h - 40, 95), (-70, -h + 10, 70), (70, -h + 10, 72), (0, -h + 30, 80)]
    for bx, by, r in blobs:
        r2 = (r + 5) * s
        p.ell((x + bx * s - r2, base + by * s - r2, x + bx * s + r2, base + by * s + r2), OL[:3], ow=0)
    for i, (bx, by, r) in enumerate(blobs):
        r2 = r * s
        p.ell((x + bx * s - r2, base + by * s - r2, x + bx * s + r2, base + by * s + r2),
              c1 if i % 2 == 0 else c2, ow=0)


def _tiny_person(p, x, y, s, top, pants, skin=(200, 140, 96), hair=(30, 24, 22)):
    p.rrect((x - 9 * s, y - 34 * s, x - 1 * s, y), 4 * s, pants, ow=2.5)
    p.rrect((x + 1 * s, y - 34 * s, x + 9 * s, y), 4 * s, pants, ow=2.5)
    p.rrect((x - 14 * s, y - 74 * s, x + 14 * s, y - 30 * s), 10 * s, top, ow=2.5)
    p.ell((x - 12 * s, y - 102 * s, x + 12 * s, y - 76 * s), skin, ow=2.5)
    p.chord((x - 12 * s, y - 104 * s, x + 12 * s, y - 80 * s), 180, 360, hair, ow=2.5)


@lru_cache(maxsize=4)
def park_bg():
    s = 2
    p = Pen(FW, FH, s)
    # sky gradient
    sky = np.zeros((FH * s, FW * s, 4), np.uint8)
    yy = np.linspace(0, 1, 1000 * s)[:, None]
    top, hor = np.array([112, 196, 255]), np.array([208, 238, 255])
    sky[: 1000 * s, :, :3] = (top + (hor - top) * yy)[:, None, :].astype(np.uint8)[:, 0][:, None, :]
    sky[:, :, 3] = 255
    p.img = Image.fromarray(sky, "RGBA")
    p.d = ImageDraw.Draw(p.img)
    p.ell((760, 250, 930, 420), (255, 214, 90))
    _cloud(p, 230, 440, 1.0)
    _cloud(p, 800, 610, 0.75)
    _cloud(p, 520, 300, 0.55)
    # hills
    p.spoly([(-40, 1010), (-40, 900), (160, 860), (380, 905), (600, 850), (840, 900), (1120, 870),
             (1120, 1010)], (150, 214, 160), n=8)
    for x, h, sc in ((60, 160, 1.0), (300, 120, 0.8), (980, 170, 1.05), (760, 110, 0.75)):
        _tree(p, x, 1010, h, sc)
    # grass
    p.d.rectangle(p.B((0, 1000, FW, FH)), fill=(96, 192, 112))
    for i, y in enumerate(range(1000, FH, 90)):
        if i % 2:
            p.d.rectangle(p.B((0, y, FW, y + 90)), fill=(104, 200, 120))
    p.line([(0, 1000), (FW, 1000)], 5, OL, caps=False)
    # path
    p.poly([(480, 1000), (600, 1000), (980, FH + 20), (100, FH + 20)], (238, 216, 172))
    # bench (back left)
    p.rrect((40, 1040, 300, 1062), 8, (196, 124, 72))
    p.rrect((40, 1000, 300, 1022), 8, (196, 124, 72))
    for x in (70, 270):
        p.rrect((x - 8, 1022, x + 8, 1110), 4, (90, 90, 104))
    # lamp post (right)
    p.rrect((1000, 720, 1016, 1110), 6, (60, 66, 90))
    p.rrect((978, 690, 1038, 740), 14, (255, 236, 160))
    p.rrect((972, 676, 1044, 696), 8, (60, 66, 90))
    # tiny people far away (public place cue)
    _tiny_person(p, 640, 1060, 0.9, (240, 112, 96), (60, 70, 110))
    _tiny_person(p, 690, 1064, 0.85, SKY, (80, 80, 90), skin=(180, 120, 84))
    _tiny_person(p, 150, 1056, 0.8, (150, 110, 200), (50, 50, 70))
    # flower bushes foreground corners
    for cx, cy in ((40, 1760), (1050, 1790)):
        for bx, by, r in ((-60, 0, 90), (40, -30, 95), (110, 20, 80)):
            p.ell((cx + bx - r - 5, cy + by - r - 5, cx + bx + r + 5, cy + by + r + 5), OL[:3], ow=0)
        for bx, by, r in ((-60, 0, 90), (40, -30, 95), (110, 20, 80)):
            p.ell((cx + bx - r, cy + by - r, cx + bx + r, cy + by + r), (56, 156, 86), ow=0)
        for fx, fy in ((-40, -40), (60, -70), (100, 10), (-10, 30)):
            p.ell((cx + fx - 13, cy + fy - 13, cx + fx + 13, cy + fy + 13), (255, 120, 140), ow=3)
            p.ell((cx + fx - 5, cy + fy - 5, cx + fx + 5, cy + fy + 5), YELLOW, ow=0)
    return p.done(FW, FH).convert("RGB")


# ------------------------------------------------------------------ chess ---
BOARD = ((402, 1000), (678, 1000), (716, 1062), (364, 1062))   # TL TR BR BL


def board_pt(u, v):
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = BOARD
    top = (x0 + (x1 - x0) * u, y0 + (y1 - y0) * u)
    bot = (x3 + (x2 - x3) * u, y3 + (y2 - y3) * u)
    return (top[0] + (bot[0] - top[0]) * v, top[1] + (bot[1] - top[1]) * v)


@lru_cache(maxsize=4)
def chess_table(ws=1):
    s = 2 if ws == 1 else 1.5 * ws
    p = Pen(FW, FH, s)
    stone, stone_d = (176, 182, 196), (140, 146, 162)
    p.rrect((500, 1088, 580, 1322), 10, stone_d)                       # pedestal
    p.ell((430, 1300, 650, 1346), stone)                               # base
    p.poly([(380, 984), (700, 984), (748, 1074), (332, 1074)], stone)   # top surface
    p.rrect((330, 1070, 750, 1100), 10, stone_d)                       # front edge
    # board squares
    for i in range(8):
        for j in range(8):
            q = [board_pt(i / 8, j / 8), board_pt((i + 1) / 8, j / 8),
                 board_pt((i + 1) / 8, (j + 1) / 8), board_pt(i / 8, (j + 1) / 8)]
            p.poly(q, (250, 240, 220) if (i + j) % 2 == 0 else (120, 80, 56), ow=0)
    p.poly(list(BOARD), None, ow=4)
    return p.done(FW * ws, FH * ws)


@lru_cache(maxsize=16)
def piece(white, kind="pawn", ws=1):
    s = 3 * ws
    p = Pen(40, 60, s)
    col = (252, 250, 244) if white else (44, 44, 60)
    p.ell((6, 44, 34, 58), col, ow=3)
    p.poly([(12, 50), (28, 50), (24, 24), (16, 24)], col, ow=3)
    if kind == "king":
        p.rrect((11, 12, 29, 28), 6, col, ow=3)
        p.line([(20, 0), (20, 12)], 4)
        p.line([(14, 5), (26, 5)], 4)
    else:
        p.ell((10, 8, 30, 28), col, ow=3)
    return p.done(40 * 0.9 * ws, 60 * 0.9 * ws)


def draw_pieces(frame, pieces, ws=1):
    """pieces: list of (u, v, white, kind) with u,v square centres in board units."""
    for u, v, w, kind in sorted(pieces, key=lambda q: q[1]):
        x, y = board_pt(u, v)
        im = piece(w, kind, ws)
        paste(frame, im, x * ws - im.width / 2, y * ws - im.height + 4 * ws)


# ------------------------------------------------------------------ text UI -
def wrap(text, fnt, maxw):
    words, lines, cur = text.split(" "), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if fnt.getlength(t) <= maxw or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def chip(frame, text, y=212):
    d = ImageDraw.Draw(frame)
    f = font("Black", 40)
    tw = f.getlength(text)
    x0 = (FW - tw) / 2 - 34
    d.rounded_rectangle([x0 + 6, y + 8, x0 + tw + 74, y + 84], radius=38, fill=(27, 27, 47))
    d.rounded_rectangle([x0, y, x0 + tw + 68, y + 76], radius=38, fill=NAVY, outline=YELLOW, width=4)
    d.text((FW / 2, y + 39), text, font=f, fill=YELLOW, anchor="mm")


def dialog(frame, speaker, text, nchars, tail_x=None, y0=1420):
    """Retro cartoon dialogue box with name tag and typewriter text."""
    d = ImageDraw.Draw(frame)
    x0, x1, y1 = 56, FW - 56, y0 + 236
    f = font("ExtraBold", 56)
    if tail_x is not None:
        tx = max(x0 + 80, min(x1 - 80, tail_x))
        d.polygon([(tx - 34, y0 + 4), (tx + 34, y0 + 4), (tx + 10, y0 - 60)], fill=(255, 255, 255),
                  outline=(27, 27, 47))
        d.line([(tx - 34, y0 + 2), (tx + 10, y0 - 60), (tx + 34, y0 + 2)], fill=(27, 27, 47),
               width=8, joint="curve")
    d.rounded_rectangle([x0 + 10, y0 + 14, x1 + 10, y1 + 14], radius=34, fill=(27, 27, 47))
    d.rounded_rectangle([x0, y0, x1, y1], radius=34, fill=(255, 255, 255), outline=(27, 27, 47),
                        width=8)
    if tail_x is not None:
        d.polygon([(tx - 26, y0 + 9), (tx + 26, y0 + 9), (tx + 9, y0 - 46)], fill=(255, 255, 255))
    name = CAST[speaker]["name"].upper()
    fn = font("Black", 34)
    nw = fn.getlength(name)
    d.rounded_rectangle([x0 + 30, y0 - 30, x0 + 30 + nw + 48, y0 + 30], radius=28,
                        fill=CHAR_COLORS[speaker], outline=(27, 27, 47), width=6)
    d.text((x0 + 54 + nw / 2, y0), name, font=fn, fill=WHITE, anchor="mm")
    lines = wrap(text, f, x1 - x0 - 90)
    shown = nchars
    ty = y0 + 118 - (len(lines) - 1) * 36
    for ln in lines:
        part = ln[: max(0, shown)]
        shown -= len(ln) + 1
        d.text((x0 + 46, ty), part, font=f, fill=NAVY, anchor="lm")
        ty += 72


@lru_cache(maxsize=64)
def text_img(text, weight, size, fill, stroke=0, stroke_fill=(27, 27, 47), shadow=0):
    f = font(weight, size)
    l, t, r, b = f.getbbox(text, stroke_width=stroke)
    pad = stroke + shadow + 8
    im = Image.new("RGBA", (int(r - l + 2 * pad), int(b - t + 2 * pad)), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if shadow:
        d.text((pad - l + shadow, pad - t + shadow), text, font=f, fill=stroke_fill,
               stroke_width=stroke, stroke_fill=stroke_fill)
    d.text((pad - l, pad - t), text, font=f, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)
    return im


def paste_scaled(frame, im, cx, cy, sc, angle=0.0):
    if sc <= 0.01:
        return
    w, h = max(1, int(im.width * sc)), max(1, int(im.height * sc))
    im2 = im.resize((w, h), Image.BILINEAR)
    if angle:
        im2 = im2.rotate(angle, resample=Image.BICUBIC, expand=True)
    paste(frame, im2, cx - im2.width / 2, cy - im2.height / 2)


@lru_cache(maxsize=4)
def starburst(r_out=340, r_in=262, n=14, color=YELLOW):
    s = 2
    size = r_out * 2 + 30
    p = Pen(size, size, s)
    c = size / 2
    pts = []
    for i in range(n * 2):
        a = math.pi * i / n
        r = r_out if i % 2 == 0 else r_in
        pts.append((c + r * math.cos(a), c + r * 0.62 * math.sin(a)))
    p.poly(pts, color, ow=7)
    return p.done(size, size)


def plus_one_friend(frame, t0, t, cx=540, cy=480):
    u = (t - t0) / 0.4
    if u < 0:
        return
    sc = ease_out_back(u, 2.6)
    wob = 3 * math.sin((t - t0) * 5)
    paste_scaled(frame, starburst(), cx, cy, sc * 1.0, wob)
    paste_scaled(frame, text_img("+1 FRIEND", "Black", 88, NAVY, 0), cx, cy - 4, sc, wob)


# ------------------------------------------------------------------ confetti -
_rng = np.random.default_rng(3)
CONF = [(_rng.uniform(80, 1000), _rng.uniform(-200, 100), _rng.uniform(-260, 260), _rng.uniform(-900, -300),
         [YELLOW, SKY, GREEN, (240, 112, 96), (255, 255, 255)][i % 5], _rng.uniform(0, 360),
         _rng.uniform(-500, 500)) for i in range(70)]


def confetti(frame, t0, t, origin_y=430):
    dt = t - t0
    if dt < 0 or dt > 2.4:
        return
    d = ImageDraw.Draw(frame)
    for x0, y0, vx, vy, col, a0, va in CONF:
        x = x0 + vx * dt * 0.6
        y = origin_y + y0 * 0.3 + vy * dt + 900 * dt * dt
        a = math.radians(a0 + va * dt)
        w, h = 12, 24
        pts = [(x + math.cos(a) * dx - math.sin(a) * dy, y + math.sin(a) * dx + math.cos(a) * dy)
               for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
        d.polygon(pts, fill=col, outline=(27, 27, 47))


# ------------------------------------------------------------------ wipe ----
def wipe(frame, u):
    """Diagonal brand-yellow band sweeping left->right. Fully covers at u=0.5."""
    if u <= 0 or u >= 1:
        return
    d = ImageDraw.Draw(frame)
    cx = -900 + u * (FW + 1800)
    half = 900
    sk = 500
    d.polygon([(cx - half + sk, 0), (cx + half + sk, 0), (cx + half - sk, FH), (cx - half - sk, FH)],
              fill=YELLOW)
    for e in (-half, half):
        d.line([(cx + e + sk, 0), (cx + e - sk, FH)], fill=NAVY, width=26)


# ------------------------------------------------------------------ end card -
@lru_cache(maxsize=2)
def end_bg():
    im = Image.new("RGB", (FW, FH), NAVY)
    d = ImageDraw.Draw(im, "RGBA")
    for i in range(18):
        a0 = i * 20
        d.pieslice([-900, -500, FW + 900, FH + 500], a0, a0 + 9, fill=(30, 46, 110, 120))
    d.ellipse([140, 520, 940, 1240], fill=(30, 60, 170, 90))
    return im


def end_card(frame, t, t0, cta="PARTNER"):
    frame.paste(end_bg(), (0, 0))
    dt = t - t0
    paste_scaled(frame, text_img("Akele Kyu....?", "Black", 118, YELLOW, 9, shadow=8), 540, 360,
                 ease_out_back(dt / 0.35))
    paste_scaled(frame, text_img("Happy Hangouts Hai na.", "Black", 82, WHITE, 7, shadow=6), 540, 500,
                 ease_out_back((dt - 0.25) / 0.35))
    rise = ease_out_cubic((dt - 0.4) / 0.5)
    if rise > 0:
        place_char(frame, "hw", 540, 1200 + (1 - rise) * 700, k=0.66, expr="happy",
                   mouth=0, blink=False, pose="wave", look=0)
    u = (dt - 0.8) / 0.4
    if u > 0:
        card = cta_card(cta)
        sc = ease_out_back(u)
        paste_scaled(frame, card, 540, 1370, sc)
        if u > 1:
            pul = 1 + 0.05 * math.sin((dt - 1.2) * 7)
            pill = text_pill(cta)
            f = font("Black", 72)
            x = (940 - (f.getlength("Comment ") + pill.width)) / 2
            px = 540 - card.width / 2 + x + f.getlength("Comment ") + pill.width / 2
            py = 1370 - card.height / 2 + 185
            paste_scaled(frame, pill, px, py, pul)


@lru_cache(maxsize=4)
def text_pill(word):
    f = font("Black", 76)
    tw = f.getlength(word)
    im = Image.new("RGBA", (int(tw + 80), 120), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([6, 8, tw + 74, 112], radius=30, fill=(27, 27, 47))
    d.rounded_rectangle([0, 0, tw + 68, 104], radius=30, fill=YELLOW, outline=(27, 27, 47), width=6)
    d.text((34 + tw / 2, 52), word, font=f, fill=NAVY, anchor="mm")
    return im


@lru_cache(maxsize=4)
def cta_card(word):
    w, h = 940, 360
    im = Image.new("RGBA", (w + 16, h + 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([14, 14, w + 14, h + 14], radius=40, fill=(5, 8, 24))
    d.rounded_rectangle([0, 0, w, h], radius=40, fill=WHITE, outline=(27, 27, 47), width=8)
    d.text((w / 2, 70), "Hangout Partner banna hai?", font=font("Black", 58), fill=NAVY, anchor="mm")
    f = font("Black", 72)
    pill = text_pill(word)
    total = f.getlength("Comment ") + pill.width
    x = (w - total) / 2
    d.text((x, 185), "Comment ", font=f, fill=NAVY, anchor="lm")
    im.paste(pill, (int(x + f.getlength("Comment ")), 185 - 52), pill)
    d.text((w / 2, 300), "link in bio", font=font("Bold", 44), fill=(90, 100, 130), anchor="mm")
    return im


# ------------------------------------------------------------------ output --
def encode(render, total, wav_path, out_path):
    n = int(round(total * FPS))
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{FW}x{FH}", "-r", str(FPS), "-i", "-", "-i", wav_path,
           "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
           "-profile:v", "high", "-c:a", "aac", "-b:a", "192k", "-shortest",
           "-movflags", "+faststart", out_path]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(n):
        frame = render(i / FPS)
        proc.stdin.write(frame.tobytes())
    proc.stdin.close()
    proc.wait()
    if proc.returncode:
        raise SystemExit("ffmpeg failed")
