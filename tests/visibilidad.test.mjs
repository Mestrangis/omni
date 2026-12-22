// Quien ve cada cosa (todo el grupo o lista cerrada), que pasa al entrar alguien nuevo, y sumar sin cobertura.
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
for (const n of [1, 2, 3]) await entra(n);
const J = JSON.stringify;
const novedades = async (n) => { await db.query(`select set_config('app.uid', $1, false)`, [U(n)]); const r = (await db.query('select herramienta, que from novedades_mias()')).rows; await db.query(`select set_config('app.uid', '', false)`); return r; };

// Una cosa de cada, para todo el grupo (g) y para la lista cerrada BOT-1 y BOT-2 (p): los que la ven menos quien la crea.
const crear = {
  porra: (vis, l) => rpc(1, 'porras_crear($1, $2)', [J({ pregunta: `Porra ${vis}`, tipo: 'opcion', opciones: ['Si', 'No'], cierre: new Date(Date.now() + 5400e3).toISOString(), visibilidad: vis }), l]),
  contador: (vis, l) => rpc(1, 'guardar_contador($1, $2)', [J({ id: crypto.randomUUID(), titulo: `C ${vis}`, tipo: 'contador', color_fondo: '#2A2A2E', color_numero: '#FFD84D', tipografia: 'cartel', visibilidad: vis, grupo_permiso: 'sumar', desde: new Date().toISOString() }), J(l.map((u) => ({ usuario_id: u, permiso: 'sumar' })))]),
  competicion: (vis, l) => rpc(1, 'guardar_contador($1, $2)', [J({ id: crypto.randomUUID(), titulo: `K ${vis}`, tipo: 'competicion', color_fondo: '#2A2A2E', color_numero: '#FFD84D', tipografia: 'cartel', visibilidad: vis, grupo_permiso: 'ver', abierta: true, periodo: 'dia', zona: 'UTC', participantes: [U(1), U(2)] }), J(l.map((u) => ({ usuario_id: u, permiso: 'sumar' })))]),
  tier: (vis, l) => rpc(1, 'tier_guardar($1)', [J({ titulo: `T ${vis}`, visibilidad: vis, miembros: l, ver_otros: 'siempre', niveles: [{ nombre: 'S', color: '#FF7F7F' }, { nombre: 'A', color: '#FFBF7F' }], elementos: [{ nombre: 'Uno' }, { nombre: 'Dos' }] })]),
  capsula: (vis, l) => rpc(1, 'capsula_crear($1)', [J({ mensaje: 'Hola', predicciones: ['Llueve'], dia: new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10), para: vis === 'grupo' ? null : [U(1), ...l] })]),
  azar: (vis, l) => rpc(1, 'azar_lista_guardar($1, $2)', [J({ id: crypto.randomUUID(), nombre: `A ${vis}`, visibilidad: vis, opciones: [{ texto: 'a' }, { texto: 'b' }] }), l]),
};
const TABLA = { porra: 'porras', contador: 'contadores', competicion: 'contadores', tier: 'tier_plantillas', capsula: 'capsulas', azar: 'azar_listas' };
const g = {}, p = {};
for (const k in crear) { g[k] = await crear[k]('grupo', []); p[k] = await crear[k]('personas', [U(2)]); }
const ve = async (n, k, id) => (await como(n, `select id from ${TABLA[k]} where id = $1`, [id])).length === 1;
const todo = async (n, x) => Object.fromEntries(await Promise.all(Object.keys(crear).map(async (k) => [k, await ve(n, k, x[k])])));
const TODAS = (v) => Object.fromEntries(Object.keys(crear).map((k) => [k, v]));
for (const n of [1, 2]) { assert.deepEqual(await todo(n, g), TODAS(true)); assert.deepEqual(await todo(n, p), TODAS(true)); }
assert.deepEqual(await todo(3, g), TODAS(true)); assert.deepEqual(await todo(3, p), TODAS(false), 'BOT-3 no esta en las listas cerradas');
await como(2, 'select porras_apostar($1, null, null, 0)', [p.porra]);
await como(2, 'select porras_apostar($1, null, null, 0)', [g.porra]);

// Entra BOT-4: lo del grupo, si (tambien lo anterior); las listas cerradas, no.
await db.query(`update porras set creado_en = now() - interval '5 hours'`); // para que toque avisar de que cierra
await db.query(`update capsulas set creado_en = now() - interval '5 hours'`);
await db.query(`update usuarios set creado_en = now() - interval '9 days'`);
await entra(4);
assert.deepEqual(await todo(4, g), TODAS(true));
assert.deepEqual(await todo(4, p), TODAS(false));
// Tampoco por otra via: enlaces directos, estados, clasificaciones, avisos ni puntos.
assert.equal(await rpc(4, 'tier_detalle($1)', [p.tier]), null);
assert.equal((await rpc(4, 'tier_resumen()')).length, 1);
assert.deepEqual(Object.keys(await rpc(4, 'competiciones_estado()')), [g.competicion]);
for (const t of ['porra_miembros', 'contador_miembros', 'azar_listas_miembros', 'capsulas_contenido']) assert.equal((await como(4, `select * from ${t}`)).length, 0, t);
await falla(4, /no existe o no es para ti/, 'select porras_apostar($1, null, null, 0)', [p.porra]);
await falla(4, /ya no existe/, 'select contador_sumar($1, $2)', [p.contador, crypto.randomUUID()]);
await falla(4, undefined, `insert into contador_entradas (contador_id, tipo) values ($1, 'suma')`, [p.contador]);
await falla(4, undefined, 'insert into contador_participantes (contador_id, usuario_id) values ($1, $2)', [p.competicion, U(4)]);
await falla(4, undefined, 'select azar_lista_guardar($1, $2)', [J({ id: g.azar, nombre: 'x', visibilidad: 'grupo', opciones: [{ texto: 'a' }, { texto: 'b' }] }), []]);
await db.query('select avisos_reloj()'); await db.query('update capsulas set abre = now(), aviso_en = now()'); await db.query('select capsulas_avisar()');
const avisos = async (n, que = '%') => (await db.query('select tipo, origen from avisos where usuario = $1 and tipo like $2', [U(n), que])).rows;
assert.deepEqual(await avisos(4), [], 'quien entra nuevo no recibe avisos de lo anterior');
assert.deepEqual(await novedades(4), [], 'ni puntos');
assert.ok((await novedades(3)).some((x) => x.herramienta === 'capsulas'));
assert.ok((await avisos(3, 'porras-cierra')).length === 1 && (await avisos(3, 'capsulas-abre')).length === 1, 'los demas si');

// Se le anade a mano a cada lista: ve tambien lo anterior, y de la porra solo quien ha apostado.
const lista = [U(2), U(4)];
const editarPorra = (id, vis, l) => rpc(1, 'porras_editar($1, $2)', [id, J({ pregunta: 'Porra cambiada', tipo: 'opcion', opciones: ['Si', 'No'], visibilidad: vis, miembros: l })]);
const poner = async (l) => {
  await editarPorra(p.porra, 'personas', l);
  for (const [k, tipo] of [['contador', 'contador'], ['competicion', 'competicion']]) await rpc(1, 'guardar_contador($1, $2)', [J({ id: p[k], titulo: 'C', tipo, color_fondo: '#2A2A2E', color_numero: '#FFD84D', tipografia: 'cartel', visibilidad: 'personas', grupo_permiso: 'ver', desde: new Date().toISOString() }), J(l.map((u) => ({ usuario_id: u, permiso: 'sumar' })))]);
  const d = await rpc(1, 'tier_detalle($1)', [p.tier]);
  await rpc(1, 'tier_guardar($1)', [J({ id: p.tier, titulo: 'Tier', visibilidad: 'personas', miembros: l, niveles: d.niveles, elementos: d.elementos })]);
  await rpc(1, 'capsula_para($1, $2)', [p.capsula, [U(1), ...l]]);
  await rpc(1, 'azar_lista_guardar($1, $2)', [J({ id: p.azar, nombre: 'A', visibilidad: 'personas', opciones: [{ texto: 'a' }, { texto: 'b' }] }), l]);
};
await poner(lista);
assert.deepEqual(await todo(4, p), TODAS(true));
assert.deepEqual((await avisos(4)).map((x) => x.tipo).sort(), ['capsulas-abre', 'porras-nueva', 'tierlists-nueva']);
assert.equal((await como(4, 'select * from porra_apuestas')).length, 0, 'no se destapan las apuestas');
assert.deepEqual((await como(4, 'select apostadores from porras where id = $1', [p.porra]))[0].apostadores, [U(2)]);
await falla(3, undefined, 'select capsula_para($1, null)', [p.capsula]);
await falla(1, /Elige/, 'select capsula_para($1, $2)', [p.capsula, []]);

// Hace cosas, se le quita y se le vuelve a anadir.
await como(4, 'select porras_apostar($1, null, null, 1)', [p.porra]);
await como(4, `insert into contador_entradas (contador_id, tipo) values ($1, 'suma')`, [p.contador]);
await falla(4, undefined, `insert into contador_entradas (contador_id, tipo, texto) values ($1, 'nota', 'hola')`, [p.competicion]); // la ve, pero no participa
await como(4, 'insert into contador_participantes (contador_id, usuario_id) values ($1, $2)', [p.competicion, U(4)]);
await rpc(4, 'contador_sumar($1, $2)', [p.competicion, crypto.randomUUID()]);
const det = await rpc(4, 'tier_detalle($1)', [p.tier]);
await como(4, 'select tier_enviar($1, $2)', [p.tier, J({ [det.niveles[0].id]: det.elementos.map((x) => x.id) })]);
await como(4, 'select capsula_abrir($1)', [p.capsula]); await como(4, 'select capsula_votar($1, 0, true)', [p.capsula]);
await poner([U(2)]);
assert.deepEqual(await todo(4, p), TODAS(false));
assert.deepEqual(await avisos(4), [], 'sus avisos de esas cosas se van');
assert.equal((await como(4, 'select * from porra_apuestas')).length + (await como(4, 'select * from capsulas_contenido')).length + (await como(4, 'select * from contador_entradas')).length, 0);
await falla(4, undefined, 'select contador_sumar($1, $2)', [p.competicion, crypto.randomUUID()]);
assert.deepEqual((await como(2, 'select apostadores from porras where id = $1', [p.porra]))[0].apostadores, [U(2), U(4)], 'su apuesta sigue');
assert.equal((await rpc(2, 'tier_grupo($1)', [p.tier]).catch(() => null)) !== null, true);
assert.equal((await como(2, 'select * from tier_grupo($1)', [p.tier])).every((x) => x.votos === 1), true, 'su version sigue contando');
assert.deepEqual((await rpc(2, 'tier_detalle($1)', [p.tier])).enviados, [U(4)]);
assert.equal((await rpc(2, 'competiciones_estado()'))[p.competicion].participantes.find((x) => x.usuario === U(4)).total, 1);
assert.deepEqual((await db.query('select predicciones from capsulas_contenido where capsula = $1', [p.capsula])).rows[0].predicciones[0].v, { [U(4)]: true });
await poner(lista);
assert.deepEqual(await todo(4, p), TODAS(true));
assert.equal((await como(4, 'select opcion from porra_apuestas where porra_id = $1 and usuario_id = $2', [p.porra, U(4)]))[0].opcion, 1, 'la recupera');
assert.equal((await rpc(4, 'tier_detalle($1)', [p.tier])).votos.length, 2);
assert.equal((await como(4, 'select * from capsulas_contenido where capsula = $1', [p.capsula])).length, 1, 'la capsula sigue abierta para el');
// De todo el grupo a lista cerrada con todos los de ahora: quien entra despues ya no la ve.
await editarPorra(g.porra, 'personas', [U(2), U(3), U(4)]);
await entra(5);
assert.equal(await ve(5, 'porra', g.porra), false); assert.equal(await ve(5, 'contador', g.contador), true);
// Cerrada: cambiar quien la ve ni la abre ni cambia la fecha.
await db.query(`update porras set cierre = now() - interval '1 minute' where id = $1`, [g.porra]);
await editarPorra(g.porra, 'grupo', []);
assert.equal((await como(5, 'select estado, cierre < now() c from porras where id = $1', [g.porra]))[0].c, true);
await falla(5, /cerrada/, 'select porras_apostar($1, null, null, 0)', [g.porra]);
assert.deepEqual((await avisos(5)), []);
// Cartas nuevas: solo cuentan las de despues de llegar.
await db.query(`insert into avisos_hechos (clave, en) values ('cartas:2020-01-01', now() - interval '1 day')`);

// Sumar sin cobertura ----------------------------------------------------------------------------------------------
const H = 3600000, sumar = (n, c, hace, id = crypto.randomUUID(), nota = null) => rpc(n, 'contador_sumar($1, $2, $3, $4)', [c, id, hace, nota]);
await db.query(`update contadores set creado_en = now() - interval '9 days'`);
const valor = async (c) => (await db.query('select valor from contadores where id = $1', [c])).rows[0].valor;
const orden = async (c, u) => (await db.query('select valor from contador_entradas where contador_id = $1 and ($2::uuid is null or para = $2) order by creado_en', [c, u ?? null])).rows.map((x) => x.valor);
await como(2, `insert into contador_entradas (contador_id, tipo) values ($1, 'suma')`, [g.contador]);
await como(2, `insert into contador_entradas (contador_id, tipo) values ($1, 'suma')`, [g.contador]);
await como(2, `insert into contador_entradas (contador_id, tipo) values ($1, 'resta')`, [g.contador]);
const id = crypto.randomUUID(), una = await sumar(3, g.contador, 5 * H, id, '  hola ');
assert.deepEqual([una.valor, una.texto, una.tarde, una.autor], [1, 'hola', false, U(3)]);
assert.ok(Math.abs(Date.now() - new Date(una.creado_en) - 5 * H) < 20000, 'a la hora en que se pulso');
assert.deepEqual(await orden(g.contador), [1, 2, 3, 2]); assert.equal(await valor(g.contador), 2);
// Repetir el envio no la duplica, aunque haya pasado el plazo; y nadie usa el id de otro.
assert.equal((await sumar(3, g.contador, 60 * H, id)).id, id); assert.equal(await valor(g.contador), 2);
await falla(2, /no se puede apuntar/, 'select contador_sumar($1, $2)', [g.contador, id]);
// Plazo de 48 horas, con su codigo.
await assert.rejects(() => sumar(3, g.contador, 48 * H + 60000), (e) => e.code === 'PU048');
await sumar(3, g.contador, 48 * H - 60000);
assert.ok(new Date((await sumar(3, g.contador, -5 * H)).creado_en) <= new Date(Date.now() + 1000), 'nunca en el futuro');
// Dos pulsadas a la vez, sin chocar.
await sumar(3, g.contador, 2 * H); await sumar(3, g.contador, 2 * H);
assert.deepEqual(await orden(g.contador), [1, 2, 3, 4, 5, 6, 5, 6]);
// Competicion por dias (UTC): cae en el dia en que se pulso, en su sitio y sin "anotado tarde".
await como(1, 'select 1'); await sumar(2, g.competicion, 0); await sumar(2, g.competicion, 26 * H);
const filas = (await db.query(`select valor, tarde, (creado_en at time zone 'UTC')::date = periodo cuadra, periodo_fin > creado_en fin from contador_entradas where contador_id = $1 order by creado_en`, [g.competicion])).rows;
assert.deepEqual(filas, [{ valor: 1, tarde: false, cuadra: true, fin: true }, { valor: 2, tarde: false, cuadra: true, fin: true }]);
const est = (await rpc(3, 'competiciones_estado()'))[g.competicion], suyo = est.participantes.find((x) => x.usuario === U(2));
assert.deepEqual([suyo.total, suyo.actual, est.ganadores[0].usuarios], [2, 1, [U(2)]]);
await falla(3, /Ya no puedes sumar/, 'select contador_sumar($1, $2)', [g.competicion, crypto.randomUUID()]); // no participa
// Deshacer una que llego tarde baja las de despues. Con castigo, el +1 vale y el comentario no.
await como(3, 'delete from contador_entradas where id = $1', [id]);
assert.deepEqual(await orden(g.contador), [1, 2, 3, 4, 5, 4, 5]);
await db.query(`insert into castigos (usuario, herramienta, hasta) values ($1, 'contadores', now() + interval '1 day')`, [U(3)]);
assert.equal((await sumar(3, g.contador, H, undefined, 'no')).texto, null);
await falla(3, undefined, `insert into contador_entradas (contador_id, tipo, anotado_en) values ($1, 'suma', now())`, [g.contador]);
console.log('Visibilidad y +1 sin cobertura correcto');
