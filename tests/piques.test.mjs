// Reglas de Piques en un Postgres en memoria: ELO, parejas, empates, recalculo, permisos y avisos. Y que elo.js da lo mismo que la base.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { calcular } from '../web/js/tools/piques/elo.js';

const db = new PGlite({ extensions: { pgcrypto, fuzzystrmatch } });
await db.exec(`create schema auth; create schema extensions;
  create role anon; create role authenticated; create role service_role bypassrls;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public, extensions to anon, authenticated, service_role;
  create publication supabase_realtime;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;
async function como(n, sql, p) {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); }
}
const uno = async (...a) => Object.values((await como(...a))[0])[0];
const falla = (n, sql, p, re) => assert.rejects(() => como(n, sql, p), re, sql);
for (const [n, x] of [[1, 'PRUEBA-1'], [2, 'PRUEBA-2'], [3, 'PRUEBA-3'], [4, 'PRUEBA-4'], [5, 'PRUEBA-5']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
}
await db.query('update usuarios set es_admin = (id = $1)', [U(1)]);
const J = { nombre: 'FIFA', icono: 'mando', color: '#22C55E' };
const juego = (n, id, d) => uno(n, 'select piques_juego_guardar($1, $2)', [id, d]);
const guardar = (n, id, j, a, b, pa, pb, fecha = null, nota = '') => uno(n, 'select piques_duelo_guardar($1, $2)', [id, { juego: j, a: a.map(U), b: b.map(U), pa, pb, fecha, nota }]);
const borrar = (n, id) => como(n, 'select piques_duelo_borrar($1)', [id]);
const leer = async (j) => (await db.query('select * from piques_juegos where id = $1', [j])).rows[0];
const duelos = async (j) => (await db.query('select * from piques_duelos where juego = $1 order by fecha, creado_en, id', [j])).rows;
const tabla = async (j) => Object.fromEntries((await leer(j)).ranking.map((x) => [+x.u.at(-1), x.p]));
const avisos = async (n, tipo) => (await db.query('select texto from avisos where usuario = $1 and tipo = $2 order by creado_en', [U(n), tipo])).rows.map((x) => x.texto);
// La base y el navegador, iguales
async function iguales(j) {
  const l = await duelos(j), c = calcular(l);
  for (const d of l) assert.deepEqual([d.da, d.db], c.cambios.get(d.id));
  assert.deepEqual(Object.fromEntries((await leer(j)).ranking.map((x) => [x.u, x.p])), Object.fromEntries(c.puntos));
}

// Juegos
const G = await juego(2, null, J);
await falla(3, 'select piques_juego_guardar($1, $2)', [null, { ...J, nombre: ' fifa ' }], /se llama así/);
await falla(3, 'select piques_juego_guardar($1, $2)', [G, J], /quien lo creó/);
await falla(3, 'select piques_juego_borrar($1)', [G], /quien lo creó/);
await falla(3, 'select piques_juego_guardar($1, $2)', [null, { ...J, nombre: 'X', color: 'rojo' }], /icono y un color/);
await assert.rejects(() => juego(1, G, { ...J, reglas: 'Seis minutos.' }), /quien lo creó/); // ni el admin
await juego(2, G, { ...J, reglas: 'Seis minutos.' });
await assert.rejects(() => como(2, "update piques_juegos set ranking = '[]'"), /permission denied/);

// 1 contra 1 desde cero: K 40, +20 y -20
const d1 = await guardar(2, null, G, [2], [3], 3, 1, '2026-01-01T10:00Z');
assert.deepEqual(await tabla(G), { 2: 1520, 3: 1480 });
// Margen: no cuenta. Empate: quien iba por delante pierde.
const d2 = await guardar(2, null, G, [2], [3], 2, 2, '2026-01-02T10:00Z');
assert.deepEqual(await tabla(G), { 2: 1518, 3: 1482 }); // e = .5573 -> 40 * -.0573 = -2,29
// Parejas: media de cada equipo y el mismo cambio para los dos. 1509 contra 1491 -> e = .5259 -> 40 * -.5259 = -21
const d3 = await guardar(2, null, G, [2, 4], [3, 5], 0, 9, '2026-01-03T10:00Z');
assert.deepEqual(await tabla(G), { 2: 1497, 3: 1503, 4: 1479, 5: 1521 });
await iguales(G);
assert.deepEqual(await avisos(2, 'piques-trono'), []); // lo apunto ella misma
assert.equal((await avisos(3, 'piques-duelo'))[2], 'PRUEBA-2 te ha apuntado una victoria, 9–0 contra PRUEBA-2 y PRUEBA-4 (+21)');
// Borrar uno antiguo rehace lo de despues
await borrar(2, d1);
const t = await tabla(G);
assert.deepEqual(t, { 2: 1480, 3: 1520, 4: 1480, 5: 1520 });
await iguales(G);
assert.equal((await avisos(3, 'piques-duelo')).length, 2);
// Uno con fecha anterior a los demas entra en su sitio
await guardar(2, null, G, [3], [2], 1, 0, '2025-12-01T10:00Z');
assert.equal((await duelos(G))[0].da, 20);
await iguales(G);

// K 32 a partir del duelo 11 de cada uno
const K = await juego(3, null, { ...J, nombre: 'Ping-pong' });
for (let i = 0; i < 10; i++) await guardar(3, null, K, [2], [3], 1, 1, `2026-02-${String(i + 1).padStart(2, '0')}T10:00Z`);
await guardar(3, null, K, [2], [3], 1, 0, '2026-03-01T10:00Z');
assert.deepEqual(await tabla(K), { 2: 1516, 3: 1484 });
// Con K distintas cada uno se mueve con la suya: e(1516 contra 1500) = .523 -> -17 y +21
await guardar(3, null, K, [2], [4], 0, 1, '2026-03-02T10:00Z');
assert.deepEqual(await tabla(K), { 2: 1499, 3: 1484, 4: 1521 });
assert.equal((await avisos(2, 'piques-trono')).at(-1), 'Has perdido el trono. Ahora manda PRUEBA-4');
await iguales(K);

// Validaciones y permisos
await falla(2, 'select piques_duelo_guardar($1, $2)', [null, { juego: G, a: [U(2)], b: [U(2)], pa: 1, pb: 0 }], /dos veces/);
await falla(2, 'select piques_duelo_guardar($1, $2)', [null, { juego: G, a: [U(2), U(3)], b: [U(4)], pa: 1, pb: 0 }], /cada lado/);
await falla(2, 'select piques_duelo_guardar($1, $2)', [null, { juego: G, a: [U(2)], b: [U(3)], pa: 1, pb: -1 }], /0 a 999/);
await falla(2, 'select piques_duelo_guardar($1, $2)', [null, { juego: G, a: [U(2)], b: [U(3)], pa: 1, pb: 1, fecha: '2999-01-01' }], /futura/);
await falla(3, 'select piques_duelo_borrar($1)', [d2], /quien lo apuntó/);
await db.query("update piques_duelos set creado_en = now() - interval '25 hours' where id = $1", [d2]);
await falla(2, 'select piques_duelo_borrar($1)', [d2], /24 horas/);
await falla(2, 'select piques_duelo_guardar($1, $2)', [d2, { juego: G, a: [U(2)], b: [U(3)], pa: 1, pb: 0 }], /24 horas/);
await assert.rejects(() => guardar(1, d2, G, [2], [3], 5, 0, '2026-01-02T10:00Z'), /24 horas/); // ni el admin: desde moderacion
await como(1, "select mod_editar('duelo', $1, $2)", [d2, { pa: 5, pb: 0, fecha: '2026-01-02T10:00Z' }]);
await iguales(G);
assert.match((await avisos(3, 'piques-duelo')).at(-1), /^El admin ha corregido un duelo tuyo: PRUEBA-2 5–0 PRUEBA-3/);
// Mover un duelo a otro juego recalcula los dos
await guardar(2, d3, K, [2, 4], [3, 5], 0, 9, '2026-01-03T10:00Z');
await iguales(G); await iguales(K);
assert.equal((await leer(G)).duelos, 2);

// 300 duelos al azar: la base y el navegador dan lo mismo
const R = await juego(3, null, { ...J, nombre: 'Azar' });
let s = 7; const az = (n) => { s = (s * 48271) % 2147483647; return s % n; };
for (let i = 0; i < 300; i++) {
  const l = [1, 2, 3, 4, 5].sort(() => az(3) - 1), k = az(3) ? 1 : 2;
  await db.query('insert into piques_duelos (juego, a, b, pa, pb, fecha) values ($1, $2, $3, $4, $5, $6)', [R, l.slice(0, k).map(U), l.slice(k, 2 * k).map(U), az(4), az(4), new Date(1.7e12 + az(1e9))]);
}
await db.query('select piques_recalcular($1)', [R]);
await iguales(R);
// Borrar el juego se lleva sus duelos y avisos
await como(2, 'select piques_juego_borrar($1)', [G]);
assert.equal((await db.query('select count(*)::int n from avisos where origen = $1', [G])).rows[0].n, 0);
assert.equal((await duelos(G)).length, 0);
console.log('Piques: todo bien');
