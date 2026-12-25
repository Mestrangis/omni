// Los cinco juegos nuevos en un Postgres en memoria: una partida entera de cada uno, desconexiones a mitad y lo que nadie debe ver.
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
  create publication supabase_realtime;
  create schema realtime; create table realtime.messages (n serial, payload jsonb, event text, topic text, private boolean, extension text default 'broadcast', en timestamptz default clock_timestamp()); alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '')::text $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into realtime.messages (payload, event, topic, private) values (payload, event, topic, private) $$;
  grant usage on schema realtime to authenticated; grant select on realtime.messages to authenticated;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));
const U = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`, N = (u) => Number(u.slice(-2));
async function como(n, sql, p) {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); }
}
const uno = async (...a) => Object.values((await como(...a))[0])[0];
for (let n = 1; n <= 16; n++) { await db.query('insert into auth.users values ($1)', [U(n)]); await db.query('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); }
await db.query('update usuarios set es_admin = (id = $1)', [U(1)]);

const abrir = async (n, j, otros) => { const s = await uno(n, 'select juegos_sala_abrir($1, $2)', [j, otros.map(U)]); for (const o of otros) await uno(o, 'select juegos_sala_entrar($1)', [s]); return s; };
const jugar = (n, s, a, d = {}, r = null) => uno(n, 'select juegos_sala_jugar($1, $2, $3, $4)', [s, a, JSON.stringify(d), r]);
const mio = async (n, s, v = -1) => uno(n, 'select juegos_sala_mio($1, $2)', [s, v]);
const sala = async (s) => (await db.query('select * from juegos_salas where id = $1', [s])).rows[0];
const mal = (p, re) => assert.rejects(p, re);
const secreto = async (s, r, c) => (await db.query('select valor from juegos_secretos where sala = $1 and ronda = $2 and clave = $3', [s, r, c])).rows[0]?.valor;
const VISTAS = (await db.query("select string_agg(column_name, ', ') c from information_schema.columns where table_name = 'juegos_salas' and column_name <> 'usadas'")).rows[0].c;
const visible = async (n, s) => JSON.stringify(await como(n, `select ${VISTAS} from juegos_salas where id = $1`, [s]));

// ---------- Botes
let t = await uno(2, 'select juegos_totales()');
assert.deepEqual([t.diales, t.temas, t.impostor, t.contesta], [93, 20, 80, 60]);
const meter = (n, b, x, e = null, f = false) => uno(n, 'select juegos_anadir($1, $2, null, $4, $3)', [b, x, e && JSON.stringify(e), f]);
assert.equal((await meter(2, 'diales', 'elegante', { der: 'CUTRE' })).estado, 'repetida', 'al reves es el mismo dial');
assert.equal((await meter(2, 'diales', 'Áspero', { der: 'Suave al tacto' })).estado, 'anadida');
await mal(meter(2, 'diales', 'Frío', { der: 'frio' }), /iguales/);
await mal(meter(2, 'temas', 'Quesos', { cosas: ['Brie', 'brie', 'Curado'] }), /al menos 10/);
await mal(meter(2, 'contesta', '¿Qué haría hoy?'), /nombre/);
await mal(meter(2, 'impostor', 'Mesa', { categoria: 'Objetos' }), /parecida/);
assert.equal((await meter(2, 'impostor', 'Pizzas', { categoria: 'comida', parecida: 'Calzone' })).estado, 'repetida');
const mesa = await meter(2, 'impostor', 'Mesa camilla', { categoria: 'objetos', parecida: 'Escritorio' });
assert.equal((await db.query('select extra from juegos_entradas where id = $1', [mesa.id])).rows[0].extra.categoria, 'Objetos', 'la categoria se une a la que ya hay');
assert.equal((await uno(2, 'select juegos_editar($1, $2, $3)', [mesa.id, 'Mesa baja', JSON.stringify({ categoria: 'Objetos', parecida: 'Banco' })])).estado, 'cambiada');
await mal(uno(3, 'select juegos_editar($1, $2, $3)', [mesa.id, 'X', '{}']), /ya no está/);
await mal(como(2, 'select ultima_vez from juegos_entradas'), /permission/);
await mal(como(2, 'select * from juegos_secretos'), /permission/);
await mal(uno(2, "select juegos_sacar_interno('impostor', '{}', null)"), /permission/);
// El admin los ve y los corrige
const tema = (await db.query("select id from juegos_entradas where texto = 'Salsas'")).rows[0].id;
const ficha = await uno(1, 'select mod_ver($1, $2)', ['bote', tema]);
assert.deepEqual(ficha.campos.map((c) => c.id), ['texto', 'cosas']);
await uno(1, 'select mod_editar($1, $2, $3)', ['bote', tema, JSON.stringify({ cosas: 'a1\nb2\nc3\nd4\ne5\nf6\ng7\nh8\ni9\nj10\nk11' })]);
assert.equal((await db.query('select extra from juegos_entradas where id = $1', [tema])).rows[0].extra.cosas.length, 11);
await uno(1, 'select mod_editar($1, $2, $3)', ['bote', mesa.id, JSON.stringify({ parecida: 'Pupitre' })]);
assert.deepEqual((await db.query('select texto, extra from juegos_entradas where id = $1', [mesa.id])).rows[0], { texto: 'Mesa baja', extra: { categoria: 'Objetos', parecida: 'Pupitre' } });
await mal(uno(1, 'select mod_editar($1, $2, $3)', ['bote', tema, JSON.stringify({ cosas: 'solo\ndos' })]), /al menos 10/);
assert.equal((await uno(1, 'select mod_bote($1)', ['diales'])).length, 94);
const frase = (await db.query("select id from juegos_entradas where bote = 'bingo' limit 1")).rows[0].id;
await uno(1, 'select mod_editar($1, $2, $3)', ['bote', frase, JSON.stringify({ texto: 'Otra frase' })]);

// ---------- Salas: quien entra, quien manda y quien no
let s = await abrir(1, 'sintonia', [2]);
assert.equal((await uno(2, 'select juegos_totales()')).vistos.join(), 'sintonia', 'entrar quita la marca de nuevo');
assert.equal((await como(4, `select ${VISTAS} from juegos_salas`)).length, 0);
assert.equal(await mio(4, s), null); assert.equal(await uno(4, 'select juegos_sala_juego($1)', [s]), 'sintonia');
await mal(jugar(1, s, 'empezar'), /al menos 3/);
await mal(jugar(2, s, 'opciones', { porPersona: 1 }), /quien lleva/);
await uno(3, 'select juegos_sala_entrar(null, $1)', [(await sala(s)).codigo.toLowerCase()]);
assert.equal((await sala(s)).opciones.porPersona, 1, 'de serie, una pista por persona'); await jugar(1, s, 'opciones', { porPersona: 2 });

// ---------- Sintonia, entera
await jugar(1, s, 'empezar');
let x = await sala(s);
assert.equal(x.datos.fase, 'escribiendo'); assert.equal(x.ronda, 0);
await mal(jugar(1, s, 'opciones', { porPersona: 1 }), /ya ha empezado/);
const deCada = {}; // cada cual, dos diales suyos que nadie mas ve
for (const n of [1, 2, 3]) { const m = (await mio(n, s)).mi.mias; assert.equal(m.length, 2); assert.notEqual(m[0].izq, m[1].izq); deCada[n] = m; }
assert.equal(new Set(Object.values(deCada).flat().map((m) => m.izq)).size, 6, 'ninguno repetido');
assert.ok(!(await visible(1, s)).includes(deCada[2][0].izq)); assert.ok(!(await visible(1, s)).includes('punto"'));
await jugar(1, s, 'cambiar', { i: 0 }); { const m = (await mio(1, s)).mi.mias; assert.notEqual(m[0].izq, deCada[1][0].izq); assert.equal(m[1].izq, deCada[1][1].izq); deCada[1] = m; }
await mal(jugar(1, s, 'cambiar', { i: 0 }), /una vez/); await mal(jugar(1, s, 'pista', { i: 2, t: 'x' }), /no es tuyo/); await mal(jugar(1, s, 'aguja', { v: 3 }), /ya no toca/);
for (const n of [1, 2, 3]) for (const i of [0, 1]) {
  const e = await jugar(n, s, 'pista', { i, t: ` Pista  ${n} ${i} ` }); if (n < 3 || !i) assert.equal(e.mi.mias[i].pista, `Pista ${n} ${i}`);
  x = await sala(s); assert.equal(x.datos.listos.includes(U(n)), i === 1 && n < 3); if (n < 3) assert.ok(!(await visible(3, s)).includes('Pista '));
}
assert.equal(x.datos.rondas, 6); assert.equal(x.ronda, 1);
await mal(jugar(1, s, 'pista', { i: 0, t: 'tarde' }), /ya están dadas/);
let puntos = { [U(1)]: 0, [U(2)]: 0, [U(3)]: 0 }, rondas = 0, cayo = false, turnos = {}, primeras = [];
while (x.datos.fase !== 'final') {
  rondas++; assert.equal(x.datos.fase, 'agujas');
  const da = N(x.datos.da), otros = [1, 2, 3].filter((n) => n !== da), k = turnos[da] ?? 0;
  turnos[da] = k + 1; primeras.push(k); assert.equal(x.datos.pista, `Pista ${da} ${k}`); assert.equal(x.datos.dial.izq, deCada[da][k].izq);
  const punto = (await mio(da, s)).mi.punto; assert.equal(punto, deCada[da][k].punto);
  for (const o of otros) assert.ok(!JSON.stringify(await mio(o, s)).includes('punto"'));
  await mal(jugar(da, s, 'aguja', { v: 3 }), /no mueves/);
  const a = punto > 50 ? punto - 5 : punto + 5; // un punto exacto en cada franja, sin salirse
  await jugar(otros[0], s, 'aguja', { v: 50 }); await jugar(otros[0], s, 'aguja', { v: punto }); // se puede cambiar mientras falte alguien
  x = await sala(s);
  assert.deepEqual(x.datos.listos, [U(otros[0])]); assert.ok(!('agujas' in x.datos));
  assert.ok(!(await visible(otros[1], s)).includes('"agujas":'));
  const jefe = N(x.creador), fuera = !cayo && otros[1] !== jefe ? otros[1] : null;
  if (fuera) { // a mitad se cae uno: el anfitrion sigue sin el y vuelve a su sitio
    cayo = true;
    await jugar(jefe, s, 'sin', { u: U(fuera) }); x = await sala(s);
    assert.equal(x.datos.fase, 'resultado'); assert.equal(x.dentro.length, 2);
    await mal(jugar(fuera, s, 'aguja', { v: 1 }), /Has salido/);
    await uno(fuera, 'select juegos_sala_entrar($1)', [s]);
    assert.equal((await sala(s)).dentro.length, 3);
  } else await jugar(otros[1], s, 'aguja', { v: a });
  x = await sala(s);
  assert.equal(x.datos.fase, 'resultado'); assert.equal(Number(x.datos.punto), punto);
  assert.equal(x.datos.sumas[U(otros[0])], 4); assert.equal(x.datos.sumas[U(da)], 4);
  if (x.datos.agujas[U(otros[1])]) assert.equal(x.datos.sumas[U(otros[1])], 3);
  for (const [u, n] of Object.entries(x.datos.sumas)) puntos[u] += n;
  assert.deepEqual(x.datos.puntos, puntos);
  await mal(jugar(N(x.creador) === 2 ? 3 : 2, s, 'siguiente'), /quien lleva/);
  await jugar(N(x.creador), s, 'siguiente', {}, x.ronda); await jugar(N(x.creador), s, 'siguiente', {}, x.ronda); // dos toques: solo cuenta uno
  x = await sala(s);
}
assert.equal(rondas, 6); assert.deepEqual(turnos, { 1: 2, 2: 2, 3: 2 }); assert.deepEqual(primeras, [0, 0, 0, 1, 1, 1], 'primero una de cada persona'); assert.ok(cayo);
assert.equal(x.datos.mejor.d, 0);
// "Empezar sin X": quien tarda pierde su pista pero mueve aguja; quien se ha caido sale de la sala. Y 0 puntos si caen fuera
await jugar(N(x.creador), s, 'otra'); await jugar(N(x.creador), s, 'opciones', { porPersona: 1 }); await jugar(N(x.creador), s, 'empezar'); x = await sala(s);
{ const j = N(x.creador), [a, b] = [1, 2, 3].filter((n) => n !== j); await jugar(j, s, 'pista', { i: 0, t: 'a' }); await jugar(a, s, 'pista', { t: 'b' });
  await mal(jugar(a, s, 'sinpista', { u: U(b) }), /quien lleva/); await jugar(j, s, 'sinpista', { u: U(b) }); x = await sala(s);
  assert.equal(x.datos.rondas, 2); assert.equal(x.datos.fase, 'agujas'); assert.deepEqual(x.datos.juegan.map(N).sort(), [1, 2, 3]);
  const da = N(x.datos.da), p = (await mio(da, s)).mi.punto; for (const o of [1, 2, 3].filter((n) => n !== da)) await jugar(o, s, 'aguja', { v: p > 50 ? 0 : 100 }); x = await sala(s); assert.ok(Object.values(x.datos.sumas).every((v) => v === 0));
  await jugar(j, s, 'siguiente'); x = await sala(s); while (x.datos.fase !== 'final') { for (const o of [1, 2, 3].filter((n) => U(n) !== x.datos.da)) await jugar(o, s, 'aguja', { v: 1 }); await jugar(j, s, 'siguiente'); x = await sala(s); }
  await jugar(j, s, 'otra'); await jugar(j, s, 'empezar'); await jugar(j, s, 'pista', { t: 'a' }); await jugar(a, s, 'pista', { t: 'b' });
  await db.query("update juegos_presencia set visto_en = now() - interval '1 minute' where sala = $1 and usuario = $2", [s, U(b)]); await jugar(j, s, 'sinpista', { u: U(b) }); x = await sala(s);
  assert.equal(x.dentro.length, 2); assert.equal(x.datos.fase, 'agujas'); await uno(b, 'select juegos_sala_entrar($1)', [s]); x = await sala(s); }
// El anfitrion se va: pasa a otro, y con dos se puede acabar la ronda. Si se van todos, se cierra
const jefe = N(x.creador); await uno(jefe, 'select juegos_sala_salir($1)', [s]); x = await sala(s);
assert.notEqual(N(x.creador), jefe); assert.equal(x.estado, 'jugando');
// Si el nuevo no da senales, el primero que las da
await db.query("update juegos_presencia set visto_en = now() - interval '2 minutes' where sala = $1 and usuario = $2", [s, x.creador]);
const otro = [1, 2, 3].find((n) => n !== jefe && U(n) !== x.creador), y = await mio(otro, s);
assert.equal(y.sala.creador, U(otro)); assert.deepEqual(y.fuera, [x.creador]);
for (const u of (await sala(s)).dentro) await uno(N(u), 'select juegos_sala_salir($1)', [s]);
assert.equal((await sala(s)).estado, 'cerrada');

// ---------- Ranking a ciegas
s = await abrir(1, 'ranking', [2, 3]);
let listas = await uno(1, 'select juegos_listas()');
assert.equal(listas.temas.length, 20); assert.ok(listas.temas.every((z) => z.n >= 10 && !('cosas' in z)));
await jugar(1, s, 'opciones', { fuente: 'tema', lista: listas.temas[0].id });
await jugar(1, s, 'empezar'); x = await sala(s);
assert.equal(x.datos.tema, listas.temas[0].texto); assert.equal(x.datos.cosas.length, 1);
const todas = await secreto(s, 0, 'cosas'); assert.equal(new Set(todas.map((c) => c.t)).size, 10);
assert.ok(!(await visible(2, s)).includes(JSON.stringify(todas[5].t)), 'lo que viene no se sabe');
for (let n = 1; n <= 10; n++) {
  await jugar(1, s, 'puesto', { n, p: n }, n);
  if (n === 2) { await jugar(1, s, 'puesto', { n, p: n }, n); await mal(jugar(1, s, 'puesto', { n, p: 9 }, n), /ya lo has/); } // repetir lo mismo no molesta
  await jugar(2, s, 'puesto', { n, p: n === 9 ? 10 : n === 10 ? 9 : n }, n);
  if (n === 3) await mal(jugar(3, s, 'puesto', { n, p: 10 }, n), /ocupado/);
  if (n === 5) { // el tercero se cae dos cosas y vuelve a su sitio
    await jugar(1, s, 'sin', { u: U(3) }, n); x = await sala(s); assert.equal(x.ronda, 6);
    await mal(jugar(3, s, 'puesto', { n: 5, p: 6 }), /Has salido/); continue;
  }
  if (n === 6) {
    x = await sala(s); assert.equal(x.ronda, 7); await uno(3, 'select juegos_sala_entrar($1)', [s]);
    await jugar(3, s, 'puesto', { n: 5, p: 6 }); await jugar(3, s, 'puesto', { n: 6, p: 5 }); continue;
  }
  await jugar(3, s, 'puesto', { n, p: 11 - n }, n);
  x = await sala(s);
  if (n < 10) { assert.equal(x.ronda, n + 1); assert.deepEqual(x.datos.anterior, { n, puestos: { [U(1)]: n, [U(2)]: n === 9 ? 10 : n, [U(3)]: 11 - n } }); }
}
assert.equal(x.datos.fase, 'final'); assert.equal(Object.keys(x.datos.rankings).length, 3);
assert.deepEqual([x.datos.coincide.a, x.datos.coincide.b, x.datos.coincide.n], [U(1), U(2), 10]);
assert.equal(x.datos.discute.d, 9);
// Con una tier list: solo si toda la sala puede verla, y con sus fotos
const nueva = async (vis, n, foto) => { const id = (await db.query("insert into tier_plantillas (creador, titulo, visibilidad) values ($1, $2, $3) returning id", [U(1), `Lista ${vis} ${n}`, vis])).rows[0].id;
  for (let i = 0; i < n; i++) await db.query('insert into tier_elementos (plantilla_id, nombre, foto_url, orden, autor) values ($1, $2, $3, $4, $5)', [id, foto && i === 0 ? '' : `Cosa ${i}`, foto ? `https://res.cloudinary.com/x/image/upload/${i}.jpg` : null, i, U(1)]); return id; };
const grupo = await nueva('grupo', 11, true), privada = await nueva('personas', 10, false), corta = await nueva('grupo', 9, false);
assert.deepEqual((await uno(2, 'select juegos_listas()')).tiers.map((z) => [z.id, z.fotos]), [[grupo, true]]);
await jugar(1, s, 'otra');
await mal(jugar(1, s, 'opciones', { fuente: 'tier', lista: privada }), /no puede ver/);
await mal(jugar(1, s, 'opciones', { fuente: 'tier', lista: corta }), /menos de 10/);
await jugar(1, s, 'opciones', { fuente: 'tier', lista: grupo }); assert.equal((await sala(s)).opciones.imagen, true);
await jugar(1, s, 'empezar'); assert.match((await sala(s)).datos.cosas[0].f, /cloudinary/);
s = await abrir(1, 'ranking', []); await db.query('update juegos_salas set jugadores = jugadores || $2::uuid where id = $1', [s, U(2)]);
await jugar(1, s, 'opciones', { fuente: 'tier', lista: privada }); assert.deepEqual((await sala(s)).jugadores, [U(1)]);
await mal(uno(2, 'select juegos_sala_entrar(null, $1)', [(await sala(s)).codigo]), /no puedes ver/);

// ---------- Telepatia
s = await abrir(1, 'telepatia', [2, 3]); await jugar(1, s, 'empezar');
const dicen = async (...l) => { for (let i = 0; i < l.length; i++) await jugar(i + 1, s, 'palabra', { t: l[i] }); return sala(s); };
await jugar(1, s, 'palabra', { t: 'Playa' });
assert.ok(!(await visible(2, s)).includes('Playa')); assert.equal((await mio(1, s)).mi.respuesta, 'Playa'); assert.ok(!JSON.stringify(await mio(2, s)).includes('Playa'));
x = await dicen('Playa', 'Cerveza', 'Verano'); assert.equal(x.datos.coincide, false); assert.deepEqual(x.datos.iguales, []);
await jugar(1, s, 'siguiente');
await mal(jugar(1, s, 'palabra', { t: 'cervezás' }), /ya ha salido/);
await mal(jugar(1, s, 'rendirse'), /Todavía/);
x = await dicen('Chiringuito', 'Terraza', 'chiringuitos'); assert.deepEqual(x.datos.iguales.sort(), [U(1), U(3)]); assert.equal(x.datos.casi, false);
await jugar(1, s, 'siguiente');
x = await dicen('Camión', 'CAMIONES', 'camion'); assert.equal(x.datos.coincide, true); assert.equal(x.datos.record, 3); assert.equal(x.datos.antes, null);
await jugar(1, s, 'siguiente'); x = await sala(s); assert.equal(x.datos.fase, 'final'); assert.equal(x.datos.camino.length, 3);
await jugar(1, s, 'otra'); await jugar(1, s, 'empezar');
x = await dicen('Festival', 'Festivales', 'Festivall'); assert.equal(x.datos.casi, true); assert.equal(x.datos.coincide, false);
await mal(jugar(2, s, 'dar'), /quien lleva/); await jugar(1, s, 'dar'); x = await sala(s);
assert.equal(x.datos.coincide, true); assert.equal(x.datos.record, 1); assert.equal(x.datos.antes, 3);
assert.equal((await db.query('select * from juegos_records')).rows.length, 1);
await jugar(1, s, 'siguiente'); await jugar(1, s, 'otra'); await jugar(1, s, 'empezar');
const L = 'uva sol mar luz pan rey gol voz'.split(' ');
for (let i = 0; i < 7; i++) { await dicen(`${L[i]}dado`, `${L[i]}techo`, `${L[i]}hoja`); await jugar(1, s, 'siguiente'); }
await jugar(1, s, 'rendirse'); x = await sala(s); assert.equal(x.datos.fase, 'final'); assert.equal(x.datos.coincide, false);

// ---------- Contesta por otro
s = await abrir(1, 'contesta', [2, 3]); await uno(1, 'select juegos_sala_entrar($1)', [s]); await db.query('update juegos_salas set jugadores = jugadores || $2::uuid where id = $1', [s, U(4)]); await uno(4, 'select juegos_sala_entrar($1)', [s]);
await jugar(1, s, 'empezar'); x = await sala(s); assert.equal(x.datos.rondas, 8);
let q = N(x.datos.prota), [a, b, c] = [1, 2, 3, 4].filter((n) => n !== q);
assert.match(x.datos.pregunta, /\{nombre\}/);
await jugar(a, s, 'respuesta', { t: 'algo' }); await jugar(q, s, 'cambiar'); x = await sala(s); assert.deepEqual(x.datos.listos, []); assert.equal(await secreto(s, 1, `r:${U(a)}`), undefined);
await mal(jugar(q, s, 'cambiar'), /una vez/); await mal(jugar(a, s, 'cambiar'), /protagonista/);
await jugar(q, s, 'respuesta', { t: 'Lo devuelvo' }); await jugar(a, s, 'respuesta', { t: 'Un viaje' }); await jugar(b, s, 'respuesta', { t: 'un VIAJE' });
assert.ok(!(await visible(b, s)).includes('devuelvo'));
await jugar(c, s, 'respuesta', { t: 'Cubatas para todos' }); x = await sala(s);
assert.equal(x.datos.fase, 'votando'); assert.equal(x.datos.respuestas.length, 3);
assert.ok(!(await visible(c, s)).includes('autores'), 'de quien es cada una no se sabe');
const idx = (t) => x.datos.respuestas.indexOf(t), viaje = Math.max(idx('Un viaje'), idx('un VIAJE'));
assert.equal((await mio(a, s)).mi.mia, viaje); await mal(jugar(a, s, 'voto', { i: viaje }), /la tuya/); await mal(jugar(q, s, 'voto', { i: 0 }), /no votas/);
await jugar(a, s, 'voto', { i: idx('Lo devuelvo') }); await jugar(b, s, 'voto', { i: idx('Cubatas para todos') });
assert.ok(!(await visible(c, s)).includes('"votos":'));
await jugar(c, s, 'voto', { i: viaje }); x = await sala(s);
assert.equal(x.datos.fase, 'resultado');
// a: acierta (3) y engana a c (2). b: engana a c (2). c: engana a b (2). protagonista: fallan dos (2)
assert.deepEqual(x.datos.sumas, { [U(a)]: 5, [U(b)]: 2, [U(c)]: 2, [U(q)]: 2 });
const det = {}; for (const d of x.datos.detalle) det[d.u] = (det[d.u] ?? 0) + d.p; assert.deepEqual(det, x.datos.sumas, 'el detalle ensena todos los puntos');
await jugar(1, s, 'siguiente'); x = await sala(s);
// Quien escribe la verdad se une a ella: +3 y no vota
q = N(x.datos.prota); [a, b, c] = [1, 2, 3, 4].filter((n) => n !== q);
await jugar(q, s, 'respuesta', { t: 'Dormir' }); await jugar(a, s, 'respuesta', { t: 'dormir' }); await jugar(b, s, 'respuesta', { t: 'Comer' }); await jugar(c, s, 'respuesta', { t: 'Bailar' });
x = await sala(s); assert.equal(x.datos.respuestas.length, 3); assert.equal((await mio(a, s)).mi.acierta, true);
await jugar(a, s, 'voto', { i: idx('Comer') }); await jugar(b, s, 'voto', { i: idx('Dormir') }); await jugar(c, s, 'voto', { i: idx('Dormir') }); x = await sala(s);
assert.deepEqual(x.datos.sumas, { [U(a)]: 3, [U(b)]: 3, [U(c)]: 3 });
await jugar(1, s, 'siguiente'); x = await sala(s);
// Se va el protagonista antes de contestar: se pasa a la siguiente. Todos dicen la verdad: directo al resultado
q = N(x.datos.prota); await uno(q, 'select juegos_sala_salir($1)', [s]); x = await sala(s); assert.equal(x.ronda, 4); assert.notEqual(N(x.datos.prota), q);
for (const u of x.dentro) await jugar(N(u), s, 'respuesta', { t: 'Lo mismo' });
x = await sala(s); assert.equal(x.datos.fase, 'resultado'); assert.equal(Object.keys(x.datos.sumas).length, 2);
while (x.datos.fase !== 'final') {
  if (x.datos.fase === 'resultado') await jugar(N(x.creador), s, 'siguiente');
  else if (x.datos.fase === 'escribiendo') for (const u of x.datos.juegan) await jugar(N(u), s, 'respuesta', { t: `Digo ${'abcd'[N(u) - 1].repeat(5)}` });
  else for (const u of x.datos.juegan) if (u !== x.datos.prota) await jugar(N(u), s, 'voto', { i: ((await mio(N(u), s)).mi.mia + 1) % x.datos.respuestas.length });
  x = await sala(s);
}
assert.ok(x.datos.mejor.n >= 1);

// ---------- El impostor
for (const modo of ['sin', 'parecida']) {
  s = await abrir(1, 'impostor', [2, 3]); await jugar(1, s, 'opciones', { modo, rondas: 3, categoria: 'Lugares' }); await jugar(1, s, 'empezar');
  for (let r = 1; r <= 3; r++) {
    x = await sala(s); assert.equal(x.datos.vueltas, 2, 'con tres, dos vueltas');
    const p = await secreto(s, r, 'papel'), imp = N(p.impostor), gente = [1, 2, 3].filter((n) => n !== imp), m = await mio(imp, s);
    assert.equal(p.categoria, 'Lugares');
    assert.ok(!JSON.stringify(m).includes(`"${p.palabra}"`));
    if (modo === 'sin') { assert.equal(m.mi.impostor, true); assert.ok(!('palabra' in m.mi)); }
    else { assert.equal(m.mi.palabra, p.parecida); assert.ok(!('impostor' in m.mi)); assert.deepEqual(Object.keys(m.mi).sort(), Object.keys((await mio(gente[0], s)).mi).sort(), 'no se le nota nada'); }
    assert.equal((await mio(gente[0], s)).mi.palabra, p.palabra);
    assert.ok(!(await visible(gente[0], s)).includes('"impostor":'), 'nadie sabe quien es');
    for (const n of [1, 2, 3]) await jugar(n, s, 'lista');
    x = await sala(s); const orden = x.datos.juegan.map(N);
    if (r === 1) { // se cae alguien que no es el impostor ni el anfitrion y vuelve: la ronda se anula con dos
      const f = orden.find((n) => n !== 1);
      await jugar(1, s, 'sin', { u: U(f) }); x = await sala(s); assert.equal(x.datos.anulada, true);
      await uno(f, 'select juegos_sala_entrar($1)', [s]); await jugar(1, s, 'siguiente'); continue;
    }
    for (let k = 0; k < 6; k++) { if (orden[(k + 1) % 3] !== 1) await mal(jugar(orden[(k + 1) % 3], s, 'dicha', { turno: k }), /no te toca/); await jugar(orden[k % 3], s, 'dicha', { turno: k }); }
    x = await sala(s); assert.equal(x.datos.fase, 'votando');
    await mal(jugar(1, s, 'voto', { u: U(1) }), /votarte/);
    if (r === 2) { // pillado
      await jugar(gente[0], s, 'voto', { u: U(imp) }); await jugar(gente[1], s, 'voto', { u: U(imp) }); await jugar(imp, s, 'voto', { u: U(gente[0]) }); x = await sala(s);
      assert.equal(x.datos.pillado, true); assert.deepEqual(x.datos.sumas, { [U(gente[0])]: 1, [U(gente[1])]: 1 });
      if (modo === 'sin') {
        assert.equal(x.datos.fase, 'adivina'); assert.ok(!('palabra' in x.datos)); assert.ok(!JSON.stringify(await mio(imp, s)).includes(`"${p.palabra}"`));
        await mal(jugar(imp, s, 'adivina', { si: true }), /resto/); await jugar(gente[1], s, 'adivina', { si: true }); x = await sala(s); assert.equal(x.datos.sumas[U(imp)], 1);
      }
    } else { // empate: escapa
      await jugar(gente[0], s, 'voto', { u: U(imp) }); await jugar(gente[1], s, 'voto', { u: U(gente[0]) }); await jugar(imp, s, 'voto', { u: U(gente[1]) }); x = await sala(s);
      assert.equal(x.datos.pillado, false); assert.deepEqual(x.datos.sumas, { [U(imp)]: 3 }); assert.equal(x.datos.marcas[U(imp)], 1);
    }
    assert.equal(x.datos.palabra, p.palabra); await jugar(1, s, 'siguiente');
  }
  assert.equal((await sala(s)).datos.fase, 'final');
}
// Con cuatro, una vuelta. Quien se va a mitad de las pistas no descoloca el turno
s = await abrir(1, 'impostor', [2, 3, 4]); await jugar(1, s, 'empezar'); for (const n of [1, 2, 3, 4]) await jugar(n, s, 'lista');
x = await sala(s); assert.equal(x.datos.vueltas, 1);
{ const o = x.datos.juegan.map(N), imp = N((await secreto(s, 1, 'papel')).impostor); await jugar(o[0], s, 'dicha'); await jugar(o[1], s, 'dicha');
  const f = o.find((n) => n !== imp && n !== o[2]); await uno(f, 'select juegos_sala_salir($1)', [s]); x = await sala(s);
  assert.equal(N(x.datos.juegan[x.datos.turno % 3]), o[2]); await uno(f, 'select juegos_sala_entrar($1)', [s]); x = await sala(s);
  assert.equal(N(x.datos.juegan[x.datos.turno % 4]), o[2]); }
const solo = await uno(2, 'select juegos_sacar_impostor($1, $2)', [[], 'Bebida']); assert.equal(solo.categoria, 'Bebida'); assert.ok(solo.parecida);

// ---------- Abandonadas, y los dos juegos de antes siguen igual
await db.query("update juegos_presencia set visto_en = now() - interval '1 hour'"); await db.exec('alter table juegos_salas disable trigger juegos_salas_version'); await db.query("update juegos_salas set actualizada_en = now() - interval '1 hour', creada_en = now() - interval '1 hour'");
await db.query('select juegos_salas_cerrar()'); assert.equal((await db.query("select count(*)::int n from juegos_salas where estado <> 'cerrada'")).rows[0].n, 0); assert.equal((await db.query('select count(*)::int n from juegos_secretos')).rows[0].n, 0);
await db.exec('alter table juegos_salas enable trigger juegos_salas_version');
await uno(2, "select juegos_anadir('preguntas', 'acabe en la cárcel', 'suave')");
const vieja = await uno(1, "select juegos_sala_crear(array['suave'], $1, false)", [[U(2)]]); await uno(2, 'select juegos_sala_entrar($1)', [vieja]);
await uno(1, 'select juegos_sala_siguiente($1)', [vieja]); await uno(1, 'select juegos_sala_votar($1, $2)', [vieja, U(2)]); await uno(2, 'select juegos_sala_votar($1, $2)', [vieja, U(2)]);
x = await sala(vieja); assert.equal(x.estado, 'revelada'); assert.equal(x.juego, 'probable'); await uno(1, 'select juegos_sala_salir($1)', [vieja]); await uno(2, 'select juegos_sala_salir($1)', [vieja]); assert.equal((await sala(vieja)).estado, 'cerrada');
assert.ok((await uno(1, "select mod_lista('juegos')")).some((z) => z.grupo === 'Temas'));
console.log('juegos: bien');

// ---------- Quince en todos los juegos, con los avisos contados
const T = Array.from({ length: 15 }, (_, i) => i + 1), avisos = async (s) => (await db.query("select * from realtime.messages where topic = $1 order by n", [`sala:${s}`])).rows;
for (const j of ['sintonia', 'ranking', 'telepatia', 'contesta', 'impostor']) {
  s = await abrir(1, j, T.slice(1)); await mal(uno(16, 'select juegos_sala_entrar($1)', [s]), /caben 15/);
  await jugar(1, s, 'opciones', j === 'impostor' ? { rondas: 1 } : j === 'contesta' ? { porPersona: 1 } : {}); await jugar(1, s, 'empezar'); x = await sala(s); assert.equal(x.datos.juegan.length, 15);
  let vueltas = 0;
  while (x.datos.fase !== 'final' && vueltas++ < 60) {
    const f = x.datos.fase, l = x.datos.juegan.map(N);
    if (f === 'resultado') { await jugar(1, s, 'siguiente'); if (vueltas > 3 && j !== 'impostor' && j !== 'ranking') break; }
    else if (j === 'sintonia' && f === 'escribiendo') for (const n of l) await jugar(n, s, 'pista', { t: `p${n}` });
    else if (j === 'sintonia') for (const n of l.filter((n) => U(n) !== x.datos.da)) await jugar(n, s, 'aguja', { v: n * 6 });
    else if (j === 'ranking') for (const n of l) await jugar(n, s, 'puesto', { n: x.ronda, p: ((x.ronda + n) % 10) + 1 });
    else if (j === 'telepatia') for (const n of l) await jugar(n, s, 'palabra', { t: `${'abcdefghijklmno'[n - 1].repeat(4)} ${x.ronda === 1 ? 'uno' : 'dos'}` });
    else if (j === 'contesta' && f === 'escribiendo') for (const n of l) await jugar(n, s, 'respuesta', { t: `${'abcdefghijklmno'[n - 1].repeat(5)}` });
    else if (j === 'contesta') for (const n of l.filter((n) => U(n) !== x.datos.prota)) await jugar(n, s, 'voto', { i: ((await mio(n, s)).mi.mia + 1) % 15 });
    else if (f === 'papel') for (const n of l) await jugar(n, s, 'lista');
    else if (f === 'pistas') await jugar(l[x.datos.turno % 15], s, 'dicha', { turno: x.datos.turno });
    else if (f === 'votando') for (const n of l) await jugar(n, s, 'voto', { u: U(n % 15 + 1) });
    else if (f === 'adivina') await jugar(l.find((n) => U(n) !== x.datos.impostor), s, 'adivina', { si: false });
    x = await sala(s);
  }
  const m = await avisos(s); assert.ok(m.length > 5 && m.every((a) => a.private && a.payload.sala.v > 0 && !('usadas' in a.payload.sala)));
  assert.ok(!m.some((a) => /"(punto|autores|impostor)":/.test(JSON.stringify(a.payload)) && !['resultado', 'final', 'adivina'].includes(a.payload.sala.datos.fase)), 'los avisos no llevan secretos');
  for (const n of T) await uno(n, 'select juegos_sala_salir($1)', [s]);
  assert.equal((await sala(s)).estado, 'cerrada');
}
// Una operacion, un aviso. Si solo cambia quien esta listo, no se avisa de cada uno y queda pendiente
s = await abrir(1, 'telepatia', [2, 3, 4]); let antes = (await avisos(s)).length; await jugar(1, s, 'empezar'); assert.equal((await avisos(s)).length, antes + 1);
const e1 = await jugar(1, s, 'palabra', { t: 'uno' }), e2 = await jugar(2, s, 'palabra', { t: 'dos' }); assert.ok(e2.pendiente || e1.pendiente);
if (e2.pendiente) { await new Promise((ok) => setTimeout(ok, 550)); antes = (await avisos(s)).length; await uno(2, 'select juegos_sala_avisar($1)', [s]); const m = await avisos(s); assert.equal(m.length, antes + 1); assert.equal(m.at(-1).payload.sala.datos.listos.length, 2); }
const oye = (n, t) => uno(n, 'select juegos_oye($1)', [t]);
assert.deepEqual([await oye(4, `sala:${s}`), await oye(5, `sala:${s}`), await oye(5, 'salas')], [true, false, true]);
// Datos de la partida para el admin
await uno(2, 'select juegos_sala_mio($1, -1, $2)', [s, JSON.stringify({ movil: 'iPhone', jugadas: 4, retraso: 120, peor: 900, llegada: 80, reconexiones: 1, errores: 2 })]);
const dp = await uno(1, 'select juegos_partidas_ver()'); assert.equal(dp[0].juego, 'telepatia'); assert.equal(dp[0].jugadores, 4); assert.equal(dp[0].gente[0].errores, 2); assert.ok(dp[0].avisos > 0 && dp[0].pico > 0);
assert.ok(dp.some((z) => z.juego === 'impostor' && z.completa && z.acabo)); await mal(uno(2, 'select juegos_partidas_ver()'), /admin/);

// ---------- Salas a la vista y cierres
let ab = await uno(9, 'select juegos_salas_abiertas()'); const est = (z) => ab.find((k) => k.id === z);
assert.equal(est(s).gente.length, 4); assert.equal(est(s).dentro, false); assert.equal(est(s).jugando, true); assert.ok(!('codigo' in est(s)));
await db.query("update juegos_presencia set visto_en = now() - interval '2 minutes' where sala = $1 and usuario = $2", [s, U(3)]); ab = await uno(9, 'select juegos_salas_abiertas()'); assert.equal(est(s).gente.length, 3, 'quien se ha ido no cuenta');
await uno(1, 'select juegos_sala_salir($1)', [s]); ab = await uno(9, 'select juegos_salas_abiertas()'); assert.equal(est(s).abrio, U(1), 'sigue siendo la sala de quien la abrio'); assert.notEqual((await sala(s)).creador, U(1));
await uno(9, 'select juegos_sala_entrar($1)', [s]); assert.ok((await sala(s)).dentro.includes(U(9)), 'entra quien quiera');
const cerrar = async (z) => { await db.query('select juegos_salas_cerrar()'); return (await sala(z)).estado; }, atras = (z, min) => db.query(`update juegos_presencia set visto_en = now() - interval '${min} minutes' where sala = $1`, [z]);
const viejo = async (z, c, min) => { await db.exec('alter table juegos_salas disable trigger user'); await db.query(`update juegos_salas set ${c} = now() - interval '${min} minutes' where id = $1`, [z]); await db.exec('alter table juegos_salas enable trigger user'); };
await viejo(s, 'creada_en', 60); await viejo(s, 'actualizada_en', 11); await viejo(s, 'esperando_desde', 60); assert.equal(await cerrar(s), 'jugando', 'hay gente'); await atras(s, 9); assert.equal(await cerrar(s), 'jugando'); await atras(s, 11); assert.equal(await cerrar(s), 'cerrada');
s = await abrir(1, 'ranking', [2]); assert.equal(await cerrar(s), 'esperando'); await viejo(s, 'esperando_desde', 31); assert.equal(await cerrar(s), 'cerrada', '30 minutos sin empezar');
// ¿Quien es mas probable?: tambien con la misma via, y al salir quien la creo pasa a otra persona
await meter(2, 'palabras', 'relleno'); await db.query("insert into juegos_entradas (bote, texto, normal, tono, autor) values ('preguntas', 'se duerma', 'se duerma', 'suave', $1), ('preguntas', 'se pierda', 'se pierda', 'suave', $1)", [U(1)]);
s = await uno(1, 'select juegos_sala_crear($1, $2, false)', [['suave'], T.map(U)]); for (const n of T.slice(1)) await uno(n, 'select juegos_sala_entrar($1)', [s]);
await mal(uno(16, 'select juegos_sala_entrar($1)', [s]), /caben 15/);
await jugar(1, s, 'siguiente', {}, 0); await jugar(1, s, 'siguiente', {}, 0); x = await sala(s); assert.equal(x.ronda, 1);
assert.equal((await jugar(2, s, 'voto', { u: U(3) })).mi.voto, U(3)); assert.equal((await mio(4, s)).mi.voto, null);
await uno(1, 'select juegos_sala_salir($1)', [s]); x = await sala(s); assert.equal(x.estado, 'votando'); assert.ok(x.creador !== U(1));
for (const u of x.dentro) await jugar(N(u), s, 'voto', { u: U(3) }); x = await sala(s); assert.equal(x.estado, 'revelada'); assert.equal(x.resultado.cuentas[U(3)], 14);
for (const u of x.dentro) await uno(N(u), 'select juegos_sala_salir($1)', [s]); assert.equal((await sala(s)).estado, 'cerrada');

// ---------- ¿Quien soy?: lotes
for (let i = 0; i < 60; i++) await db.query("insert into juegos_entradas (bote, texto, normal, autor) values ('palabras', $1, $1, $2)", [`palabra ${i}`, U(1)]);
const lote = (n, m, ...a) => uno(n, 'select juegos_lote($1, $2, $3, $4)', [m, ...[0, 1, 2].map((i) => a[i] ?? [])]), ids = (l) => l.palabras.map((p) => p.id);
const l1 = await lote(1, 'a'), l2 = await lote(2, 'b'), l3 = await lote(2, 'c');
assert.equal(new Set([...ids(l1), ...ids(l2), ...ids(l3)]).size, ids(l1).length * 3, 'cada movil, las suyas'); assert.ok(ids(l1).length >= 20);
const u2 = ids(l1).slice(0, 5), l4 = await lote(1, 'a', ids(l1).slice(5), u2); assert.deepEqual(ids(l4).slice(0, ids(l1).length - 5), ids(l1).slice(5)); assert.equal(ids(l4).length, ids(l1).length); assert.ok(!u2.some((k) => ids(l4).includes(k)));
await lote(1, 'a', ids(l4), u2); assert.deepEqual((await db.query('select veces, ultima_vez is not null h from juegos_entradas where id = any ($1)', [u2])).rows, Array(5).fill({ veces: 1, h: true }), 'repetir la llamada no cuenta dos veces');
await db.query('delete from juegos_entradas where id = $1', [ids(l4)[0]]); assert.ok(!ids(await lote(1, 'a', ids(l4))).includes(ids(l4)[0]));
console.log('juegos: quince, salas, lotes y avisos, bien');

// ---------- Al fondo del bote, sin repetir, y "No mola"
const enBote = async (b) => (await db.query('select id, veces, ultima_vez, apartada_en from juegos_entradas where bote = $1', [b])).rows, veces = async (b) => Object.fromEntries((await enBote(b)).map((e) => [e.id, e.veces]));
const vuelta = async (gente, pp) => { const z = await abrir(1, 'sintonia', gente); await jugar(1, z, 'opciones', { porPersona: pp }); await jugar(1, z, 'empezar'); const l = []; for (const n of [1, ...gente]) l.push(...(await secreto(z, 0, `d:${U(n)}`)).map((d) => d.id)); return [l, z]; };
// Con 43 diales: cinco salas gastan 40 y la sexta ya tiene que repetir.
await db.exec("delete from juegos_entradas where bote = 'diales' and id not in (select id from juegos_entradas where bote = 'diales' order by id limit 43)");
await db.exec("update juegos_entradas set ultima_vez = null, veces = 0 where bote = 'diales'");
const total = (await enBote('diales')).length, sal = []; let z1;
for (let i = 0; i < 5; i++) { const [l, z] = await vuelta([2, 3, 4], 2); assert.equal(new Set(l).size, 8, 'en una partida no se repite'); sal.push(...l); z1 ??= z; }
assert.equal(new Set(sal).size, 40, 'en cinco salas distintas, cuarenta diales distintos'); assert.ok(total >= 43);
const [ult] = await vuelta([2, 3, 4], 2); assert.equal(ult.filter((d) => !sal.includes(d)).length, total - 40, 'primero salen los que faltan'); assert.ok(ult.filter((d) => sal.includes(d)).every((d) => sal.slice(0, 8).includes(d)), 'y despues, los que hace mas que salieron');
// Si no llega para no repetir, lo dice antes de empezar
await db.query("update juegos_entradas set apartada_en = now() where bote = 'diales' and id <> all ($1)", [sal.slice(0, 7)]);
s = await abrir(1, 'sintonia', [2, 3, 4]); await jugar(1, s, 'opciones', { porPersona: 2 }); await mal(jugar(1, s, 'empezar'), /Hacen falta 8 diales distintos y hay 7/);
await jugar(1, s, 'opciones', { porPersona: 1 }); await jugar(1, s, 'empezar'); for (const n of [1, 2, 3]) await jugar(n, s, 'cambiar', { i: 0 }); await mal(jugar(4, s, 'cambiar', { i: 0 }), /No queda otro dial/);
for (const n of [1, 2, 3, 4]) await jugar(n, s, 'pista', { i: 0, t: `p${n}` }); x = await sala(s); assert.ok((await enBote('diales')).some((e) => e.id === x.datos.entrada));
await db.exec("update juegos_entradas set apartada_en = null where bote = 'diales'");
// Impostor: la palabra no se puede saber por su id hasta el final, y no se repite aunque se acabe
s = await abrir(1, 'impostor', [2, 3, 4]); await jugar(1, s, 'opciones', { categoria: 'Ocio' }); const ocio = (await uno(1, 'select juegos_totales()')).categorias.Ocio; await jugar(1, s, 'opciones', { rondas: ocio + 1 }); await mal(jugar(1, s, 'empezar'), /palabras distintas/);
await jugar(1, s, 'opciones', { rondas: ocio }); await jugar(1, s, 'empezar'); const pal = [];
for (let k = 1; k <= ocio; k++) {
  const pid = (await secreto(s, k, 'papel')).id; assert.ok(!JSON.stringify([await visible(2, s), ...(await Promise.all([1]).then(async () => { const v = []; for (const n of [1, 2, 3, 4]) v.push(await mio(n, s)); return v; }))]).includes(pid), 'el id no se ensena en juego');
  for (const n of [1, 2, 3, 4]) await jugar(n, s, 'lista', {}, k); for (;;) { x = await sala(s); if (x.datos.fase !== 'pistas') break; await jugar(1, s, 'dicha', { turno: x.datos.turno }, k); }
  for (const n of [1, 2, 3, 4]) await jugar(n, s, 'voto', { u: U(n === 1 ? 2 : 1) }, k); x = await sala(s); if (x.datos.fase === 'adivina') { await jugar(x.datos.impostor === U(1) ? 2 : 1, s, 'adivina', { si: false }, k); x = await sala(s); }
  assert.equal(x.datos.fase, 'resultado'); assert.equal(x.datos.entrada, pid); pal.push(pid); await jugar(1, s, 'siguiente', {}, k);
}
assert.equal(new Set(pal).size, ocio); assert.equal((await sala(s)).datos.fase, 'final');
let un = []; for (let k = 0; k < ocio; k++) un.push((await uno(2, 'select juegos_sacar_impostor($1, $2)', [un, 'Ocio'])).id); assert.equal(new Set(un).size, ocio); await mal(uno(2, 'select juegos_sacar_impostor($1, $2)', [un, 'Ocio']), /Ya han salido todas/);
// No mola: dos personas distintas, o el admin
const nm = (n, e) => uno(n, 'select juegos_no_mola($1)', [e]), [w1, w2] = pal; const hubo = (await uno(1, 'select juegos_totales()')).impostor;
assert.equal(await nm(2, w1), 'apuntado'); assert.equal(await nm(2, w1), 'quitado'); assert.equal(await nm(3, w1), 'apuntado'); assert.equal((await uno(1, 'select juegos_totales()')).impostor, hubo); assert.equal(await nm(4, w1), 'apartada'); assert.equal(await nm(4, w1), 'apartada');
assert.equal(await nm(1, w2), 'apartada'); assert.equal((await uno(1, 'select juegos_totales()')).impostor, hubo - 2);
for (let k = 0; k < ocio - 2; k++) assert.ok(![w1, w2].includes((await uno(2, 'select juegos_sacar_impostor($1, $2)', [[], 'Ocio'])).id));
await db.query('update juegos_entradas set ultima_vez = null where id = any ($1)', [[w1, w2]]); assert.ok(![w1, w2].includes((await uno(2, 'select juegos_sacar_impostor($1, $2)', [[], 'Ocio'])).id));
assert.equal(await uno(2, "select juegos_apartadas('impostor')"), null, 'solo las ve el admin'); assert.deepEqual((await uno(1, "select juegos_apartadas('impostor')")).map((e) => e.id).sort(), [w1, w2].sort());
await mal(uno(2, 'select juegos_recuperar($1)', [w1])); await uno(1, 'select juegos_recuperar($1)', [w1]); assert.equal((await uno(1, "select juegos_apartadas('impostor')")).length, 1); assert.equal(await nm(2, w1), 'apuntado', 'al recuperarla se empieza de cero');
await uno(1, 'select mod_borrar($1, $2, $3)', ['bote', w2, null]).catch(async () => uno(1, 'select mod_borrar($1, $2)', ['bote', w2])); assert.equal((await uno(1, "select juegos_apartadas('impostor')")).length, 0);
await mal(como(2, 'select * from juegos_no_molan'), /permission/);
// ¿Quien soy?: una apartada y la que ha salido en otro movil se caen del lote
await db.exec('delete from juegos_repartos'); let q1 = ids(await lote(5, 'm')), q2 = q1[1]; await nm(1, q1[0]); await db.query('update juegos_entradas set ultima_vez = clock_timestamp() where id = $1', [q2]); q1 = ids(await lote(5, 'm', q1)); assert.ok(!q1.includes(q2)); assert.equal((await enBote('palabras')).filter((e) => e.apartada_en && q1.includes(e.id)).length, 0);
// ¿Quien es mas probable?: la entrada va con la pregunta
s = await uno(1, 'select juegos_sala_crear($1, $2, false)', [['suave'], [U(2)]]); await uno(2, 'select juegos_sala_entrar($1)', [s]); await jugar(1, s, 'siguiente', {}, 0); x = await sala(s); assert.equal((await db.query('select texto from juegos_entradas where id = $1', [x.datos.entrada])).rows[0].texto, x.pregunta);
assert.equal((await db.query("select count(*)::int n from pg_proc where prosrc ~ 'juegos_peso'")).rows[0].n, 0);
console.log('juegos: al fondo del bote y no mola, bien');
