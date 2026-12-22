// Reglas del Bingo en un Postgres en memoria: ideas, cartones que escribe cada uno, marcas, linea, bingo y deshacer.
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
for (const [n, x] of [[1, 'BOT-1'], [2, 'BOT-2'], [3, 'BOT-3'], [4, 'BOT-4']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
}
await db.query('update usuarios set es_admin = (id = $1)', [U(1)]);
const crear = (n, j, lado = 4, diag = false) => uno(n, 'select bingo_crear($1, $2, $3, $4)', ['Sábado noche', j.map(U), lado, diag]);
const leer = async (p) => (await db.query('select * from bingo_partidas where id = $1', [p])).rows[0];
const marcar = (n, p, f) => uno(n, 'select bingo_marcar($1, $2)', [p, f]);
const escribir = (n, p, l) => como(n, 'select bingo_escribir($1, $2)', [p, JSON.stringify(l)]);
const lleno = (quien, n = 16) => Array.from({ length: n }, (_, i) => ({ i, texto: `Suceso ${String.fromCharCode(97 + i)}${quien}` }));

// Las ideas que vienen puestas: todas de 40 letras o menos y a la vista de todos
const ideas = await uno(4, 'select bingo_frases()');
assert.equal(ideas.length, 22);
assert.equal((await uno(4, 'select juegos_totales()')).bingo, 22);
assert.ok(ideas.every((x) => x.texto.length <= 40 && x.autor === null));
await falla(2, "select juegos_anadir('bingo', $1)", ['x'.repeat(41)], /40 letras/);
assert.equal((await uno(3, "select juegos_anadir('bingo', 'alguien LIGA!')")).estado, 'repetida');
assert.equal((await uno(3, "select juegos_anadir('bingo', 'Alguien pide otra de bravas')")).estado, 'anadida');
assert.equal((await uno(2, 'select bingo_frases()')).length, 23);

// Se empieza con el bote vacio
await db.query("delete from juegos_entradas where bote = 'bingo'");
const P = await crear(1, [2, 3]);
let p = await leer(P);
assert.equal(p.jugadores.length, 3); assert.equal(p.jugadores[0], U(1));
assert.equal(p.frases.length, 48); assert.ok(p.frases.every((f) => f.texto === null));
const mio = (n) => p.cartones[U(n)];
assert.deepEqual(Object.values(p.cartones).flat().sort((x, y) => x - y), Array.from({ length: 48 }, (_, i) => i), 'cada casilla es de uno solo');
assert.equal((await como(4, 'select * from bingo_partidas')).length, 0);
assert.equal((await como(2, 'select * from bingo_partidas')).length, 1);
await falla(2, "update bingo_partidas set nombre = 'x'", [], /permission|permiso/);
await falla(2, 'select bingo_crear($1, $2, 4, false, null, true)', ['X', [U(3)]], /actualizarlo/);
assert.equal((await como(2, "select * from avisos where tipo = 'bingo-invita'")).length, 1);

// Escribir: casilla a casilla, solo en el mio, sin repetir, y no se marca hasta tenerlo entero
await falla(4, 'select bingo_escribir($1, $2)', [P, '[{"i":0,"texto":"x"}]'], /no existe/);
await falla(1, 'select bingo_marcar($1, $2)', [P, mio(1)[0]], /Termina de escribir/);
await escribir(1, P, [{ i: 0, texto: '  Se cae   la mesa ' }]);
p = await leer(P);
assert.equal(p.frases[mio(1)[0]].texto, 'Se cae la mesa');
await assert.rejects(() => escribir(1, P, [{ i: 1, texto: 'se cae la MESA' }]), /otra casilla/);
await assert.rejects(() => escribir(1, P, [{ i: 1, texto: 'x'.repeat(41) }]), /40 letras/);
await assert.rejects(() => escribir(1, P, [{ i: 16, texto: 'x' }]), /no existe/);
await escribir(1, P, [{ i: 0, texto: '' }]);
assert.equal((await leer(P)).frases[mio(1)[0]].texto, null, 'se puede dejar en blanco otra vez');
// Una idea del bote deja su rastro; cambiada, ya no
const idea = (await uno(2, "select juegos_anadir('bingo', 'Alguien liga')")).id;
await escribir(1, P, [{ i: 0, texto: 'Alguien liga', id: idea }, { i: 1, texto: 'Alguien liga y se arrepiente', id: idea }]);
p = await leer(P);
assert.deepEqual([p.frases[mio(1)[0]].id, p.frases[mio(1)[1]].id], [idea, null]);
for (const n of [1, 2, 3]) await escribir(n, P, lleno(n === 3 ? 2 : n)); // dos pueden escribir lo mismo
await escribir(2, P, [{ i: 0, texto: 'Alguien liga', id: idea }]);

// Marcar: solo en el mio, y no toca los demas
await falla(2, 'select bingo_marcar($1, $2)', [P, mio(1)[0]], /no es de tu/);
await falla(2, 'select bingo_marcar($1, 99)', [P], /no es de tu/);
assert.equal((await marcar(2, P, mio(2)[0])).estado, 'marcada');
assert.equal((await marcar(2, P, mio(2)[0])).estado, 'ya');
await assert.rejects(() => escribir(2, P, [{ i: 5, texto: 'Otra cosa' }]), /no se puede cambiar/);
await escribir(1, P, [{ i: 5, texto: 'Otra cosa' }]);
for (const i of [1, 2]) await marcar(2, P, mio(2)[i]);
assert.deepEqual((await leer(P)).premios, []);
const l = await marcar(2, P, mio(2)[3]);
p = await leer(P);
assert.deepEqual(p.premios.map((x) => [x.u, x.tipo, x.puesto, x.m]), [[U(2), 'linea', 1, l.marca.id]]);
assert.equal((await como(1, "select * from avisos where tipo = 'bingo-canta'")).length, 1);
assert.equal((await como(2, "select * from avisos where tipo = 'bingo-canta'")).length, 0); // quien lo marca ya lo ve
await falla(1, 'select bingo_deshacer($1, $2)', [P, l.marca.id], /quien lo ha marcado/);
await como(2, 'select bingo_deshacer($1, $2)', [P, l.marca.id]);
assert.equal((await leer(P)).premios.length, 0);
assert.equal((await como(1, "select * from avisos where tipo = 'bingo-canta'")).length, 0);
for (const i of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) await marcar(2, P, mio(2)[i]);
for (const i of [0, 4, 8, 12]) await marcar(3, P, mio(3)[i]);
p = await leer(P);
assert.deepEqual(p.premios.map((x) => [x.u, x.tipo, x.puesto]), [[U(2), 'linea', 1], [U(2), 'bingo', 1], [U(3), 'linea', 2]]);
assert.equal((await como(1, "select texto from avisos where texto like '%BINGO%'")).length, 1);
// Plazo de deshacer
const u3 = p.marcas.at(-1);
await db.query("update bingo_partidas set marcas = jsonb_set(marcas, array[(jsonb_array_length(marcas) - 1)::text, 'c'], to_jsonb(now() - interval '20 seconds')) where id = $1", [P]);
await falla(3, 'select bingo_deshacer($1, $2)', [P, u3.id], /Ya no se puede/);
// 5x5
const P5 = await leer(await crear(2, [3], 5, true));
assert.equal(P5.frases.length, 50); assert.equal(P5.cartones[U(3)].length, 25);

// Diagonales solo si se piden, en 4x4 y 5x5
const premios = async (lado, diag, fs) => (await db.query('select bingo_premios($1, $2, $3, $4) r', [JSON.stringify({ [U(1)]: Array.from({ length: lado * lado }, (_, i) => i) }), JSON.stringify(fs.map((f) => ({ id: f, f, u: U(1), c: 'x' }))), lado, diag])).rows[0].r.length;
for (const [lado, d1, d2] of [[4, [0, 5, 10, 15], [3, 6, 9, 12]], [5, [0, 6, 12, 18, 24], [4, 8, 12, 16, 20]]]) for (const d of [d1, d2]) { assert.equal(await premios(lado, true, d), 1); assert.equal(await premios(lado, false, d), 0); }

// Fin y estadisticas
await falla(2, 'select bingo_terminar($1)', [P], /quien creó/);
await como(1, 'select bingo_terminar($1)', [P]);
await falla(1, 'select bingo_marcar($1, 1)', [P], /terminado/);
await falla(1, 'select bingo_escribir($1, $2)', [P, '[{"i":0,"texto":"x"}]'], /terminado/);
assert.deepEqual((await uno(2, 'select bingo_frases()')).find((f) => f.id === idea), { id: idea, texto: 'Alguien liga', autor: U(2), noches: 1, pasadas: 1 });
await falla(2, 'select bingo_borrar($1)', [P], /quien creó/);
await como(1, 'select bingo_borrar($1)', [P]);
assert.equal((await db.query('select count(*)::int n from avisos where origen = $1', [P])).rows[0].n, 0);
console.log('Bingo: todo bien');
process.exit(0);
