// Prepara _site/ a partir de web/: pone la version y la lista de archivos que guarda el service worker.
// Uso: node scripts/sellar.mjs 1.2.3
import fs from 'node:fs';
import path from 'node:path';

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
const archivos = fs.readdirSync('_site', { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => path.relative('_site', path.join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .filter((f) => !['sw.js', 'index.html'].includes(f) && !f.startsWith('instalar/') && !f.endsWith('.txt'));
poner('_site/sw.js', [["const VERSION = 'desarrollo'", `const VERSION = '${version}'`],
  ['const ARCHIVOS = []', `const ARCHIVOS = ${JSON.stringify(['./', ...archivos])}`]]);
console.log(`_site ${version}: ${archivos.length + 1} archivos`);
