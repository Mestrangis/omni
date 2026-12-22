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
  create publication supabase_realtime;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`, N = (u) => Number(u.at(-1));
async function como(n, sql, p) {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); }
}
const uno = async (...a) => Object.values((await como(...a))[0])[0];
for (const n of [1, 2, 3, 4, 5]) { await db.query('insert into auth.users values ($1)', [U(n)]); await db.query('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); }
await db.query('update usuarios set es_admin = (id = $1)', [U(1)]);

const abrir = async (n, j, otros) => { const s = await uno(n, 'select juegos_sala_abrir($1, $2)', [j, otros.map(U)]); for (const o of otros) await uno(o, 'select juegos_sala_entrar($1)', [s]); return s; };
const jugar = (n, s, a, d = {}, r = null) => uno(n, 'select juegos_sala_jugar($1, $2, $3, $4)', [s, a, JSON.stringify(d), r]);
const mio = async (n, s, v = -1) => uno(n, 'select juegos_sala_mio($1, $2)', [s, v]);
const sala = async (s) => (await db.query('select * from juegos_salas where id = $1', [s])).rows[0];
const mal = (p, re) => assert.rejects(p, re);
const secreto = async (s, r, c) => (await db.query('select valor from juegos_secretos where sala = $1 and ronda = $2 and clave = $3', [s, r, c])).rows[0]?.valor;
const visible = async (n, s) => JSON.stringify(await como(n, 'select * from juegos_salas where id = $1', [s]));

// ---------- Botes
let t = await uno(2, 'select juegos_totales()');
assert.deepEqual([t.diales, t.temas, t.impostor, t.contesta], [7, 20, 80, 60]);
const meter = (n, b, x, e = null, f = false) => uno(n, 'select juegos_anadir($1, $2, null, $4, $3)', [b, x, e && JSON.stringify(e), f]);
assert.equal((await meter(2, 'diales', 'elegante', { der: 'CUTRE' })).estado, 'repetida', 'al reves es el mismo dial');
assert.equal((await meter(2, 'diales', 'Frío', { der: 'Caliente' })).estado, 'anadida');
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
assert.equal((await uno(1, 'select mod_bote($1)', ['diales'])).length, 8);
const frase = (await db.query("select id from juegos_entradas where bote = 'bingo' limit 1")).rows[0].id;
await uno(1, 'select mod_editar($1, $2, $3)', ['bote', frase, JSON.stringify({ texto: 'Otra frase' })]);

// ---------- Salas: quien entra, quien manda y quien no
let s = await abrir(1, 'sintonia', [2]);
assert.equal((await uno(2, 'select juegos_totales()')).vistos.join(), 'sintonia', 'entrar quita la marca de nuevo');
assert.equal((await como(4, 'select * from juegos_salas')).length, 0);
assert.equal(await mio(4, s), null);
await mal(jugar(1, s, 'empezar'), /al menos 3/);
await mal(jugar(2, s, 'opciones', { porPersona: 1 }), /quien lleva/);
await uno(3, 'select juegos_sala_entrar(null, $1)', [(await sala(s)).codigo.toLowerCase()]);
assert.equal((await sala(s)).opciones.porPersona, 2);

// ---------- Sintonia, entera
await jugar(1, s, 'empezar');
let x = await sala(s);
assert.equal(x.datos.rondas, 6);
await mal(jugar(1, s, 'opciones', { porPersona: 1 }), /ya ha empezado/);
let puntos = { [U(1)]: 0, [U(2)]: 0, [U(3)]: 0 }, rondas = 0, cayo = false, turnos = {};
while (x.datos.fase !== 'final') {
  rondas++;
  const da = N(x.datos.da), otros = [1, 2, 3].filter((n) => n !== da);
  turnos[da] = (turnos[da] ?? 0) + 1;
  const m = await mio(da, s);
  assert.ok(m.mi.punto >= 0 && m.mi.punto <= 100);
  for (const o of otros) { const y = await mio(o, s); assert.ok(!('punto' in y.mi)); assert.ok(!JSON.stringify(y).includes('punto"')); await mal(jugar(o, s, 'pista', { t: 'x' }), /no te toca/); }
  let punto = m.mi.punto;
  if (rondas === 1) {
    await jugar(da, s, 'cambiar'); const y = await sala(s);
    assert.notDeepEqual(y.datos.dial, x.datos.dial);
    await mal(jugar(da, s, 'cambiar'), /una vez/);
    punto = (await mio(da, s)).mi.punto;
  }
  await jugar(da, s, 'pista', { t: ' Un kebab  con cubiertos ' });
  assert.equal((await sala(s)).datos.pista, 'Un kebab con cubiertos');
  await mal(jugar(da, s, 'aguja', { v: 3 }), /no mueves/);
  // Un punto exacto en cada franja, sin salirse
  const a = punto > 50 ? punto - 5 : punto + 5;
  await jugar(otros[0], s, 'aguja', { v: 50 }); await jugar(otros[0], s, 'aguja', { v: punto }); // se puede cambiar mientras falte alguien
  x = await sala(s);
  assert.deepEqual(x.datos.listos, [U(otros[0])]); assert.ok(!('agujas' in x.datos));
  assert.ok(!(await visible(otros[1], s)).includes('"agujas":'));
  if (rondas === 2) { // a mitad se cae uno: el anfitrion sigue sin el y vuelve a su sitio
    cayo = true;
    const jefe = N(x.creador), fuera = otros[1] === jefe ? null : otros[1];
    if (fuera) {
      await jugar(jefe, s, 'sin', { u: U(fuera) }); x = await sala(s);
      assert.equal(x.datos.fase, 'resultado'); assert.equal(x.dentro.length, 2);
      await mal(jugar(fuera, s, 'aguja', { v: 1 }), /Has salido/);
      await uno(fuera, 'select juegos_sala_entrar($1)', [s]);
      assert.equal((await sala(s)).dentro.length, 3);
    } else await jugar(otros[1], s, 'aguja', { v: a });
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
assert.equal(rondas, 6); assert.deepEqual(turnos, { 1: 2, 2: 2, 3: 2 }); assert.ok(cayo);
assert.equal(x.datos.mejor.d, 0);
// Nada que decir fuera del dial: 0 en los dos
await jugar(N(x.creador), s, 'otra'); await jugar(N(x.creador), s, 'opciones', { porPersona: 1 }); await jugar(N(x.creador), s, 'empezar'); x = await sala(s);
{ const da = N(x.datos.da), p = (await mio(da, s)).mi.punto; await jugar(da, s, 'pista', { t: 'a' }); for (const o of [1, 2, 3].filter((n) => n !== da)) await jugar(o, s, 'aguja', { v: p > 50 ? 0 : 100 }); x = await sala(s); assert.ok(Object.values(x.datos.sumas).every((v) => v === 0)); }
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
  if (n === 2) await mal(jugar(1, s, 'puesto', { n, p: 9 }, n), /ya lo has/);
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
await db.query("update juegos_presencia set visto_en = now() - interval '1 hour'"); await db.exec('alter table juegos_salas disable trigger juegos_salas_version'); await db.query("update juegos_salas set actualizada_en = now() - interval '1 hour'");
await db.query('select juegos_salas_cerrar()'); assert.equal((await db.query("select count(*)::int n from juegos_salas where estado <> 'cerrada'")).rows[0].n, 0); assert.equal((await db.query('select count(*)::int n from juegos_secretos')).rows[0].n, 0);
await db.exec('alter table juegos_salas enable trigger juegos_salas_version');
await uno(2, "select juegos_anadir('preguntas', 'acabe en la cárcel', 'suave')");
const vieja = await uno(1, "select juegos_sala_crear(array['suave'], $1, false)", [[U(2)]]); await uno(2, 'select juegos_sala_entrar($1)', [vieja]);
await uno(1, 'select juegos_sala_siguiente($1)', [vieja]); await uno(1, 'select juegos_sala_votar($1, $2)', [vieja, U(2)]); await uno(2, 'select juegos_sala_votar($1, $2)', [vieja, U(2)]);
x = await sala(vieja); assert.equal(x.estado, 'revelada'); assert.equal(x.juego, 'probable'); await uno(1, 'select juegos_sala_salir($1)', [vieja]); assert.equal((await sala(vieja)).estado, 'cerrada');
assert.ok((await uno(1, "select mod_lista('juegos')")).some((z) => z.grupo === 'Temas'));
console.log('juegos: bien');
