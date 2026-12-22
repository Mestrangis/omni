// Widgets de Android: favoritas, lo que ve cada uno y el aviso silencioso. node tests/widgets.test.mjs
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

const U = (n) => `00000000-0000-0000-0000-00000000000${n}`, K = (n) => `20000000-0000-0000-0000-00000000000${n}`, D = '30000000-0000-0000-0000-000000000001', C = '40000000-0000-0000-0000-000000000001';
const sql = async (q, p) => (await db.query(q, p)).rows;
async function como(n, q, p) {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(q, p)).rows; } finally { await db.exec('reset role'); }
}
const datos = async (n, ids, cartas = false, disp = null) => (await como(n, 'select widgets_datos($1, $2, $3) r', [ids, cartas, disp]))[0].r;
for (const n of [1, 2, 3]) { await sql('insert into auth.users values ($1)', [U(n)]); await sql('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); }

// Contadores: uno del grupo, uno privado de BOT-2 y una competicion de BOT-1 y BOT-2.
const base = { color_fondo: '#2A2A2E', color_numero: '#FFD84D', tipografia: 'cartel', visibilidad: 'grupo', grupo_permiso: 'sumar', valor_inicial: 3 };
for (const [i, x] of [[1, { titulo: 'Cafés', tipo: 'contador' }], [2, { titulo: 'Mío', tipo: 'contador', visibilidad: 'privado' }], [3, { titulo: 'Cañas', tipo: 'competicion', valor_inicial: 0, participantes: [U(1), U(2)] }]]) {
  await como(2, `select guardar_contador($1::jsonb, '[]')`, [JSON.stringify({ ...base, ...x, id: K(i) })]);
}
const sumar = async (n, k, id, hace = 0) => (await como(n, 'select to_jsonb(contador_sumar($1, $2, $3, null)) r', [k, id, hace]))[0].r;
const de = (r, k) => r.contadores.find((x) => x.id === k);
let r = await datos(2, [K(1), K(2), K(3)]);
assert.equal(r.contadores.length, 3);
assert.equal(r.cartas, null, 'sin carrusel no van las cartas');
r = await datos(1, [K(1), K(2), K(3)]);
assert.equal(de(r, K(2)), undefined, 'uno privado de otro no sale');
assert.equal(de(r, K(3)).suma, true);
assert.equal(de(await datos(3, [K(3)]), K(3)).suma, false, 'quien no participa no tiene +1');

// El +1 repetido (la respuesta se perdio) no cuenta dos veces.
const E = '50000000-0000-0000-0000-000000000001';
await sumar(1, K(1), E); await sumar(1, K(1), E);
assert.equal(de(await datos(1, [K(1)]), K(1)).valor, 4);

// Aviso silencioso: solo mi movil, solo lo que ensena y como mucho uno cada 10 segundos.
await sql(`insert into push_dispositivos (id, usuario, plataforma) values ($1, $2, 'android')`, [D, U(1)]);
await datos(2, [K(1)], false, D);
assert.equal((await sql('select * from widgets_dispositivos')).length, 0, 'el movil es de otro');
await datos(1, [K(1)], false, D);
const tomar = async () => (await sql('select widgets_tomar() r'))[0].r;
assert.deepEqual(await tomar(), { dispositivos: [], esperan: 0 });
await sumar(2, K(3), '50000000-0000-0000-0000-000000000002');
assert.deepEqual(await tomar(), { dispositivos: [], esperan: 0 }, 'ese contador no lo ensena');
await sumar(2, K(1), '50000000-0000-0000-0000-000000000003');
assert.deepEqual(await tomar(), { dispositivos: [D], esperan: 0 });
await sumar(2, K(1), '50000000-0000-0000-0000-000000000004');
assert.deepEqual(await tomar(), { dispositivos: [], esperan: 1 });
await assert.rejects(() => como(1, 'select widgets_tomar()'));
await assert.rejects(() => como(1, 'select * from widgets_dispositivos'));
await datos(1, [], false, D);
assert.equal((await sql('select * from widgets_dispositivos')).length, 0, 'sin widgets, se borra');

// Favoritas: solo de las que tengo, y solo las veo yo.
await como(2, 'select cartas_guardar($1::jsonb)', [JSON.stringify({ id: C, nombre: 'Carta', descripcion: 'x', foto_url: 'https://res.cloudinary.com/a/x.jpg', rareza: 'epica', estadisticas: [], fecha: '2026-11-02T00:30:00Z', lugar: 'Aquí', comunitaria: false, claves: [['fuego']] })]);
await assert.rejects(() => como(1, 'select carta_favorita($1, true)', [C]), /no está en tu colección/);
await como(2, 'select carta_favorita($1, true)', [C]);
assert.deepEqual((await como(2, 'select cartas_novedades(null) r'))[0].r.favoritas, [C]);
assert.deepEqual((await datos(2, [], true)).cartas.map((c) => c.favorita), [true]);
assert.deepEqual((await datos(1, [], true)).cartas, [], 'nada de las que no tengo');
await como(2, 'select carta_favorita($1, false)', [C]);
assert.deepEqual((await como(2, 'select cartas_novedades(null) r'))[0].r.favoritas, []);
console.log('widgets: bien');
