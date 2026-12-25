// Prepara _site/ a partir de web/: pone la version y la lista de archivos que guarda el service worker.
// Uso: node scripts/sellar.mjs 1.2.3
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const version = process.argv[2];
if (!/^[\w.-]+$/.test(version ?? '')) throw new Error('Falta la version');
fs.rmSync('_site', { recursive: true, force: true });
fs.cpSync('web', '_site', { recursive: true });
function poner(archivo, cambios) {
  let s = fs.readFileSync(archivo, 'utf8');
  for (const [de, a] of cambios) {
    if (!s.includes(de)) throw new Error(`${archivo}: no encuentro ${de}`);
    s = s.replace(de, a);
  }
  fs.writeFileSync(archivo, s);
}
poner('_site/js/config.js', [["VERSION = 'desarrollo'", `VERSION = '${version}'`]]);
// El navegador pide de golpe todo lo que necesita el inicio, en vez de ir descubriendolo archivo a archivo.
const modulos = new Set();
const seguir = (f) => {
  if (modulos.has(f)) return;
  modulos.add(f);
  for (const [, r] of fs.readFileSync(path.join('_site', f), 'utf8').matchAll(/^\s*(?:import|export)\b[^'"\n]*?from\s+['"](\.[^'"]+)['"]/gm)) seguir(path.posix.join(path.posix.dirname(f), r));
};
['js/app.js', 'js/pages/inicio.js', 'js/tools/contadores/datos.js', 'js/tools/porras/datos.js', 'js/tools/cartas/datos.js'].forEach(seguir);
modulos.delete('js/app.js');
poner('_site/index.html', [['<script type="module" src="js/app.js"></script>', `<script type="module" src="js/app.js"></script>\n${[...modulos].map((f) => `<link rel="modulepreload" href="${f}">`).join('\n')}`]]);
const archivos = fs.readdirSync('_site', { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => path.relative('_site', path.join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .filter((f) => !['sw.js', 'index.html'].includes(f) && !f.startsWith('instalar/') && !f.startsWith('icons/iphone/') && !f.endsWith('.txt'));
// Cada archivo con su huella: al instalar una version nueva solo se descarga lo que ha cambiado.
const huella = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join('_site', f))).digest('hex').slice(0, 12);
const lista = [['./', huella('index.html')], ...archivos.map((f) => [f, huella(f)])];
poner('_site/sw.js', [["const VERSION = 'desarrollo'", `const VERSION = '${version}'`],
  ['const ARCHIVOS = []', `const ARCHIVOS = ${JSON.stringify(lista)}`]]);
console.log(`_site ${version}: ${archivos.length + 1} archivos`);
