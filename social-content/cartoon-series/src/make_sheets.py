"""Render character sheets into ../characters/."""
import os
from PIL import Image, ImageDraw, ImageFont
from chars import draw_char, CAST, NAVY, YELLOW, SKY, Pen, W, H

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "characters")
FONT = "/usr/share/fonts/opentype/inter/Inter-{}.otf"


def font(w, size):
    return ImageFont.truetype(FONT.format(w), size)


INFO = {
    "hw": ("HANGOUT WALA", "31 \u2022 beard \u2022 cream sweater + jeans \u2022 calm, funny, friend-like",
           'Catchphrase: "Akele kyu...?"'),
    "raj": ("RAJ", "25 \u2022 ordinary guy \u2022 yellow tee + grey joggers \u2022 bored & alone on weekends",
            "Har episode ek naya problem"),
    "paheli": ("PAHELI", "25 \u2022 Raj ki dost \u2022 green kurti, round glasses, bun \u2022 sharp & witty",
               "Kabhi-kabhi aati hai (optional)"),
}
EXPR = [("sad", "UDAAS / Sad"), ("surprised", "HAIRAAN / Surprised"), ("happy", "KHUSH / Happy"),
        ("neutral_talk", "BAAT / Talking")]


def sheet(key):
    c = CAST[key]
    SW, SH = 3300, 1900
    im = Image.new("RGB", (SW, SH), (243, 247, 255))
    d = ImageDraw.Draw(im)
    for x in range(0, SW, 60):
        d.line([(x, 0), (x, SH)], fill=(229, 236, 250), width=2)
    for y in range(0, SH, 60):
        d.line([(0, y), (SW, y)], fill=(229, 236, 250), width=2)
    d.rectangle([0, 0, SW, 210], fill=NAVY)
    title, desc, tag = INFO[key]
    d.text((70, 38), title, font=font("Black", 92), fill=YELLOW)
    d.text((70, 146), desc, font=font("SemiBold", 40), fill=(255, 255, 255))
    tw = d.textlength(tag, font=font("ExtraBold", 44))
    d.rounded_rectangle([SW - tw - 130, 62, SW - 60, 150], radius=44, fill=YELLOW)
    d.text((SW - tw - 95, 78), tag, font=font("ExtraBold", 44), fill=NAVY)
    d.text((SW - 600, 1850), "Happy Hangouts \u2022 Character Sheet v1", font=font("SemiBold", 30),
           fill=(120, 130, 160))

    k = 1.6
    floor = 1790
    for i, (view, label) in enumerate((("front", "FRONT"), ("side", "SIDE"))):
        spr = draw_char(key, view, "neutral", k=k)
        x = 60 + i * 860
        d.ellipse([x + spr.width / 2 - 260, floor - 22, x + spr.width / 2 + 260, floor + 22],
                  fill=(214, 224, 244))
        im.paste(spr, (int(x), int(floor - spr.height + 8 * k)), spr)
        d.text((x + spr.width / 2, 250), label, font=font("Black", 50), fill=NAVY, anchor="mt")

    # expressions: 2x2 head busts
    kb = 1.55 * c["scale"]
    bx0, by0 = 1880, 250
    cw, ch = 680, 760
    for i, (expr, label) in enumerate(EXPR):
        e, m = ("neutral", 2) if expr == "neutral_talk" else (expr, 0)
        look = 0
        spr = draw_char(key, "front", e, mouth=m, k=kb / c["scale"])
        crop = spr.crop((int(55 * kb), 0, int(465 * kb), int(372 * kb)))
        col, row = i % 2, i // 2
        x, y = bx0 + col * (cw + 20), by0 + row * (ch + 20)
        d.rounded_rectangle([x, y, x + cw, y + ch], radius=36, fill=(255, 255, 255),
                            outline=(27, 27, 47), width=6)
        im.paste(crop, (int(x + (cw - crop.width) / 2), int(y + 30)), crop)
        d.rounded_rectangle([x + 30, y + ch - 110, x + cw - 30, y + ch - 30], radius=40,
                            fill=NAVY)
        d.text((x + cw / 2, y + ch - 70), label, font=font("ExtraBold", 40), fill=YELLOW,
               anchor="mm")
    # palette
    px = 1780
    sw = [c["skin"], c["hair"], c["top"], c["pants"], c["shoe"]]
    if key == "hw":
        sw.insert(2, c["beard"])
    for j, col in enumerate(sw):
        cx = px + 40 + j * 0
        y = 290 + j * 110
        d.ellipse([px - 40, y, px + 40, y + 80], fill=col, outline=(27, 27, 47), width=5)
    os.makedirs(OUT, exist_ok=True)
    im.save(os.path.join(OUT, f"{key}_sheet.png"), optimize=True)


def lineup():
    SW, SH = 2400, 1500
    im = Image.new("RGB", (SW, SH), (243, 247, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, SW, 170], fill=NAVY)
    d.text((SW / 2, 85), "HAPPY HANGOUTS \u2022 CAST", font=font("Black", 80), fill=YELLOW,
           anchor="mm")
    floor = 1420
    d.rectangle([0, floor, SW, SH], fill=(214, 224, 244))
    for i, (key, expr, pose) in enumerate((("raj", "sad", "chin"), ("hw", "happy", "wave"),
                                           ("paheli", "neutral", "hips"))):
        spr = draw_char(key, "front", expr, pose=pose, k=1.25)
        x = 400 + i * 800 - spr.width / 2
        im.paste(spr, (int(x), int(floor - spr.height + 12)), spr)
        d.text((400 + i * 800, 200), CAST[key]["name"].upper(), font=font("Black", 64), fill=NAVY,
               anchor="mt")
    im.save(os.path.join(OUT, "cast_lineup.png"), optimize=True)


if __name__ == "__main__":
    for k in CAST:
        sheet(k)
    lineup()
    print("ok")
