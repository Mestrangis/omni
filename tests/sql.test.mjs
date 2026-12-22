// Prueba las migraciones en un Postgres en memoria, con los roles de Supabase imitados.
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
for (const f of fs.readdirSync('supabase/migrations').sort()) {
  await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));
}

const U = n => `00000000-0000-0000-0000-00000000000${n}`;
const C = n => `10000000-0000-0000-0000-00000000000${n}`;
async function como(n, sql, p) {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); }
}
const falla = (n, sql, p) => assert.rejects(() => como(n, sql, p), undefined, sql);
const uno = async (sql, p) => (await db.query(sql, p)).rows[0];
const val = c => uno('select * from contadores where id = $1', [c]);

for (const [n, x] of [[1, 'PRUEBA-1'], [2, 'PRUEBÁ-2'], [3, 'PRUEBA-3']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
}

// Usuarios y ajustes
assert.deepEqual((await db.query('select nombre_norm, es_admin from usuarios order by id')).rows, [
  { nombre_norm: 'prueba-1', es_admin: true }, { nombre_norm: 'prueba-2', es_admin: false }, { nombre_norm: 'prueba-3', es_admin: false }]);
await falla(2, 'update usuarios set es_admin = true where id = $1', [U(2)]);
await como(2, `update usuarios set nombre = 'Otro' where id = $1`, [U(3)]);
assert.equal((await uno('select nombre from usuarios where id = $1', [U(3)])).nombre, 'PRUEBA-3');
assert.equal((await como(2, 'select * from ajustes')).length, 0);
assert.equal((await como(1, 'select * from ajustes')).length, 1);
await falla(2, 'select * from secretos');
await falla(2, `select apuntar_intento('x', 5, 15)`);

const g = (id, o = {}, m = []) => [JSON.stringify({
  id, titulo: 'T', tipo: 'contador', color_fondo: '#111111', color_numero: '#FFFFFF', tipografia: 'cartel',
  visibilidad: 'grupo', grupo_permiso: 'sumar', valor_inicial: 5, ...o }), JSON.stringify(m)];
const guardar = 'select guardar_contador($1, $2)';
const ap = 'insert into contador_entradas (id, contador_id, tipo, texto) values (gen_random_uuid(), $1, $2, $3) returning *';
const borrar = 'delete from contador_entradas where id = $1';

// Contador: valor cacheado, deshacer y permisos
await como(1, guardar, g(C(1)));
const [e1] = await como(2, ap, [C(1), 'suma', null]);
assert.equal(e1.valor, 6); assert.equal(e1.autor, U(2));
const [e2] = await como(3, ap, [C(1), 'suma', 'hola']);
assert.equal(e2.valor, 7);
await como(3, borrar, [e1.id]);
assert.equal((await val(C(1))).valor, 7, 'una entrada ajena no se borra');
await como(2, borrar, [e1.id]);
assert.equal((await val(C(1))).valor, 6);
assert.equal((await uno('select valor from contador_entradas where id = $1', [e2.id])).valor, 6);
await falla(2, 'update contadores set valor = 99 where id = $1', [C(1)]);
await como(2, `update contadores set titulo = 'robado' where id = $1`, [C(1)]);
assert.equal((await val(C(1))).titulo, 'T');
await como(1, guardar, g(C(1), { valor_inicial: 0, grupo_permiso: 'ver' }));
assert.equal((await val(C(1))).valor, 1);
await falla(2, ap, [C(1), 'suma', null]);
await como(1, ap, [C(1), 'resta', null]);
await falla(1, ap, [C(1), 'resta', null]);

// Personas concretas
await como(1, guardar, g(C(2), { visibilidad: 'personas' }, [{ usuario_id: U(2), permiso: 'ver' }]));
assert.equal((await como(2, 'select id from contadores where id = $1', [C(2)])).length, 1);
assert.equal((await como(3, 'select id from contadores where id = $1', [C(2)])).length, 0);
await falla(2, ap, [C(2), 'suma', null]);
await falla(3, ap, [C(2), 'suma', null]);
await falla(3, 'insert into contador_miembros values ($1, $2, $3)', [C(2), U(3), 'sumar']);

// Privado: ni el admin lo ve
await como(2, guardar, g(C(3), { visibilidad: 'privado' }));
await como(2, ap, [C(3), 'suma', 's']);
assert.equal((await como(1, 'select id from contadores where id = $1', [C(3)])).length, 0);
const act = 'select id from contador_entradas where contador_id = $1';
assert.equal((await como(1, act, [C(3)])).length, 0);

// Tiempo desde: rachas y record
const hace = d => new Date(Date.now() - d * 864e5).toISOString();
await como(1, guardar, g(C(4), { tipo: 'tiempo', desde: hace(10), valor_inicial: 0 }));
const [r1] = await como(2, ap, [C(4), 'reinicio', 'gol']);
assert.equal(Number(r1.racha_segundos), 864000); assert.equal(r1.es_record, true);
const [r2] = await como(2, ap, [C(4), 'reinicio', null]);
assert.equal(r2.es_record, false);
assert.equal(Number((await val(C(4))).record_segundos), 864000);
await falla(2, borrar, [r1.id]);
await como(2, borrar, [r2.id]);
await como(2, borrar, [r1.id]);
const t = await val(C(4));
assert.equal(t.record_segundos, null);
assert.ok(Date.now() - new Date(t.desde) > 9 * 864e5);
await falla(2, ap, [C(4), 'suma', null]);

const [{ s }] = await como(1, `select contador_estadisticas($1, 'Europe/Madrid') s`, [C(1)]);
assert.equal(s.semanas.length, 12);
// Fecha de inicio: la media parte de ella y, si es anterior a la creacion, incluye el valor inicial.
await db.query("update contadores set desde = now() - interval '69 days' where id = $1", [C(1)]);
const antigua = (await como(1, `select contador_estadisticas($1, 'Europe/Madrid') s`, [C(1)]))[0].s;
assert.equal(+antigua.media, Math.round((await val(C(1))).valor) / 10);
 assert.equal(s.semanas[11], 0);
await falla(1, guardar, g(C(5), { imagen_url: 'https://malo.com/x.png' }));

// Desactivado: no ve nada. Borrado: sus privados se van y los del grupo se quedan.
await db.query('update usuarios set activo = false where id = $1', [U(3)]);
assert.equal((await como(3, 'select * from contadores')).length, 0);
assert.equal((await como(3, 'select * from usuarios')).length, 0);
await como(2, guardar, g(C(6)));
await db.query('delete from auth.users where id = $1', [U(2)]);
assert.equal(await val(C(3)), undefined);
assert.equal((await val(C(6))).creador, null);
await como(1, 'delete from contadores where id = $1', [C(6)]);
assert.ok(await val(C(6)), 'sin dueño, solo desde moderacion');
await como(1, "select mod_borrar('contador', $1)", [C(6)]);
assert.equal(await val(C(6)), undefined);
await como(1, 'delete from contadores where id = $1', [C(1)]);
assert.equal(await val(C(1)), undefined);

// Bloqueo por intentos
let w;
for (let i = 0; i < 5; i++) w = (await uno(`select apuntar_intento('n:x', 5, 15) s`)).s;
assert.equal(w, 0);
assert.ok((await uno(`select apuntar_intento('n:x', 5, 15) s`)).s > 800);

console.log('SQL correcto');
