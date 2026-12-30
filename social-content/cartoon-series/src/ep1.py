"""Episode 1: Sunday ka Chess (18s), cinematic cut."""
import os
import sys
from functools import lru_cache
from PIL import Image, ImageDraw

import math
import numpy as np
import audio as A
import cine as C
from engine import (FW, FH, FPS, font, park_bg, chess_table, draw_pieces, place_char, shadow, chip,
                    dialog, text_img, paste_scaled, paste, plus_one_friend, confetti, wipe, end_card,
                    ease_out_back, ease_out_cubic, talk_mouth, blinking, encode, WHITE)
from chars import NAVY, BLUE, YELLOW, SKY, GREEN, draw_char

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "episodes")
TOTAL = 18.0
CHIP = "EP.1 \u2022 SUNDAY KA CHESS"
RAJ_X, HW_X, FEET = 250, 830, 1330

LINES = [  # start, end, speaker, text
    (0.00, 2.60, "raj", "Sunday hai... aur chess khelne wala koi nahi?"),
    (2.70, 4.75, "raj", "Sab dost busy. Ab kya, board se baat karun?"),
    (5.20, 7.30, "hw", "Akele kyu...?"),
    (7.40, 10.40, "hw", "Happy Hangouts hai na! Chess partner, ghante ke hisaab se."),
    (11.05, 12.25, "raj", "Check!"),
    (12.30, 14.75, "hw", "Arre wah! Achha khelte ho, yaar."),
]
CPS = 42  # typewriter chars per second

PIECES_A = [(2.5 / 8, 6.5 / 8, True, "king"), (4.5 / 8, 6.5 / 8, True, "pawn"),
            (3.5 / 8, 5.5 / 8, True, "pawn"), (5.5 / 8, 1.5 / 8, False, "king"),
            (3.5 / 8, 1.5 / 8, False, "pawn"), (6.5 / 8, 2.5 / 8, False, "pawn")]
MOVE_FROM, MOVE_TO = (4.5 / 8, 6.5 / 8), (5.5 / 8, 2.5 / 8)


def speaking(t):
    for s, e, who, txt in LINES:
        if s <= t < e:
            return who, txt, t - s
    return None


@lru_cache(maxsize=2)
def phone_img(booked):
    w, h = 480, 760
    im = Image.new("RGBA", (w + 20, h + 20), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([16, 16, w + 16, h + 16], radius=60, fill=(5, 8, 24))
    d.rounded_rectangle([0, 0, w, h], radius=60, fill=(34, 36, 52), outline=(27, 27, 47), width=8)
    d.rounded_rectangle([22, 22, w - 22, h - 22], radius=44, fill=(243, 247, 255))
    d.rounded_rectangle([22, 22, w - 22, 132], radius=44, fill=BLUE)
    d.rectangle([22, 90, w - 22, 132], fill=BLUE)
    d.text((w / 2, 82), "Happy Hangouts", font=font("Black", 38), fill=WHITE, anchor="mm")
    d.text((46, 170), "Aaj kya karna hai?", font=font("ExtraBold", 28), fill=(90, 100, 130), anchor="lm")
    x = 46
    for i, lab in enumerate(["Chess", "Trek", "Coffee"]):
        f = font("ExtraBold", 28)
        tw = f.getlength(lab)
        sel = i == 0
        d.rounded_rectangle([x, 200, x + tw + 36, 250], radius=25, fill=YELLOW if sel else (226, 232, 244),
                            outline=(27, 27, 47) if sel else None, width=4)
        d.text((x + 18 + tw / 2, 225), lab, font=f, fill=NAVY, anchor="mm")
        x += tw + 50
    # partner card
    d.rounded_rectangle([42, 280, w - 42, 590], radius=30, fill=WHITE, outline=(27, 27, 47), width=5)
    head = draw_char("hw", expr="happy", k=0.5)
    crop = head.crop((int(260 * 0.5 - 70), 0, int(260 * 0.5 + 70), 150))
    d.ellipse([62, 300, 182, 420], fill=(214, 228, 255), outline=(27, 27, 47), width=5)
    mask = Image.new("L", crop.size, 0)
    ImageDraw.Draw(mask).ellipse([10, 4, crop.width - 10, crop.height - 16], fill=255)
    im.paste(crop, (52, 296), Image.composite(crop, Image.new("RGBA", crop.size, (0, 0, 0, 0)), mask))
    d.text((200, 335), "Hangout Wala", font=font("Black", 32), fill=NAVY, anchor="lm")
    d.text((200, 378), "Hangout Partner", font=font("Bold", 24), fill=(90, 100, 130), anchor="lm")
    d.text((66, 455), "Chess \u2022 Public park", font=font("ExtraBold", 30), fill=NAVY, anchor="lm")
    d.text((66, 510), "\u20b9299 / 1 hr", font=font("Black", 40), fill=BLUE, anchor="lm")
    d.text((66, 556), "Sunday \u2022 5 PM", font=font("Bold", 26), fill=(90, 100, 130), anchor="lm")
    col = GREEN if booked else YELLOW
    d.rounded_rectangle([42, 620, w - 42, 712], radius=46, fill=col, outline=(27, 27, 47), width=6)
    d.text((w / 2, 666), "Booked!" if booked else "Book karo", font=font("Black", 42),
           fill=WHITE if booked else NAVY, anchor="mm")
    return im


# ------------------------------------------------------------------ camera --
# (t0, t1, cam_from, cam_to, easing); cam = (centre x, centre y, zoom) in layout units
SHOTS = [
    (0.00, 2.60, (330, 880, 1.70), (330, 900, 1.95), "lin"),      # slow push on lonely Raj
    (2.60, 4.80, (540, 960, 1.00), (565, 955, 1.07), "lin"),      # wide: empty side of the table
    (4.80, 5.20, (565, 955, 1.07), (640, 945, 1.12), "lin"),      # HW enters
    (5.20, 6.30, (790, 880, 1.30), (812, 815, 1.92), "out"),      # punch-in: "Akele kyu...?"
    (6.30, 7.35, (300, 835, 1.85), (300, 850, 1.98), "lin"),      # Raj reaction close-up
    (7.35, 10.70, (540, 950, 1.12), (540, 930, 1.22), "lin"),     # two-shot, phone
    (10.70, 12.30, (540, 1000, 2.00), (550, 1008, 2.06), "lin"),  # insert: the move
    (12.30, 14.80, (540, 985, 1.60), (540, 960, 1.03), "inout"),  # pull back: +1 FRIEND
]


def camera(t):
    for t0, t1, a, b, e in SHOTS:
        if t0 <= t < t1:
            u = (t - t0) / (t1 - t0)
            u = ease_out_cubic(u / 0.45) * 0.85 + 0.15 * u if e == "out" else (
                u * u * (3 - 2 * u) if e == "inout" else u)
            cam = [a[i] + (b[i] - a[i]) * u for i in range(3)]
            if 5.2 <= t < 5.55:                       # impact shake
                dcy = (5.55 - t) / 0.35
                cam[0] += 9 * dcy * math.sin(t * 95) / cam[2]
                cam[1] += 9 * dcy * math.cos(t * 77) / cam[2]
            return tuple(cam)
    return (540, 960, 1.0)


def hw_x(t):
    return 1400 + (HW_X - 1400) * ease_out_back((t - 4.8) / 0.42, 1.4)


# ------------------------------------------------------------------ world ---
def world_alone(t):
    far, near, fg = C.layers()
    mid = near.copy()
    sp = speaking(t)
    jump = 0
    if t < 5.2:
        expr, pose, look = "sad", ("chin" if t < 2.6 else "shrug"), 0
    elif t < 7.35:
        expr, pose, look = "surprised", "down", 1
        u = (t - 6.3) / 0.38
        if 0 <= u < 1:
            jump = -60 * (4 * u * (1 - u))
    elif t < 9.7:
        expr, pose, look = "neutral", "down", 1
    else:
        expr, pose, look = "happy", "down", 1
    mouth = talk_mouth(t) if sp and sp[0] == "raj" else 0
    C.actor(mid, "raj", RAJ_X, FEET + jump + 4 * math.sin(t * 2.4), expr=expr, mouth=mouth,
            blink=blinking(t, 0.4), pose=pose, look=look)
    if t >= 4.8:
        x = hw_x(t)
        ghost = None
        if t < 5.15:
            ghost = [(hw_x(t - 2 / FPS), 0.30), (hw_x(t - 1 / FPS), 0.45)]
        hm = talk_mouth(t) if sp and sp[0] == "hw" else 0
        hexpr = "happy" if t >= 9.7 else "neutral"
        C.actor(mid, "hw", x, FEET + 3 * math.sin(t * 2.1 + 1), ghost=ghost, expr=hexpr,
                mouth=hm if hexpr == "neutral" else (1 if hm else 0), blink=blinking(t, 1.7),
                pose="wave" if t < 7.35 else "phone", look=-1)
    paste(mid, chess_table(C.WS), 0, 0)
    draw_pieces(mid, PIECES_A, C.WS)
    if 6.3 <= t < 7.35:
        sc = ease_out_back((t - 6.3) / 0.25) * C.WS
        im = text_img("!", "Black", 150, YELLOW, 8, shadow=6)
        paste_scaled(mid, im, (RAJ_X + 165) * C.WS, 600 * C.WS, sc, -12)
    return mid


def world_chess(t):
    far, near, fg = C.layers()
    mid = near.copy()
    sp = speaking(t)
    rpose = "move_r" if 11.0 <= t < 11.75 else ("yay" if t >= 12.9 else "down")
    rm = talk_mouth(t) if sp and sp[0] == "raj" else 0
    C.actor(mid, "raj", RAJ_X, FEET + 4 * math.sin(t * 2.4), expr="happy", mouth=1 if rm else 0,
            blink=False, pose=rpose, look=1)
    hm = talk_mouth(t) if sp and sp[0] == "hw" else 0
    hexpr = "neutral" if sp and sp[0] == "hw" and t < 13.4 else "happy"
    C.actor(mid, "hw", HW_X, FEET + 3 * math.sin(t * 2.1 + 1), expr=hexpr,
            mouth=hm if hexpr == "neutral" else (1 if hm else 0), blink=blinking(t, 1.7),
            pose="point_l" if 12.3 <= t < 13.6 else "hips", look=-1)
    paste(mid, chess_table(C.WS), 0, 0)
    u = ease_out_cubic((t - 11.25) / 0.3)
    mv = (MOVE_FROM[0] + (MOVE_TO[0] - MOVE_FROM[0]) * u, MOVE_FROM[1] + (MOVE_TO[1] - MOVE_FROM[1]) * u)
    pcs = [p for p in PIECES_A if (p[0], p[1]) != MOVE_FROM] + [(mv[0], mv[1], True, "pawn")]
    draw_pieces(mid, pcs, C.WS)
    return mid


# ------------------------------------------------------------------ frame ---
def render(t):
    i = int(round(t * FPS))
    if t >= 14.8:
        frame = Image.new("RGB", (FW, FH))
        end_card(frame, t, 14.8)
        z = 1 + 0.035 * (t - 14.8) / 3.2
        frame = frame.resize((FW, FH), Image.BICUBIC,
                             box=(FW * (1 - 1 / z) / 2, FH * (1 - 1 / z) / 2,
                                  FW * (1 + 1 / z) / 2, FH * (1 + 1 / z) / 2))
        frame = C.ImageChops.multiply(frame, C.vignette())
        return C.grain(frame, i)

    cam = camera(t)
    far, near, fg = C.layers()
    mid = world_alone(t) if t < 10.7 else world_chess(t)
    z = cam[2]
    frame = C.view(far, cam, 0.6, blur=1.2 + (z - 1) * 9)
    frame.alpha_composite(C.view(mid, cam, 1.0))
    C.light_pass(frame, cam, t)
    frame.alpha_composite(C.view(fg, cam, 1.3, blur=10))
    frame = C.grade(frame.convert("RGB"))

    # ---- screen-space overlays (stay crisp and on-brand)
    if t < 4.8:
        chip(frame, CHIP)
    if 5.2 <= t < 7.35:
        sc = ease_out_back((t - 5.2) / 0.35, 2.4)
        paste_scaled(frame, text_img("Akele kyu...?", "Black", 124, YELLOW, 10, shadow=9), 540, 330, sc,
                     2 * math.sin((t - 5.2) * 4))
    if 7.6 <= t < 10.7:
        u = ease_out_back((t - 7.6) / 0.4, 1.3)
        y = FH + 420 + (900 - (FH + 420)) * u
        paste_scaled(frame, phone_img(t >= 9.6), 540, y, 1.0)
        if 9.35 <= t < 9.9:
            r = 20 + (t - 9.35) * 160
            d = ImageDraw.Draw(frame)
            cx, cy = 540 + 130, y - 390 + 666
            d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=NAVY, width=7)
            d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=(255, 255, 255), outline=NAVY, width=6)
    if t >= 10.7:
        plus_one_friend(frame, 12.9, t)
        confetti(frame, 12.9, t)
    sp = speaking(t)
    if sp:
        who, txt, dt = sp
        wx = (RAJ_X + 40) if who == "raj" else (hw_x(t) - 40 if t < 10.7 else HW_X - 40)
        tail = C.world_to_screen(cam, wx, 900)[0]
        dialog(frame, who, txt, int(dt * CPS) + 1, tail_x=tail)
    wipe(frame, (t - 10.45) / 0.5)
    return C.grain(frame, i)


def soundtrack(path):
    buf = A.silence(TOTAL)
    A.add(buf, A.music(TOTAL, sad_until=5.2, gain=0.15), 0)
    bar = 4 * 60 / 104
    changes = [(0.0, "Am", 2.6), (2.6, "F", 2.6)]
    t, k = 5.2, 0
    while t < TOTAL:
        changes.append((t, ["C", "G", "Am", "F"][k % 4], bar))
        t += bar
        k += 1
    A.add(buf, A.pad_track(TOTAL, changes), 0, 0.10)
    A.add(buf, A.ambience(TOTAL), 0, 0.05)
    A.add(buf, A.birds(TOTAL, [0.6, 2.9, 7.9, 11.8, 13.9]), 0, 0.05)
    sfx = [(3.0, A.sad_trombone(), 0.18), (4.0, A.riser(1.2), 0.32), (4.8, A.whoosh(), 0.5),
           (5.2, A.boom(), 0.75), (5.2, A.pop(), 0.45), (6.3, A.boing(), 0.32),
           (7.6, A.whoosh(0.3), 0.3), (7.95, A.pop(), 0.4), (9.42, A.click(), 0.5),
           (9.6, A.ding(), 0.42), (10.45, A.whoosh(0.5), 0.55), (11.52, A.clack(), 0.6),
           (12.9, A.boom(), 0.35), (12.9, A.pop(), 0.5), (12.92, A.sparkle(), 0.45),
           (14.8, A.whoosh(0.35), 0.35), (14.85, A.pop(), 0.5), (15.1, A.pop(), 0.45),
           (15.6, A.pop(), 0.5), (15.62, A.ding(), 0.3)]
    for t, s, g in sfx:
        A.add(buf, s, t, g)
    fade = int(0.8 * A.SR)
    buf[-fade:] *= np.linspace(1, 0, fade)
    A.write_wav(path, buf)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    if len(sys.argv) > 1 and sys.argv[1] == "frames":
        for t in [float(x) for x in sys.argv[2:]]:
            render(t).save(os.path.join("/tmp/claude-0/s/934967545004/scratchpad", f"c1_{t:05.2f}.png"))
        raise SystemExit
    wav = os.path.join("/tmp/claude-0/s/934967545004/scratchpad", "ep1.wav")
    soundtrack(wav)
    encode(render, TOTAL, wav, os.path.join(OUT, "ep1.mp4"))
    print("done")
