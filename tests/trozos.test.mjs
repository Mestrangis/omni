// Solo viaja lo que cambia (copias por trozos) y lo de las tier lists: votar, anadir, quitar, deshacer y recuperar.
// El codigo de la app (core/copia.js y tierlists/datos.js) es el de verdad, con la red cambiada por la base de prueba.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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
const como = (n, sql, p) => db.transaction(async (t) => { await t.query("select set_config('app.uid', $1, true)", [U(n)]); await t.exec('set local role authenticated'); return (await t.query(sql, p)).rows; });
const v = async (n, sql, p) => Object.values((await como(n, sql, p))[0] ?? {})[0];
const J = JSON.stringify;
for (const n of [1, 2, 3, 4]) { await db.query('insert into auth.users values ($1)', [U(n)]); await db.query('insert into usuarios (id, nombre, es_admin) values ($1, $2, $3)', [U(n), `BOT-${n}`, n === 1]); }

// La app de cada persona: los mismos ficheros, con otra red y sin guardar en disco.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trozos-'));
const red = { bytes: 0, van: [] };
globalThis.red = red; globalThis.addEventListener ??= () => {};
async function app(n) {
  const c = path.join(tmp, String(n)); fs.mkdirSync(c);
  globalThis[`rpc${n}`] = async (f, d = {}) => {
    red.van.push(f);
    const r = await v(n, `select ${f}(${Object.keys(d).map((k, i) => `${k} => $${i + 1}`)})`, Object.values(d).map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? J(x) : Array.isArray(x) && f === 'tier_anadir' ? J(x) : x)));
    red.bytes += J(r ?? null).length; return r;
  };
  fs.writeFileSync(path.join(c, 'falso.mjs'), `
    export const sb = { rpc: (f, d) => () => rpc${n}(f, d) }, pedir = (f) => f(), miId = () => '${U(n)}', mensaje = (e) => e.message;
    export const canales = new Map(), escuchar = (k, t, f, o) => { canales.set(k, { f, o }); return () => canales.delete(k); };
    const m = new Map(); export const leer = async (k) => structuredClone(m.get(k)), guardar = async (k, v) => { if (v == null) m.delete(k); else m.set(k, structuredClone(v)); }, claves = async () => [...m.keys()], vaciar = async () => m.clear();
    export const borrarFotos = async () => {}, vaciarFotos = borrarFotos, sinTamano = (x) => x, persona = () => null, diaCorto = String, hora = String, alCambiarPlano = () => {}, falta = () => 0, retraso = (n, a) => a;`);
  const pon = (de, a) => fs.writeFileSync(path.join(c, a), fs.readFileSync(de, 'utf8').replace(/from '[^']*\/([a-z]+)\.js'/g, (_, x) => `from './${x === 'copia' ? 'copia' : 'falso'}.mjs'`));
  pon('web/js/core/copia.js', 'copia.mjs'); pon('web/js/tools/tierlists/datos.js', 'datos.mjs');
  const [copia, datos, falso] = await Promise.all(['copia', 'datos', 'falso'].map((x) => import(pathToFileURL(path.join(c, `${x}.mjs`)))));
  return { copia, datos, canales: falso.canales, falso };
}
const gasta = async (f) => { red.bytes = 0; red.van = []; await f(); return { bytes: red.bytes, van: red.van.join(' ') }; };
const A = await app(1), B = await app(2), C = await app(3);

// 1. Por trozos ----------------------------------------------------------------------------------------------------------------
const entera = async (n, k) => (await v(n, 'select copias($1::jsonb)', [J({ [k]: null })]))[k].v;
for (let i = 0; i < 40; i++) await como(1, "insert into azar_listas (nombre, visibilidad, opciones) values ($1, 'grupo', $2)", [`Lista ${i}`, J([{ texto: 'uno' }, { texto: 'dos' }])]).catch(() => {});
const vista = {};
for (const k of ['gente', 'contadores', 'porras', 'encuestas', 'encuestas-80', 'cuentas', 'tierlists2', 'piques', 'capsulas', 'azar-listas', 'bingo', 'bingo-ideas', 'juegos', 'juegos-salas']) {
  vista[k] = await A.copia.traer(k); assert.deepEqual(vista[k], await entera(1, k), `${k}: rehecha, igual que entera`);
  assert.equal(await A.copia.traer(k), undefined, `${k}: sin cambios, nada`);
  A.copia.tocada(k); const g = await gasta(async () => assert.deepEqual(await A.copia.traer(k), vista[k], `${k}: tocada, se rehace`)); assert.ok(g.bytes < 120, `${k}: y sin bajarla (${g.bytes})`);
}
await db.query("update usuarios set nombre = 'BOT-4b' where id = $1", [U(4)]);
let g = await gasta(async () => { const l = await A.copia.traer('gente'); assert.deepEqual(l, await entera(1, 'gente')); }); assert.ok(g.bytes < J(vista.gente).length, 'solo la persona que cambia');
// Tocar lo que se entrega no estropea lo guardado.
A.copia.tocada('gente'); const suelta = await A.copia.traer('gente'); suelta[0].nombre = 'x'; suelta.length = 1; A.copia.tocada('gente'); assert.deepEqual(await A.copia.traer('gente'), await entera(1, 'gente'));
// Valores raros: campos que cambian de tipo, desaparecen, se repiten o van vacios.
const T = async (x, tiene) => (await db.query('select copia_trozos($1, $2) r', [J(x), tiene && J(tiene)])).rows[0].r;
const pasos = [{ a: [1, 1, null, { b: [2] }], o: { x: 1, y: null }, s: 'hola', z: null }, { a: [], o: {}, s: 5 }, { a: { k: [] }, o: [{}], z: [null], n: false }, [1, 'dos', { t: 3 }], [], 'texto', { '': [1], b: 2 }];
let tengo = { c: {}, n: {} };
for (const x of pasos) { const r = await T(x, tengo.c), c = { ...tengo.c, ...r.c }; for (const k in c) if (c[k] == null) delete c[k]; tengo = { c, n: { ...tengo.n, ...r.n } }; if (!(x && typeof x === 'object' && '' in x)) assert.deepEqual(A.copia.rehacer(tengo), x); }
assert.deepEqual(await T([1], { '': 5 }), await T([1], null), 'huellas que no valen: entera');
// Las versiones anteriores de la app siguen recibiendo lo suyo.
const vieja = (await v(1, 'select copias($1::jsonb)', [J({ gente: null })])).gente; assert.ok('v' in vieja && !('c' in vieja)); assert.deepEqual((await v(1, 'select copias($1::jsonb)', [J({ gente: vieja.h })])).gente, { h: vieja.h });

// 2. Tier lists ----------------------------------------------------------------------------------------------------------------
const nueva = (d) => v(1, 'select tier_guardar($1)', [J({ titulo: 'Prueba', abierta: true, ver_otros: 'siempre', niveles: ['S', 'A', 'B', 'C'].map((nombre) => ({ nombre, color: '#FF7F7F' })), elementos: Array.from({ length: 30 }, (_, i) => ({ nombre: `E${i}` })), ...d })]);
const p = await nueva(), todos = [A, B, C];
for (const x of todos) { await x.datos.cargarCache(p); await x.datos.refrescar(); await x.datos.refrescarDetalle(p); x.datos.enDirecto(p); }
const d0 = A.datos.detalle(p), N = d0.niveles.map((x) => x.id), E = d0.elementos.map((x) => x.id);
const azar = (s) => { const r = {}; E.forEach((e, i) => (r[N[(i * s + s) % 4]] ??= []).push(e)); return r; };
// Lo que ensena la app es lo mismo que daba el servidor antes (tier_detalle sigue sirviendo a las versiones viejas).
const orden = (l) => l.map((x) => `${x.u} ${x.e} ${x.n}`).sort();
async function igual(x, n, que) {
  const s = await v(n, 'select tier_detalle($1)', [p]), d = x.datos.detalle(p);
  assert.deepEqual({ ...d, votos: orden(d.votos) }, { ...s, votos: orden(s.votos) }, que);
  for (const u of s.enviados) assert.deepEqual(x.datos.version(d, u), x.datos.version(s, u), `${que}: orden dentro de cada tier`);
  const r = (await v(n, 'select tier_resumen()')).find((t) => t.id === p); assert.deepEqual(x.datos.todas().find((t) => t.id === p), r, `${que}: y su resumen`);
}
const esperar = async (f) => { for (let i = 0; i < 300 && !f(); i++) await new Promise((ok) => setTimeout(ok, 10)); assert.ok(f()); };
for (const [i, x] of todos.entries()) { x.datos.ponerMia(p, azar(i + 1)); await esperar(() => x.datos.estadoGuardado(p) === 'Guardado'); await x.datos.enviar(p); }
for (const [i, x] of todos.entries()) { await x.datos.refrescarDetalle(p); await igual(x, i + 1, `persona ${i + 1}`); }

// Votar: quien vota no pide nada, y a los demas les baja solo ese voto.
const completo = J(await v(1, 'select tier_detalle($1)', [p])).length;
g = await gasta(async () => { A.datos.ponerMia(p, A.datos.mover(A.datos.mia(A.datos.detalle(p)), E[0], N[3])); await esperar(() => A.datos.estadoGuardado(p) === 'Guardado'); });
assert.equal(g.van, 'tier_version_guardar', 'solo se manda el voto'); await igual(A, 1, 'tras votar, sin preguntar');
g = await gasta(() => B.datos.refrescarDetalle(p)); assert.ok(g.bytes < completo / 6, `los demas, solo el cambio: ${g.bytes} de ${completo}`); await igual(B, 2, 'los demas');
// Solo se escribe lo que cambia, y votar no toca la plantilla.
const marca = async () => (await db.query('select xmin::text x from tier_plantillas where id = $1', [p])).rows[0].x, filas = async () => (await db.query('select elemento_id e, xmin::text x from tier_votos where usuario_id = $1', [U(1)])).rows;
const m0 = await marca(), f0 = await filas(); const mia = A.datos.mia(A.datos.detalle(p));
await como(1, 'select tier_version_guardar($1, $2)', [p, J(mia)]); assert.deepEqual(await filas(), f0, 'repetirla no escribe nada'); assert.equal(await marca(), m0);
await como(1, 'select tier_version_guardar($1, $2)', [p, J({ ...mia, [N[0]]: [...(mia[N[0]] ?? []), E[1], E[1], 'nada', U(9)], otra: [E[2]] })]); assert.equal((await filas()).filter((x) => x.e === E[1]).length, 1);
await como(1, 'select tier_version_guardar($1, $2)', [p, J(mia)]);

// Anadir varios: una peticion; repetirla no duplica, ni devuelve lo que ya se ha quitado.
const tres = [1, 2, 3].map((i) => ({ clave: A.datos.clave(), nombre: `Nuevo ${i}`, foto_url: null, usuario: null }));
g = await gasta(() => B.datos.anadir(p, tres)); assert.equal(g.van, 'tier_anadir'); await igual(B, 2, 'recien anadidos'); assert.equal(B.datos.detalle(p).elementos.length, 33);
await B.datos.anadir(p, tres); await B.datos.refrescarDetalle(p); assert.equal(B.datos.detalle(p).elementos.length, 33, 'el segundo toque no duplica');
await B.datos.borrarElemento(p, tres[2].clave); await B.datos.anadir(p, tres); await B.datos.refrescarDetalle(p); assert.equal(B.datos.detalle(p).elementos.length, 32); await igual(B, 2, 'sin el quitado');
const uno = [{ clave: B.datos.clave(), nombre: 'BOT-4', foto_url: null, usuario: U(4) }]; await B.datos.anadir(p, uno); await C.datos.anadir(p, [{ ...uno[0], clave: C.datos.clave() }]); await C.datos.refrescarDetalle(p); assert.equal(C.datos.detalle(p).elementos.filter((e) => e.usuario === U(4)).length, 1, 'la misma persona, una vez');

// Quitar: avisa de los votos, se ve al momento, y deshacer lo devuelve todo.
await como(3, "select tier_comentar($1, 'Este', elemento => $2)", [p, E[5]]); await A.datos.refrescarDetalle(p); await igual(A, 1, 'antes de quitar');
const antes = await v(1, 'select tier_detalle($1)', [p]);
assert.equal(await A.datos.votosDe(p, [E[5]]), 3); assert.equal(await v(4, 'select tier_elementos_votos($1, $2)', [p, [E[5]]]), 0, 'a quien no lo puede quitar no se le dice');
g = await gasta(async () => assert.equal(await A.datos.borrarElemento(p, E[5]), 3)); assert.equal(g.van, 'tier_elemento_borrar'); await igual(A, 1, 'quitado, sin preguntar');
assert.equal(await A.datos.borrarElemento(p, E[5]), null, 'dos toques: no pasa nada');
await B.datos.refrescarDetalle(p); await igual(B, 2, 'quitado para los demas');
await assert.rejects(() => como(2, 'select tier_elemento_deshacer($1)', [E[5]]), /Ya no se puede/, 'solo quien lo ha quitado');
await A.datos.deshacerBorrado(p, [E[5]]); await igual(A, 1, 'deshecho'); assert.deepEqual(await v(1, 'select tier_detalle($1)', [p]), antes, 'todo como estaba: votos, orden y comentario');
await B.datos.refrescarDetalle(p); await assert.rejects(() => B.datos.borrarElemento(p, E[6]), /Solo quien lo añadió/); await igual(B, 2, 'si falla, vuelve'); 
await A.datos.borrarElemento(p, E[6]); await db.query("update tier_papelera set borrado_en = now() - interval '3 minutes' where id = $1", [E[6]]); await assert.rejects(() => como(1, 'select tier_elemento_deshacer($1)', [E[6]]), /Ya no se puede/);

// El admin, 7 dias. Solo vuelven los votos de quien sigue en la app.
for (const q of ['select tier_papelera_lista()', `select tier_papelera_recuperar('${E[6]}')`]) await assert.rejects(() => como(2, q), /permiso/);
for (const q of ['select * from tier_papelera', 'select * from tier_avisado', `select tier_papelera_sacar('${E[6]}')`, 'select tier_papelera_vaciar()', `select tier_avisa('${p}')`, `select tier_cuentan('${p}')`]) await assert.rejects(() => como(1, q), /permission denied/, q);
const cub = (await v(1, 'select tier_papelera_lista()')).find((x) => x.id === E[6]); assert.equal(cub.votos, 3); assert.equal(cub.lista, 'Prueba'); assert.equal(cub.por, U(1));
await db.query('delete from tier_envios where usuario_id = $1', [U(3)]); await db.query('delete from usuarios where id = $1', [U(3)]);
assert.deepEqual(await v(1, 'select tier_papelera_recuperar($1)', [E[6]]), { votos: 2, perdidos: 1 }); await assert.rejects(() => como(1, 'select tier_papelera_recuperar($1)', [E[6]]), /ya no se puede/);
await A.datos.refrescar(); await A.datos.refrescarDetalle(p); await igual(A, 1, 'recuperado');
await A.datos.borrarElemento(p, E[7]); await db.query("update tier_papelera set borrado_en = now() - interval '7 days 1 minute' where id = $1", [E[7]]);
assert.ok(!(await v(1, 'select tier_papelera_lista()')).some((x) => x.id === E[7])); await assert.rejects(() => como(1, 'select tier_papelera_recuperar($1)', [E[7]]), /ya no se puede/);
await db.query('select tier_papelera_vaciar()'); assert.equal((await db.query('select 1 from tier_papelera where id = $1', [E[7]])).rows.length, 0);
// Lo quitado desde Editar y desde Moderacion tambien va a la papelera; al borrar la tier list, no queda nada.
const dd = await v(1, 'select tier_detalle($1)', [p]); await como(1, 'select tier_guardar($1)', [J({ ...dd, niveles: dd.niveles, elementos: dd.elementos.filter((e) => e.id !== E[8]), quitar: [E[8]] })]);
await como(1, "select mod_borrar('elemento', $1)", [E[9]]);
const hay = (await v(1, 'select tier_papelera_lista()')).map((x) => x.id); assert.ok(hay.includes(E[8]) && hay.includes(E[9]));
await A.datos.refrescarDetalle(p); await A.datos.deshacerBorrado(p, [E[8]]); await igual(A, 1, 'deshacer lo quitado al editar');
await A.datos.borrar(p); assert.equal((await db.query('select 1 from tier_papelera')).rows.length, 0); assert.equal((await db.query('select 1 from tier_avisado')).rows.length, 0); assert.equal(A.datos.detalle(p), null);
await B.datos.refrescarDetalle(p); assert.equal(B.datos.detalle(p), null, 'y desaparece para los demas');

// Los demas, tapados: ni sus votos ni sus medias.
const q = await nueva({ ver_otros: 'votar' }); const dq = await v(1, 'select tier_ver($1)', [q]), todo = { [dq.niveles[0].id]: dq.elementos.map((e) => e.id) };
await como(1, 'select tier_enviar($1, $2)', [q, J(todo)]); const w = await v(2, 'select tier_ver($1)', [q]); assert.deepEqual([w.votos, w.ve_resto, w.enviados], [{}, false, [U(1)]]);
assert.equal(await v(2, "select tier_oye('tier:' || $1)", [q]), true); const r = await nueva({ visibilidad: 'personas', miembros: [U(2)] }); assert.equal(await v(4, "select tier_oye('tier:' || $1)", [r]), false); assert.equal(await v(4, 'select tier_ver($1)', [r]), null); assert.equal(await v(4, "select tier_oye('otra')"), false);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('ok');
process.exit(0);
