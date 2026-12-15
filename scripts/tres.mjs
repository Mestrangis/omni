// Empaqueta en web/vendor/tres.js lo que usan Dados y Moneda de three.js y cannon-es (solo esas piezas, minificado).
// Se genera de nuevo al actualizar las librerias o al usar alguna pieza nueva: node scripts/tres.mjs
import fs from 'node:fs';
import { build } from 'esbuild';

// Nombres de three que aparecen como T.Nombre en web/js/tools/azar/tres/.
const dir = 'web/js/tools/azar/tres/';
const usados = new Set();
for (const f of fs.readdirSync(dir)) for (const m of fs.readFileSync(dir + f, 'utf8').matchAll(/\bT\.([A-Za-z0-9_]+)/g)) usados.add(m[1]);
usados.delete('CANNON');
usados.delete('RoomEnvironment');
const entrada = 'scripts/.tres-entrada.js';
fs.writeFileSync(entrada, `export { ${[...usados].sort().join(', ')} } from 'three';
export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export * as CANNON from 'cannon-es';
`);
try {
  await build({ entryPoints: [entrada], bundle: true, format: 'esm', minify: true, legalComments: 'inline', outfile: 'web/vendor/tres.js',
    banner: { js: '/* three.js y cannon-es, licencia MIT. Generado por scripts/tres.mjs. */' } });
} finally {
  fs.rmSync(entrada);
}
console.log('web/vendor/tres.js', Math.round(fs.statSync('web/vendor/tres.js').size / 1024), 'KB');
