// El inicio en una sola peticion y la llegada a una sala: dan lo mismo que las peticiones sueltas y no ensenan nada a quien no debe.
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
async function como(n, sql, p) {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec(`reset role; select set_config('app.uid', '', false)`); }
}
const falla = (n, que, sql, p) => assert.rejects(() => como(n, sql, p), que, sql);
const rpc = async (n, sql, p) => Object.values((await como(n, `select ${sql}`, p))[0])[0];
const entra = async (n) => { await db.query('insert into auth.users values ($1)', [U(n)]); await db.query('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); };
for (const n of [1, 2, 3, 4]) await entra(n);
await db.query('insert into auth.users values ($1)', [U(9)]); // con cuenta pero fuera del grupo

const cierre = new Date(Date.now() + 9e6).toISOString(), porra = (visibilidad) => JSON.stringify({ pregunta: `BOT ${visibilidad}`, tipo: 'opcion', opciones: ['Si', 'No'], cierre, visibilidad });
const grupo = await rpc(1, 'porras_crear($1::jsonb)', [porra('grupo')]).catch((e) => { throw e; });
const cerrada = await rpc(1, 'porras_crear($1::jsonb, $2)', [porra('personas'), [U(2)]]);
await rpc(2, 'encuestas_lista()');
const igual = async (n) => {
  const r = await rpc(n, 'inicio_todo(null, null, true)');
  assert.deepEqual(Object.keys(r).sort(), ['avisos', 'cartas', 'contadores', 'encuestas', 'enlaces', 'gente', 'novedades', 'orden', 'porras', 'push', 'tablon'].sort(), 'no falta ninguna parte');
  for (const [k, f] of [['contadores', 'contadores_todo()'], ['porras', 'porras_todo()'], ['enlaces', 'enlaces_mios()'], ['encuestas', 'encuestas_lista()'], ['tablon', 'cartas_tablon()']]) {
    const limpio = (x) => JSON.parse(JSON.stringify(x, (c, v) => (['t', 'ahora', 'marca'].includes(c) ? undefined : v)));
    assert.deepEqual(limpio(r[k]), limpio(await rpc(n, f)), `${k} de ${n}`);
  }
  assert.deepEqual([...r.novedades].sort(), [...await rpc(n, 'novedades()')].sort());
  assert.equal(r.gente.length, 4);
  return r.porras.porras.map((p) => p.id);
};
assert.equal((await igual(1)).length, 2); assert.equal((await igual(2)).length, 2);
assert.deepEqual(await igual(3), [grupo?.id ?? grupo], 'la de lista cerrada no la ve');
const corto = await rpc(2, 'inicio_todo()'); assert.ok(!('gente' in corto) && !('avisos' in corto), 'solo al abrir la app');
assert.deepEqual(await rpc(9, 'inicio_todo(null, null, true)'), { gente: [] }, 'fuera del grupo no hay nada');
assert.deepEqual(await rpc(9, 'porras_todo()'), { porras: [], apuestas: [], miembros: [] });
await db.exec('set role anon'); await assert.rejects(() => db.query('select inicio_todo()'), /permission/); await assert.rejects(() => db.query('select juegos_sala_llegar(gen_random_uuid())'), /permission/); await db.exec('reset role');
await falla(3, /permission/, `select * from novedades_de('porras')`);

// Llegar a la sala
const s = await rpc(1, 'juegos_sala_abrir($1, $2)', ['sintonia', [U(2)]]);
let r = await rpc(1, 'juegos_sala_llegar($1)', [s]); assert.deepEqual(r.sala.dentro, [U(1)]); assert.equal(r.sala.juego, 'sintonia');
r = await rpc(2, 'juegos_sala_llegar($1)', [s]); assert.deepEqual(r.sala.dentro, [U(1), U(2)], 'la invitada entra');
r = await rpc(3, 'juegos_sala_llegar($1)', [s]); assert.equal(r.sala.dentro.length, 3, 'sin invitar tambien, como con el enlace');
assert.equal((await rpc(3, 'juegos_sala_llegar($1)', [s])).sala.dentro.length, 3, 'llegar dos veces no repite');
assert.ok(!('usadas' in r.sala));
await falla(9, /permiso/, 'select juegos_sala_llegar($1)', [s]);
await db.query("update juegos_salas set estado = 'cerrada' where id = $1", [s]);
assert.equal((await rpc(2, 'juegos_sala_llegar($1)', [s])).sala.estado, 'cerrada', 'cerrada: se dice y no se entra');
await falla(4, /ya no est/, 'select juegos_sala_llegar($1)', [s]);
console.log('inicio: una peticion, bien');
