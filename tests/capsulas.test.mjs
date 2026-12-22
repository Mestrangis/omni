// Capsulas en un Postgres en memoria: lo sellado no lo lee nadie, la fecha manda, votos, avisos y permisos.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite({ extensions: { pgcrypto, fuzzystrmatch } });
// Como en Supabase: cada tabla nueva nace con permisos para todos los roles.
await db.exec(`create schema auth; create schema extensions;
  create role anon; create role authenticated; create role service_role bypassrls;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public, extensions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create publication supabase_realtime;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;
async function como(n, sql, p, rol = 'authenticated') {
  await db.exec(`set role ${rol}; select set_config('app.uid', '${n ? U(n) : ''}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec("reset role; select set_config('app.uid', '', false)"); }
}
const uno = async (...a) => Object.values((await como(...a))[0])[0];
const falla = (n, sql, p, re, rol) => assert.rejects(() => como(n, sql, p, rol), re, sql);
for (const [n, x] of [[1, 'PRUEBA-1'], [2, 'PRUEBA-2'], [3, 'PRUEBA-3'], [4, 'PRUEBA-4']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
}
await db.query('update usuarios set es_admin = (id = $1)', [U(1)]);
const hoy = (await db.query("select (now() at time zone 'Europe/Madrid')::date::text d")).rows[0].d;
const dentro = async (t) => (await db.query(`select ($1::date + interval '${t}')::date::text d`, [hoy])).rows[0].d;
const FOTO = 'https://res.cloudinary.com/demo/image/upload/v1/zz.jpg';
const D = { mensaje: 'Querido grupo', fotos: [FOTO], predicciones: ['PRUEBA-5 tendrá carnet', ' ', 'PRUEBA-6 llegará puntual'], para: null, dia: await dentro('1 year') };
const crear = (n, d = {}) => uno(n, 'select capsula_crear($1)', [{ ...D, ...d }]);
const abrir = (n, c) => como(n, 'select capsula_abrir($1)', [c]);
const dentroDe = (n, c) => como(n, 'select * from capsulas_contenido where capsula = $1', [c]);
const llega = (c) => db.query("update capsulas set abre = now() - interval '1 second', aviso_en = now() - interval '1 second' where id = $1", [c]);
const avisos = async (n) => (await db.query("select titulo from avisos where usuario = $1 and tipo = 'capsulas-abre' order by id", [U(n)])).rows.map((x) => x.titulo);

// Crear
await falla(2, 'select capsula_crear($1)', [{ ...D, dia: hoy }], /a partir de mañana/);
await falla(2, 'select capsula_crear($1)', [{ ...D, dia: await dentro('5 years 1 day') }], /5 años/);
await falla(2, 'select capsula_crear($1)', [{ ...D, mensaje: ' ', fotos: [], predicciones: [' '] }], /Mete algo/);
await falla(2, 'select capsula_crear($1)', [{ ...D, mensaje: 'x'.repeat(1001) }], /demasiado largo/);
await falla(2, 'select capsula_crear($1)', [{ ...D, fotos: ['https://otro.com/a.jpg'] }], /no se ha subido/);
await falla(2, 'select capsula_crear($1)', [{ ...D, para: [] }], /para quién/);
await falla(2, 'select capsula_crear($1)', [{ ...D, para: [U(9)] }], /ya no está/);
await falla(null, 'select capsula_crear($1)', [D], /permission denied/, 'anon');
const C = await crear(2), P = await crear(2, { para: [U(3)], dia: await dentro('5 years') });

// Sellada: se ve que existe; lo de dentro, nadie
for (const n of [1, 2, 3, 4]) {
  const [x] = await como(n, 'select * from capsulas where id = $1', [C]);
  assert.equal(x.autor, U(2));
  assert.ok(!/Querido|carnet|zz\.jpg|predic|foto|mensaje/i.test(JSON.stringify(x)), 'los datos visibles no dan pistas');
  assert.equal((await dentroDe(n, C)).length, 0);
  await falla(n, 'select capsula_abrir($1)', [C], /sellada/);
  await falla(n, 'select capsula_votar($1, 0, true)', [C], /Primero/);
  await falla(n, 'update capsulas set abre = now() where id = $1', [C], /permission denied/);
  await falla(n, 'insert into capsulas_aperturas values ($1, $2)', [C, U(n)], /permission denied/);
  await falla(n, "update capsulas_contenido set mensaje = ''", [], /permission denied/);
}
await falla(null, 'select * from capsulas_contenido', [], /permission denied/, 'anon');
await falla(null, 'select * from capsulas_contenido', [], /permission denied/, 'service_role');
assert.deepEqual((await db.query("select tablename from pg_publication_tables where tablename like 'capsulas%'")).rows, [{ tablename: 'capsulas' }]);
// Aunque hubiera una apertura apuntada antes de tiempo, la fecha manda
await db.query('insert into capsulas_aperturas values ($1, $2)', [C, U(2)]);
assert.equal((await dentroDe(2, C)).length, 0);
await db.query('delete from capsulas_aperturas');
// De personas concretas: los demas (ni el admin) ni saben que existe
assert.equal((await como(1, 'select * from capsulas where id = $1', [P])).length, 0);
assert.equal((await como(3, 'select * from capsulas where id = $1', [P])).length, 1);
await falla(1, 'select capsula_avisarme($1, false)', [P], /no existe/);

// Borrar: solo quien la dejo y sellada
await falla(1, 'select capsula_borrar($1)', [C], /quien la dejó/);
const B = await crear(2); await como(2, 'select capsula_borrar($1)', [B]);
assert.equal((await db.query('select * from capsulas_contenido where capsula = $1', [B])).rows.length, 0);

// Avisos: nada antes de la fecha; despues, uno a cada cual, menos quien lo apaga
await db.exec('select capsulas_avisar()');
assert.deepEqual(await avisos(1), []);
await como(4, 'select capsula_avisarme($1, false)', [C]);
await llega(C);
await falla(3, 'select capsulas_avisar()', [], /permission denied/);
await db.exec('select capsulas_avisar(); select capsulas_avisar();');
assert.deepEqual([await avisos(1), await avisos(2), await avisos(3), await avisos(4)], [['Se abre hoy la cápsula de PRUEBA-2'], ['Se abre hoy tu cápsula'], ['Se abre hoy la cápsula de PRUEBA-2'], []]);

// Llegada la fecha: hay que abrirla, y la primera vez queda apuntada
await falla(2, 'select capsula_borrar($1)', [C], /sellada/);
assert.equal((await dentroDe(3, C)).length, 0);
await abrir(3, C); await abrir(1, C); await abrir(3, C);
const [k] = await dentroDe(3, C);
assert.equal(k.mensaje, 'Querido grupo');
assert.deepEqual(k.fotos, [FOTO]);
assert.deepEqual(k.predicciones.map((x) => x.t), ['PRUEBA-5 tendrá carnet', 'PRUEBA-6 llegará puntual']);
assert.equal((await como(1, 'select abierta_por p from capsulas where id = $1', [C]))[0].p, U(3));
assert.equal((await dentroDe(4, C)).length, 0); // PRUEBA-4 aun no la ha abierto

// Votos
const votar = (n, c, i, si) => como(n, 'select capsula_votar($1, $2, $3)', [c, i, si]);
await votar(3, C, 0, true); await votar(1, C, 0, false); await votar(1, C, 0, true); await votar(1, C, 1, false); await votar(1, C, 1, null);
const v = (await dentroDe(1, C))[0].predicciones;
assert.deepEqual(v, [{ t: 'PRUEBA-5 tendrá carnet', v: { [U(3)]: true, [U(1)]: true } }, { t: 'PRUEBA-6 llegará puntual', v: {} }]);
await assert.rejects(() => votar(1, C, 2, true), /no existe/);
await assert.rejects(() => votar(4, C, 0, true), /Primero/);
await llega(P); await abrir(2, P); // quien la dejo la abre, pero no vota si no es para el
await assert.rejects(() => votar(2, P, 0, true), /Solo votan/);
await assert.rejects(() => abrir(1, P), /no existe/);

// Maximo del admin
await falla(2, 'select capsulas_admin_maximo(2)', [], /Solo el admin/);
await falla(1, 'select capsulas_admin_maximo(0)', [], /1 a 50/);
await como(1, 'select capsulas_admin_maximo(1)');
await falla(2, 'select capsula_crear($1)', [{ ...D, dia: await dentro('2 years') }], /1 año en/);
await crear(2);
// Una persona desactivada no ve nada
await db.query('update usuarios set activo = false where id = $1', [U(3)]);
assert.equal((await dentroDe(3, C)).length + (await como(3, 'select * from capsulas')).length, 0);
console.log('Capsulas: todo bien');
