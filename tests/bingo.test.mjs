// Reglas del Bingo en un Postgres en memoria: bote, reparto, marcas en todos los cartones, linea, bingo, empates y deshacer.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import fs from 'node:fs';
import assert from 'node:assert/strict';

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
for (const [n, x] of [[1, 'PRUEBA-1'], [2, 'PRUEBA-2'], [3, 'PRUEBA-3'], [4, 'PRUEBA-4']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
}
await db.query('update usuarios set es_admin = (id = $1)', [U(1)]);
const crear = (n, j, lado = 4, diag = false, elegidas = null, resto = true) => uno(n, 'select bingo_crear($1, $2, $3, $4, $5, $6)', ['Sábado noche', j.map(U), lado, diag, elegidas, resto]);
const leer = async (p) => (await db.query('select * from bingo_partidas where id = $1', [p])).rows[0];
const marcar = (n, p, f) => uno(n, 'select bingo_marcar($1, $2)', [p, f]);

// Bote: 40 letras, repetidas, parecidas y privacidad
await falla(2, "select juegos_anadir('bingo', $1)", ['x'.repeat(41)], /40 letras/);
await falla(1, 'select bingo_crear($1, $2, 4)', ['Vacía', [U(2)]], /al menos 16 frases y hay 0/);
const NOMBRES = ['alfa', 'bravo', 'charli', 'delta', 'ecos', 'foxtrot', 'golf', 'hotel', 'india', 'julieta', 'kilo', 'lima', 'mike', 'noviembre', 'oscar', 'papa', 'quebec', 'romeo', 'sierra', 'tango', 'uniforme', 'victor', 'whisky', 'xilofono', 'yanqui', 'zulu', 'aguacate', 'berenjena', 'calabaza', 'dragon', 'elefante', 'ferrocarril', 'guitarra', 'hamaca', 'iguana', 'jirafa', 'koala', 'lampara', 'mariposa', 'naranja'];
for (const [i, x] of NOMBRES.entries()) assert.equal((await uno(i % 2 ? 3 : 2, "select juegos_anadir('bingo', $1, null, true)", [`Alguien grita ${x} en el taxi`])).estado, 'anadida', x);
assert.equal((await uno(3, "select juegos_anadir('bingo', 'alguien GRITA alfa en el taxi!')")).estado, 'repetida');
assert.equal((await uno(3, "select juegos_anadir('bingo', 'Alguien grita alfo en el taxi')")).estado, 'parecida');
assert.equal((await uno(4, 'select juegos_totales()')).bingo, 40);
assert.equal((await uno(2, 'select bingo_frases()')).length, 20);
assert.equal((await uno(4, 'select bingo_frases()')).length, 0);
assert.equal((await uno(1, 'select bingo_frases()')).length, 0, 'en Bingo, el admin es uno mas');
assert.equal((await uno(1, "select mod_bote('bingo')")).length, 40);

// Reparto: distintos, sin repetir dentro, 24 en juego como mucho y solo lo ven sus jugadores
const P = await crear(1, [2, 3]);
let p = await leer(P);
assert.equal(p.jugadores.length, 3); assert.equal(p.jugadores[0], U(1));
assert.ok(p.frases.length <= 24 && p.frases.length >= 16);
const manos = Object.values(p.cartones);
assert.equal(manos.length, 3);
for (const m of manos) { assert.equal(m.length, 16); assert.equal(new Set(m).size, 16); assert.ok(m.every((f) => f >= 0 && f < p.frases.length)); }
assert.equal(new Set(manos.map(String)).size, 3);
assert.deepEqual([...new Set(manos.flat())].length, p.frases.length);
assert.equal((await como(4, 'select * from bingo_partidas')).length, 0);
assert.equal((await como(2, 'select * from bingo_partidas')).length, 1);
await falla(2, "update bingo_partidas set nombre = 'x'", [], /permission|permiso/);
await falla(4, 'select bingo_marcar($1, 0)', [P], /no existe/);
await falla(2, 'select bingo_marcar($1, 99)', [P], /no está/);
assert.equal((await como(2, "select * from avisos where tipo = 'bingo-invita'")).length, 1);
assert.equal((await como(1, 'select * from avisos')).length, 0);
// Las que acaban de salir se van al fondo: en la siguiente salen casi todas las otras.
const P2 = await leer(await crear(2, [3]));
assert.ok(P2.frases.filter((f) => p.frases.some((g) => g.id === f.id)).length <= 24 - (40 - p.frases.length) + 3);

// Cartones a mano para comprobar linea, empate, bingo y deshacer
const fila = Array.from({ length: 16 }, (_, i) => i), girado = fila.map((i) => (i % 4) * 4 + Math.floor(i / 4)), otro = [...fila.slice(4), ...fila.slice(0, 4)];
const frases = JSON.stringify(fila.map((i) => ({ id: p.frases[i].id, texto: p.frases[i].texto })));
await db.query('update bingo_partidas set frases = $2, cartones = $3 where id = $1', [P, frases, JSON.stringify({ [U(1)]: fila, [U(2)]: girado, [U(3)]: otro })]);
const r = await marcar(2, P, 0);
assert.equal(r.estado, 'marcada'); assert.equal(r.cartones, 3);
assert.equal((await marcar(3, P, 0)).estado, 'ya');
await marcar(1, P, 1); await marcar(1, P, 2);
assert.deepEqual((await leer(P)).premios, []);
const l = await marcar(3, P, 3); // fila de 1 y de 3, columna de 2: los tres a la vez
p = await leer(P);
assert.equal(p.premios.length, 3); assert.ok(p.premios.every((x) => x.tipo === 'linea' && x.puesto === 1 && x.m === l.marca.id));
assert.equal((await como(2, "select * from avisos where tipo = 'bingo-canta'")).length, 3);
assert.equal((await como(3, "select * from avisos where tipo = 'bingo-canta'")).length, 0); // quien lo marca ya lo ve
await falla(2, 'select bingo_deshacer($1, $2)', [P, l.marca.id], /quien lo ha marcado/);
await como(3, 'select bingo_deshacer($1, $2)', [P, l.marca.id]);
p = await leer(P);
assert.equal(p.marcas.length, 3); assert.equal(p.premios.length, 0);
assert.equal((await como(2, "select * from avisos where tipo = 'bingo-canta'")).length, 0);
// Cada uno a su tiempo: 1 hace linea con la fila, 2 despues con la otra direccion
await db.query('update bingo_partidas set cartones = $2 where id = $1', [P, JSON.stringify({ [U(1)]: fila, [U(2)]: girado.map((f) => (f + 5) % 16) })]);
for (let f = 3; f < 15; f++) await marcar(1 + (f % 2), P, f);
p = await leer(P);
assert.equal(p.premios.filter((x) => x.tipo === 'linea').length, 2);
assert.equal(p.premios.find((x) => x.u === U(1)).puesto, 1); assert.equal(p.premios.find((x) => x.u === U(2)).puesto, 2);
await como(3, "select avisos_ajustar('bingo-canta', false)");
const antes = (await como(3, "select * from avisos where tipo = 'bingo-canta'")).length;
await marcar(1, P, 15);
p = await leer(P);
assert.equal(p.premios.filter((x) => x.tipo === 'bingo').length, 2);
assert.equal((await como(3, "select * from avisos where tipo = 'bingo-canta'")).length, antes);
assert.equal((await como(2, "select texto from avisos where texto like '%BINGO%'")).length, 2);
// Plazo de deshacer
await db.query("update bingo_partidas set marcas = jsonb_set(marcas, '{15,c}', to_jsonb(now() - interval '20 seconds')) where id = $1", [P]);
await falla(1, 'select bingo_deshacer($1, $2)', [P, p.marcas[15].id], /Ya no se puede/);

// Diagonales solo si se piden, en 4x4 y 5x5
const premios = async (lado, diag, fs) => (await db.query('select bingo_premios($1, $2, $3, $4) r', [JSON.stringify({ [U(1)]: Array.from({ length: lado * lado }, (_, i) => i) }), JSON.stringify(fs.map((f) => ({ id: f, f, u: U(1), c: 'x' }))), lado, diag])).rows[0].r.length;
for (const [lado, d1, d2] of [[4, [0, 5, 10, 15], [3, 6, 9, 12]], [5, [0, 6, 12, 18, 24], [4, 8, 12, 16, 20]]]) for (const d of [d1, d2]) { assert.equal(await premios(lado, true, d), 1); assert.equal(await premios(lado, false, d), 0); }

// Seleccion: las mias elegidas y, si se quiere, las de los demas; no vale colar una ajena
const mias = (await uno(2, 'select bingo_frases()')).map((f) => f.id), ajenas = (await uno(3, 'select bingo_frases()')).map((f) => f.id);
const sel = await leer(await crear(2, [3], 4, true, mias.slice(0, 16), false));
assert.ok(sel.frases.every((f) => mias.slice(0, 16).includes(f.id)));
await falla(2, 'select bingo_crear($1, $2, 4, false, $3, false)', ['X', [U(3)], [...mias.slice(0, 15), ajenas[0]]], /hay 15/);
const mezcla = await leer(await crear(2, [3], 5, false, mias.slice(0, 5), true));
assert.ok(mezcla.frases.every((f) => ajenas.includes(f.id) || mias.slice(0, 5).includes(f.id)));

// Fin y estadisticas
await falla(2, 'select bingo_terminar($1)', [P], /quien creó/);
await como(1, 'select bingo_terminar($1)', [P]);
await falla(1, 'select bingo_marcar($1, 1)', [P], /terminado/);
assert.ok((await uno(2, 'select bingo_frases()')).concat(await uno(3, 'select bingo_frases()')).some((f) => f.pasadas === 1 && f.noches >= 1));
await falla(2, 'select bingo_borrar($1)', [P], /quien creó/);
await como(1, 'select bingo_borrar($1)', [P]);
assert.equal((await db.query('select count(*)::int n from avisos where origen = $1', [P])).rows[0].n, 0);
console.log('Bingo: todo bien');
process.exit(0);
