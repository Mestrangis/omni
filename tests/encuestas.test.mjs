// Encuestas en un Postgres en memoria: votos, resultados tapados, anonimato, quien la ve, edicion, avisos y moderacion.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite({ extensions: { pgcrypto, fuzzystrmatch } });
await db.exec(`create schema auth; create schema extensions; create schema realtime;
  create role anon; create role authenticated; create role service_role bypassrls;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  create table realtime.messages (n serial, extension text default 'broadcast', topic text, payload jsonb, private boolean); alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable as $$ select current_setting('app.tema', true) $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql as $$ insert into realtime.messages (topic, payload, private) values (topic, payload, private) $$;
  grant usage on schema auth, public, extensions to anon, authenticated, service_role;
  create publication supabase_realtime;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));
const U = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`, uno = (n) => Number(n.slice(-2));
let turno = Promise.resolve();
const como = (n, sql, p) => (turno = turno.catch(() => {}).then(async () => {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); }
}));
const falla = (n, sql, p, re) => assert.rejects(() => como(n, sql, p), re, sql);
for (let n = 1; n <= 6; n++) { await db.query('insert into auth.users values ($1)', [U(n)]); await db.query('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); }
await db.query("update usuarios set creado_en = now() - interval '10 days' where true");
const crear = async (n, d, m = []) => (await como(n, 'select encuesta_crear($1, $2) x', [JSON.stringify({ pregunta: '¿Dónde cenamos?', opciones: ['A', 'B', 'C'].map((t) => ({ t })), ...d }), m]))[0].x;
const ver = async (n, e) => (await como(n, 'select encuesta_ver($1) x', [e]))[0].x;
const votar = async (n, e, ...i) => { const o = (await ver(n, e)).opciones; return (await como(n, 'select encuesta_votar($1, $2) x', [e, i.map((k) => o[k].id)]))[0].x; };
const editar = async (n, e, d, m = [], seguro = false) => (await como(n, 'select encuesta_editar($1, $2, $3, $4) x', [e, JSON.stringify(d), m, seguro]))[0].x;
const ns = (x) => x.opciones.map((o) => o.n);
const emitido = async (e) => (await db.query(`select topic, payload from realtime.messages where topic like 'encuesta:' || $1 || '%' order by n desc`, [e])).rows;

// Nada se lee por fuera
for (const t of ['encuestas', 'encuestas_opciones', 'encuestas_votos', 'encuestas_miembros', 'encuestas_avisadas']) await falla(1, `select * from ${t}`, [], /permission denied/);
await falla(1, 'select encuesta_json($1, $2)', [U(1), U(2)], /permission denied/);

// Con nombre y siempre a la vista
const E = await crear(2, {});
assert.deepEqual((await db.query('select usuario, tipo from avisos where origen = $1', [E])).rows.map((r) => uno(r.usuario)).sort(), [1, 3, 4, 5, 6]);
assert.deepEqual((await como(3, 'select novedades() x'))[0].x, ['encuestas']); assert.deepEqual((await como(2, 'select novedades() x'))[0].x, []);
let x = await votar(3, E, 0);
assert.deepEqual([x.n, x.total, x.mias.length, ns(x)], [1, 6, 1, [1, 0, 0]]);
assert.deepEqual((await como(3, 'select novedades() x'))[0].x, []); // votada: ya no es nueva
x = await votar(3, E, 1); assert.deepEqual(ns(x), [0, 1, 0]);
await votar(3, E, 1); assert.deepEqual(ns(await votar(3, E)), [0, 0, 0]);
await falla(3, 'select encuesta_votar($1, $2)', [E, x.opciones.map((o) => o.id)], /una opción/);
await falla(3, 'select encuesta_votar($1, $2)', [E, [U(1)]], /ya no está/);
await Promise.all([1, 2, 3, 4, 5, 6].map((n) => votar(n, E, n % 2)));
x = await ver(1, E); assert.deepEqual([x.n, ns(x), x.faltan], [6, [3, 3, 0], []]);
assert.deepEqual(x.opciones[0].q.map(uno).sort(), [2, 4, 6]);
assert.ok((await emitido(E)).every((m) => !('mias' in m.payload)));
// El mismo envio dos veces no crea dos
const id = crypto.randomUUID(); assert.equal(await crear(2, { id }), id); assert.equal(await crear(2, { id }), id); await falla(3, 'select encuesta_crear($1)', [JSON.stringify({ id })], /No se ha podido/);
await como(2, 'select encuesta_borrar($1)', [id]);

// Validaciones
const mal = (d, re, m = []) => assert.rejects(() => crear(2, d, m), re);
await mal({ opciones: [{ t: 'A' }] }, /al menos dos/); await mal({ opciones: Array.from({ length: 21 }, (_, i) => ({ t: `${i}` })) }, /2 a 20/);
await mal({ opciones: [{ t: 'Pizza' }, { t: ' pízza ' }] }, /repetida/); await mal({ opciones: [{ u: U(3) }, { u: U(3) }] }, /repetida/); await mal({ opciones: [{ u: U(3) }, { t: 'bot-3' }] }, /repetida/);
await mal({ pregunta: ' ' }, /pregunta/); await mal({ cierra_en: '2020-01-01' }, /ya ha pasado/); await mal({ visibilidad: 'personas' }, /otra persona/); await mal({ visibilidad: 'personas', anonima: true }, /tres personas/, [U(3)]);
await mal({ opciones: [{ t: 'A' }, { t: 'B', f: 'https://malo.com/x.jpg' }] }, /foto_url/);

// Personas concretas
const P = await crear(2, { visibilidad: 'personas', opciones: [{ u: U(3) }, { u: U(4) }] }, [U(3), U(4)]);
assert.equal((await ver(3, P)).opciones[0].t, 'BOT-3');
for (const n of [1, 5]) { assert.equal(await ver(n, P), null); await falla(n, 'select encuesta_votar($1, $2)', [P, []], /no es para ti/); assert.ok(!JSON.stringify((await como(n, 'select encuestas_lista() x'))[0].x).includes(P)); }
const oye = async (n, t) => (await como(n, 'select encuestas_oye($1) x', [t]))[0].x;
assert.deepEqual([await oye(3, `encuesta:${P}:1`), await oye(5, `encuesta:${P}:1`), await oye(3, `encuesta:${P}:2`), await oye(5, 'encuestas')], [true, false, false, true]);
await votar(4, P, 0); await votar(3, P, 1);
await editar(2, P, { visibilidad: 'personas' }, [U(3), U(5)]);
assert.equal(await ver(4, P), null); assert.deepEqual([await oye(4, `encuesta:${P}:1`), await oye(3, `encuesta:${P}:1`), await oye(3, `encuesta:${P}:2`), await oye(4, `encuesta:${P}:2`)], [false, false, true, false]);
x = await ver(5, P); assert.deepEqual([x.n, x.total], [2, 4]); // el voto de quien se quita sigue contando
assert.equal((await db.query('select 1 from avisos where origen = $1 and usuario = $2', [P, U(4)])).rows.length, 0);
assert.ok((await emitido(P)).some((m) => m.topic.endsWith(':1') && m.payload.cambia && !m.payload.opciones));

// Tapada hasta votar: nada sale ni en la lista, ni en directo, ni en el panel
const secreta = (j) => !/"(n|q|faltan|desempate)":/.test(JSON.stringify(j.opciones)) && !('faltan' in j) && !j.ve;
const V = await crear(2, { ver: 'votar' }); await votar(3, V, 0); await votar(4, V, 0);
x = await ver(5, V); assert.ok(secreta(x)); assert.deepEqual([x.falta, x.n], ['votar', 2]); assert.ok((await ver(3, V)).ve);
assert.ok((await emitido(V)).every((m) => secreta(m.payload)));
assert.ok(secreta((await como(5, 'select encuestas_lista() x'))[0].x.encuestas.find((e) => e.id === V)));
x = await votar(3, V); assert.ok(secreta(x)); // si quito el voto, se vuelve a tapar
await assert.rejects(() => editar(2, V, { opciones: x.opciones.slice(1) }), /tapados/);
await assert.rejects(() => editar(2, V, { ver: 'cerrar' }), /antes, no después/);

// Tapada hasta el cierre, sin fecha y con fecha
const C = await crear(2, { ver: 'cerrar' }); await votar(3, C, 2); await votar(2, C, 1);
for (const n of [2, 3, 5]) { x = await ver(n, C); assert.ok(secreta(x)); assert.equal(x.falta, 'cerrar'); }
assert.deepEqual((await ver(3, C)).mias, [x.opciones[2].id]);
const panel = JSON.stringify([(await como(1, "select mod_ver('encuesta', $1) x", [C]))[0].x, (await como(1, "select mod_lista('encuestas') x"))[0].x]);
assert.ok(!panel.includes('"n":') && panel.includes('2 han votado')); await falla(2, "select mod_ver('encuesta', $1)", [C], /admin/);
await falla(3, 'select encuesta_cerrar($1)', [C], /quien la creó/); await como(2, 'select encuesta_cerrar($1)', [C]);
x = await ver(5, C); assert.ok(x.ve && x.cerrada); assert.deepEqual(ns(x), [0, 1, 1]); await falla(5, 'select encuesta_votar($1, $2)', [C, []], /cerrada/);
// Desempate: una vez, solo el creador; luego no se reabre
await falla(3, 'select encuesta_desempatar($1)', [C], /quien la creó/);
const g = (await como(2, 'select encuesta_desempatar($1) x', [C]))[0].x.desempate; assert.equal(g.entre.length, 2); assert.ok(g.entre.includes(g.gana));
assert.deepEqual((await como(2, 'select encuesta_desempatar($1) x', [C]))[0].x.desempate, g); assert.deepEqual((await ver(5, C)).desempate, g); await falla(2, 'select encuesta_reabrir($1)', [C], /desempatado/);
// Reabrir: lo que ya se vio no se vuelve a tapar
await como(2, 'select encuesta_cerrar($1)', [V]); x = (await como(2, 'select encuesta_reabrir($1) x', [V]))[0].x; assert.deepEqual([x.cerrada, x.ver, x.ve], [false, 'siempre', true]); await falla(2, 'select encuesta_desempatar($1)', [V], /cerrada/);

// Anonima: con tres votos, y nunca quien
const A = await crear(2, { anonima: true, varias: true, anaden: true });
await votar(3, A, 0); x = await votar(4, A, 0, 1); assert.ok(secreta(x)); assert.deepEqual([x.falta, x.n, x.mias.length], ['tres', 2, 2]);
await assert.rejects(() => editar(2, A, { opciones: x.opciones.slice(1) }), /tapados/);
x = await votar(5, A, 1); assert.ok(x.ve); assert.deepEqual(ns(x), [2, 2, 0]);
const nada = (j) => { const s = JSON.stringify(j); for (const n of [3, 4, 5]) assert.ok(!s.includes(U(n)), s); };
nada(await ver(1, A)); nada(await ver(2, A)); nada(await emitido(A)); assert.ok(!('faltan' in x) && !('q' in x.opciones[0]));
nada((await como(2, 'select encuestas_lista() x'))[0].x.encuestas.find((e) => e.id === A));
x = (await como(6, 'select encuesta_anadir($1, $2) x', [A, JSON.stringify({ t: 'Otra' })]))[0].x; assert.deepEqual(ns(x), [2, 2, 0, 1]); assert.equal(x.mias.length, 1);
const deA = (await como(1, "select mod_lista('encuestas') x"))[0].x.filter((c) => c.id === A || c.padre === A); assert.ok(!JSON.stringify(deA).includes(U(6))); assert.match(JSON.stringify(deA), /añadida sin nombre/);
nada((await como(1, "select mod_ver('encuesta', $1) x", [A]))[0].x); nada((await db.query('select * from mod_registro')).rows);
assert.equal((await db.query('select 1 from encuestas_votos where encuesta_id = $1 and en is not null', [A])).rows.length, 0);
await assert.rejects(() => editar(2, A, { anonima: false }), /no puede pasar a ser con nombre/);
await assert.rejects(() => editar(2, A, { varias: false }), /una sola respuesta/); await assert.rejects(() => editar(2, E, { anonima: true }), /votos con nombre/);

// Editar con votos: aviso antes de quitar y marca de editada
x = await ver(2, E); assert.deepEqual(await editar(2, E, { opciones: x.opciones.slice(1) }), { estado: 'votos', votos: 3 }); assert.equal((await ver(2, E)).opciones.length, 3);
await editar(2, E, { opciones: x.opciones.slice(1) }, [], true); x = await ver(2, E); assert.deepEqual([x.n, x.faltan.map(uno).sort(), x.editada], [3, [2, 4, 6], false]);
await editar(2, E, { opciones: [{ ...x.opciones[1], t: 'Ce' }, x.opciones[0], { t: 'Nueva' }] }); x = await ver(2, E);
assert.deepEqual(x.opciones.map((o) => [o.t, !!o.ed]), [['B', false], ['Ce', true], ['Nueva', false]]); assert.ok(x.editada); // el orden no cambia
await assert.rejects(() => editar(3, E, { pregunta: 'x' }), /quien la creó/); await falla(3, 'select encuesta_anadir($1, $2)', [E, '{"t":"Z"}'], /no se pueden/);

// Reloj: "cierra pronto" solo a quien no ha votado, y se cierra sola
const R = await crear(2, { ver: 'cerrar', cierra_en: new Date(Date.now() + 36e5).toISOString() });
await votar(3, R, 0); await db.query("update encuestas set creado_en = now() - interval '1 day' where id = $1", [R]);
await como(4, "select avisos_ajustar('encuestas-cierra', false)"); await db.query('select avisos_reloj()'); await db.query('select avisos_reloj()');
const av = (await db.query("select usuario, texto from avisos where origen = $1 and tipo = 'encuestas-cierra'", [R])).rows; assert.deepEqual(av.map((a) => uno(a.usuario)).sort(), [1, 2, 5, 6]); assert.match(av[0].texto, /no has votado/);
await db.query("update encuestas set cierra_en = now() - interval '1 second' where id = $1", [R]); assert.ok((await ver(5, R)).ve);
await db.query('select avisos_reloj()'); assert.ok((await emitido(R))[0].payload.cerrada); assert.equal((await db.query("select 1 from avisos where origen = $1 and tipo = 'encuestas-cierra'", [R])).rows.length, 0);

// Moderacion y castigo
const o1 = x.opciones[0].id; await como(1, "select mod_editar('opcion', $1, $2)", [o1, JSON.stringify({ texto: 'Be' })]); await como(1, "select mod_editar('encuesta', $1, $2)", [E, JSON.stringify({ pregunta: '¿Otra?' })]);
x = await ver(3, E); assert.deepEqual([x.pregunta, x.opciones[0].t], ['¿Otra?', 'Be']); await como(1, "select mod_borrar('opcion', $1)", [o1]); await falla(1, "select mod_borrar('opcion', $1)", [x.opciones[1].id], /al menos dos/);
await como(1, "select mod_castigar($1, 'encuestas', 1)", [U(5)]); await assert.rejects(() => crear(5, {}), /No puedes crear/); await votar(5, V, 0);
assert.equal((await como(1, "select mod_borrar_todo($1, 'BOT-2') x", [U(2)]))[0].x.quedan, 0); assert.equal((await db.query('select 1 from encuestas')).rows.length, 0); assert.ok((await emitido(E))[0].payload.borrada);
console.log('encuestas: bien');
