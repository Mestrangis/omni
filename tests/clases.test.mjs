// Que las reglas sueltas de base.css no pisen clases de las herramientas (en la 1.51.2, "girando" escondia las cartas al
// girarlas; en la 1.44, "quien" descolocaba las tarjetas de Capsulas). Uso: node tests/clases.test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';

const sin = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const leer = (d, ext) => fs.readdirSync(d, { recursive: true }).map(String).filter((f) => f.endsWith(ext)).map((f) => [`${d}/${f}`.replaceAll('\\', '/'), sin(fs.readFileSync(`${d}/${f}`, 'utf8'))]);
const css = leer('web/js/tools', '.css'), js = leer('web/js/tools', '.js');
const base = sin(fs.readFileSync('web/css/base.css', 'utf8'));
const palabra = (c) => new RegExp(`(?<![\\w-])${c}(?![\\w-])`);

// 1. Las clases que core/rueda.js pone en los botones de cualquier herramienta: de nadie mas.
const rueda = fs.readFileSync('web/js/core/rueda.js', 'utf8');
const pone = new Set([...rueda.matchAll(/classList\.(?:add|toggle|remove)\(([^)]*)\)?/g)].flatMap((m) => [...m[1].matchAll(/'([\w-]+)'/g)].map((x) => x[1])));
assert.deepEqual([...pone].sort(), ['con-rueda', 'rueda-ancha', 'rueda-pulsa']);
for (const c of pone) {
  assert.match(base, palabra(c), `${c} no esta en base.css`);
  for (const [f, s] of [...css, ...js]) assert.doesNotMatch(s, palabra(c), `${f} usa ${c}, que es de core/rueda.js`);
}

// 2. Una clase con regla propia en base.css (".x { }", sin nada delante) que ademas tiene regla en una herramienta. Estas son
// piezas comunes que las herramientas retocan a proposito; una nueva es, casi seguro, dos cosas distintas con el mismo nombre.
const COMUNES = new Set(['pagina', 'cabecera', 'volver', 'boton', 'campo', 'cuadrado', 'panel', 'fila', 'hoja', 'velo', 'error', 'etiqueta', 'suave', 'vacio',
  'avatar', 'baldosa', 'aviso', 'ordenando', 'marca-nuevo', 'quien-ops', 'quien-ve', 'sel', 'sel-barra', 'sel-gente', 'noche', 'tut', 'tut-ayuda', 'tut-ilus', 'tut-sig',
  'en-fila', 'en-foto', 'en-cara']); // las de la tarjeta de Encuestas en el inicio
const sueltas = new Set([...base.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(',')).map((x) => /^\s*(?::where\()?\.([\w-]+)\)?(?:\s*>.*)?\s*$/.exec(x)?.[1]).filter(Boolean));
const chocan = [...sueltas].filter((c) => !COMUNES.has(c)).flatMap((c) => css.filter(([, s]) => new RegExp(`\\.${c}(?![\\w-])`).test(s)).map(([f]) => `${c} (${f})`));
assert.deepEqual(chocan, [], 'clases de base.css que tambien usa una herramienta: cambia el nombre de una de las dos');
console.log(`clases: ${sueltas.size} sueltas en base.css, ninguna choca`);
