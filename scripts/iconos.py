# Dibuja los iconos de la app: un aro blanco sobre tinta. Uso: python scripts/iconos.py
from PIL import Image, ImageDraw
TINTA, BLANCO = (30, 31, 34, 255), (255, 255, 255, 255)
def icono(lado, escala=1.0, fondo=TINTA):
    g = 4; n = lado * g
    im = Image.new('RGBA', (n, n), fondo); d = ImageDraw.Draw(im); c = n / 2
    r, g2 = n * .29 * escala, n * .105 * escala
    d.ellipse([c - r, c - r, c + r, c + r], fill=BLANCO)
    dentro = fondo if fondo[3] else (0, 0, 0, 0)
    d.ellipse([c - r + g2, c - r + g2, c + r - g2, c + r - g2], fill=dentro)
    p = n * .062 * escala
    d.rectangle([c - p, c - p, c + p, c + p], fill=BLANCO)
    return im.resize((lado, lado), Image.LANCZOS)
import os
os.makedirs('assets', exist_ok=True)
for t in (180, 192, 512): icono(t).convert('RGB').save(f'web/icons/icono-{t}.png', optimize=True)
icono(512, .85).convert('RGB').save('web/icons/icono-maskable-512.png', optimize=True)
icono(1024).convert('RGB').save('assets/icon-only.png')
icono(1024, .72, (0, 0, 0, 0)).save('assets/icon-foreground.png')
Image.new('RGB', (1024, 1024), TINTA[:3]).save('assets/icon-background.png')
for n, f in (('splash', (255, 255, 255)), ('splash-dark', (10, 10, 11))):
    s = Image.new('RGB', (2732, 2732), f); i = icono(420); s.paste(i, (1156, 1156)); s.save(f'assets/{n}.png', optimize=True)
