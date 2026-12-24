// Ensayo de Nochevieja: quince BOT-N en un Postgres en memoria con el reloj adelantado al 31 de diciembre. node tests/nochevieja.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';

// La hora de Postgres en memoria sale de Date.now: se mueve a la que haga falta (hora de Madrid, UTC+1).
const real = Date.now.bind(Date); let salto = 0; Date.now = () => real() + salto;
const ponte = (t) => { salto = Date.parse(`${t}+01:00`) - real(); }, a = (t) => new Date(Date.parse(`${t}+01:00`));
ponte('2026-12-30T12:00:00');
const db = new PGlite({ extensions: { pgcrypto, fuzzystrmatch } });
await db.exec(`create schema auth; create schema extensions;
  create role anon; create role authenticated; create role service_role bypassrls;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public, extensions to anon, authenticated, service_role;
  create publication supabase_realtime;
  create schema realtime; create table realtime.messages (n serial, payload jsonb, event text, topic text, private boolean, extension text default 'broadcast', en timestamptz default clock_timestamp());
  create function realtime.topic() returns text language sql stable as $$ select null::text $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into realtime.messages (payload, event, topic, private) values (payload, event, topic, private) $$;
  grant usage on schema realtime to authenticated;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));
const U = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`, N = (u) => Number(u.slice(-2)), T = Array.from({ length: 15 }, (_, i) => i + 1);
const como = async (n, q, p) => { await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`); try { return (await db.query(q, p)).rows; } finally { await db.exec('reset role'); } };
const uno = async (...x) => Object.values((await como(...x))[0])[0], sql = async (q, p) => (await db.query(q, p)).rows, falla = (p, re) => assert.rejects(p, re);
for (const n of T) { await sql('insert into auth.users values ($1)', [U(n)]); await sql('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); }
await sql('update usuarios set es_admin = (id = $1)', [U(1)]);
const reloj = (f) => db.exec(`select set_config('app.uid', '', false); select ${f}`); // las tareas programadas no son de nadie
const avisos = async (tipo, id = null) => (await sql('select usuario, titulo, texto cuerpo from avisos where tipo = $1 and ($2::text is null or ruta like $2)', [tipo, id && `%${id}%`]));

// ---------- Lo que se deja preparado
const base = { color_fondo: '#2A2A2E', color_numero: '#FFD84D', tipografia: 'cartel', visibilidad: 'grupo', zona: 'Europe/Madrid' };
const K = '20000000-0000-0000-0000-000000000001', C = '20000000-0000-0000-0000-000000000002';
await como(2, `select guardar_contador($1, '[]')`, [JSON.stringify({ ...base, id: K, titulo: 'BOT: noche', tipo: 'competicion', grupo_permiso: 'ver', abierta: true, participantes: T.map(U) })]);
await como(2, `select guardar_contador($1, '[]')`, [JSON.stringify({ ...base, id: C, titulo: 'BOT: suelto', tipo: 'contador', grupo_permiso: 'sumar', valor_inicial: 0 })]);
const cap = await uno(3, 'select capsula_crear($1)', [JSON.stringify({ dia: '2027-01-01', mensaje: 'Feliz año', fotos: [], predicciones: ['Llueve'] })]);
const porra = await uno(4, 'select porras_crear($1, $2)', [JSON.stringify({ tipo: 'numero', pregunta: 'BOT: cuantos', cierre: a('2027-01-01T00:00:00') }), []]);
const porra2 = await uno(4, 'select porras_crear($1, $2)', [JSON.stringify({ tipo: 'fecha', pregunta: 'BOT: cuando', cierre: a('2026-12-31T23:59:00') }), []]);
const enc = '20000000-0000-0000-0000-0000000000e1';
await uno(5, 'select encuesta_crear($1, $2)', [JSON.stringify({ id: enc, pregunta: 'BOT: uvas', opciones: [{ t: 'Si' }, { t: 'No' }], ver: 'cerrar', cierra_en: a('2027-01-01T00:00:00') }), []]);

// ---------- El 31
const estado = async (n = 2) => (await uno(n, 'select competiciones_estado()'))[K], sumar = (n, c, hace = 0, id = crypto.randomUUID()) => uno(n, 'select contador_sumar($1, $2, $3)', [c, id, hace]);
const dentro = (e, u, k = 'actual') => e.participantes.find((p) => p.usuario === U(u))[k];
ponte('2026-12-31T17:59:50'); assert.equal((await estado()).actual.en_curso, false); await sumar(9, K); // antes de empezar: ni en esta noche ni en la de ayer
ponte('2026-12-31T18:00:01'); let e = await estado(); assert.deepEqual([e.actual.clave, e.actual.en_curso], ['2026-12-31', true]); assert.equal(dentro(e, 9), 0);
ponte('2026-12-31T21:30:00');
const bingo = await uno(6, 'select bingo_crear($1, $2, 4, false)', ['BOT: Nochevieja', T.map(U)]);
for (const n of T) await como(n, 'select bingo_escribir($1, $2)', [bingo, JSON.stringify(Array.from({ length: 16 }, (_, i) => ({ i, texto: `Cosa ${n} ${i}` })))]);
const mio = async (n) => (await sql('select cartones from bingo_partidas where id = $1', [bingo]))[0].cartones[U(n)];
ponte('2026-12-31T22:05:00'); await reloj('avisos_reloj()');
let v = await avisos('porras-cierra', porra); assert.equal(v.length, 15); assert.match(v[0].cuerpo, /00:00/); assert.equal((await avisos('encuestas-cierra', enc)).length, 15);
// 23:58: todos a la vez. Diez rondas de quince, con repetidos (la respuesta no llego y se manda otra vez).
ponte('2026-12-31T23:58:00');
for (let k = 0; k < 10; k++) await Promise.all(T.map(async (n) => { const id = crypto.randomUUID(); await cola(() => sumar(n, K, 0, id)); await cola(() => sumar(n, K, 0, id)); await cola(() => sumar(n, C)); }));
function cola(f) { return (cola.t = (cola.t ?? Promise.resolve()).then(f)); }
e = await estado(); assert.ok(T.every((n) => dentro(e, n) === 10)); assert.equal((await sql('select valor from contadores where id = $1', [C]))[0].valor, 150);
await como(7, 'select porras_apostar($1, 40)', [porra]); await como(8, 'select porras_apostar($1, 60)', [porra]);
await falla(como(7, 'select capsula_abrir($1)', [cap]), /sellada/); assert.equal((await como(3, 'select * from capsulas_contenido')).length, 0, 'ni quien la escribio la lee antes');
for (let k = 0; k < 3; k++) await como(6, 'select bingo_marcar($1, $2)', [bingo, (await mio(6))[k]]);
// Tres salas de juego a la vez, empezadas antes de las doce
const abrir = async (j, g) => { const s = await uno(g[0], 'select juegos_sala_abrir($1, $2)', [j, g.map(U)]); for (const n of g.slice(1)) await uno(n, 'select juegos_sala_entrar($1)', [s]); await uno(g[0], "select juegos_sala_jugar($1, 'empezar')", [s]); return s; };
const salas = [await abrir('sintonia', [1, 2, 3, 4, 5]), await abrir('impostor', [6, 7, 8, 9, 10]), await abrir('contesta', [11, 12, 13, 14, 15])];
ponte('2026-12-31T23:59:58'); await como(9, 'select porras_apostar($1, 50)', [porra]); await falla(como(9, "select porras_apostar($1, null, '2027-01-02')", [porra2]), /cerrada/); await uno(10, 'select encuesta_votar($1, $2)', [enc, [(await uno(10, 'select encuesta_ver($1)', [enc])).opciones[0].id]]);
assert.equal((await como(9, 'select * from porra_apuestas where porra_id = $1', [porra])).length, 1, 'antes del cierre solo se ve la propia');

// ---------- Las doce
ponte('2027-01-01T00:00:01');
await falla(como(10, 'select porras_apostar($1, 1)', [porra]), /cerrada/); assert.equal((await como(9, 'select * from porra_apuestas where porra_id = $1', [porra])).length, 3, 'se destapan');
await reloj('avisos_reloj()'); assert.equal((await avisos('porras-pendiente', porra)).length, 1); assert.deepEqual([(await uno(9, 'select encuesta_ver($1)', [enc])).ve, (await uno(9, 'select encuesta_ver($1)', [enc])).cerrada], [true, true]);
await como(7, 'select capsula_abrir($1)', [cap]); assert.equal((await como(7, 'select mensaje from capsulas_contenido'))[0].mensaje, 'Feliz año'); assert.equal((await como(8, 'select * from capsulas_contenido')).length, 0, 'cada cual, al abrirla');
await reloj('capsulas_avisar()'); assert.equal((await avisos('capsulas-abre')).length, 0, 'de madrugada no avisa');
await como(6, 'select bingo_marcar($1, $2)', [bingo, (await mio(6))[3]]); assert.equal((await sql('select marcas from bingo_partidas where id = $1', [bingo]))[0].marcas.length, 4, 'el bingo sigue');
for (const s of salas) assert.equal((await sql('select estado from juegos_salas where id = $1', [s]))[0].estado, 'jugando'); await reloj('juegos_salas_cerrar()');
for (const n of [1, 2, 3, 4, 5]) await uno(n, "select juegos_sala_jugar($1, 'pista', $2)", [salas[0], JSON.stringify({ i: 0, t: `p${n}` })]); assert.equal((await sql('select datos from juegos_salas where id = $1', [salas[0]]))[0].datos.fase, 'agujas');
e = await estado(); assert.deepEqual([e.actual.clave, e.actual.en_curso], ['2026-12-31', true], 'sigue siendo la misma noche'); assert.equal(dentro(e, 5), 10); assert.equal(e.ganadores.length, 0);

// 00:40: +1 pulsados sin cobertura a las 23:50 y a las 00:10
ponte('2027-01-01T00:40:00'); await sumar(5, K, 50 * 6e4); await sumar(5, K, 30 * 6e4); await sumar(5, C, 50 * 6e4); e = await estado(); assert.equal(dentro(e, 5), 12);
let f = await sql("select creado_en, valor from contador_entradas where contador_id = $1 and para = $2 order by creado_en, valor", [K, U(5)]); assert.equal(+f[0].creado_en - +a('2026-12-31T23:50:00') < 1000, true); assert.deepEqual(f.map((x) => x.valor), T.slice(0, 12), 'los numeros van en su orden');
for (const n of T) await cola(() => sumar(n, K)); await sumar(4, K); await sumar(4, K); // 4: 13, 5: 13
const w = await uno(4, 'select widgets_datos($1)', [[K, C]]), wk = w.contadores.find((x) => x.id === K); assert.deepEqual([wk.actual.clave, wk.participantes.find((p) => p.usuario === U(4)).actual, wk.suma], ['2026-12-31', 13, true]);
// Lo que cuesta sumar todos a la vez: pocos avisos y sin datos; y la lista entera de una vez, solo con lo que cada cual ve
const mc = async () => (await sql("select count(*)::int n from realtime.messages where topic = 'marcadores'"))[0].n; await new Promise((r) => setTimeout(r, 550)); const m0 = await mc(), t0 = real(); for (let k = 0; k < 6; k++) for (const n of T) await sumar(n, C);
const n1 = await mc() - m0; assert.ok(n1 >= 1 && n1 <= Math.ceil((real() - t0) / 500) + 1, `${n1} avisos`); assert.deepEqual((await sql("select distinct payload from realtime.messages where topic = 'marcadores'")).map((x) => x.payload), [{}]);
const P = '20000000-0000-0000-0000-000000000003'; await como(8, `select guardar_contador($1, '[]')`, [JSON.stringify({ ...base, id: P, titulo: 'BOT: privado', tipo: 'contador', visibilidad: 'privado', grupo_permiso: 'ver' })]);
for (const n of [8, 9]) { const r = await uno(n, 'select contadores_todo()'), l = await como(n, 'select id from contadores order by creado_en desc'); assert.deepEqual(r.lista.map((x) => x.id), l.map((x) => x.id)); assert.equal(r.lista.some((x) => x.id === P), n === 8); assert.equal(r.participantes.length, 15); assert.equal(r.estados[K].actual.clave, '2026-12-31'); }
// 08:00: se acaba la noche. Empate a 13
ponte('2027-01-01T07:59:58'); assert.equal((await estado()).actual.en_curso, true); ponte('2027-01-01T08:00:01'); e = await estado(); assert.equal(e.actual.en_curso, false);
assert.deepEqual([e.ganadores.length, e.ganadores[0].periodo, e.ganadores[0].n, [...e.ganadores[0].usuarios].sort(), e.ganadores[0].provisional], [1, '2026-12-31', 13, [U(4), U(5)], true]);
// 09:00: pulsado a las 03:00 sin cobertura, y otro a las 08:30 (ya fuera de la noche)
ponte('2027-01-01T09:00:00'); await sumar(5, K, 6 * 3600e3); await sumar(4, K, 30 * 6e4); e = await estado(); assert.deepEqual([e.ganadores[0].usuarios, e.ganadores[0].n], [[U(5)], 14]); assert.equal(e.ganadores.length, 1, 'lo de las 08:30 no abre otra noche');
await reloj('capsulas_avisar()'); v = (await avisos('capsulas-abre')).map((x) => N(x.usuario)).sort((x, y) => x - y); assert.deepEqual(v, T.filter((n) => n !== 7), 'a las 9, a todos menos a quien ya la abrio'); await reloj('capsulas_avisar()'); assert.equal((await avisos('capsulas-abre')).length, 14);
// 12:00: anotar tarde, antes y despues de las doce
ponte('2027-01-01T12:00:00'); assert.deepEqual((await estado()).tardias.map((x) => x.clave).slice(0, 1), ['2026-12-31']);
const tarde = (n, m) => uno(n, "select contador_anotar_tarde($1, '2026-12-31', $2)", [K, m]); await tarde(4, 23 * 60 + 30); await tarde(4, 75); await falla(tarde(4, 9 * 60), /no entra en el horario/);
f = await sql('select creado_en, periodo::text p from contador_entradas where contador_id = $1 and tarde order by creado_en', [K]); assert.deepEqual(f.map((x) => [x.creado_en.toISOString(), x.p]), [['2026-12-31T22:30:00.000Z', '2026-12-31'], ['2027-01-01T00:15:00.000Z', '2026-12-31']]);
e = await estado(); assert.deepEqual([e.ganadores[0].usuarios, e.ganadores[0].n], [[U(4)], 15], 'cambia quien gana');
// La noche siguiente es otra
ponte('2027-01-01T18:00:01'); await sumar(3, K); e = await estado(); assert.deepEqual([e.actual.clave, dentro(e, 3), dentro(e, 3, 'total')], ['2027-01-01', 1, 12]);
ponte('2027-01-02T07:59:00'); assert.equal((await estado()).ganadores[0].provisional, true); ponte('2027-01-02T08:00:01'); await falla(tarde(5, 60), /Ya no se puede/); e = await estado();
assert.deepEqual(e.ganadores.map((g) => [g.periodo, g.n, g.usuarios.map(N), g.provisional]), [['2027-01-01', 1, [3], true], ['2026-12-31', 15, [4], false]], 'ganador final');
await falla(sumar(3, K, 49 * 3600e3), /48 horas/);
// Las cuentas cuadran
const [q] = await sql("select count(*) filter (where tipo = 'suma')::int n, max(valor) v from contador_entradas where contador_id = $1", [C]); assert.deepEqual([q.n, (await sql('select valor from contadores where id = $1', [C]))[0].valor], [241, 241]);
const es = await uno(2, 'select contador_estadisticas($1, $2)', [C, 'Europe/Madrid']); console.log('estadisticas', JSON.stringify(es).slice(0, 600));
assert.deepEqual((await uno(4, 'select porras_resolver($1, 50)', [porra])), [U(9)]);
await reloj('juegos_salas_cerrar()'); assert.ok((await sql("select estado from juegos_salas where id = any ($1)", [salas])).every((x) => x.estado === 'cerrada'));
console.log('nochevieja: bien');
