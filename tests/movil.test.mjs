// Lo que se guarda en el movil: se actualiza solo si ha cambiado, no trae nada que no se deba ver y desaparece al perder el acceso.
// Y las salas de Juegos, con todo su contenido preparado al empezar y sin ensenarlo antes de tiempo.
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
const rpc = async (n, sql, p) => Object.values((await como(n, `select ${sql}`, p))[0])[0];
const falla = (n, que, sql, p) => assert.rejects(() => como(n, sql, p), que, sql);
for (const n of [1, 2, 3]) { await db.query('insert into auth.users values ($1)', [U(n)]); await db.query('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); }
await db.query('insert into auth.users values ($1)', [U(9)]); // con cuenta pero fuera del grupo
const copias = (n, pide) => rpc(n, 'copias($1::jsonb)', [JSON.stringify(pide)]);
const una = async (n, k, h = null) => (await copias(n, { [k]: h }))[k];

// 1. Las copias ---------------------------------------------------------------------------------------------------------------
const TODAS = ['gente', 'contadores', 'porras', 'encuestas', 'cuentas', 'tierlists2', 'piques', 'capsulas', 'capsulas-dentro', 'azar-listas', 'bingo', 'bingo-abiertas', 'bingo-ideas', 'juegos', 'juegos-salas', 'bote-diales'];
const g = await rpc(1, 'cuentas_grupo_guardar($1::jsonb)', [JSON.stringify({ nombre: 'BOT viaje', miembros: [U(1), U(2)] })]);
const primera = await copias(1, Object.fromEntries(TODAS.map((k) => [k, null])));
for (const k of TODAS) assert.ok('v' in primera[k] && primera[k].h, `${k} llega entera la primera vez`);
const otra = await copias(1, Object.fromEntries(TODAS.map((k) => [k, primera[k].h])));
for (const k of TODAS) assert.ok(!('v' in otra[k]) && otra[k].h === primera[k].h, `${k} no se repite si no ha cambiado`);
assert.ok(otra.encuestas.t > 0, 'la hora del servidor va siempre');
for (const [k, f] of [['contadores', 'contadores_todo()'], ['porras', 'porras_todo()'], ['cuentas', 'cuentas_resumen()'], ['tierlists2', 'tier_resumen()'], ['juegos', 'juegos_totales()']]) assert.deepEqual(primera[k].v, await rpc(1, f), k);
// Que alguien abra la app no es un cambio; que cambie de nombre, si.
await db.query("update usuarios set ultima_vez = now() + interval '1 hour' where id = $1", [U(2)]);
assert.ok(!('v' in await una(1, 'gente', primera.gente.h)));
await db.query("update usuarios set nombre = 'BOT-2b' where id = $1", [U(2)]);
assert.equal((await una(1, 'gente', primera.gente.h)).v.length, 3);
// En el inicio, igual
let ini = await rpc(1, 'inicio_todo(null, null, true, $1::jsonb)', [JSON.stringify({ contadores: primera.contadores.h, porras: null })]);
assert.ok(!('v' in ini.contadores) && 'v' in ini.porras && 'v' in ini.gente && ini.encuestas.t);

// 2. Quien no debe, no ve; y al perder el acceso, el movil se entera ----------------------------------------------------------
const id = g?.id ?? g, det = await una(2, `cuentas-${id}`);
assert.ok(det.v.gastos); assert.equal((await una(3, `cuentas-${id}`)).v, null, 'no esta en el grupo');
assert.deepEqual((await una(3, 'cuentas')).v, []);
await db.query('delete from cuentas_miembros where grupo_id = $1 and usuario_id = $2', [id, U(2)]);
const fuera = await una(2, `cuentas-${id}`, det.h); assert.ok('v' in fuera && fuera.v === null, 'al quitarle el acceso llega null');
assert.deepEqual((await una(2, 'cuentas')).v, []);
for (const k of ['gente', 'cuentas', 'bingo-ideas', 'tierlists2', 'capsulas-dentro']) assert.ok(!(await una(9, k)).v?.length, `${k}: fuera del grupo, nada`);
assert.deepEqual((await rpc(9, "inicio_todo(null, null, true, '{}')")).gente.v, []);
await falla(1, /fallado/, "select copias('{\"usuarios\": null}')"); await falla(1, /./, "select copias('{\"cuentas-x\": null}')");
await db.exec('set role anon'); for (const f of ["copias('{}')", "una_copia('gente', '')", "juegos_lote_vale('x')"]) await assert.rejects(() => db.query(`select ${f}`), /permission/); await db.exec('reset role');

// Apuestas: las de los demas, solo al cerrar. Capsulas: lo de dentro, solo abierta por mi.
const porra = await rpc(1, 'porras_crear($1::jsonb)', [JSON.stringify({ pregunta: 'BOT', tipo: 'opcion', opciones: ['Si', 'No'], cierre: new Date(Date.now() + 9e6).toISOString(), visibilidad: 'grupo' })]);
await rpc(1, 'porras_apostar(p => $1, opcion => 0)', [porra?.id ?? porra]);
assert.deepEqual((await una(2, 'porras')).v.apuestas, []); assert.equal((await una(1, 'porras')).v.apuestas.length, 1);
await db.query("insert into capsulas (id, autor, abre, aviso_en) values ($1, $2, now() + interval '40 days', now() + interval '40 days')", [U(7), U(1)]).catch((e) => { throw e; });
await db.query("insert into capsulas_contenido (capsula, mensaje) values ($1, 'secreto sellado')", [U(7)]);
for (const n of [1, 2]) { const c = await copias(n, { capsulas: null, 'capsulas-dentro': null }); assert.equal(c.capsulas.v.capsulas.length, 1); assert.ok(!JSON.stringify(c).includes('secreto sellado')); }
// Encuesta anonima: ni quien ha votado ni, si esta tapado, cuantos.
const enc = await rpc(1, 'encuesta_crear($1::jsonb, $2)', [JSON.stringify({ pregunta: 'BOT', opciones: [{ t: 'A' }, { t: 'B' }], anonima: true, visibilidad: 'grupo', ver: 'votar' }), []]);
const e2 = async (n) => (await una(n, 'encuestas')).v.encuestas.find((e) => e.id === (enc?.id ?? enc));
await rpc(2, 'encuesta_votar($1, $2)', [enc?.id ?? enc, [(await e2(2)).opciones[0].id]]);
assert.ok(!JSON.stringify((await e2(1)).opciones).includes(U(2)) && !('n' in (await e2(1)).opciones[0]), 'sin votar no llega el recuento, ni nunca quien');

// 3. El mazo de las salas -----------------------------------------------------------------------------------------------------
const meter = (b, t, extra = null, tono = null) => db.query('insert into juegos_entradas (bote, texto, normal, tono, extra, autor) values ($1, $2, $2, $3, $4, $5)', [b, t, tono, extra, U(1)]);
for (let i = 0; i < 12; i++) { await meter('contesta', `pregunta ${i} {nombre}`); await meter('impostor', `palabra${i}`, { categoria: 'cosas', parecida: `casi${i}` }); await meter('preguntas', `probable ${i}`, null, 'suave'); }
const mazo = async (s) => (await db.query("select valor from juegos_secretos where sala = $1 and ronda = 0 and clave = 'mazo'", [s])).rows[0]?.valor;
const usadas = async (b) => Number((await db.query('select count(*) n from juegos_entradas where bote = $1 and veces > 0', [b])).rows[0].n);
const jugar = (n, s, a, d = {}) => rpc(n, 'juegos_sala_jugar($1, $2, $3::jsonb)', [s, a, JSON.stringify(d)]);
const llega = async (s) => { for (const n of [1, 2, 3]) await rpc(n, 'juegos_sala_llegar($1)', [s]); };
const textos = async (l) => (await db.query('select id, texto from juegos_entradas where id = any ($1)', [l])).rows;

let s = await rpc(1, 'juegos_sala_abrir($1, $2)', ['contesta', [U(2), U(3)]]); await llega(s);
await jugar(1, s, 'opciones', { porPersona: 2 }); let r = await jugar(1, s, 'empezar');
let m = await mazo(s); assert.equal(m.length, 6, 'las seis rondas, preparadas'); assert.equal(new Set(m).size, 6);
assert.equal(r.sala.datos.entrada, m[0]); assert.equal(await usadas('contesta'), 1, 'solo cuenta la que ha salido');
for (const n of [1, 2, 3]) { // nadie recibe las que vienen
  const todo = JSON.stringify([await rpc(n, 'juegos_sala_llegar($1)', [s]), await como(n, 'select id, datos, ronda, pregunta from juegos_salas where id = $1', [s])]);
  for (const x of await textos(m.slice(1))) assert.ok(!todo.includes(x.id) && !todo.includes(x.texto), 'una ronda futura');
}
await falla(1, /permission/, 'select usadas from juegos_salas'); await falla(1, /permission/, 'select * from juegos_secretos'); await falla(1, /permission/, "select juegos_mazo($1, 'contesta', 3, null, null)", [s]);
// La cambia: no sale ninguna de las que esperan. Apartan la segunda: sale otra.
const prota = Number(r.sala.datos.prota.at(-1)); r = await jugar(prota, s, 'cambiar'); assert.ok(!m.includes(r.sala.datos.entrada));
await db.query('update juegos_entradas set apartada_en = now() where id = $1', [m[1]]);
const vistas = [r.sala.datos.entrada];
for (let k = 2; k <= 6; k++) {
  for (const n of [1, 2, 3]) await jugar(n, s, 'respuesta', { t: `respuesta ${k} de ${n}` });
  let x = (await rpc(1, 'juegos_sala_llegar($1)', [s])).sala; const p = Number(x.datos.prota.at(-1));
  for (const n of [1, 2, 3]) if (n !== p) { x = (await rpc(n, 'juegos_sala_llegar($1)', [s])); await jugar(n, s, 'voto', { i: [0, 1, 2].find((i) => i !== x.mi.mia) }); }
  x = (await jugar(1, s, 'siguiente')).sala; assert.equal(x.ronda, k); vistas.push(x.datos.entrada);
  if (k === 2) assert.ok(!m.includes(x.datos.entrada), 'la apartada no sale'); else assert.equal(x.datos.entrada, m[k - 1]);
}
assert.equal(new Set(vistas).size, 6, 'ninguna repetida');

const otraSala = await rpc(2, 'juegos_sala_abrir($1, $2)', ['contesta', []]); for (const n of [2, 3]) await rpc(n, 'juegos_sala_llegar($1)', [otraSala]);
await rpc(1, 'juegos_sala_llegar($1)', [otraSala]);
s = await rpc(1, 'juegos_sala_abrir($1, $2)', ['impostor', [U(2), U(3)]]); await llega(s); await jugar(1, s, 'opciones', { modo: 'sin', rondas: 5 }); r = await jugar(1, s, 'empezar');
m = await mazo(s); assert.equal(m.length, 5); assert.equal(await usadas('impostor'), 1);
const palabras = await textos(m); let saben = 0;
for (const n of [1, 2, 3]) {
  const x = await rpc(n, 'juegos_sala_llegar($1)', [s]), t = JSON.stringify(x);
  for (const p of palabras.filter((p) => p.id !== m[0])) assert.ok(!t.includes(p.texto) && !t.includes(p.id));
  assert.ok(!t.includes(m[0]), 'ni siquiera el id de la que se juega'); if (x.mi.impostor) assert.ok(!t.includes(palabras.find((p) => p.id === m[0]).texto)); else saben++;
}
assert.equal(saben, 2);
const s2 = await rpc(2, 'juegos_sala_abrir($1, $2)', ['impostor', []]); await llega(s2); await jugar(2, s2, 'opciones', { rondas: 5 }); await jugar(2, s2, 'empezar');
assert.ok(!(await mazo(s2)).some((x) => m.includes(x)), 'dos salas a la vez no comparten palabras si hay de sobra');

// Solo las doce de esta prueba, sin las que trae el bote de serie (sin autor).
await db.query("delete from juegos_entradas where bote = 'preguntas' and autor is null");
s = await rpc(1, 'juegos_sala_crear($1, $2, false)', [['suave'], [U(2)]]); await rpc(2, 'juegos_sala_entrar(s => $1)', [s]); await rpc(1, 'juegos_sala_siguiente($1)', [s]);
m = await mazo(s); assert.equal(m.length, 12); assert.equal(await usadas('preguntas'), 1);
const ver = JSON.stringify(await como(2, 'select id, datos, pregunta from juegos_salas where id = $1', [s])); for (const x of await textos(m.slice(1))) assert.ok(!ver.includes(x.id) && !new RegExp(`"${x.texto}"`).test(ver));
const salen = [m[0]]; for (let i = 1; i < 12; i++) { await rpc(1, 'juegos_sala_revelar($1)', [s]); await rpc(1, 'juegos_sala_siguiente($1)', [s]); salen.push((await db.query('select datos from juegos_salas where id = $1', [s])).rows[0].datos.entrada); }
assert.deepEqual(salen, m); await falla(1, /No quedan/, 'select juegos_sala_siguiente($1)', [s]);

// 4. ¿Quien soy?: un lote distinto por movil, y lo borrado se nota -----------------------------------------------------------
for (let i = 0; i < 24; i++) await meter('palabras', `soy ${i}`);
const lotes = []; for (const n of [1, 2, 3]) lotes.push((await rpc(n, "juegos_lote('movil')")).palabras.map((p) => p.id));
assert.deepEqual(lotes.map((l) => l.length), [8, 8, 8], 'un tercio cada uno, no el bote entero'); assert.equal(new Set(lotes.flat()).size, 24, 'todos distintos');
assert.equal((await una(1, 'lote-movil')).v.length, 8);
await db.query('update juegos_entradas set apartada_en = now() where id = $1', [lotes[0][0]]); await db.query('delete from juegos_entradas where id = $1', [lotes[0][1]]);
assert.deepEqual((await una(1, 'lote-movil')).v.sort(), lotes[0].slice(2).sort()); assert.deepEqual((await una(2, 'lote-otro')).v, []);
console.log('movil: copias, permisos, mazos y lotes, bien');
