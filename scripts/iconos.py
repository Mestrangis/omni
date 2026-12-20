# Dibuja los iconos de la web (el "Monograma PP" oscuro). Uso: python scripts/iconos.py
# Los de Android son vectores: android/app/src/main/res/drawable/logo_*.xml
import os
import numpy as np
from PIL import Image, ImageDraw
CLARO = (244, 244, 242)
def degradado(n):
    """linear-gradient(160deg, #34363B, #17181B) con el brillo de arriba, como en el diseno."""
    y, x = np.mgrid[0:n, 0:n] / (n - 1) - .5
    def t(grados):
        a = np.radians(grados); dx, dy = np.sin(a), -np.cos(a)
        return np.clip((x * dx + y * dy) / (abs(dx) + abs(dy)) + .5, 0, 1)[..., None]
    f = np.array([52, 54, 59]) + (np.array([23, 24, 27]) - np.array([52, 54, 59])) * t(160)
    brillo = .1 * np.clip(1 - t(165) / .45, 0, 1)
    return Image.fromarray((f * (1 - brillo) + 255 * brillo).round().astype('uint8'))
def mascara(n, dibuja):
    m = Image.new('L', (n * 4, n * 4), 0); dibuja(ImageDraw.Draw(m)); return m.resize((n, n), Image.LANCZOS)
def icono(n, ancho=.682, redondo=True):
    """ancho: lado del lienzo de 100 unidades del monograma respecto al icono."""
    k = n * 4 * ancho / 100; o = n * 2 - 50 * k
    def mono(d):
        c = lambda *v: [o + i * k for i in v]
        d.rounded_rectangle(c(15.75, 13.75, 84.25, 54.25), 20.25 * k, fill=255)
        d.rounded_rectangle(c(24.25, 22.25, 75.75, 45.75), 11.75 * k, fill=0)
        d.rectangle(c(45.75, 13.75, 54.25, 84), fill=255)
    im = degradado(n); im.paste(CLARO, mask=mascara(n, mono))
    if redondo: im.putalpha(mascara(n, lambda d: d.rounded_rectangle([0, 0, n * 4 - 1, n * 4 - 1], n * 4 * .223, fill=255)))
    return im
os.makedirs('web/icons', exist_ok=True)
for t, opciones in ((48, {'ancho': .84}), (192, {}), (512, {})): icono(t, **opciones).save(f'web/icons/putedex-{t}.png', optimize=True)
icono(180, redondo=False).save('web/icons/putedex-180.png', optimize=True)
icono(512, .6, False).save('web/icons/putedex-maskable-512.png', optimize=True)

def aviso(n):
    """El de la barra de estado de las notificaciones web: solo la silueta, en blanco."""
    k = n * 4 / 72; ox, oy = -14 * k, -13 * k
    def mono(d):
        c = lambda a, b, e, f: [ox + a * k, oy + b * k, ox + e * k, oy + f * k]
        d.rounded_rectangle(c(15.25, 13.25, 84.75, 54.75), 20.75 * k, fill=255)
        d.rounded_rectangle(c(24.75, 22.75, 75.25, 45.25), 11.25 * k, fill=0)
        d.rectangle(c(45.25, 13.25, 54.75, 84), fill=255)
    im = Image.new('RGBA', (n, n), (255, 255, 255, 0)); im.putalpha(mascara(n, mono)); return im
aviso(96).save('web/icons/aviso-96.png', optimize=True)
