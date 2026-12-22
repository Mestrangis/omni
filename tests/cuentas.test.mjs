// Cuentas en un Postgres en memoria: centimos, reparto, saldos, como saldar, permisos y avisos.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { comoSaldar } from '../web/js/tools/cuentas/saldar.js';

// Como saldar, contra una busqueda a lo bruto --------------------------------
const aplicar = (s, t) => {
  const m = new Map(s.map((x) => [x.usuario, x.saldo]));
  for (const x of t) { assert(x.importe > 0 && Number.isInteger(x.importe)); m.set(x.de, m.get(x.de) + x.importe); m.set(x.a, m.get(x.a) - x.importe); }
  return [...m.values()];
};
function minimo(v) {
  v = v.filter(Boolean);
  if (!v.length) return 0;
  let r = Infinity;
  const [x, ...o] = v;
  o.forEach((y, i) => { if (x * y < 0) { const n = [...o]; n[i] = x + y; r = Math.min(r, 1 + minimo(n)); } });
  return r;
}
const casos = [[], [0, 0], [500, -500], [1000, -300, -700], [5, 5, -4, -6], [300, 400, 500, -700, -500], [6, 4, 10, -3, -7, -5, -5], [7, 3, 11, -5, -5, -8, -3], [1, 2, -3, 10, -4, -6]];
for (let i = 0; i < 400; i++) {
  const v = Array.from({ length: 1 + (i % 7) }, (_, k) => ((i * 7919 + k * k * 104729 + k * 31) % 25) - 12);
  casos.push([...v, -v.reduce((a, b) => a + b, 0)]);
}
for (const v of casos) {
  const s = v.map((saldo, i) => ({ usuario: `u${i}`, saldo })), t = comoSaldar(s);
  assert(aplicar(s, t).every((x) => x === 0), JSON.stringify(v));
  assert.equal(t.length, minimo(v), JSON.stringify([v, t]));
  assert.deepEqual(comoSaldar([...s].reverse()), t);
}
{
  const v = Array.from({ length: 19 }, (_, i) => (i % 2 ? -1 : 1) * (1009 + i * i * 37));
  v.push(-v.reduce((a, b) => a + b, 0));
  const s = v.map((saldo, i) => ({ usuario: `u${i}`, saldo })), t0 = performance.now(), t = comoSaldar(s);
  console.log(`20 personas: ${t.length} transferencias en ${Math.round(performance.now() - t0)} ms`);
  assert(aplicar(s, t).every((x) => x === 0) && t.length <= 19);
}

const db = new PGlite({ extensions: { pgcrypto, fuzzystrmatch } });
await db.exec(`create schema auth; create schema extensions;
  create role anon; create role authenticated; create role service_role bypassrls;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public, extensions to anon, authenticated, service_role;
  create publication supabase_realtime;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;
async function como(n, sql, p, rol = 'authenticated') {
  await db.exec(`set role ${rol}; select set_config('app.uid', '${n ? U(n) : ''}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); }
}
const falla = (n, sql, p, re, rol) => assert.rejects(() => como(n, sql, p, rol), re, sql);
for (const [n, x] of [[1, 'PRUEBA-1'], [2, 'PRUEBA-2'], [3, 'PRUEBA-3'], [4, 'PRUEBA-4'], [5, 'PRUEBA-5']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
}
const grupo = (n, d) => como(n, 'select cuentas_grupo_guardar($1) r', [JSON.stringify(d)]).then((r) => r[0].r);
const gasto = (n, g, importe, pagador, modo, rep, o = {}) => como(n, 'select cuentas_gasto_guardar($1, $2) r', [g, JSON.stringify({ concepto: 'Cena', importe, pagador: U(pagador), fecha: '2026-12-18', modo,
  reparto: (Array.isArray(rep) ? rep.map((u) => [u]) : Object.entries(rep)).map(([u, valor]) => ({ usuario: U(u), valor })), ...o })]).then((r) => r[0].r);
const saldos = async (n, g) => Object.fromEntries((await como(n, 'select usuario, saldo::int from cuentas_saldos($1)', [g])).map((r) => [+r.usuario.at(-1), r.saldo]));
const partes = async (id) => (await db.query('select importe from cuentas_reparto where gasto_id = $1 order by usuario_id', [id])).rows.map((r) => r.importe);
const suma = (l) => l.reduce((a, b) => a + b, 0);

// El admin (PRUEBA-1, 1) no esta en este grupo -------------------------------
const G = await grupo(2, { nombre: 'Viaje a Gijón', miembros: [U(3), U(4)] });
const a = await gasto(2, G, 1000, 2, 'igual', [2, 3, 4]), antes = await partes(a);
assert.deepEqual([...antes].sort(), [333, 333, 334]);
await gasto(2, G, 1000, 2, 'igual', [4, 3, 2], { id: a });
assert.deepEqual(await partes(a), antes); // el centimo no cambia de persona al editar ni al cambiar el orden
const b = await partes(await gasto(3, G, 1001, 3, 'partes', { 2: 2, 3: 1 }));
assert.equal(suma(b), 1001); assert([667, 668].includes(b[0]));
assert.deepEqual(await partes(await gasto(4, G, 500, 4, 'exacto', { 2: 123, 4: 377 })), [123, 377]);
assert.equal(suma(await partes(await gasto(4, G, 1, 4, 'igual', [2, 3, 4]))), 1);
assert.equal(suma(Object.values(await saldos(2, G))), 0);
const malo = (d) => falla(2, 'select cuentas_gasto_guardar($1, $2)', [G, JSON.stringify({ concepto: 'x', importe: 500, pagador: U(2), fecha: '2026-12-18', modo: 'igual', reparto: [{ usuario: U(2) }], ...d[0] })], d[1]);
for (const d of [[{ importe: 10.5 }, /importe/], [{ importe: 0 }, /importe/], [{ importe: -5 }, /importe/], [{ pagador: U(1) }, /del grupo/], [{ reparto: [{ usuario: U(1) }] }, /del grupo/], [{ reparto: [] }, /entre quiénes/],
  [{ reparto: [{ usuario: U(2) }, { usuario: U(2) }] }, /repetido/], [{ concepto: ' ' }, /en qué/], [{ modo: 'otro' }, /cómo/], [{ modo: 'exacto', reparto: [{ usuario: U(2), valor: 499 }] }, /suma 4,99 € y el gasto es de 5,00 €/],
  [{ modo: 'exacto', reparto: [{ usuario: U(2), valor: 600 }, { usuario: U(3), valor: -100 }] }, /no es válido/], [{ modo: 'partes', reparto: [{ usuario: U(2), valor: 1.5 }] }, /no es válido/]]) await malo(d);
const H = await grupo(1, { nombre: 'Reparto', miembros: [U(2), U(3), U(4)] });
for (const [imp, k] of [[9999999, 3], [100, 3], [2, 4], [777, 2], [1003, 4]]) {
  const p = await partes(await gasto(1, H, imp, 1, 'igual', [1, 2, 3, 4].slice(0, k)));
  assert.equal(suma(p), imp); assert(Math.max(...p) - Math.min(...p) <= 1);
}

{ const d = (await como(2, 'select cuentas_detalle($1) r', [G]))[0].r; assert.equal(d.gastos.length, 4); assert(d.gastos.every((k) => suma(k.reparto.map((r) => r.importe)) === k.importe)); }

// Permisos: quien no esta no ve ni toca nada; tampoco el admin, ni sin sesion
for (const n of [1, 5]) {
  for (const t of ['cuentas_grupos where id = $1', 'cuentas_miembros where grupo_id = $1', 'cuentas_gastos where grupo_id = $1', 'cuentas_reparto where grupo_id = $1', 'cuentas_pagos where grupo_id = $1', 'cuentas_saldos($1)', 'avisos where origen = $1'])
    assert.equal((await como(n, `select * from ${t}`, [G])).length, 0, t);
  assert(!JSON.stringify((await como(n, 'select cuentas_resumen() r'))[0].r).includes(G));
  assert.equal((await como(n, 'select cuentas_detalle($1) r', [G]))[0].r, null);
  await falla(n, 'select cuentas_grupo_borrar($1)', [G], /no estás/);
  await falla(n, 'select cuentas_gasto_borrar($1)', [a], /no existe/);
  await falla(n, 'select cuentas_grupo_guardar($1)', [JSON.stringify({ id: G, nombre: 'Mío', miembros: [U(n), U(2)] })], /no estás/);
  await assert.rejects(() => gasto(n, G, 100, 2, 'igual', [2]), /no estás/);
  await falla(n, 'select cuentas_pagar($1, $2, $3, 1)', [G, U(n), U(2)], /no estás/);
}
await falla(0, 'select * from cuentas_grupos', [], /permission/, 'anon');
await falla(0, 'select cuentas_resumen()', [], /permission/, 'anon');
await falla(2, "select avisar(array[$1]::uuid[], 'cuentas-grupo', 'a', 'b', '#/x', $1)", [U(3)], /permission/);
await falla(2, 'update cuentas_gastos set importe = 1', [], /permission/);
// Editar y borrar: solo quien lo creo
await assert.rejects(() => gasto(3, G, 900, 2, 'igual', [2, 3], { id: a }), /Solo quien/);
await falla(3, 'select cuentas_gasto_borrar($1)', [a], /Solo quien/);
await falla(3, 'select cuentas_grupo_borrar($1)', [G], /Solo quien/);
const C = await grupo(2, { nombre: 'Cena', miembros: [U(1), U(3)] }), c1 = await gasto(3, C, 900, 3, 'igual', [1, 2, 3]);
await assert.rejects(() => gasto(1, C, 1200, 3, 'igual', [1, 2, 3], { id: c1 }), /Solo quien/); // ni el admin
await gasto(3, C, 1200, 3, 'igual', [1, 2, 3], { id: c1 });
assert.deepEqual(await saldos(1, C), { 1: -400, 2: -400, 3: 800 });
await falla(2, 'select cuentas_grupo_guardar($1)', [JSON.stringify({ id: C, nombre: 'Cena', miembros: [U(1), U(2)] })], /PRUEBA-3 ya tiene gastos/);

// Saldar: solo los implicados, nunca de mas, y al acabar todos a 0
const plan = comoSaldar(Object.entries(await saldos(2, C)).map(([u, saldo]) => ({ usuario: U(u), saldo })));
assert.equal(plan.length, 2);
await falla(2, 'select cuentas_pagar($1, $2, $3, 400)', [C, U(1), U(3)], /quien paga o quien recibe/);
await falla(1, 'select cuentas_pagar($1, $2, $3, 401)', [C, U(1), U(3)], /han cambiado/);
const pago = (await como(1, 'select cuentas_pagar($1, $2, $3, 400) r', [C, U(1), U(3)]))[0].r;
await falla(3, 'select cuentas_pagar($1, $2, $3, 400)', [C, U(1), U(3)], /han cambiado/); // marcada por los dos: cuenta una
await como(3, 'select cuentas_pagar($1, $2, $3, 400)', [C, U(2), U(3)]); // la marca quien recibe
assert.deepEqual(await saldos(1, C), { 1: 0, 2: 0, 3: 0 });
await falla(2, 'select cuentas_pago_borrar($1)', [pago], /Solo quien/);
await como(1, 'select cuentas_pago_borrar($1)', [pago]);
assert.deepEqual(await saldos(1, C), { 1: -400, 2: 0, 3: 400 });

// Avisos: a quien toca, nunca a uno mismo, y los apagados no llegan
const avisos = async (n, g) => (await como(n, 'select tipo from avisos where origen = $1 order by id', [g])).map((r) => r.tipo.slice(8));
assert.deepEqual(await avisos(1, C), ['grupo', 'gasto']);
assert.deepEqual(await avisos(2, C), ['gasto', 'pago']);
assert.deepEqual(await avisos(3, C), ['grupo']); // el del pago deshecho se quita
await como(1, "select avisos_ajustar('cuentas-gasto', false)"); await gasto(2, C, 300, 2, 'igual', [1, 2]);
assert.deepEqual(await avisos(1, C), ['grupo', 'gasto']);
await como(1, "select avisos_ajustar('cuentas-gasto', true)"); await gasto(2, C, 300, 2, 'igual', [1, 2]);
assert.deepEqual(await avisos(1, C), ['grupo', 'gasto', 'gasto']);
await como(1, 'select avisos_ver($1)', [C]);
assert.equal((await como(1, 'select * from avisos where not visto and origen = $1', [C])).length, 0);
assert.equal((await db.query('select count(*)::int n from avisos where not visto and origen = $1', [C])).rows[0].n, 3);
// Al quitar a alguien sin gastos deja de ver el grupo y sus avisos
const D = await grupo(2, { nombre: 'Regalo', miembros: [U(3), U(5)] });
assert.deepEqual(await avisos(5, D), ['grupo']);
await grupo(2, { id: D, nombre: 'Regalo', miembros: [U(2), U(3)] });
assert.deepEqual(await avisos(5, D), []); assert.equal((await como(5, 'select * from cuentas_grupos')).length, 0);
// Borrar a una persona no cambia las cuentas de los demas
const previo = await saldos(2, C);
await db.query('delete from auth.users where id = $1', [U(3)]);
assert.deepEqual(await saldos(2, C), previo);
await como(2, 'select cuentas_grupo_borrar($1)', [C]);
assert.equal((await db.query('select count(*)::int n from cuentas_gastos where grupo_id = $1', [C])).rows[0].n, 0);
console.log('Cuentas: todo bien');
