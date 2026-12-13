#!/usr/bin/env python3
"""Generate PWA icons for the 전기 실기 app (1024 master → 512/192/180)."""
import pathlib
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent
S = 1024
BOLT = [(600, 100), (250, 572), (440, 572), (392, 920), (772, 412), (560, 412)]


def make(scale=1.0):
    img = Image.new("RGB", (S, S), "#12306B")
    d = ImageDraw.Draw(img)
    top, bottom = (8, 28, 66), (37, 99, 235)
    for y in range(S):
        t = (y / (S - 1)) ** 1.15
        d.line([(0, y), (S, y)],
               fill=(int(top[0] + (bottom[0] - top[0]) * t),
                     int(top[1] + (bottom[1] - top[1]) * t),
                     int(top[2] + (bottom[2] - top[2]) * t)))

    glow = Image.new("L", (S, S), 0)
    gd = ImageDraw.Draw(glow)
    gd.ellipse([-S * .35, -S * .45, S * .75, S * .55], fill=110)
    glow = glow.filter(ImageFilter.GaussianBlur(S * .12))
    img = Image.composite(Image.new("RGB", (S, S), (90, 150, 255)), img, glow)
    d = ImageDraw.Draw(img)

    step = S // 8
    ov = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for i in range(1, 8):
        x = i * step
        od.line([(x, 0), (x, S)], fill=(255, 255, 255, 12), width=2)
        od.line([(0, x), (S, x)], fill=(255, 255, 255, 12), width=2)
    img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
    d = ImageDraw.Draw(img)

    halo = Image.new("L", (S, S), 0)
    hd = ImageDraw.Draw(halo)
    hd.ellipse([S * .22, S * .16, S * .78, S * .86], fill=70)
    halo = halo.filter(ImageFilter.GaussianBlur(S * .09))
    img = Image.composite(Image.new("RGB", (S, S), (120, 180, 255)), img, halo)
    d = ImageDraw.Draw(img)

    # bolt scaled about the centre
    c = S / 2
    bolt = [(c + (x - c) * scale, c + (y - c) * scale) for x, y in BOLT]
    sh = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.polygon([(x + 8, y + 16) for x, y in bolt], fill=(4, 12, 28, 130))
    sh = sh.filter(ImageFilter.GaussianBlur(14))
    img = Image.alpha_composite(img.convert("RGBA"), sh).convert("RGB")
    d = ImageDraw.Draw(img)
    d.polygon([(x + 6, y + 6) for x, y in bolt], fill=(251, 191, 36))
    d.polygon(bolt, fill=(255, 255, 255))

    return img


master = make(1.0)
master.resize((512, 512), Image.LANCZOS).save(ROOT / "icon-512.png", "PNG", optimize=True)
master.resize((192, 192), Image.LANCZOS).save(ROOT / "icon-192.png", "PNG", optimize=True)
master.resize((180, 180), Image.LANCZOS).save(ROOT / "apple-touch-icon.png", "PNG", optimize=True)
make(0.76).resize((512, 512), Image.LANCZOS).save(ROOT / "icon-maskable-512.png", "PNG", optimize=True)
print("icons written")
