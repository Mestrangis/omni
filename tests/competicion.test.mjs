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
for (const [n, x] of [[1, 'Marcos'], [2, 'Hugo'], [3, 'Dani'], [4, 'Puebla']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
}
// Marcos (1) es el admin. Hugo (2) crea la competicion con Dani (3); Puebla (4) no esta.
await como(2, `select guardar_contador($1::jsonb, '[]')`, [JSON.stringify({ id: K, titulo: 'Cubatas', tipo: 'competicion', color_fondo: '#2A2A2E',
  color_numero: '#FFD84D', tipografia: 'cartel', visibilidad: 'grupo', grupo_permiso: 'ver', abierta: false, participantes: [U(2), U(3)] })]);
const suma = (n, para, tipo = 'suma') => como(n, `insert into contador_entradas (contador_id, tipo${para ? ', para' : ''}) values ($1, $2${para ? ', $3' : ''}) returning valor, para`, para ? [K, tipo, para] : [K, tipo]);

assert.equal((await suma(3))[0].para, U(3), 'sin "para" se suma a si mismo');
await falla(3, `insert into contador_entradas (contador_id, tipo, para) values ($1, 'suma', $2)`, [K, U(2)]); // Dani no suma a Hugo
await falla(4, `insert into contador_entradas (contador_id, tipo) values ($1, 'suma')`, [K]); // Puebla no participa
await falla(4, `insert into contador_participantes (contador_id, usuario_id) values ($1, $2)`, [K, U(4)]); // cerrada
await falla(3, `insert into contador_participantes (contador_id, usuario_id) values ($1, $2)`, [K, U(4)]); // no mete a otros
await como(2, `update contadores set abierta = true where id = $1`, [K]);
await como(4, `insert into contador_participantes (contador_id, usuario_id) values ($1, $2)`, [K, U(4)]); // "Unirme"
await suma(4); await suma(4);
await suma(2, U(3)); // el creador corrige
await suma(1, U(4)); // el admin corrige (suma) ...
const ultima = (await db.query(`select id from contador_entradas where contador_id = $1 and para = $2 order by creado_en desc limit 1`, [K, U(4)])).rows[0].id;
await falla(4, `insert into contador_entradas (contador_id, tipo) values ($1, 'resta')`, [K]); // no hay restas: se quita un +1
assert.equal((await como(3, `delete from contador_entradas where id = $1 returning id`, [ultima])).length, 0, 'Dani no quita lo de Puebla');
assert.equal((await como(1, `delete from contador_entradas where id = $1 returning id`, [ultima])).length, 1); // ... y quita
const mia = (await db.query(`select id from contador_entradas where contador_id = $1 and para = $2 order by creado_en desc limit 1`, [K, U(4)])).rows[0].id;
assert.equal((await como(4, `delete from contador_entradas where id = $1 returning id`, [mia])).length, 1); // Puebla quita su ultimo +1
assert.equal((await suma(3))[0].valor, 3);
await falla(3, `update contador_entradas set para = $2 where contador_id = $1`, [K, U(2)]);
assert.equal((await como(3, `delete from contador_entradas where contador_id = $1 and para = $2 returning id`, [K, U(4)])).length, 0, 'Dani no borra lo de Puebla');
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
const act = await como(4, `select tipo, autor, valor, periodo_tipo from contadores_actividad where contador_id = $1 and tipo = 'gana'`, [K]);
assert.deepEqual(act, [{ tipo: 'gana', autor: U(3), valor: 3, periodo_tipo: 'noche' }]);
assert.equal((await como(4, `select count(*)::int n from contadores_actividad where contador_id = $1 and tipo = 'suma'`, [K]))[0].n, 0);
console.log('Competiciones correcto');
