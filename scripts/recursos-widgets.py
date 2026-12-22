# Lo que los widgets de Android dibujan con lo mismo que la web: letras (TTF, que es lo que lee Android), las dos texturas
# de los temas y las baldosas de las herramientas. Se pasa a mano si cambia algo de eso y se guarda en el repositorio.
# Uso: python scripts/recursos-widgets.py   (necesita fonttools, brotli y pillow, y Chrome instalado)
import json, os, re, shutil, subprocess, tempfile
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(RAIZ)
ASSETS = 'android/app/src/main/assets'
LETRAS = {  # nombre en el widget: (archivo de web/fonts, peso si es variable)
    'cartel': ('anton-latin-400-normal', None), 'estadio': ('bebas-neue-latin-400-normal', None), 'titular': ('dm-serif-display-latin-400-normal', None),
    'marcador': ('space-mono-latin-700-normal', None), 'grada': ('big-shoulders-display-latin-wght-normal', 900), 'bloque': ('unbounded-latin-wght-normal', 800),
    'cubatas': ('abril-fatface-latin-400-normal', None), 'humo': ('righteous-latin-400-normal', None), 'futbol': ('teko-latin-600-normal', None),
    'tiempo': ('jetbrains-mono-latin-800-normal', None), 'gilipolleces': ('bangers-latin-400-normal', None), 'discoteca': ('bungee-latin-400-normal', None),
    'bote': ('archivo-black-latin-400-normal', None), 'resaca': ('fredoka-latin-700-normal', None),
    'texto': ('arimo-latin-wght-normal', 500), 'negrita': ('arimo-latin-wght-normal', 700),
    'cifras': ('ibm-plex-sans-condensed-latin-500-normal', None), 'relato': ('nunito-latin-wght-italic', 500),
}
for nombre, (archivo, peso) in LETRAS.items():
    f = TTFont(f'web/fonts/{archivo}.woff2')
    if peso: f = instantiateVariableFont(f, {'wght': peso})
    f.flavor = None
    f.save(f'{ASSETS}/fuentes-widget/{nombre}.ttf')

os.makedirs(f'{ASSETS}/widget', exist_ok=True)
for t in ('humo', 'llamas'): shutil.copy(f'web/js/tools/contadores/temas/{t}.webp', f'{ASSETS}/widget/{t}.webp')

# Baldosas: se dibujan en Chrome a cuatro veces su tamano y se recortan.
js = open('web/js/tools/baldosas.js', encoding='utf-8').read()
cuerpo = js[js.index("const R = "):js.index('// Un acceso a otra web')]
man = open('web/js/tools/manifiesto.js', encoding='utf-8').read()
lista = re.findall(r"id: '(\w+)',\s*nombre: '([^']+)'.*?ruta: '(\w+)'", man, re.S)
dibujos = json.loads(subprocess.run(['node', '-e', cuerpo + ';process.stdout.write(JSON.stringify(DIBUJOS))'], capture_output=True, check=True).stdout.decode('utf-8'))
piezas = [(i, dibujos[i], '') for i, _, _ in lista]
piezas.append(('cuentas_noche', dibujos['cuentas'], '--ico-cu:#141518;--ico-cu-raya:rgba(255,255,255,.08);--ico-cu-pos:#3BD38A;--ico-cu-neg:#FF6A5F'))
L = 240
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    fuente = os.path.join(RAIZ, 'web/fonts/arimo-latin-wght-normal.woff2').replace('\\', '/')
    html = f'<meta charset="utf-8"><style>@font-face{{font-family:Arimo;font-weight:400 700;src:url("file:///{fuente}")}}body{{margin:0;zoom:4}}.p{{position:absolute;top:0;width:60px;height:60px}}</style>' + ''.join(
        f'<div class="p" style="left:{n * 60}px;{extra}">{d}</div>' for n, (_, d, extra) in enumerate(piezas))
    open(f'{tmp}/b.html', 'w', encoding='utf-8').write(html)
    chrome = next(c for c in ('C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome') if os.path.exists(c))
    subprocess.run([chrome, '--headless=new', '--hide-scrollbars', '--allow-file-access-from-files', f'--window-size={L * len(piezas)},{L}', '--virtual-time-budget=4000',
        f'--user-data-dir={tmp}/perfil', f'--screenshot={tmp}/b.png', 'file:///' + f'{tmp}/b.html'.replace('\\', '/')], check=True, capture_output=True)
    tira = Image.open(f'{tmp}/b.png').convert('RGBA')
    mascara = Image.new('L', (L * 4, L * 4), 0)
    ImageDraw.Draw(mascara).rounded_rectangle((0, 0, L * 4 - 1, L * 4 - 1), 16 * 16, fill=255)
    mascara = mascara.resize((L, L), Image.LANCZOS)
    for n, (i, _, _) in enumerate(piezas):
        b = tira.crop((n * L, 0, (n + 1) * L, L))
        b.putalpha(mascara)
        b.save(f'{ASSETS}/widget/{i}.webp', quality=90, method=6)
json.dump([{'id': i, 'nombre': n, 'ruta': r} for i, n, r in lista], open(f'{ASSETS}/widget/herramientas.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(LETRAS), 'letras,', len(piezas), 'baldosas')
