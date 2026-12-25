// Servidor de desarrollo: sirve web/ e imita lo justo de Supabase sobre un Postgres en memoria,
// con las migraciones reales. Uso: node tests/nube-falsa.mjs  (datos de muestra, codigo 2580 para todos)
// Para medir (tests/rendimiento.mjs): PUERTO, WEB (otra carpeta web), MUCHAS (cartas de relleno) y ESPERA (ms por peticion).
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

process.chdir(path.join(import.meta.dirname, '..'));
const PUERTO = +(process.env.PUERTO ?? 5179), WEB = process.env.WEB ?? 'web', MUCHAS = +(process.env.MUCHAS ?? 0), ESPERA = +(process.env.ESPERA ?? 0), db = new PGlite({ parsers: { 1082: (v) => v }, extensions: { pgcrypto, fuzzystrmatch } });
await db.exec(`create schema auth; create schema extensions;
  create role anon; create role authenticated; create role service_role bypassrls;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public, extensions to anon, authenticated, service_role;
  create publication supabase_realtime;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));

let atasco = { ms: 0, estado: 0, van: [], t0: Date.now() };
const codigos = new Map();
let turno = Promise.resolve();
// Una peticion cada vez: el rol y el usuario son de la conexion.
const como = (uid, f) => (turno = turno.catch(() => {}).then(async () => {
  await db.exec(`set role authenticated; select set_config('app.uid', '${uid ?? ''}', false)`);
  try { return await f(); } finally { await db.exec('reset role'); }
}));
async function alta(nombre, codigo) {
  const id = crypto.randomUUID();
  await db.query('insert into auth.users values ($1)', [id]);
  await db.query('select crear_perfil($1, $2)', [id, nombre]);
  codigos.set(id, codigo);
  return id;
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const usuario = (id) => ({ id, aud: 'authenticated', role: 'authenticated', email: 'x@usuarios.invalid', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() });
const sesion = (id) => ({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 })}.${b64('x')}`, refresh_token: id });
const deToken = (req) => { try { return JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub; } catch { return null; } };

// Datos de muestra inventados
const u1 = await alta('BOT-1', '2580'), u2 = await alta('BOT-2', '2580'), u3 = await alta('BOT-3', '2580');
const hace = (d) => new Date(Date.now() - d * 864e5).toISOString();
async function marcador(uid, d, gente = []) {
  const id = crypto.randomUUID();
  await como(uid, () => db.query('select guardar_contador($1, $2)', [JSON.stringify({ id, visibilidad: 'grupo', grupo_permiso: 'sumar', valor_inicial: 0, color_numero: '#F5F2EA', ...d }), JSON.stringify(gente)]));
  return id;
}
const entrada = (uid, c, tipo, texto) => como(uid, () => db.query('insert into contador_entradas (contador_id, tipo, texto) values ($1, $2, $3)', [c, tipo, texto ?? null]));
await marcador(u1, { titulo: 'Bans en el server', tipo: 'contador', color_fondo: '#A3401F', tipografia: 'grada', valor_inicial: 8 });
await marcador(u1, { titulo: 'Audios de más de 3 minutos', tipo: 'contador', color_fondo: '#5B2A6E', color_numero: '#FF8FB8', tipografia: 'bloque', valor_inicial: 29, visibilidad: 'privado' });
await marcador(u2, { titulo: 'Veces que BOT-3 llega tarde', tipo: 'contador', color_fondo: '#2B3A80', color_numero: '#FFD84D', tipografia: 'estadio', valor_inicial: 112, visibilidad: 'personas' }, [{ usuario_id: u1, permiso: 'sumar' }]);
await marcador(u1, { titulo: 'Cena de Navidad', tipo: 'cuenta', hasta: hace(-9.6), color_fondo: '#6E5514', tipografia: 'titular' });
const racha = await marcador(u1, { titulo: 'BOT-3 sin marcar gol', tipo: 'tiempo', desde: hace(201), color_fondo: '#1F5B4A', color_numero: '#7DE3C0', tipografia: 'marcador', sujeto_usuario: u3 });
await entrada(u2, racha, 'reinicio', 'Gol de cabeza en el último minuto');
await db.query('update contadores set desde = $2 where id = $1', [racha, hace(143.26)]);
// Una competicion con noches ya cerradas: ayer (provisional: queda margen para anotar) y otra con empate.
const comp = await marcador(u1, { titulo: 'Cubatas de la noche', tipo: 'competicion', tema: 'cubatas', color_fondo: '#2A2A2E', tipografia: 'cartel', grupo_permiso: 'ver', periodo: 'dia', periodo_inicio: 0, periodo_fin: 0, zona: 'Europe/Madrid', participantes: [u1, u2, u3], abierta: true, margen_horas: 48, foto_siempre: true });
await db.query(`update contadores set creado_en = now() - interval '9 days', desde = now() - interval '9 days' where id = $1`, [comp]);
for (const [u, d] of [[u1, 1], [u2, 1], [u2, 1], [u1, 4], [u3, 4], [u2, 0]]) {
  await entrada(u, comp, 'suma');
  await db.query(`update contador_entradas set creado_en = now() - make_interval(days => $2::int), periodo = ((now() at time zone 'Europe/Madrid')::date - $2::int), periodo_fin = periodo_fin - make_interval(days => $2::int) where id = (select id from contador_entradas where contador_id = $1 order by creado_en desc limit 1)`, [comp, d]);
}
const c = await marcador(u1, { titulo: 'Frases célebres de BOT-3', tipo: 'contador', color_fondo: '#8E1B2C', tipografia: 'cartel', valor_inicial: 20, sujeto_usuario: u3 });
await db.query(`update contadores set creado_en = now() - interval '80 days', desde = now() - interval '80 days' where id = $1`, [c]);
for (let i = 0; i < 27; i++) await entrada([u1, u2, u3][i % 3], c, i === 20 ? 'resta' : 'suma', { 20: 'Estaba repetido.', 24: 'Dice que el agua con gas engorda' }[i]);
await db.query(`with o as (select id, row_number() over (order by creado_en desc) n from contador_entradas where contador_id = $1)
  update contador_entradas e set creado_en = now() - make_interval(mins => (o.n * o.n * 130)::int) from o where o.id = e.id`, [c]);

const foto = 'https://res.cloudinary.com/demo/image/upload/';
async function carta(uid, nombre, rareza, claves, o = {}) {
  const id = crypto.randomUUID();
  await como(uid, () => db.query('select cartas_guardar($1)', [JSON.stringify({ id, nombre, rareza, claves, foto_url: foto + 'sample.jpg', descripcion: 'Salió de la cocina a las tres de la mañana. Nadie ha sabido explicar qué hacía allí.',
    estadisticas: [{ nombre: 'Fuego', valor: 92 }, { nombre: 'Sigilo', valor: 14 }, { nombre: 'Drama', valor: 100 }], fecha: hace(20), lugar: 'Piso de BOT-2', comunitaria: false, ...o })]));
  return id;
}
const revela = (uid, t) => como(uid, () => db.query('select cartas_revelar($1)', [t]));
const tren = await carta(u1, 'El último tren', 'comun', [['tren'], ['andén', 'estación']], { estadisticas: [] });
await carta(u1, 'Gato de la azotea', 'rara', [['gato'], ['azotea', 'tejado']], { foto_url: foto + 'cld-sample-4.jpg' });
await carta(u2, 'Paella a medianoche', 'epica', [['paella']], { foto_url: foto + 'cld-sample-2.jpg' });
await carta(u2, 'La farola y la guindilla', 'legendaria', [['guindilla'], ['farola', 'linterna'], ['en llamas', 'on fire']], { claves_necesarias: 2, foto_url: foto + 'cld-sample-3.jpg' });
await carta(u3, 'El karaoke infinito', 'mitica', [['karaoke']], { comunitaria: true, foto_url: foto + 'cld-sample-5.jpg' });
// Con todo al maximo, para ver que la carta no cambia de tamano.
await carta(u1, 'La noche que BOT-3 perdió los zapatos', 'legendaria', [['zapatos'], ['noche']], { descripcion: 'Salió descalzo del karaoke, cruzó medio barrio jurando que iba a por hielo y volvió tres horas después con un extintor, dos desconocidos y ninguna explicación que convenciera a nadie. ¡Nunca!'.slice(0, 180), lugar: 'Karaoke de la plaza, al fondo a la izq.' });
await carta(u3, 'Paraguas perdido', 'mitica', [['paraguas'], ['lluvia']], { comunitaria: true });
await carta(u3, 'La mesa del fondo', 'legendaria', [['mesa']]);
await carta(u3, 'Cosa rara', 'comun', [['asdfgh'], ['zxcvbn']]);
await db.query(`update cartas set creado_en = now() - interval '41 days' where creador <> $1`, [u1]);

// Coleccion grande: cartas de los tres, todas en la coleccion de BOT-1.
if (MUCHAS) {
  await db.query(`insert into cartas (id, creador, nombre, descripcion, foto_url, rareza, estadisticas, fecha, lugar, claves_total, claves_necesarias, creado_en)
    select gen_random_uuid(), (array[$2, $3, $4]::uuid[])[1 + n % 3], 'Carta de relleno con nombre ' || n, left(repeat('Nadie ha sabido explicar qué hacía allí a esas horas. ', 1 + n % 4), 180),
      'https://res.cloudinary.com/demo/image/upload/v1/relleno-' || n || '.jpg', (array['comun', 'rara', 'epica', 'legendaria', 'mitica'])[1 + n % 5],
      '[{"nombre":"Fuego","valor":92},{"nombre":"Sigilo","valor":14},{"nombre":"Drama","valor":100}]', now() - make_interval(days => n), 'Piso de BOT-2', 1, 1, now() - make_interval(days => n)
    from generate_series(1, $1::int) n`, [MUCHAS, u1, u2, u3]);
  await db.query(`insert into carta_coleccion (usuario, carta_id, origen, creado_en) select $1, id, case when creador = $1 then 'creada' else 'descubierta' end, creado_en from cartas where nombre like 'Carta de relleno%' on conflict do nothing`, [u1]);
  // Como si llevaran tiempo ahi: si no, todo contaria como recien cambiado.
  if ((await db.query("select to_regprocedure('cartas_marcar()') f")).rows[0].f) await db.exec("alter table cartas disable trigger marcar; update cartas set cambiado_en = now() - interval '1 day' where true; alter table cartas enable trigger marcar");
  await db.query("update carta_coleccion set creado_en = now() - interval '1 day' where creado_en > now() - interval '1 day'");
}

// Azar y Porras
await como(u2, () => db.query(`insert into azar_listas (nombre, visibilidad, opciones) values ('Dónde cenamos', 'grupo', $1)`, [JSON.stringify([{ texto: 'Pizza' }, { texto: 'Sushi', color: '#8E1B2C' }, { texto: 'Hamburguesa' }, { texto: 'Kebab' }, { texto: 'Tacos' }, { texto: 'El chino de siempre' }])]));
const porra = (uid, d, gente = []) => como(uid, () => db.query('select porras_crear($1, $2) id', [JSON.stringify({ cierre: hace(-3), ...d }), gente])).then((r) => r.rows[0].id);
const apuesta = (uid, p, n, f, o) => como(uid, () => db.query('select porras_apostar($1, $2, $3, $4)', [p, n ?? null, f ?? null, o ?? null]));
const p1 = await porra(u1, { pregunta: '¿Cuántos días dura BOT-4 con su novia?', descripcion: 'Empezaron el sábado. Vale desde que lo anunció en el grupo.', tipo: 'numero' });
await apuesta(u2, p1, 45); await apuesta(u3, p1, 120);
const p2 = await porra(u2, { pregunta: '¿Quién llega antes a la cena?', tipo: 'opcion', opciones: ['BOT-1', 'BOT-2', 'BOT-3'] });
await apuesta(u1, p2, null, null, 2); await apuesta(u3, p2, null, null, 2);
await db.query(`update porras set cierre = now() - interval '2 hours' where id = $1`, [p2]);
const p3 = await porra(u3, { pregunta: '¿Qué día sale por fin el viaje?', tipo: 'fecha' });
await apuesta(u1, p3, null, '2027-04-10'); await apuesta(u2, p3, null, '2027-04-02'); await apuesta(u3, p3, null, '2027-04-06');
await como(u3, () => db.query(`select porras_resolver($1, null, '2027-04-05')`, [p3]));
// Cuentas
const grupoDe = (uid, d) => como(uid, () => db.query('select cuentas_grupo_guardar($1) id', [JSON.stringify(d)])).then((r) => r.rows[0].id);
const gasta = (uid, g, concepto, importe, pagador, modo, rep, dias = 0) => como(uid, () => db.query('select cuentas_gasto_guardar($1, $2)', [g, JSON.stringify({ concepto, importe, pagador, fecha: hace(dias).slice(0, 10), modo, reparto: rep.map(([usuario, valor]) => ({ usuario, valor })) })]));
const g1 = await grupoDe(u2, { nombre: 'Viaje a Gijón', miembros: [u1, u3], imagen_url: foto + 'sample.jpg' });
await gasta(u2, g1, 'Casa rural', 31000, u2, 'igual', [[u1], [u2], [u3]], 3); await gasta(u1, g1, 'Gasolina', 6245, u1, 'partes', [[u1, 2], [u2, 1], [u3, 1]], 2); await gasta(u3, g1, 'Sidra', 2750, u3, 'exacto', [[u1, 750], [u3, 2000]]);
const g2 = await grupoDe(u1, { nombre: 'Cena de Navidad', miembros: [u2] });
await gasta(u1, g2, 'Menú', 4701, u1, 'igual', [[u1], [u2]], 1);
const debe = (await db.query('select importe from cuentas_reparto where grupo_id = $1 and usuario_id = $2', [g2, u2])).rows[0].importe;
await como(u2, () => db.query('select cuentas_pagar($1, $2, $3, $4)', [g2, u2, u1, debe]));
await grupoDe(u1, { nombre: 'Regalo de BOT-3', miembros: [u2] });
await db.query('select cartas_publicar_pistas()');
await db.query("update carta_pistas set turno = turno - interval '1 day'");
await revela(u1, 'paella'); await revela(u1, 'farola fiesta'); await revela(u2, 'karaoke'); await revela(u2, 'tren estacion'); await revela(u3, 'gato');
await db.query('select cartas_publicar_pistas()');
await db.query(`insert into carta_avisos select p.id, u.id from carta_pistas p join cartas c on c.id = p.carta_id, usuarios u where c.nombre = 'Cosa rara'`);

// Capsulas: dos selladas, una de hoy y una que ya se abrio
const capsula = async (uid, d, dejada, abre) => { const c = (await como(uid, () => db.query('select capsula_crear($1) id', [JSON.stringify({ para: null, dia: new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10), ...d })]))).rows[0].id;
  await db.query('update capsulas set creado_en = now() + $2::interval, abre = now() + $3::interval, aviso_en = now() + $3::interval where id = $1', [c, dejada, abre]); return c; };
await capsula(u2, { mensaje: 'Aún no' }, '-290 days', '11 days 6 hours 10 minutes'); await capsula(u1, { mensaje: 'Para dentro de mucho' }, '-18 days', '4 years 362 days');
await capsula(u3, { mensaje: 'Solo para dos', para: [u1, u2] }, '-36 days', '528 days');
await capsula(u3, { mensaje: 'Si estáis leyendo esto es que seguimos juntos, que ya es mucho. Apuesto a que BOT-2 sigue llegando tarde y que BOT-1 sigue diciendo que esta es la última. Os quiero, idiotas.',
  fotos: [1, 2, 3].map((i) => `${foto}v1/capsula-${i}.jpg`), predicciones: ['BOT-2 tendrá carnet antes de verano', 'BOT-1 llegará puntual al menos una vez', 'Seguiremos yendo a Gijón'] }, '-365 days', '-1 hour');
const vieja = await capsula(u2, { predicciones: ['En 2026 BOT-3 seguirá sin carnet'] }, '-400 days', '-19 days');
for (const u of [u1, u2]) await como(u, () => db.query('select capsula_abrir($1)', [vieja]));
await db.query("update capsulas_aperturas set abierta_en = now() - interval '19 days'; "); await db.query("update capsulas set abierta_en = now() - interval '19 days' where id = $1", [vieja]);
await como(u2, () => db.query('select capsula_votar($1, 0, true)', [vieja]));

// GENTE=6: mas personas, todas con foto (para ver la ruleta llena).
for (const n of ['BOT-400000000000', 'BOT-5', 'BOT-6', 'BOT-7', 'BOT-8', 'BOT-9', 'BOT-10', 'BOT-11', 'BOT-12', 'BOT-13', 'BOT-14', 'BOT-15'].slice(0, Math.max(0, (process.env.GENTE ?? 0) - 3))) await alta(n, '2580');
if (process.env.GENTE) await db.query('update usuarios set foto_url = $1 || id || $2', [`${foto}v1/`, '.jpg']);

// Encuestas: con nombre, con fotos, anonima, tapadas, muchas opciones, cerradas y empate.
if (process.env.ENCUESTAS !== '0') {
  const todos = (await db.query('select id from usuarios order by creado_en, nombre')).rows.map((r) => r.id);
  const encuesta = async (uid, pregunta, opciones, d = {}, reparte = [], para = []) => {
    const e = (await como(uid, () => db.query('select encuesta_crear($1, $2) id', [JSON.stringify({ pregunta, opciones: opciones.map((o) => (typeof o === 'string' ? { t: o } : o)), ...d }), para]))).rows[0].id;
    const ops = (await db.query('select id from encuestas_opciones where encuesta_id = $1 order by orden', [e])).rows.map((r) => r.id);
    for (const [i, l] of reparte.entries()) if (l?.length && todos[i]) await como(todos[i], () => db.query('select encuesta_votar($1, $2)', [e, l.map((x) => ops[x])]));
    return e;
  };
  const _ = null, dentroDe = (h) => new Date(Date.now() + h * 36e5).toISOString();
  await encuesta(u2, '¿Dónde cenamos el sábado?', ['Casa de BOT-3', 'El japo de la plaza', 'Kebab y a la calle', 'Pizza en el parque'], { anaden: true, cierra_en: dentroDe(9) }, [_, [0], [0], [1], [0], [2], [0], [1], [0], [3], [1], [0], [2]]);
  await encuesta(u3, '¿Quién la lía más en Nochevieja?', [{ u: u1 }, { u: u2 }, { u: u3 }, 'Todos'], { anonima: true }, [_, [1], [1], [2], [0], [1], [2]]);
  await encuesta(u1, '¿Qué días os viene bien la casa rural?', ['Viernes 9', 'Sábado 10', 'Viernes 16', 'Sábado 17'], { varias: true, cierra_en: dentroDe(90) }, [[0, 1], [0, 1, 2], [1], [0, 3], [1, 2], [0, 1, 2, 3]]);
  await encuesta(u2, '¿Cuánto ponemos para el regalo?', ['10 €', '15 €', '20 €', 'Lo que haga falta'], { ver: 'cerrar' }, [[1], [2], [0], [1]]);
  await encuesta(u3, '¿Cuánto tarda BOT-2 en llegar?', ['Diez minutos', 'Una hora', 'No viene'], { ver: 'votar', cierra_en: dentroDe(200) }, [_, [1], [2]]);
  await encuesta(u3, '¿Adónde nos escapamos en Semana Santa?', [{ t: 'Casa rural', f: `${foto}v1/a.jpg` }, { t: 'Playa', f: `${foto}v1/b.jpg` }, { t: 'Montaña', f: `${foto}v1/c.jpg` }, 'Ciudad'], {}, [[0], [0], [1], [2], [1], [0]]);
  await encuesta(u1, '¿Qué cenamos?', ['Burger', 'Japo', 'Italiano', 'Mexicano', 'Kebab', 'Tapas', 'Chino', 'Indio', 'Vegano', 'Bocatas de los que hacía mi abuela'], {}, [[5], [0], [0], [1], [2], [3], [0], [5], [1], [9], [3]]);
  const fin = [await encuesta(u1, '¿Peli del viernes?', ['Shrek 2', 'Torrente', 'Titanic'], {}, [[0], [1], [2], [0], [1], [0], [1]]), await encuesta(u1, '¿Quién conduce a la vuelta?', [{ u: u1 }, { u: u2 }, { u: u3 }], {}, [[1], [1], [1], [0], [2], [1], [1]])];
  for (const e of fin) await como(u1, () => db.query('select encuesta_cerrar($1)', [e]));
  await db.query('update avisos set visto = true where origen in (select id from encuestas)');
}

const acciones = {
  async entrar(d) {
    const u = (await db.query('select id from usuarios where nombre_norm = normalizar_nombre($1)', [d.nombre])).rows[0];
    if (!u || codigos.get(u.id) !== d.codigo) throw new Error('Nombre o código incorrectos.');
    return { sesion: sesion(u.id) };
  },
  async registrar(d) {
    const a = (await db.query('select * from ajustes')).rows[0];
    if (d.clave !== a.clave_grupo) throw new Error('La clave del grupo no es esa.');
    return { sesion: sesion(await alta(d.nombre, d.codigo)) };
  },
  async resetear_codigo(d) { codigos.set(d.usuario, d.nuevo); return { ok: true }; },
  async activar(d) { await db.query('update usuarios set activo = $2 where id = $1', [d.usuario, d.activo]); return { ok: true }; },
  async eliminar(d) { await db.query('delete from auth.users where id = $1', [d.usuario]); return { ok: true }; },
};

async function rest(ruta, q, req, cuerpo) {
  const uid = deToken(req), id = (n) => `"${n.replace(/"/g, '')}"`;
  if (ruta.startsWith('rpc/')) {
    const k = Object.keys(cuerpo ?? {});
    // Como PostgREST: una lista de textos va como array de Postgres, no como JSON.
    const args = (await db.query('select pg_get_function_arguments(oid) a from pg_proc where proname = $1', [ruta.slice(4)])).rows[0]?.a ?? '';
    for (const x of k) if (Array.isArray(cuerpo[x]) && !new RegExp(`\\b${x} jsonb`).test(args)) cuerpo[x] = `{${cuerpo[x].map((v) => `"${v}"`).join(',')}}`;
    const varias = (await db.query('select bool_or(proretset) v from pg_proc where proname = $1', [ruta.slice(4)])).rows[0]?.v;
    const llamada = `${id(ruta.slice(4))}(${k.map((x, i) => `${id(x)} => $${i + 1}`)})`;
    const r = await como(uid, () => db.query(varias ? `select coalesce(jsonb_agg(t), '[]') as r from ${llamada} t` : `select ${llamada} as r`, k.map((x) => (cuerpo[x] === null ? null : typeof cuerpo[x] === 'object' ? JSON.stringify(cuerpo[x]) : cuerpo[x]))));
    return r.rows[0]?.r ?? null;
  }
  const t = id(ruta), p = [], donde = [];
  for (const [k, v] of q) if (v.startsWith('eq.')) { p.push(v.slice(3)); donde.push(`${id(k)} = $${p.length}`); }
  const w = donde.length ? ` where ${donde.join(' and ')}` : '', 
    // Lo unico que se pide junto: las personas de una lista de Azar.
    sel = (q.get('select') ?? '*').replace('miembros:azar_listas_miembros(usuario_id)', `(select coalesce(jsonb_agg(jsonb_build_object('usuario_id', m.usuario_id)), '[]') from azar_listas_miembros m where m.lista_id = azar_listas.id) miembros`);
  const orden = q.get('order') ? ` order by ${id(q.get('order').split('.')[0])} ${q.get('order').endsWith('desc') ? 'desc' : 'asc'}` : '';
  const lim = q.get('limit') ? ` limit ${+q.get('limit')}` : '';
  let sql, k;
  if (req.method === 'GET') sql = `select ${sel} from ${t}${w}${orden}${lim}`;
  if (req.method === 'DELETE') sql = `delete from ${t}${w} returning ${sel}`;
  if (req.method === 'PATCH') { k = Object.keys(cuerpo); sql = `update ${t} set ${k.map((x) => { p.push(cuerpo[x]); return `${id(x)} = $${p.length}`; })}${w} returning ${sel}`; }
  if (req.method === 'POST') { k = Object.keys(cuerpo); sql = `insert into ${t} (${k.map(id)}) values (${k.map((x) => { p.push(cuerpo[x]); return `$${p.length}`; })}) returning ${sel}`; }
  const { rows } = await como(uid, () => db.query(sql, p));
  return req.headers.accept?.includes('vnd.pgrst.object') ? rows[0] : rows;
}

const tipos = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
// Con FOTOS (carpeta con fotos de prueba, en /fotos/), las imagenes no se suben a ningun sitio: solo se apunta lo que pesan (GET /subidas).
const subidas = [];
let turnos = 0;
const peticiones = []; // lo que ha llegado a la IA (GET /peticiones)
if (process.env.FOTOS) await db.exec("update ajustes set imagenes_nube = 'prueba', imagenes_preset = 'prueba'; update secretos set gemini_clave = 'prueba'");
// OneSignal de mentira: apunta las opciones y deja disparar a mano lo que haria el de verdad (window.osFalso).
const ONESIGNAL = `const oyen = {}; const s = { id: '', token: '', optIn: async () => { s.id = '11111111-2222-4333-8444-555555555555'; s.token = 't'; }, optOut: async () => { osFalso.fuera = true; } };
  window.osFalso = { lanza: (n, e) => (oyen[n] ?? []).forEach((f) => f(e)) };
  const OS = { init: async (o) => { osFalso.opciones = o; }, User: { PushSubscription: s }, Notifications: { addEventListener: (n, f) => (oyen[n] ??= []).push(f) } };
  for (const f of window.OneSignalDeferred ?? []) f(OS); window.OneSignalDeferred = { push: (f) => f(OS) };`;
http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PUERTO}`);
  const json = (o, s = 200) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  try {
    if (url.pathname.startsWith('/cloudinary/')) {
      let n = 0;
      for await (const x of req) n += x.length;
      subidas.push(n);
      await new Promise((ok) => setTimeout(ok, 150));
      return json({ secure_url: `${foto}sample.jpg` });
    }
    if (url.pathname === '/subidas') return json(subidas);
    if (url.pathname === '/peticiones') return json(peticiones);
    // La caza: adelanta el reloj de una partida, para no esperar los minutos de verdad.
    if (url.pathname === '/pasan') {
      const s = url.searchParams.get('s'), i = `${+url.searchParams.get('seg')} seconds`;
      await db.query(`update caza.partidas set creada = creada - $2::interval, hasta = hasta - $2::interval, empieza = empieza - $2::interval, fin = fin - $2::interval, en = en - $2::interval, toca = toca - $2::interval where sala = $1`, [s, i]);
      await db.query('update caza.puntos set en = en - $2::interval where sala = $1', [s, i]);
      await db.query('update caza.intentos set hasta = hasta - $2::interval where sala = $1', [s, i]);
      const ms = +url.searchParams.get('seg') * 1000;
      await db.query(`update juegos_salas set v = v + 1, datos = datos || (select coalesce(jsonb_object_agg(k, (datos->>k)::numeric - $2::numeric), '{}') from unnest(array['hasta', 'empieza', 'fin', 'foto_en']) k where datos ? k and jsonb_typeof(datos->k) = 'number') where id = $1`, [s, ms]);
      return json({});
    }
    if (process.env.FOTOS && url.pathname === '/ia') { await db.query('update secretos set gemini_clave = $1', [url.searchParams.get('gemini') ? 'prueba' : null]); return json({}); }
    if (process.env.FOTOS && url.pathname.startsWith('/fotos/')) { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(fs.readFileSync(path.join(process.env.FOTOS, path.basename(url.pathname)))); }
    let crudo = '';
    for await (const x of req) crudo += x;
    const cuerpo = crudo ? JSON.parse(crudo) : null;
    // La base atascada: /atasco?estado=503 (falla), /atasco?ms=60000 (no contesta) o /atasco (se arregla). Devuelve lo que se ha pedido desde la ultima vez.
    if (url.pathname === '/atasco') { const van = JSON.stringify(atasco.van); atasco = { ms: +(url.searchParams.get('ms') ?? 0), estado: +(url.searchParams.get('estado') ?? 0), van: [], t0: Date.now() }; res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(van); }
    if (/^\/(rest|functions|auth)\//.test(url.pathname) && req.method !== 'OPTIONS') {
      atasco.van.push([Date.now() - atasco.t0, url.pathname.split('/').slice(3).join('/')]);
      if (atasco.ms) await new Promise((ok) => setTimeout(ok, atasco.ms));
      if (atasco.estado) { res.writeHead(atasco.estado, { 'Content-Type': 'application/json' }); return res.end('{"message":"Service Unavailable"}'); }
    }
    if (ESPERA && /^\/(rest|functions|auth)\//.test(url.pathname)) await new Promise((ok) => setTimeout(ok, ESPERA));
    if (MUCHAS && url.pathname === '/medir/tocar') { await db.query(`update cartas set descripcion = 'Cambiada ' || $2 where id = $1`, [url.searchParams.get('id'), url.searchParams.get('n')]); return json({}); }
    if (url.pathname === '/functions/v1/acceso') {
      if (!acciones[cuerpo.accion]) return json({ error: 'No está en el servidor de pruebas.' }, 400);
      try { return json(await acciones[cuerpo.accion](cuerpo)); } catch (e) { return json({ error: e.message }, 400); }
    }
    if (url.pathname === '/functions/v1/tiermaker') {
      if (!/prueba/.test(cuerpo.url)) return json({ url: 'https://tiermaker.com/create/otra-1', plan_b: 'sin_imagenes', titulo: 'Snacks', tiers: [{ nombre: 'AMAZING', color: null }, { nombre: 'YUMMY', color: null }], imagenes: [] });
      return json({ url: cuerpo.url, titulo: 'Bocadillos', tiers: [{ nombre: 'Glorioso', color: null }, { nombre: 'Pasable', color: null }, { nombre: 'Una tier con un nombre demasiado largo', color: null }],
        imagenes: Array.from({ length: 9 }, (_, i) => ({ url: `https://tiermaker.com/images/template_images/x/${i}.png`, nombre: i ? '' : 'Lomo con queso' })) });
    }
    if (url.pathname === '/functions/v1/push') {
      if (cuerpo.accion === 'configurar') await db.query('update secretos set onesignal_app = $1, onesignal_clave = $2, push_web = $3', [cuerpo.app, cuerpo.clave || 'x'.repeat(40), cuerpo.web]);
      if (cuerpo.accion === 'quitar') await db.query('update secretos set onesignal_clave = null');
      const s = (await db.query('select onesignal_app, onesignal_clave, (select count(*)::int from push_dispositivos) n from secretos')).rows[0];
      return json({ hay: !!s.onesignal_clave, app: s.onesignal_app, dispositivos: s.n });
    }
    if (url.pathname === '/onesignal-falso.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(ONESIGNAL); }
    if (url.pathname === '/js/core/push.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' });
      return res.end(fs.readFileSync(path.join(WEB, 'js/core/push.js'), 'utf8').replace(/https:\/\/cdn\.onesignal\.com[^']*/, '/onesignal-falso.js'));
    }
    if (url.pathname === '/functions/v1/nombres') {
      peticiones.push(cuerpo);
      if (cuerpo.accion === 'limpiar') return json({ nombres: cuerpo.textos.map((x) => (x.alt || x.titulo).split(' ').slice(0, 2).join(' ')) });
      if (cuerpo.accion === 'famoso') return json({ nombre: 'Famoso de prueba' });
      if (cuerpo.accion !== 'sugerir') return json({ hay: true, modelo: 'prueba', minuto: 8, dia: 200, famosos: { hay: false, activo: false, region: 'eu-west-1', confianza: 95, dia: 100 } });
      return json(turnos++ === 1 ? { espera: 2 } : { nombres: cuerpo.imagenes.map((x, i) => (i === 1 ? null : `Sugerido ${i + 1}`)) });
    }
    if (process.env.FOTOS && url.pathname === '/js/core/imagenes.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' });
      return res.end(fs.readFileSync(path.join(WEB, 'js/core/imagenes.js'), 'utf8').replace('https://api.cloudinary.com/', `http://localhost:${PUERTO}/cloudinary/`));
    }
    if (url.pathname === '/auth/v1/user') return json(usuario(deToken(req)));
    if (url.pathname.startsWith('/auth/')) return json({});
    if (url.pathname.startsWith('/rest/v1/')) return json(await rest(url.pathname.slice(9), url.searchParams, req, cuerpo));
    if (url.pathname === '/js/config.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      return res.end(fs.readFileSync(path.join(WEB, 'js/config.js'), 'utf8').replace(/SUPABASE_URL = '.*'/, `SUPABASE_URL = 'http://localhost:${PUERTO}'`).replace(/SUPABASE_CLAVE = '.*'/, `SUPABASE_CLAVE = 'local'`));
    }
    const raiz = path.resolve(WEB);
    let f = path.join(raiz, decodeURIComponent(url.pathname));
    if (f !== raiz && !f.startsWith(raiz + path.sep)) return json({}, 403);
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) return json({}, 404);
    res.writeHead(200, { 'Content-Type': `${tipos[f.split('.').pop()] ?? 'application/octet-stream'};charset=utf-8`, 'Cache-Control': 'no-store' });
    res.end(fs.readFileSync(f));
  } catch (e) { console.error(req.method, req.url, e.message); json({ message: e.message, code: e.code }, 400); }
}).listen(PUERTO, '127.0.0.1', () => console.log(`http://localhost:${PUERTO}`));
