# Los iconos "Especiales": fotos, no vectores. Uso: python scripts/iconos-especiales.py <carpeta con icono-<id>.png>
# Cada original mide 1536 y es el lienzo entero del icono adaptable (108 dp); lo visible es el cuadrado central de 1024.
# - Android: el lienzo entero a 432 px, que son 108 dp en la densidad mas alta. Las demas lo reducen al cargarlo.
# - Vista previa: el cuadrado central, a 216 px. iPhone y pestana del navegador: el mismo, a 180 px y en PNG.
import os
import sys
from PIL import Image
IDS = ['trofeo', 'cadena', 'fuego', 'cristal', 'aero', 'cromo', 'neon', 'cubata']
RES = 'android/app/src/main/res/mipmap-xxxhdpi'
for d in (RES, 'web/icons/app', 'web/icons/iphone'): os.makedirs(d, exist_ok=True)
for i in IDS:
    im = Image.open(os.path.join(sys.argv[1], f'icono-{i}.png')).convert('RGB')
    assert im.size == (1536, 1536), i
    centro = im.crop((256, 256, 1280, 1280))
    im.resize((432, 432), Image.LANCZOS).save(f'{RES}/icono_{i}_fondo.webp', quality=90, method=6)
    centro.resize((216, 216), Image.LANCZOS).save(f'web/icons/app/{i}.webp', quality=88, method=6)
    centro.resize((180, 180), Image.LANCZOS).save(f'web/icons/iphone/{i}.png', optimize=True)
