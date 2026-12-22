// Copias de seguridad: ida y vuelta, permisos y avisos.
import assert from 'node:assert/strict';
import { probar } from '../scripts/copias.mjs';
import { readdir } from 'node:fs/promises';
const U = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const f = (await readdir(new URL('../supabase/migrations', import.meta.url))).filter((x) => x.endsWith('.sql'));
const versiones = f.map((x) => ({ version: x.split('_')[0], name: x, statements: null }));
const vacia = { hecha: '', secuencias: {}, tablas: [{ esquema: 'supabase_migrations', tabla: 'schema_migrations', columnas: [['version', 'text'], ['statements', 'text[]'], ['name', 'text']], filas: f.length, suma: '', datos: JSON.stringify(versiones) }] };
const { db } = await probar(vacia), sql = async (q, p) => (await db.query(q, p)).rows;
for (const n of [1, 2]) { await sql('insert into auth.users values ($1)', [U(n)]); await sql('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); }
await sql('update usuarios set es_admin = (id = $1)', [U(1)]);
await sql("select copia_anotar(true, 'a', 10, 5, null)");
assert.equal((await sql("select * from avisos where tipo = 'admin-aviso'")).length, 0, 'una buena no avisa');
await sql('select copias_vigilar()');
assert.equal((await sql("select * from avisos where tipo = 'admin-aviso'")).length, 0, 'con una reciente no avisa');
await sql("select copia_anotar(false, null, null, null, 'x')");
assert.deepEqual((await sql("select usuario from avisos where tipo = 'admin-aviso'")).map((x) => x.usuario), [U(1)], 'el fallo le llega solo al admin');
await sql("update copias_hechas set en = now() - interval '40 hours' where ok");
await sql('select copias_vigilar()'); await sql('select copias_vigilar()');
assert.equal((await sql("select * from avisos where titulo = 'Faltan copias de seguridad'")).length, 1, 'uno al dia');
for (const r of ['anon', 'authenticated']) for (const q of ['select copia_datos()', "select copia_anotar(true, '', 1, 1, '')", 'select copias_vigilar()', 'select * from copias_hechas']) {
  await db.exec(`set role ${r}`); await assert.rejects(() => sql(q), /permission denied/, `${r}: ${q}`); await db.exec('reset role');
}
const c = (await sql('select copia_datos() c'))[0].c, r = await probar(c);
assert.deepEqual(r.mal, []); assert.equal((await r.db.query('select * from usuarios')).rows.length, 2);
c.tablas.find((t) => t.tabla === 'usuarios').suma = 'otra';
assert.deepEqual((await probar(c)).mal, ['"public"."usuarios"'], 'si algo no cuadra, lo dice');
console.log('copias: bien');
process.exit(0);
