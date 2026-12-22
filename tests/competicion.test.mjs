// Competiciones: nadie suma a otro (salvo creador y admin), unirse, periodos de noche y ganadores.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite({ extensions: { pgcrypto, fuzzystrmatch } });
await db.exec(`create schema auth; create schema extensions;
  create role anon; create role authenticated; create role service_role bypassrls;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public, extensions to anon, authenticated, service_role;
  create publication supabase_realtime;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));

const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const K = '20000000-0000-0000-0000-000000000001';
async function como(n, sql, p) {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); }
}
const falla = (n, sql, p) => assert.rejects(() => como(n, sql, p), undefined, sql);
const uno = async (sql, p) => (await db.query(sql, p)).rows[0];
for (const [n, x] of [[1, 'BOT-1'], [2, 'BOT-2'], [3, 'BOT-3'], [4, 'BOT-4']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
}
// BOT-1 (1) es el admin. BOT-2 (2) crea la competicion con BOT-3 (3); BOT-4 (4) no esta.
await como(2, `select guardar_contador($1::jsonb, '[]')`, [JSON.stringify({ id: K, titulo: 'Cubatas', tipo: 'competicion', color_fondo: '#2A2A2E',
  color_numero: '#FFD84D', tipografia: 'cartel', visibilidad: 'grupo', grupo_permiso: 'ver', abierta: false, participantes: [U(2), U(3)] })]);
const suma = (n, para, tipo = 'suma') => como(n, `insert into contador_entradas (contador_id, tipo${para ? ', para' : ''}) values ($1, $2${para ? ', $3' : ''}) returning valor, para`, para ? [K, tipo, para] : [K, tipo]);

assert.equal((await suma(3))[0].para, U(3), 'sin "para" se suma a si mismo');
await falla(3, `insert into contador_entradas (contador_id, tipo, para) values ($1, 'suma', $2)`, [K, U(2)]); // BOT-3 no suma a BOT-2
await falla(4, `insert into contador_entradas (contador_id, tipo) values ($1, 'suma')`, [K]); // BOT-4 no participa
await falla(4, `insert into contador_participantes (contador_id, usuario_id) values ($1, $2)`, [K, U(4)]); // cerrada
await falla(3, `insert into contador_participantes (contador_id, usuario_id) values ($1, $2)`, [K, U(4)]); // no mete a otros
await como(2, `update contadores set abierta = true where id = $1`, [K]);
await como(4, `insert into contador_participantes (contador_id, usuario_id) values ($1, $2)`, [K, U(4)]); // "Unirme"
await suma(4); await suma(4);
await suma(2, U(3)); // el creador corrige
await assert.rejects(() => suma(1, U(4)), /Solo puedes sumarte a ti|security policy/); // ni el admin suma a otro
await suma(2, U(4)); // quien la creo, si ...
const ultima = (await db.query(`select id from contador_entradas where contador_id = $1 and para = $2 order by creado_en desc limit 1`, [K, U(4)])).rows[0].id;
await falla(4, `insert into contador_entradas (contador_id, tipo) values ($1, 'resta')`, [K]); // no hay restas: se quita un +1
assert.equal((await como(3, `delete from contador_entradas where id = $1 returning id`, [ultima])).length, 0, 'BOT-3 no quita lo de BOT-4');
assert.equal((await como(1, `delete from contador_entradas where id = $1 returning id`, [ultima])).length, 0);
assert.equal((await como(2, `delete from contador_entradas where id = $1 returning id`, [ultima])).length, 1); // ... y quita
const mia = (await db.query(`select id from contador_entradas where contador_id = $1 and para = $2 order by creado_en desc limit 1`, [K, U(4)])).rows[0].id;
assert.equal((await como(4, `delete from contador_entradas where id = $1 returning id`, [mia])).length, 1); // BOT-4 quita su ultimo +1
assert.equal((await suma(3))[0].valor, 3);
await falla(3, `update contador_entradas set para = $2 where contador_id = $1`, [K, U(2)]);
assert.equal((await como(3, `delete from contador_entradas where contador_id = $1 and para = $2 returning id`, [K, U(4)])).length, 0, 'BOT-3 no borra lo de BOT-4');
assert.equal((await uno('select valor from contadores where id = $1', [K])).valor, 4);
const est = (await como(3, 'select competiciones_estado() e'))[0].e[K];
assert.deepEqual(est.participantes.map((p) => [p.usuario, p.total]), [[U(3), 3], [U(4), 1], [U(2), 0]].sort((a, b) => b[1] - a[1]));

// Noche de 18:00 a 08:00 en Madrid (diciembre, UTC+1).
const per = async (modo, i, f, t) => (await uno(`select competicion_periodo($1, $2, $3, 'Europe/Madrid', $4::timestamptz)::text p`, [modo, i, f, t])).p;
assert.equal(await per('noche', 1080, 480, '2026-12-15T18:30:00Z'), '2026-12-15'); // 19:30
assert.equal(await per('noche', 1080, 480, '2026-12-16T01:00:00Z'), '2026-12-15'); // 02:00 del dia siguiente
assert.equal(await per('noche', 1080, 480, '2026-12-16T06:59:00Z'), '2026-12-15'); // 07:59
assert.equal(await per('noche', 1080, 480, '2026-12-16T07:00:00Z'), null); // 08:00, ya no
assert.equal(await per('noche', 1080, 480, '2026-12-15T16:59:00Z'), null); // 17:59
assert.equal(await per('noche', 600, 840, '2026-12-15T10:00:00Z'), '2026-12-15'); // franja de 10 a 14
assert.equal(await per('dia', 1080, 480, '2026-12-15T23:30:00Z'), '2026-12-16'); // 00:30 ya es otro dia
assert.equal(await per('ninguno', 1080, 480, '2026-12-15T20:00:00Z'), null);
assert.equal((await uno(`select competicion_fin('noche', 1080, 480, 'Europe/Madrid', '2026-12-15') t`)).t.toISOString(), '2026-12-16T07:00:00.000Z');

// Ganador de una noche ya terminada: se mueven sus sumas a una noche pasada.
await db.query(`update contador_entradas set periodo = '2026-12-01', periodo_fin = '2026-12-02T07:00:00Z' where contador_id = $1 and tipo in ('suma', 'resta')`, [K]);
const g = (await como(4, 'select competiciones_estado() e'))[0].e[K].ganadores;
assert.deepEqual(g.map((x) => [x.periodo, x.usuario, x.n]), [['2026-12-01', U(3), 3]]);
assert.deepEqual(g[0].usuarios, [U(3)]);

// Anotar tarde. Noche de 24 h que se ha cerrado hace 2: el margen (24 por defecto) sigue abierto.
const T = '20000000-0000-0000-0000-000000000002';
await como(2, `select guardar_contador($1::jsonb, '[]')`, [JSON.stringify({ id: T, titulo: 'Tarde', tipo: 'competicion', color_fondo: '#2A2A2E', color_numero: '#FFD84D',
  tipografia: 'cartel', visibilidad: 'grupo', grupo_permiso: 'ver', abierta: true, zona: 'UTC', participantes: [U(2), U(3), U(4)] })]);
assert.equal((await uno('select margen_horas from contadores where id = $1', [T])).margen_horas, 24);
const ahora = new Date(), min = ahora.getUTCHours() * 60 + ahora.getUTCMinutes(), corte = (min - 120 + 1440) % 1440;
await db.query(`update contadores set periodo_inicio = $2, periodo_fin = $2, creado_en = now() - interval '10 days' where id = $1`, [T, corte]);
const estado = async (n = 3) => (await como(n, 'select competiciones_estado() e'))[0].e[T];
let e = await estado();
assert.equal(e.tardias.length, 1);
const noche = e.tardias[0].clave, tarde = (n, m, x = noche, nota = null) => como(n, 'select contador_anotar_tarde($1, $2, $3, $4) id', [T, x, m, nota]).then((r) => r[0].id);
const m1 = (corte + 60) % 1440;
await como(3, `insert into contador_entradas (contador_id, tipo) values ($1, 'suma')`, [T]); // una de la noche en curso
const t1 = await tarde(3, m1, noche, 'Se me paso'), t2 = await tarde(3, m1);
await tarde(4, m1);
e = await estado();
const de = (u) => e.participantes.find((p) => p.usuario === u);
assert.deepEqual([de(U(3)).total, de(U(3)).actual, de(U(4)).total, de(U(4)).actual], [3, 1, 1, 0], 'cuenta en el historico y no en la noche en curso');
assert.deepEqual([e.ganadores[0].periodo, e.ganadores[0].usuarios, e.ganadores[0].n, e.ganadores[0].provisional], [noche, [U(3)], 2, true]);
const filas = (await db.query('select id, valor, tarde, texto, periodo::text p, anotado_en > creado_en despues from contador_entradas where contador_id = $1 and para = $2 order by creado_en', [T, U(3)])).rows;
assert.deepEqual(filas.map((f) => [f.valor, f.tarde]), [[1, true], [2, true], [3, false]], 'se cuelan en su sitio');
assert.deepEqual([filas[0].id, filas[0].texto, filas[0].p, filas[0].despues], [t1, 'Se me paso', noche, true]);
// Repetir la misma peticion no la apunta dos veces
await como(3, 'select contador_anotar_tarde($1, $2, $3, null, null, $4)', [T, noche, m1, t2]);
assert.equal((await db.query('select count(*)::int n from contador_entradas where contador_id = $1', [T])).rows[0].n, 4);
// Empate: salen todos
await tarde(4, m1);
e = await estado();
assert.deepEqual([...e.ganadores[0].usuarios].sort(), [U(3), U(4)]);
// La borra quien la anoto, y nadie mas (ni otro participante ni el admin)
assert.equal((await como(4, 'delete from contador_entradas where id = $1 returning id', [t1])).length, 0);
assert.equal((await como(1, 'delete from contador_entradas where id = $1 returning id', [t1])).length, 0);
assert.equal((await como(3, 'delete from contador_entradas where id = $1 returning id', [t1])).length, 1);
assert.deepEqual((await db.query('select valor from contador_entradas where contador_id = $1 and para = $2 order by creado_en', [T, U(3)])).rows.map((r) => r.valor), [1, 2]);
// Lo que no vale: quien no participa, otra noche, la hora suelta, y colarse por la tabla
await falla(1, 'select contador_anotar_tarde($1, $2, $3)', [T, noche, m1]);
await falla(3, 'select contador_anotar_tarde($1, $2::date - 1, $3)', [T, noche, m1]);
await falla(3, 'select contador_anotar_tarde($1, $2, 1440)', [T, noche]);
await falla(3, `insert into contador_entradas (contador_id, tipo, tarde) values ($1, 'suma', true)`, [T]);
await falla(3, `insert into contador_entradas (contador_id, tipo, creado_en) values ($1, 'suma', now() - interval '1 day')`, [T]);
await falla(3, `update contador_entradas set tarde = false where contador_id = $1`, [T]);
// Se acaba el plazo (margen de 1 hora) y sin margen: el ganador deja de ser provisional
for (const h of [1, 0]) {
  await como(2, 'update contadores set margen_horas = $2 where id = $1', [T, h]);
  await falla(3, 'select contador_anotar_tarde($1, $2, $3)', [T, noche, m1]);
  e = await estado();
  assert.equal(e.tardias.length, 0); assert.equal(e.ganadores[0].provisional, false);
}
await como(2, 'update contadores set margen_horas = 3 where id = $1', [T]);
await tarde(3, m1);
// Hora fuera de la franja: noche de 2 horas cerrada hace 2
await db.query('update contador_entradas set periodo = null, periodo_fin = null where contador_id = $1', [T]);
await db.query('update contadores set periodo_inicio = $2 where id = $1', [T, (corte - 120 + 1440) % 1440]);
e = await estado();
await falla(3, 'select contador_anotar_tarde($1, $2, $3)', [T, e.tardias[0].clave, (corte + 30) % 1440]);
await tarde(3, (corte - 30 + 1440) % 1440, e.tardias[0].clave);
console.log('Competiciones correcto');
