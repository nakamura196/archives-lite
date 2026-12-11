#!/usr/bin/env python3
"""Draws the favicon PNGs (32px, apple-touch-icon 180px) and the 1200x630 default social image.
Needs Pillow. Usage: python3 scripts/make-icons.py   (writes into apps/public/public and apps/admin/public)"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
BLUE, SOFT, WHITE = (23, 112, 157), (231, 243, 250), (255, 255, 255)

def icon(size, x0=0, y0=0, canvas=None, radius=True):
    """The archival-box icon drawn on a 64-unit grid, scaled to `size` at (x0, y0)."""
    s = size / 64
    im = canvas or Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    r = lambda a, b, c, e: [x0 + a * s, y0 + b * s, x0 + c * s, y0 + e * s]
    d.rounded_rectangle(r(0, 0, 64, 64), radius=12 * s, fill=BLUE)
    d.rounded_rectangle(r(10, 14, 54, 26), radius=2 * s, fill=WHITE)
    d.rounded_rectangle(r(13, 29, 51, 53), radius=3 * s, fill=SOFT)
    d.rectangle(r(13, 29, 51, 36), fill=SOFT)
    d.rounded_rectangle(r(24, 35, 40, 41), radius=3 * s, fill=BLUE)
    return im

def font(size):
    for p in ["/System/Library/Fonts/Helvetica.ttc", "/Library/Fonts/Arial.ttf", "DejaVuSans-Bold.ttf"]:
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            pass
    return ImageFont.load_default()

for app in ("public", "admin"):
    out = ROOT / "apps" / app / "public"
    out.mkdir(parents=True, exist_ok=True)
    icon(256).resize((32, 32), Image.LANCZOS).save(out / "favicon-32.png")
    # apple-touch-icon: iOS rounds the corners itself, so fill the square.
    big = Image.new("RGBA", (180, 180), BLUE)
    inner = icon(128).resize((128, 128), Image.LANCZOS)
    big.alpha_composite(inner, (26, 26))
    big.convert("RGB").save(out / "apple-touch-icon.png")

# Default social image (no site-specific text, so any deployment can use it).
og = Image.new("RGB", (1200, 630), SOFT)
d = ImageDraw.Draw(og)
d.rectangle([0, 0, 1200, 12], fill=BLUE)
ic = icon(300)
og_rgba = og.convert("RGBA")
og_rgba.alpha_composite(ic, (130, 165))
d = ImageDraw.Draw(og_rgba)
d.text((500, 230), "Archives", font=font(120), fill=BLUE)
d.text((504, 380), "Finding aids and records", font=font(44), fill=(74, 90, 106))
og_rgba.convert("RGB").save(ROOT / "apps" / "public" / "public" / "og-default.png", optimize=True)
