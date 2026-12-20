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
const marcos = await alta('Marcos', '2580'), ana = await alta('Ana', '2580'), luis = await alta('Luis', '2580');
const hace = (d) => new Date(Date.now() - d * 864e5).toISOString();
async function marcador(uid, d, gente = []) {
  const id = crypto.randomUUID();
  await como(uid, () => db.query('select guardar_contador($1, $2)', [JSON.stringify({ id, visibilidad: 'grupo', grupo_permiso: 'sumar', valor_inicial: 0, color_numero: '#F5F2EA', ...d }), JSON.stringify(gente)]));
  return id;
}
const entrada = (uid, c, tipo, texto) => como(uid, () => db.query('insert into contador_entradas (contador_id, tipo, texto) values ($1, $2, $3)', [c, tipo, texto ?? null]));
await marcador(marcos, { titulo: 'Bans en el server', tipo: 'contador', color_fondo: '#A3401F', tipografia: 'grada', valor_inicial: 8 });
await marcador(marcos, { titulo: 'Audios de más de 3 minutos', tipo: 'contador', color_fondo: '#5B2A6E', color_numero: '#FF8FB8', tipografia: 'bloque', valor_inicial: 29, visibilidad: 'privado' });
await marcador(ana, { titulo: 'Veces que Luis llega tarde', tipo: 'contador', color_fondo: '#2B3A80', color_numero: '#FFD84D', tipografia: 'estadio', valor_inicial: 112, visibilidad: 'personas' }, [{ usuario_id: marcos, permiso: 'sumar' }]);
await marcador(marcos, { titulo: 'Cena de Navidad', tipo: 'cuenta', hasta: hace(-9.6), color_fondo: '#6E5514', tipografia: 'titular' });
const racha = await marcador(marcos, { titulo: 'Luis sin marcar gol', tipo: 'tiempo', desde: hace(201), color_fondo: '#1F5B4A', color_numero: '#7DE3C0', tipografia: 'marcador', sujeto_usuario: luis });
await entrada(ana, racha, 'reinicio', 'Gol de cabeza en el último minuto');
await db.query('update contadores set desde = $2 where id = $1', [racha, hace(143.26)]);
const c = await marcador(marcos, { titulo: 'Frases célebres de Luis', tipo: 'contador', color_fondo: '#8E1B2C', tipografia: 'cartel', valor_inicial: 20, sujeto_usuario: luis });
await db.query(`update contadores set creado_en = now() - interval '80 days', desde = now() - interval '80 days' where id = $1`, [c]);
for (let i = 0; i < 27; i++) await entrada([marcos, ana, luis][i % 3], c, i === 20 ? 'resta' : 'suma', { 20: 'Estaba repetido.', 24: 'Dice que el agua con gas engorda' }[i]);
await db.query(`with o as (select id, row_number() over (order by creado_en desc) n from contador_entradas where contador_id = $1)
  update contador_entradas e set creado_en = now() - make_interval(mins => (o.n * o.n * 130)::int) from o where o.id = e.id`, [c]);

const foto = 'https://res.cloudinary.com/demo/image/upload/';
async function carta(uid, nombre, rareza, claves, o = {}) {
  const id = crypto.randomUUID();
  await como(uid, () => db.query('select cartas_guardar($1)', [JSON.stringify({ id, nombre, rareza, claves, foto_url: foto + 'sample.jpg', descripcion: 'Salió de la cocina a las tres de la mañana. Nadie ha sabido explicar qué hacía allí.',
    estadisticas: [{ nombre: 'Fuego', valor: 92 }, { nombre: 'Sigilo', valor: 14 }, { nombre: 'Drama', valor: 100 }], fecha: hace(20), lugar: 'Piso de Ana', comunitaria: false, ...o })]));
  return id;
}
const revela = (uid, t) => como(uid, () => db.query('select cartas_revelar($1)', [t]));
const tren = await carta(marcos, 'El último tren', 'comun', [['tren'], ['andén', 'estación']], { estadisticas: [] });
await carta(marcos, 'Gato de la azotea', 'rara', [['gato'], ['azotea', 'tejado']], { foto_url: foto + 'cld-sample-4.jpg' });
await carta(ana, 'Paella a medianoche', 'epica', [['paella']], { foto_url: foto + 'cld-sample-2.jpg' });
await carta(ana, 'Miguel y la guindilla', 'legendaria', [['guindilla'], ['Miguel', 'Mitchell'], ['en llamas', 'on fire']], { claves_necesarias: 2, foto_url: foto + 'cld-sample-3.jpg' });
await carta(luis, 'El karaoke infinito', 'mitica', [['karaoke']], { comunitaria: true, foto_url: foto + 'cld-sample-5.jpg' });
// Con todo al maximo, para ver que la carta no cambia de tamano.
await carta(marcos, 'La noche en que Luis perdió los zapatos', 'legendaria', [['zapatos'], ['noche']], { descripcion: 'Salió descalzo del karaoke, cruzó medio barrio jurando que iba a por hielo y volvió tres horas después con un extintor, dos desconocidos y ninguna explicación que convenciera a nadie. ¡Nunca!'.slice(0, 180), lugar: 'Karaoke de la plaza, al fondo a la izq.' });
await carta(luis, 'Paraguas perdido', 'mitica', [['paraguas'], ['lluvia']], { comunitaria: true });
await carta(luis, 'La mesa del fondo', 'legendaria', [['mesa']]);
await carta(luis, 'Cosa rara', 'comun', [['asdfgh'], ['zxcvbn']]);
await db.query(`update cartas set creado_en = now() - interval '41 days' where creador <> $1`, [marcos]);

// Coleccion grande: cartas de los tres, todas en la coleccion de Marcos.
if (MUCHAS) {
  await db.query(`insert into cartas (id, creador, nombre, descripcion, foto_url, rareza, estadisticas, fecha, lugar, claves_total, claves_necesarias, creado_en)
    select gen_random_uuid(), (array[$2, $3, $4]::uuid[])[1 + n % 3], 'Carta de relleno con nombre ' || n, left(repeat('Nadie ha sabido explicar qué hacía allí a esas horas. ', 1 + n % 4), 180),
      'https://res.cloudinary.com/demo/image/upload/v1/relleno-' || n || '.jpg', (array['comun', 'rara', 'epica', 'legendaria', 'mitica'])[1 + n % 5],
      '[{"nombre":"Fuego","valor":92},{"nombre":"Sigilo","valor":14},{"nombre":"Drama","valor":100}]', now() - make_interval(days => n), 'Piso de Ana', 1, 1, now() - make_interval(days => n)
    from generate_series(1, $1::int) n`, [MUCHAS, marcos, ana, luis]);
  await db.query(`insert into carta_coleccion (usuario, carta_id, origen, creado_en) select $1, id, case when creador = $1 then 'creada' else 'descubierta' end, creado_en from cartas where nombre like 'Carta de relleno%' on conflict do nothing`, [marcos]);
  // Como si llevaran tiempo ahi: si no, todo contaria como recien cambiado.
  if ((await db.query("select to_regprocedure('cartas_marcar()') f")).rows[0].f) await db.exec("alter table cartas disable trigger marcar; update cartas set cambiado_en = now() - interval '1 day' where true; alter table cartas enable trigger marcar");
  await db.query("update carta_coleccion set creado_en = now() - interval '1 day' where creado_en > now() - interval '1 day'");
}

// Azar y Porras
await como(ana, () => db.query(`insert into azar_listas (nombre, visibilidad, opciones) values ('Dónde cenamos', 'grupo', $1)`, [JSON.stringify([{ texto: 'Pizza' }, { texto: 'Sushi', color: '#8E1B2C' }, { texto: 'Hamburguesa' }, { texto: 'Kebab' }, { texto: 'Tacos' }, { texto: 'El chino de siempre' }])]));
const porra = (uid, d, gente = []) => como(uid, () => db.query('select porras_crear($1, $2) id', [JSON.stringify({ cierre: hace(-3), ...d }), gente])).then((r) => r.rows[0].id);
const apuesta = (uid, p, n, f, o) => como(uid, () => db.query('select porras_apostar($1, $2, $3, $4)', [p, n ?? null, f ?? null, o ?? null]));
const p1 = await porra(marcos, { pregunta: '¿Cuántos días dura Pablo con su novia?', descripcion: 'Empezaron el sábado. Vale desde que lo anunció en el grupo.', tipo: 'numero' });
await apuesta(ana, p1, 45); await apuesta(luis, p1, 120);
const p2 = await porra(ana, { pregunta: '¿Quién llega antes a la cena?', tipo: 'opcion', opciones: ['Marcos', 'Ana', 'Luis'] });
await apuesta(marcos, p2, null, null, 2); await apuesta(luis, p2, null, null, 2);
await db.query(`update porras set cierre = now() - interval '2 hours' where id = $1`, [p2]);
const p3 = await porra(luis, { pregunta: '¿Qué día sale por fin el viaje?', tipo: 'fecha' });
await apuesta(marcos, p3, null, '2027-04-10'); await apuesta(ana, p3, null, '2027-04-02'); await apuesta(luis, p3, null, '2027-04-06');
await como(luis, () => db.query(`select porras_resolver($1, null, '2027-04-05')`, [p3]));
// Cuentas
const grupoDe = (uid, d) => como(uid, () => db.query('select cuentas_grupo_guardar($1) id', [JSON.stringify(d)])).then((r) => r.rows[0].id);
const gasta = (uid, g, concepto, importe, pagador, modo, rep, dias = 0) => como(uid, () => db.query('select cuentas_gasto_guardar($1, $2)', [g, JSON.stringify({ concepto, importe, pagador, fecha: hace(dias).slice(0, 10), modo, reparto: rep.map(([usuario, valor]) => ({ usuario, valor })) })]));
const g1 = await grupoDe(ana, { nombre: 'Viaje a Gijón', miembros: [marcos, luis], imagen_url: foto + 'sample.jpg' });
await gasta(ana, g1, 'Casa rural', 31000, ana, 'igual', [[marcos], [ana], [luis]], 3); await gasta(marcos, g1, 'Gasolina', 6245, marcos, 'partes', [[marcos, 2], [ana, 1], [luis, 1]], 2); await gasta(luis, g1, 'Sidra', 2750, luis, 'exacto', [[marcos, 750], [luis, 2000]]);
const g2 = await grupoDe(marcos, { nombre: 'Cena de Navidad', miembros: [ana] });
await gasta(marcos, g2, 'Menú', 4701, marcos, 'igual', [[marcos], [ana]], 1);
const debe = (await db.query('select importe from cuentas_reparto where grupo_id = $1 and usuario_id = $2', [g2, ana])).rows[0].importe;
await como(ana, () => db.query('select cuentas_pagar($1, $2, $3, $4)', [g2, ana, marcos, debe]));
await grupoDe(marcos, { nombre: 'Regalo de Luis', miembros: [ana] });
await db.query('select cartas_publicar_pistas()');
await db.query("update carta_pistas set turno = turno - interval '1 day'");
await revela(marcos, 'paella'); await revela(marcos, 'Miguel fiesta'); await revela(ana, 'karaoke'); await revela(ana, 'tren estacion'); await revela(luis, 'gato');
await db.query('select cartas_publicar_pistas()');
await db.query(`insert into carta_avisos select p.id, u.id from carta_pistas p join cartas c on c.id = p.carta_id, usuarios u where c.nombre = 'Cosa rara'`);

// Capsulas: dos selladas, una de hoy y una que ya se abrio
const capsula = async (uid, d, dejada, abre) => { const c = (await como(uid, () => db.query('select capsula_crear($1) id', [JSON.stringify({ para: null, dia: new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10), ...d })]))).rows[0].id;
  await db.query('update capsulas set creado_en = now() + $2::interval, abre = now() + $3::interval, aviso_en = now() + $3::interval where id = $1', [c, dejada, abre]); return c; };
await capsula(ana, { mensaje: 'Aún no' }, '-290 days', '11 days 6 hours 10 minutes'); await capsula(marcos, { mensaje: 'Para dentro de mucho' }, '-18 days', '4 years 362 days');
await capsula(luis, { mensaje: 'Solo para dos', para: [marcos, ana] }, '-36 days', '528 days');
await capsula(luis, { mensaje: 'Si estáis leyendo esto es que seguimos juntos, que ya es mucho. Apuesto a que Ana sigue llegando tarde y que Marcos sigue diciendo que esta es la última. Os quiero, idiotas.',
  fotos: [1, 2, 3].map((i) => `${foto}v1/capsula-${i}.jpg`), predicciones: ['Ana tendrá carnet antes de verano', 'Marcos llegará puntual al menos una vez', 'Seguiremos yendo a Gijón'] }, '-365 days', '-1 hour');
const vieja = await capsula(ana, { predicciones: ['En 2026 Luis seguirá sin carnet'] }, '-400 days', '-19 days');
for (const u of [marcos, ana]) await como(u, () => db.query('select capsula_abrir($1)', [vieja]));
await db.query("update capsulas_aperturas set abierta_en = now() - interval '19 days'; "); await db.query("update capsulas set abierta_en = now() - interval '19 days' where id = $1", [vieja]);
await como(ana, () => db.query('select capsula_votar($1, 0, true)', [vieja]));

// GENTE=6: mas personas, todas con foto (para ver la ruleta llena).
for (const n of ['Elmatadordedragones', 'Bea', 'Carlos Alberto', 'Dani', 'Elena', 'Fran', 'Gema'].slice(0, Math.max(0, (process.env.GENTE ?? 0) - 3))) await alta(n, '2580');
if (process.env.GENTE) await db.query('update usuarios set foto_url = $1 || id || $2', [`${foto}v1/`, '.jpg']);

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
  const w = donde.length ? ` where ${donde.join(' and ')}` : '', sel = (q.get('select') ?? '*');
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
    if (process.env.FOTOS && url.pathname === '/ia') { await db.query('update secretos set gemini_clave = $1', [url.searchParams.get('gemini') ? 'prueba' : null]); return json({}); }
    if (process.env.FOTOS && url.pathname.startsWith('/fotos/')) { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(fs.readFileSync(path.join(process.env.FOTOS, path.basename(url.pathname)))); }
    let crudo = '';
    for await (const x of req) crudo += x;
    const cuerpo = crudo ? JSON.parse(crudo) : null;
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
