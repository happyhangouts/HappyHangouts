"""Happy Hangouts cartoon cast: Hangout Wala, Raj, Paheli.

Every character is drawn from code with flat colours and a bold outline, so
the look stays identical across episodes. draw_char() returns an RGBA sprite.
Sprite canvas is 520 x 880 units (feet at y=848, centre x=260).
"""
from functools import lru_cache
import math
from PIL import Image, ImageDraw

SS = 3                      # supersampling factor
OL = (27, 27, 47, 255)      # outline colour (deep navy-black)
OW = 5                      # outline width in sprite units
W, H = 520, 880
CX = 260

NAVY = (11, 18, 48)
BLUE = (10, 46, 184)
YELLOW = (255, 200, 61)
SKY = (61, 170, 252)
GREEN = (25, 195, 125)


def _c(rgb):
    return tuple(rgb) + (255,) if len(rgb) == 3 else tuple(rgb)


CAST = {
    "hw": dict(
        name="Hangout Wala", age=31,
        skin=(196, 132, 90), skin_sh=(168, 106, 68),
        hair=(38, 27, 24), beard=(50, 35, 30), beard_sh=(34, 24, 21),
        top=(243, 231, 208), top_sh=(214, 198, 168),
        pants=(56, 92, 148), pants_sh=(42, 70, 118),
        shoe=(250, 250, 248), sole=(196, 150, 104),
        style="sweater", sleeve="full", build=1.08, arm_w=50, scale=1.0,
    ),
    "raj": dict(
        name="Raj", age=25,
        skin=(224, 170, 116), skin_sh=(196, 142, 92),
        hair=(28, 22, 22),
        top=YELLOW, top_sh=(226, 168, 40),
        pants=(96, 102, 118), pants_sh=(74, 80, 96),
        shoe=SKY, sole=(250, 250, 250),
        style="tshirt", sleeve="short", build=0.94, arm_w=44, scale=0.95,
    ),
    "paheli": dict(
        name="Paheli", age=25,
        skin=(186, 124, 82), skin_sh=(160, 100, 62),
        hair=(40, 24, 32),
        top=GREEN, top_sh=(16, 150, 96),
        pants=(30, 40, 84), pants_sh=(22, 30, 64),
        shoe=(248, 248, 248), sole=(240, 112, 96),
        style="kurti", sleeve="3q", build=0.9, arm_w=40, scale=0.92,
        glasses=True,
    ),
}


# ---------------------------------------------------------------- drawing ---
def smooth(pts, closed=True, n=10):
    """Catmull-Rom spline through pts."""
    out = []
    N = len(pts)
    rng = range(N) if closed else range(N - 1)
    for i in rng:
        p0 = pts[(i - 1) % N] if closed else pts[max(i - 1, 0)]
        p1 = pts[i]
        p2 = pts[(i + 1) % N]
        p3 = pts[(i + 2) % N] if closed else pts[min(i + 2, N - 1)]
        for k in range(n):
            t = k / n
            t2, t3 = t * t, t * t * t
            out.append(tuple(
                0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t
                       + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
                       + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)
                for j in (0, 1)))
    if not closed:
        out.append(pts[-1])
    return out


class Pen:
    def __init__(self, w=W, h=H, s=SS):
        self.s = s
        self.img = Image.new("RGBA", (int(w * s), int(h * s)), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)

    def P(self, pts):
        return [(x * self.s, y * self.s) for x, y in pts]

    def B(self, b):
        return [v * self.s for v in b]

    def ell(self, box, fill, ow=OW):
        self.d.ellipse(self.B(box), fill=_c(fill) if fill else None,
                       outline=OL if ow else None, width=max(1, int(ow * self.s)))

    def rrect(self, box, r, fill, ow=OW):
        self.d.rounded_rectangle(self.B(box), radius=r * self.s, fill=_c(fill) if fill else None,
                                 outline=OL if ow else None, width=max(1, int(ow * self.s)))

    def line(self, pts, w, fill=OL, caps=True):
        p = self.P(pts)
        fill = _c(fill)
        self.d.line(p, fill=fill, width=max(1, int(w * self.s)), joint="curve")
        if caps:
            r = w * self.s / 2
            for x, y in (p[0], p[-1]):
                self.d.ellipse([x - r, y - r, x + r, y + r], fill=fill)

    def poly(self, pts, fill, ow=OW, outline=True):
        p = self.P(pts)
        if fill:
            self.d.polygon(p, fill=_c(fill))
        if ow and outline:
            closed = list(pts) + [pts[0], pts[1]]
            self.line(closed, ow, OL, caps=False)

    def spoly(self, pts, fill, ow=OW, n=10):
        self.poly(smooth(pts, True, n), fill, ow)

    def arc(self, box, a0, a1, w, fill=OL):
        self.d.arc(self.B(box), a0, a1, fill=_c(fill), width=max(1, int(w * self.s)))
        # round the ends
        x0, y0, x1, y1 = box
        cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
        r = w / 2
        for a in (a0, a1):
            ex = cx + (rx - r) * math.cos(math.radians(a))
            ey = cy + (ry - r) * math.sin(math.radians(a))
            self.ell((ex - r, ey - r, ex + r, ey + r), fill, ow=0)

    def chord(self, box, a0, a1, fill, ow=OW):
        self.d.chord(self.B(box), a0, a1, fill=_c(fill), outline=OL if ow else None,
                     width=max(1, int(ow * self.s)))

    def limb(self, pts, w, fill, ow=OW):
        self.line(pts, w + 2 * ow, OL)
        self.line(pts, w, fill)

    def done(self, out_w, out_h):
        return self.img.resize((int(out_w), int(out_h)), Image.LANCZOS)


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


# ---------------------------------------------------------------- poses -----
# (left elbow, left hand, right elbow, right hand) as offsets from (CX, 0).
# "Left" means viewer's left.
POSES = {
    "down":   ((-142, 440), (-140, 545), (142, 440), (140, 545)),
    "wave":   ((-142, 440), (-140, 545), (195, 300), (182, 172)),
    "point_r": ((-142, 440), (-140, 545), (190, 370), (262, 330)),
    "point_l": ((-190, 370), (-262, 330), (142, 440), (140, 545)),
    "chin":   ((-142, 440), (-140, 545), (150, 455), (60, 262)),
    "shrug":  ((-188, 410), (-222, 318), (188, 410), (222, 318)),
    "yay":    ((-182, 250), (-200, 128), (182, 250), (200, 128)),
    "hips":   ((-196, 430), (-118, 520), (196, 430), (118, 520)),
    "phone":  ((-142, 440), (-140, 545), (160, 455), (70, 415)),
    "move_r": ((-142, 440), (-140, 545), (175, 420), (240, 500)),
    "move_l": ((-175, 420), (-240, 500), (142, 440), (140, 545)),
}
FRONT_ARM_POSES = {"chin", "phone"}   # hand goes in front of face/body


def _arm(p, c, side, pose, front=True):
    le, lh, re, rh = POSES[pose]
    build = c["build"]
    if side == "L":
        sh, el, ha = (CX - 104 * build, 336), (CX + le[0], le[1]), (CX + lh[0], lh[1])
    else:
        sh, el, ha = (CX + 104 * build, 336), (CX + re[0], re[1]), (CX + rh[0], rh[1])
    aw = c["arm_w"]
    p.limb([sh, el, ha], aw, c["skin"])
    sleeve = c["sleeve"]
    if sleeve == "full":
        cuff = lerp(el, ha, 0.80)
        p.limb([sh, el, cuff], aw + 4, c["top"])
        a = lerp(el, ha, 0.70)
        p.limb([a, cuff], aw + 6, c["top_sh"])
        if c.get("name") == "Hangout Wala" and side == "L":
            w0 = lerp(el, ha, 0.86)
            p.limb([w0, lerp(el, ha, 0.90)], aw - 2, (60, 60, 70))
    elif sleeve == "short":
        p.limb([sh, lerp(sh, el, 0.55)], aw + 14, c["top"])
    elif sleeve == "3q":
        p.limb([sh, el, lerp(el, ha, 0.35)], aw + 8, c["top"])
    r = aw / 2 + 4
    p.ell((ha[0] - r, ha[1] - r, ha[0] + r, ha[1] + r), c["skin"])
    if pose == "phone" and side == "R":
        px, py = ha
        p.rrect((px - 44, py - 78, px + 22, py + 30), 12, (34, 36, 52))
        p.rrect((px - 37, py - 70, px + 15, py + 18), 7, SKY, ow=0)
        p.ell((ha[0] - r + 6, ha[1] - r + 10, ha[0] + r + 6, ha[1] + r + 10), c["skin"])


# ---------------------------------------------------------------- body ------
def _legs_front(p, c):
    lw = 70 if c["style"] == "kurti" else 78
    gap = 6
    top = 600 if c["style"] == "kurti" else 556
    p.rrect((CX - gap - lw, top, CX - gap, 816), 22, c["pants"])
    p.rrect((CX + gap, top, CX + gap + lw, 816), 22, c["pants"])
    if c["style"] == "tshirt":   # jogger cuffs
        p.rrect((CX - gap - lw - 2, 780, CX - gap + 2, 816), 12, c["pants_sh"])
        p.rrect((CX + gap - 2, 780, CX + gap + lw + 2, 816), 12, c["pants_sh"])
    elif c["style"] == "sweater":  # rolled jean cuffs
        p.rrect((CX - gap - lw - 2, 786, CX - gap + 2, 812), 8, c["pants_sh"])
        p.rrect((CX + gap - 2, 786, CX + gap + lw + 2, 812), 8, c["pants_sh"])
    for x0, x1 in ((CX - gap - lw - 16, CX - gap + 6), (CX + gap - 6, CX + gap + lw + 16)):
        p.rrect((x0, 800, x1, 850), 24, c["shoe"])
        p.rrect((x0 + 2, 834, x1 - 2, 850), 8, c["sole"], ow=3)


def _torso_front(p, c):
    b = c["build"]
    hw = 122 * b
    # neck
    p.rrect((CX - 27, 250, CX + 27, 312), 10, c["skin"])
    if c["style"] == "kurti":
        pts = [(CX - 98 * b, 298), (CX + 98 * b, 298), (CX + 124 * b, 336), (CX + 126 * b, 500),
               (CX + 146 * b, 664), (CX - 146 * b, 664), (CX - 126 * b, 500), (CX - 124 * b, 336)]
        p.poly(pts, c["top"])
        # V neck with trim
        p.poly([(CX - 34, 300), (CX + 34, 300), (CX, 360)], c["skin"])
        p.line([(CX - 34, 300), (CX, 360), (CX + 34, 300)], 9, c["top_sh"])
        p.line([(CX - 120 * b, 640), (CX + 120 * b, 640)], 6, c["top_sh"], caps=False)
        for i in range(-4, 5):
            x = CX + i * 26 * b
            p.ell((x - 5, 646, x + 5, 656), YELLOW, ow=0)
        return
    p.rrect((CX - hw, 296, CX + hw, 584), 48, c["top"])
    if c["style"] == "sweater":
        p.chord((CX - 46, 262, CX + 46, 332), 0, 180, c["top_sh"])
        p.chord((CX - 32, 270, CX + 32, 318), 0, 180, c["skin"])
        p.line([(CX - hw + 14, 552), (CX + hw - 14, 552)], 4, OL, caps=False)
        for i in range(-9, 10):
            x = CX + i * 12 * b
            p.line([(x, 558), (x, 576)], 2.4, c["top_sh"], caps=False)
    else:  # tshirt
        p.chord((CX - 36, 268, CX + 36, 326), 0, 180, c["top_sh"])
        p.chord((CX - 28, 272, CX + 28, 316), 0, 180, c["skin"])
        p.rrect((CX + 34, 360, CX + 82, 412), 8, c["top_sh"], ow=4)   # pocket


# ---------------------------------------------------------------- head ------
HCY, HRX, HRY = 170, 100, 112


def _hair_back_front(p, c, key):
    if key == "paheli":
        p.spoly([(CX - 108, 120), (CX - 120, 230), (CX - 126, 330), (CX - 70, 352),
                 (CX, 340), (CX + 70, 352), (CX + 126, 330), (CX + 120, 230), (CX + 108, 120),
                 (CX, 60)], c["hair"])
        p.ell((CX + 34, 4, CX + 112, 78), c["hair"])         # bun
        p.ell((CX + 30, 52, CX + 66, 80), YELLOW, ow=4)       # scrunchie


def _hair_front(p, c, key):
    hc = c["hair"]
    if key == "hw":
        p.spoly([(CX - 101, 182), (CX - 108, 122), (CX - 94, 80), (CX - 58, 52), (CX - 12, 40),
                 (CX + 34, 40), (CX + 78, 54), (CX + 102, 84), (CX + 108, 126), (CX + 101, 182),
                 (CX + 89, 182), (CX + 88, 132), (CX + 72, 106), (CX + 36, 96), (CX, 100),
                 (CX - 40, 98), (CX - 74, 108), (CX - 88, 132), (CX - 89, 182)], hc, n=8)
        p.spoly([(CX - 34, 54), (CX + 6, 20), (CX + 62, 22), (CX + 92, 54), (CX + 44, 50),
                 (CX + 8, 62)], hc, n=8)
    elif key == "raj":
        p.poly([(CX - 103, 168), (CX - 110, 112), (CX - 128, 86), (CX - 96, 72), (CX - 102, 40),
                (CX - 58, 46), (CX - 44, 14), (CX - 8, 38), (CX + 24, 6), (CX + 44, 38),
                (CX + 90, 28), (CX + 88, 60), (CX + 124, 76), (CX + 104, 112), (CX + 103, 168),
                (CX + 92, 168), (CX + 88, 128), (CX + 70, 118), (CX + 56, 100), (CX + 40, 126),
                (CX + 20, 102), (CX, 128), (CX - 20, 104), (CX - 44, 126), (CX - 60, 104),
                (CX - 84, 122), (CX - 92, 168)], hc)
    elif key == "paheli":
        p.spoly([(CX - 103, 200), (CX - 110, 118), (CX - 82, 62), (CX - 22, 40), (CX + 48, 44),
                 (CX + 96, 76), (CX + 110, 122), (CX + 103, 200), (CX + 91, 200), (CX + 90, 132),
                 (CX + 62, 98), (CX + 18, 112), (CX - 36, 128), (CX - 76, 148), (CX - 91, 200)],
                hc, n=8)


def _eye(p, ex, ey, expr, blink, look, big=1.0, skin=None):
    if blink and expr != "happy":
        p.arc((ex - 18, ey - 6, ex + 18, ey + 12), 20, 160, 6)
        return
    if expr == "happy":
        p.arc((ex - 19, ey - 8, ex + 19, ey + 20), 205, 335, 7)
        return
    rx, ry = 17 * big, 21 * big
    pr = 10 * big
    if expr == "surprised":
        rx, ry, pr = 21 * big, 26 * big, 7.5 * big
    p.ell((ex - rx, ey - ry, ex + rx, ey + ry), (255, 255, 255), ow=4.5)
    px, py = ex + look * 5, ey + (5 if expr == "sad" else 2)
    p.ell((px - pr, py - pr, px + pr, py + pr), OL[:3], ow=0)
    p.ell((px - pr * 0.25 - 4, py - pr * 0.6 - 2, px - pr * 0.25 + 3, py - pr * 0.6 + 5),
          (255, 255, 255), ow=0)
    if expr == "sad":   # droopy upper lid
        p.chord((ex - rx - 2, ey - ry - 2, ex + rx + 2, ey + ry + 2), 180, 360, skin, ow=0)
        p.line([(ex - rx, ey), (ex + rx, ey)], 4.5, OL, caps=True)


def _brows(p, c, expr, ex_l, ex_r, ey):
    col = c.get("beard", c["hair"])
    w = 9 if c["name"] == "Hangout Wala" else 7.5
    for ex, side in ((ex_l, -1), (ex_r, 1)):
        inner, outer = ex - side * 20, ex + side * 20
        if expr == "sad":
            pts = [(outer, ey - 30), (ex, ey - 35), (inner, ey - 44)]
        elif expr == "surprised":
            pts = [(outer, ey - 44), (ex, ey - 56), (inner, ey - 46)]
        elif expr == "happy":
            pts = [(outer, ey - 34), (ex, ey - 44), (inner, ey - 37)]
        else:
            pts = [(outer, ey - 33), (ex, ey - 39), (inner, ey - 35)]
        p.line(smooth(pts, False, 6), w, col)


def _mouth(p, c, expr, mouth, my):
    dark, tongue = (110, 30, 46), (232, 104, 116)
    if expr == "happy":
        h = 46 if mouth != 1 else 38
        wd = 40 if mouth != 2 else 44
        p.chord((CX - wd, my - 24, CX + wd, my - 24 + h * 1.25), 0, 180, dark)
        p.chord((CX - wd + 14, my - 4, CX + wd - 14, my - 24 + h * 1.25 - 3), 20, 160, tongue, ow=0)
        p.rrect((CX - wd + 10, my - 3, CX + wd - 10, my + 7), 4, (255, 255, 255), ow=0)
    elif expr == "surprised":
        r = 15 if mouth == 0 else (18 if mouth == 1 else 21)
        p.ell((CX - r, my - r - 2, CX + r, my + r + 6), dark)
        p.chord((CX - r + 5, my, CX + r - 5, my + r + 3), 0, 180, tongue, ow=0)
    elif expr == "sad":
        if mouth == 0:
            p.arc((CX - 24, my + 2, CX + 24, my + 30), 205, 335, 6)
        else:
            r = 10 + 3 * mouth
            p.ell((CX - r - 2, my - 2, CX + r + 2, my + 2 * r), dark)
    else:  # neutral
        if mouth == 0:
            p.arc((CX - 26, my - 28, CX + 26, my + 6), 25, 155, 6)
        else:
            hh = 16 if mouth == 1 else 26
            p.chord((CX - 26, my - 14, CX + 26, my - 14 + hh * 2), 0, 180, dark)
            p.chord((CX - 16, my, CX + 16, my - 14 + hh * 2 - 2), 30, 150, tongue, ow=0)


def _head_front(p, c, key, expr, mouth, blink, look):
    _hair_back_front(p, c, key)
    for sx in (-1, 1):
        x = CX + sx * 100
        p.ell((x - 18, 148, x + 18, 204), c["skin"])
        p.arc((x - 9, 160, x + 9, 192), 110 if sx < 0 else -70, 250 if sx < 0 else 70, 3.5,
              c["skin_sh"])
    p.ell((CX - HRX, HCY - HRY, CX + HRX, HCY + HRY), c["skin"])
    if key == "hw":
        lower = [(CX + HRX * math.cos(math.radians(a)), HCY + HRY * math.sin(math.radians(a)))
                 for a in range(6, 175, 4)]
        top_edge = [(CX - 99, 186), (CX - 82, 206), (CX - 52, 216), (CX - 24, 211), (CX, 214),
                    (CX + 24, 211), (CX + 52, 216), (CX + 82, 206), (CX + 99, 186)]
        p.poly(lower + top_edge, c["beard"], ow=0)
        p.line(smooth(top_edge, False, 6), 4, c["beard_sh"])
        p.ell((CX - HRX, HCY - HRY, CX + HRX, HCY + HRY), None)
        p.spoly([(CX - 44, 226), (CX - 18, 212), (CX, 217), (CX + 18, 212), (CX + 44, 226),
                 (CX + 20, 228), (CX, 224), (CX - 20, 228)], c["beard_sh"], ow=3, n=6)
    if c.get("blush", True) and expr in ("happy", "surprised"):
        for sx in (-1, 1):
            x = CX + sx * 62
            blush = tuple(int(a * 0.55 + b * 0.45) for a, b in zip(c["skin"], (240, 110, 120)))
            p.ell((x - 18, 192, x + 18, 210), blush, ow=0)
    _hair_front(p, c, key)
    ey = 166
    big = 1.08 if key == "raj" else 1.0
    _eye(p, CX - 40, ey, expr, blink, look, big, c["skin"])
    _eye(p, CX + 40, ey, expr, blink, look, big, c["skin"])
    _brows(p, c, expr, CX - 40, CX + 40, ey)
    if c.get("glasses"):
        for ex in (CX - 40, CX + 40):
            p.ell((ex - 27, ey - 25, ex + 27, ey + 27), None, ow=5)
        p.line([(CX - 13, ey - 4), (CX + 13, ey - 4)], 5)
        for sx in (-1, 1):
            p.line([(CX + sx * 67, ey - 6), (CX + sx * 98, ey - 12)], 5)
        for sx in (-1, 1):
            x = CX + sx * 100
            p.ell((x - 6, 206, x + 6, 218), YELLOW, ow=3)
    # nose
    p.arc((CX - 12, 184, CX + 12, 206), 20, 160, 4.5, c["skin_sh"] if key != "hw" else OL[:3])
    _mouth(p, c, expr, mouth, 236 if key != "hw" else 242)


def draw_char_front(key, expr="neutral", mouth=0, blink=False, pose="down", look=0):
    c = CAST[key]
    p = Pen()
    front_arms = pose in FRONT_ARM_POSES
    _legs_front(p, c)
    if not front_arms:
        _torso_front(p, c)
        _arm(p, c, "L", pose)
        _arm(p, c, "R", pose)
        _head_front(p, c, key, expr, mouth, blink, look)
    else:
        _torso_front(p, c)
        _arm(p, c, "L", pose)
        _head_front(p, c, key, expr, mouth, blink, look)
        _arm(p, c, "R", pose)
    return p


# ---------------------------------------------------------------- side ------
def draw_char_side(key):
    """Profile facing right, neutral expression."""
    c = CAST[key]
    p = Pen()
    dk = lambda col, f=0.78: tuple(int(v * f) for v in col[:3])
    b = c["build"]
    aw = c["arm_w"]
    if key == "paheli":   # long hair behind
        p.spoly([(CX - 70, 90), (CX - 112, 160), (CX - 120, 280), (CX - 96, 360), (CX - 40, 340),
                 (CX - 20, 200)], c["hair"])
        p.ell((CX - 112, 26, CX - 40, 96), c["hair"])
        p.ell((CX - 82, 74, CX - 50, 100), YELLOW, ow=4)
    # back arm
    p.limb([(CX - 6, 336), (CX - 34, 446), (CX - 22, 545)], aw, dk(c["skin"]))
    if c["sleeve"] == "full":
        p.limb([(CX - 6, 336), (CX - 34, 446), (CX - 26, 520)], aw + 4, dk(c["top"]))
    elif c["sleeve"] == "3q":
        p.limb([(CX - 6, 336), (CX - 34, 446), (CX - 31, 476)], aw + 8, dk(c["top"]))
    else:
        p.limb([(CX - 6, 336), (CX - 20, 396)], aw + 14, dk(c["top"]))
    p.ell((CX - 22 - 26, 545 - 26, CX - 22 + 26, 545 + 26), dk(c["skin"]))
    top = 600 if c["style"] == "kurti" else 556
    # back leg + shoe
    p.rrect((CX - 44, top, CX + 26, 816), 22, c["pants_sh"])
    p.rrect((CX - 46, 800, CX + 58, 850), 24, dk(c["shoe"], 0.85))
    p.rrect((CX - 44, 834, CX + 56, 850), 8, c["sole"], ow=3)
    # front leg + shoe
    p.rrect((CX - 26, top, CX + 44, 816), 22, c["pants"])
    p.rrect((CX - 28, 800, CX + 82, 850), 24, c["shoe"])
    p.rrect((CX - 26, 834, CX + 80, 850), 8, c["sole"], ow=3)
    # torso
    p.rrect((CX - 24, 250, CX + 30, 312), 10, c["skin"])
    if c["style"] == "kurti":
        p.poly([(CX - 70, 300), (CX + 74, 300), (CX + 84, 500), (CX + 104, 664), (CX - 96, 664),
                (CX - 80, 500)], c["top"])
        p.line([(CX - 86, 640), (CX + 94, 640)], 6, c["top_sh"], caps=False)
    else:
        p.rrect((CX - 76 * b, 296, CX + 80 * b, 584), 44, c["top"])
        if c["style"] == "sweater":
            p.line([(CX - 70 * b, 552), (CX + 74 * b, 552)], 4, OL, caps=False)
            p.chord((CX + 6, 268, CX + 60, 326), 0, 180, c["top_sh"])
    # front arm
    p.limb([(CX + 4, 336), (CX + 12, 446), (CX + 30, 545)], aw, c["skin"])
    if c["sleeve"] == "full":
        p.limb([(CX + 4, 336), (CX + 12, 446), (CX + 26, 524)], aw + 4, c["top"])
        p.limb([(CX + 22, 506), (CX + 26, 524)], aw + 6, c["top_sh"])
    elif c["sleeve"] == "3q":
        p.limb([(CX + 4, 336), (CX + 12, 446), (CX + 18, 480)], aw + 8, c["top"])
    else:
        p.limb([(CX + 4, 336), (CX + 8, 398)], aw + 14, c["top"])
    p.ell((CX + 30 - 26, 545 - 26, CX + 30 + 26, 545 + 26), c["skin"])
    # head
    hx = CX + 6
    p.spoly([(hx + 70, 150), (hx + 106, 186), (hx + 110, 200), (hx + 98, 208), (hx + 74, 206)],
            c["skin"], n=6)
    p.ell((hx - 96, HCY - HRY, hx + 96, HCY + HRY), c["skin"])
    if key == "hw":
        lower = [(hx + 96 * math.cos(math.radians(a)), HCY + HRY * math.sin(math.radians(a)))
                 for a in range(4, 150, 4)]
        top_edge = [(hx - 84, 222), (hx - 50, 200), (hx - 20, 196), (hx + 20, 212), (hx + 54, 216),
                    (hx + 76, 206), (hx + 94, 196)]
        p.poly(lower + top_edge, c["beard"], ow=0)
        p.ell((hx - 96, HCY - HRY, hx + 96, HCY + HRY), None)
        p.spoly([(hx + 48, 222), (hx + 74, 210), (hx + 92, 216), (hx + 74, 226)], c["beard_sh"],
                ow=3, n=6)
        p.rrect((hx - 34, 118, hx - 18, 200), 6, c["beard"], ow=0)
    # hair
    hc = c["hair"]
    if key == "raj":
        p.poly([(hx - 92, 220), (hx - 104, 150), (hx - 128, 120), (hx - 100, 98), (hx - 116, 62),
                (hx - 70, 60), (hx - 66, 22), (hx - 26, 44), (hx + 8, 8), (hx + 30, 40), (hx + 74, 28),
                (hx + 72, 60), (hx + 108, 80), (hx + 86, 104), (hx + 66, 96), (hx + 54, 120),
                (hx + 34, 102), (hx + 10, 124), (hx - 12, 112), (hx - 30, 160), (hx - 56, 210)], hc)
    else:
        p.spoly([(hx - 94, 212), (hx - 104, 140), (hx - 86, 84), (hx - 44, 52), (hx + 10, 42),
                 (hx + 60, 52), (hx + 92, 86), (hx + 96, 112), (hx + 64, 102), (hx + 26, 110),
                 (hx - 2, 128), (hx - 26, 160), (hx - 44, 214)], hc, n=8)
        if key == "hw":
            p.spoly([(hx - 10, 52), (hx + 30, 20), (hx + 84, 30), (hx + 104, 66), (hx + 60, 56)], hc, n=8)
    # ear
    p.ell((hx - 30, 150, hx + 2, 204), c["skin"])
    p.arc((hx - 22, 160, hx - 6, 192), 200, 340, 3.5, c["skin_sh"])
    # eye, brow, mouth
    ex, ey = hx + 52, 164
    p.ell((ex - 11, ey - 19, ex + 13, ey + 19), (255, 255, 255), ow=4.5)
    p.ell((ex - 1, ey - 8, ex + 15, ey + 10), OL[:3], ow=0)
    p.ell((ex + 1, ey - 6, ex + 7, ey), (255, 255, 255), ow=0)
    p.line(smooth([(ex - 18, ey - 30), (ex + 2, ey - 38), (ex + 22, ey - 33)], False, 6),
           9 if key == "hw" else 7.5, c.get("beard", hc))
    my = 226 if key != "hw" else 234
    p.arc((hx + 36, my - 16, hx + 72, my + 8), 25, 115, 5.5)
    if c.get("glasses"):
        p.ell((ex - 24, ey - 24, ex + 26, ey + 26), None, ow=5)
        p.line([(ex - 24, ey - 4), (hx - 8, ey - 10)], 5)
        p.ell((hx - 20, 206, hx - 8, 218), YELLOW, ow=3)
    return p


# ---------------------------------------------------------------- public ----
@lru_cache(maxsize=512)
def draw_char(key, view="front", expr="neutral", mouth=0, blink=False, pose="down", look=0,
              k=1.0):
    """RGBA sprite. k scales the 520x880 canvas (character height scale applied too)."""
    p = draw_char_front(key, expr, mouth, blink, pose, look) if view == "front" else draw_char_side(key)
    k = k * CAST[key]["scale"]
    return p.done(W * k, H * k)
