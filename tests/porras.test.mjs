// Reglas de Azar y Porras en un Postgres en memoria: ocultacion de apuestas, cierre y resolucion.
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
const falla = (n, sql, p, re) => assert.rejects(() => como(n, sql, p), re, sql);
for (const [n, x] of [[1, 'PRUEBA-1'], [2, 'PRUEBA-2'], [3, 'PRUEBA-3'], [4, 'PRUEBA-4']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
}
const crear = (n, d, m = []) => como(n, 'select porras_crear($1, $2) as id', [JSON.stringify(d), m]).then((r) => r[0].id);
const manana = new Date(Date.now() + 864e5).toISOString();
const apostar = (n, p, v) => como(n, 'select porras_apostar($1, $2, $3, $4)', [p, v.numero ?? null, v.fecha ?? null, v.opcion ?? null]);

// Numero: apuestas ocultas hasta el cierre
const P = await crear(1, { pregunta: '¿Cuántos días dura?', tipo: 'numero', cierre: manana });
await apostar(2, P, { numero: 30 }); await apostar(3, P, { numero: 50 }); await apostar(4, P, { numero: 10 }); await apostar(2, P, { numero: 40 });
assert.equal((await como(1, 'select apuestas from porras where id = $1', [P]))[0].apuestas, 3);
assert.deepEqual((await como(2, 'select numero from porra_apuestas')).map((r) => +r.numero), [40]);
assert.equal((await como(1, 'select * from porra_apuestas')).length, 0);
await falla(2, 'select porras_resolver($1, 45)', [P], /creó/);
await falla(2, 'insert into porra_apuestas (porra_id, usuario_id, numero) values ($1, $2, 1)', [P, U(2)]);
await falla(2, 'update porras set ganadores = $2 where id = $1', [P, [U(2)]]);
await falla(1, 'select porras_apostar($1, null, current_date)', [P], /no vale/);
assert.deepEqual((await como(1, 'select porras_resolver($1, 45) g', [P]))[0].g.sort(), [U(2), U(3)].sort()); // 40 y 50: empate
assert.equal((await como(4, 'select * from porra_apuestas')).length, 3);
await falla(4, 'select porras_apostar($1, 44)', [P], /cerrada/);
await falla(1, 'select porras_resolver($1, 1)', [P], /resuelta/);

// Fecha, opciones, personas concretas y cierre por tiempo
const F = await crear(2, { pregunta: '¿Qué día llega?', tipo: 'fecha', cierre: manana });
await apostar(1, F, { fecha: '2027-03-01' }); await apostar(3, F, { fecha: '2027-03-09' });
await db.query("update porras set cierre = now() - interval '1 second' where id = $1", [F]);
assert.equal((await como(4, 'select * from porra_apuestas where porra_id = $1', [F])).length, 2);
await falla(4, "select porras_apostar($1, null, '2027-01-01')", [F], /cerrada/);
await falla(1, "select porras_resolver($1, null, '2027-03-06') g", [F], /Solo quien la creó/); // ni el admin
assert.deepEqual((await como(2, "select porras_resolver($1, null, '2027-03-06') g", [F]))[0].g, [U(3)]);
const O = await crear(3, { pregunta: '¿Quién llega antes?', tipo: 'opcion', opciones: ['PRUEBA-2', ' PRUEBA-2 ', 'PRUEBA-3', ''], cierre: manana, visibilidad: 'personas' }, [U(2)]);
assert.deepEqual((await como(3, 'select opciones from porras where id = $1', [O]))[0].opciones, ['PRUEBA-2', 'PRUEBA-3']);
assert.equal((await como(4, 'select * from porras where id = $1', [O])).length, 0);
await falla(4, 'select porras_apostar($1, null, null, 0)', [O], /no es para ti/);
await apostar(2, O, { opcion: 1 }); await falla(2, 'select porras_apostar($1, null, null, 2)', [O], /no vale/);
// Ni el admin ve una porra entre personas en la que no esta, en ningun estado
const nada = async (n) => {
  for (const t of ['porras where id', 'porra_miembros where porra_id', 'porra_apuestas where porra_id']) assert.equal((await como(n, `select * from ${t} = $1`, [O])).length, 0);
  for (const f of ['porras_apostar($1, null, null, 0)', 'porras_resolver($1, null, null, 0)', 'porras_cancelar($1)', "porras_editar($1, '{}')", 'porras_borrar($1)']) await falla(n, `select ${f}`, [O], /no es para ti/);
  assert.equal((await como(n, 'select porra_destapada($1) v', [O]))[0].v, false);
};
await nada(1); await nada(4);
assert.deepEqual((await como(3, 'select porras_resolver($1, null, null, 0) g', [O]))[0].g, []); // nadie acierta
await nada(1); await nada(4);
await falla(1, 'select porras_crear($1)', [JSON.stringify({ pregunta: 'Pasada', tipo: 'numero', cierre: new Date(Date.now() - 1000).toISOString() })], /futura/);
const X = await crear(4, { pregunta: 'Se cancela', tipo: 'numero', cierre: manana });
await falla(2, 'select porras_cancelar($1)', [X], /creó/); await como(4, 'select porras_cancelar($1)', [X]);
const cl = await como(2, 'select * from porras_clasificacion()');
assert.deepEqual(cl.map((r) => [r.usuario, r.victorias, r.jugadas]), [[U(3), 2, 2], [U(2), 1, 2], [U(1), 0, 1], [U(4), 0, 1]]);

assert.deepEqual((await como(4, 'select * from porras_clasificacion()')).find((r) => r.usuario === U(2)).jugadas, 1);

// "Nunca" en las de fecha: gana si no ha pasado y pierde siempre si pasa
const nunca = (n, p) => como(n, 'select porras_apostar($1, nunca => true)', [p]);
const deFecha = async (...apuestas) => {
  const p = await crear(1, { pregunta: '¿Cuándo se casa?', tipo: 'fecha', cierre: manana, color: 'rosa' });
  for (const [n, f] of apuestas) await (f ? apostar(n, p, { fecha: f }) : nunca(n, p));
  return p;
};
const gana = async (p, v) => (await como(1, v ? 'select porras_resolver($1, fecha => $2) g' : 'select porras_resolver($1, nunca => true) g', v ? [p, v] : [p]))[0].g.sort();
const N1 = await deFecha([2, null], [3, '2030-01-01'], [4, null]);
assert.deepEqual((await como(1, 'select apuestas, apostadores, color from porras where id = $1', [N1]))[0], { apuestas: 3, apostadores: [U(2), U(3), U(4)], color: 'rosa' });
assert.equal((await como(1, 'select * from porra_apuestas where porra_id = $1', [N1])).length, 0); // se sabe quien, no que
assert.deepEqual(await gana(N1), [U(2), U(4)]);
assert.deepEqual((await como(1, 'select resultado_nunca, resultado_fecha from porras where id = $1', [N1]))[0], { resultado_nunca: true, resultado_fecha: null });
assert.deepEqual(await gana(await deFecha([2, null], [3, '2090-01-01']), '2030-01-01'), [U(3)]); // paso: pierde aunque el otro quedara lejisimos
assert.deepEqual(await gana(await deFecha([2, null]), '2030-01-01'), []); // paso y solo habia "Nunca"
assert.deepEqual(await gana(await deFecha([2, '2030-01-01'])), []); // no ha pasado y nadie lo dijo
const N5 = await deFecha([2, null]);
await apostar(2, N5, { fecha: '2031-02-03' });
assert.equal((await como(2, 'select nunca from porra_apuestas where porra_id = $1', [N5]))[0].nunca, false);
await falla(2, "select porras_apostar($1, fecha => '2030-01-01', nunca => true)", [N5], /no vale/);
await falla(2, 'select porras_apostar($1, numero => 3, nunca => true)', [await crear(1, { pregunta: 'De número', tipo: 'numero', cierre: manana })], /no vale/);
// Avisos: al crearla y al resolverla, y se van al borrarla
assert.deepEqual((await como(2, 'select tipo from avisos where origen = $1 order by id', [N1])).map((r) => r.tipo), ['porras-nueva', 'porras-resultado']);
assert.equal((await como(4, 'select * from avisos where origen = $1', [O])).length, 0); // no la ve: ni se entera
await como(1, 'select porras_borrar($1)', [N1]);
assert.equal((await db.query('select * from avisos where origen = $1', [N1])).rows.length, 0);

// Azar: listas privadas o del grupo, opciones validadas, resultados publicados
const L = (await como(1, `insert into azar_listas (nombre, visibilidad, opciones) values ('Cenas', 'privado', '[{"texto":"Pizza","color":"#AA0000"}]') returning id`))[0].id;
assert.equal((await como(2, 'select * from azar_listas')).length, 0);
await como(1, "update azar_listas set visibilidad = 'grupo' where id = $1", [L]);
assert.equal((await como(2, 'select * from azar_listas')).length, 1);
assert.equal((await como(2, "update azar_listas set nombre = 'Mia' where id = $1 returning id", [L])).length, 0);
await falla(1, `insert into azar_listas (nombre, opciones) values ('Mal', '[{"texto":"x","imagen_url":"https://malo.com/a.png"}]')`);
await falla(1, `insert into azar_listas (nombre, opciones) values ('Mal', '[{"texto":""}]')`);
console.log('Porras y Azar correcto');
