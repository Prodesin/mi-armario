#!/usr/bin/env python3
"""Genera los iconos de «Mi armario»: percha blanca sobre azul vaquero (sin texto, con margen maskable)."""
from PIL import Image, ImageDraw, ImageFilter
import math, os

S = 2048
top, bot = (62, 96, 178), (24, 42, 108)   # índigo / azul vaquero
img = Image.new("RGB", (S, S))
px = img.load()
for y in range(S):
    t = y / (S - 1)
    c = tuple(round(top[i] + (bot[i] - top[i]) * t) for i in range(3))
    for x in range(S):
        px[x, y] = c

W = (255, 255, 255, 255)
layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(layer)
cx = S / 2
lw = 78                      # grosor del trazo
# gancho: arco que sube y se curva a la derecha; el cuello baja hasta el triángulo
r = 125
hy = 640
d.arc((cx - r, hy - r, cx + r, hy + r), start=90, end=360, fill=W, width=lw)
nx, ny = cx, 840
d.line((cx, hy + r, nx, ny), fill=W, width=lw)
d.ellipse((cx + r - lw / 2, hy - lw / 2, cx + r + lw / 2, hy + lw / 2), fill=W)
# cuerpo triangular con esquinas redondas
L, R, B = cx - 560, cx + 560, 1330
d.line((nx, ny, L, B), fill=W, width=lw)
d.line((nx, ny, R, B), fill=W, width=lw)
d.line((L, B, R, B), fill=W, width=lw)
for (x, y) in ((L, B), (R, B), (nx, ny)):
    d.ellipse((x - lw / 2, y - lw / 2, x + lw / 2, y + lw / 2), fill=W)
# centrar verticalmente (bbox del dibujo)
bb = layer.getbbox()
dy = (S - (bb[1] + bb[3])) // 2
layer = layer.transform((S, S), Image.AFFINE, (1, 0, 0, 0, 1, -dy))
shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
shadow.paste((10, 20, 70, 110), mask=layer.split()[3])
shadow = shadow.filter(ImageFilter.GaussianBlur(26)).transform((S, S), Image.AFFINE, (1, 0, 0, 0, 1, -16))
out = Image.alpha_composite(Image.alpha_composite(img.convert("RGBA"), shadow), layer).convert("RGB")
base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
for name, size in (("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180)):
    out.resize((size, size), Image.LANCZOS).save(os.path.join(base, name), optimize=True)
print("ok")
