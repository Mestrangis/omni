// La caza en un Postgres en memoria: partidas enteras con posiciones falsas por Gijon, y lo que nadie debe recibir.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const MIG = process.env.MIG ?? 'supabase/migrations';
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
for (const f of fs.readdirSync(MIG).sort()) await db.exec(fs.readFileSync(`${MIG}/${f}`, 'utf8'));
const U = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
async function como(n, sql, p) {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec("reset role; select set_config('app.uid', '', false)"); }
}
const uno = async (...a) => Object.values((await como(...a))[0])[0];
for (let n = 1; n <= 16; n++) { await db.query('insert into auth.users values ($1)', [U(n)]); await db.query('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); }
const mal = (p, re) => assert.rejects(p, re);
const jugar = (n, s, a, d = {}) => uno(n, 'select juegos_sala_jugar($1, $2, $3)', [s, a, JSON.stringify(d)]);
const mio = (n, s) => uno(n, 'select juegos_sala_mio($1, -1)', [s]);
const fila = async (t, s) => (await db.query(`select * from ${t} where sala = $1`, [s])).rows;
const partida = async (s) => (await fila('caza.partidas', s))[0];

// Gijon, y un punto a tantos metros al este y al norte de otro.
const G = { lat: 43.5414, lng: -5.6622 };
const a = (p, e, n) => ({ lat: p.lat + n / 111195, lng: p.lng + e / (111195 * Math.cos(p.lat * Math.PI / 180)) });
const dista = (p, q) => Math.hypot((q.lat - p.lat) * 111195, (q.lng - p.lng) * 111195 * Math.cos((p.lat + q.lat) / 2 * Math.PI / 180));
const lee = (p, prec = 8) => ({ ...p, prec, en: null });
// Adelanta el reloj de la partida: retrasa todas sus horas.
async function pasan(s, seg, quien = 2) {
  await db.query(`update caza.partidas set creada = creada - $2::interval, hasta = hasta - $2::interval, empieza = empieza - $2::interval, fin = fin - $2::interval, en = en - $2::interval, toca = toca - $2::interval where sala = $1`, [s, `${seg} seconds`]);
  await db.query('update caza.puntos set en = en - $2::interval where sala = $1', [s, `${seg} seconds`]);
  await db.query('update caza.intentos set hasta = hasta - $2::interval where sala = $1', [s, `${seg} seconds`]);
  return mio(quien, s);
}
async function abrir(gente, op = {}, zr = 850) {
  const s = await uno(1, 'select juegos_sala_abrir($1, $2)', ['caza', gente.map(U)]);
  for (const n of gente.slice(1)) await uno(n, 'select juegos_sala_llegar($1)', [s]);
  await jugar(1, s, 'opciones', op);
  await jugar(1, s, 'zona', { ...G, nombre: 'La salida', zlat: G.lat, zlng: G.lng, zr });
  return s;
}
// Coordenadas que salen en un texto: numeros con pinta de latitud o longitud de Gijon.
const coords = (x) => [...JSON.stringify(x).matchAll(/43\.5\d+|-5\.6\d+/g)].map((m) => m[0]);

// ---------- Opciones y sala
{
  const s = await uno(1, 'select juegos_sala_abrir($1, $2)', ['caza', [U(1), U(2)]]);
  await uno(2, 'select juegos_sala_llegar($1)', [s]);
  await mal(jugar(1, s, 'empezar'), /Coloca la salida/);
  await mal(jugar(2, s, 'opciones', { modo: 'rapida' }), /quien lleva la sala/);
  await mal(jugar(2, s, 'zona', { ...G }), /quien lleva la sala/);
  for (const [m, min, cada] of [['rapida', 20, 2], ['normal', 30, 5], ['larga', 45, 7]]) { const r = await jugar(1, s, 'opciones', { modo: m }); assert.deepEqual([r.sala.opciones.min, r.sala.opciones.cada, r.sala.opciones.esconder], [min, cada, 10]); }
  let r = await jugar(1, s, 'opciones', { modo: 'medida', min: 25, cada: 4, esconder: 15 }); assert.deepEqual([r.sala.opciones.min, r.sala.opciones.cada, r.sala.opciones.esconder], [25, 4, 15]);
  for (const [min, pide, da] of [[10, 5, 2], [20, 10, 4], [25, 15, 6], [30, 7, 7], [90, 15, 15]]) { r = await jugar(1, s, 'opciones', { modo: 'medida', min, cada: pide }); assert.equal(r.sala.opciones.cada, da, 'siempre cuatro cierres o mas'); assert.ok(Math.ceil(min / da) - 1 >= 4); }
  r = await jugar(2, s, 'soy', { iphone: true }); assert.deepEqual(r.sala.datos.iphone, [U(2)]);
  r = await jugar(1, s, 'zona', { ...G, nombre: 'Plaza', zlat: G.lat, zlng: G.lng, zr: 700 });
  assert.equal(r.mi.zona.r, 700); assert.equal(coords(r.sala).length, 0, 'la sala no lleva coordenadas'); assert.ok(coords((await mio(2, s)).mi).length);
  await uno(1, 'select juegos_sala_salir($1)', [s]); await uno(2, 'select juegos_sala_salir($1)', [s]);
  assert.equal((await fila('caza.sitios', s)).length, 0, 'al irse todos se borra la salida');
}

// ---------- El circulo: dentro del anterior, con el escondido dentro, nunca en el centro, y sin que se pueda deducir
for (const [n, zr, N] of [[5, 850, 160], [9, 500, 160], [6, 1200, 120], [1, 300, 40], [2, 400, 40]]) {
  const R = (await db.query('select caza.radios($1, $2) r', [zr, n])).rows[0].r, por = Array(n).fill(0), delante = Array(n).fill(0), t0 = Date.now(); let minimo = 1, peor = 0, suma = 0;
  assert.equal(R.length, n + 1); assert.ok(Math.abs(R[n] - 40) < 0.01); assert.ok(R.every((r, i) => !i || r < R[i - 1]));
  for (let i = 0; i < N; i++) {
    const w = Math.random() * 2 * Math.PI, q = zr * 0.9 * Math.sqrt(Math.random()), p = a(G, q * Math.cos(w), q * Math.sin(w)); let c = { ...G, r: zr };
    for (let k = 0; k < n; k++) {
      const r = R[k + 1], x = (await db.query('select * from caza.sortea($1,$2,$3,$4,$5)', [c.lat, c.lng, R.slice(k), p.lat, p.lng])).rows[0], d = dista(x, p) / r;
      assert.ok(dista(c, x) + r <= c.r + 0.01, 'cae entero dentro'); assert.ok(d <= 1.001, `lo contiene: ${d}`); peor = Math.max(peor, d); minimo = Math.min(minimo, d); suma += d;
      const c2 = Math.cos(G.lat * Math.PI / 180), mx = (x.lng - c.lng) * c2, my = x.lat - c.lat, ex = (p.lng - x.lng) * c2, ey = p.lat - x.lat, v = (mx * ex + my * ey) / (Math.hypot(mx, my) * Math.hypot(ex, ey));
      por[k] += v; if (v > 0) delante[k]++; c = { ...x, r };
    }
  }
  console.log(`${n} cierres desde ${zr} m: a ${minimo.toFixed(2)}-${peor.toFixed(2)} del centro (media ${(suma / N / n).toFixed(2)}); esta hacia donde se mueve: ${delante.map((v) => `${Math.round(v / N * 100)}%`).join(' ')} (50% = no se sabe); ${((Date.now() - t0) / N / n).toFixed(0)} ms`);
  assert.ok(minimo > 0.15); if (n > 4) assert.ok(por.at(-1) / N < 0.3 && delante.at(-1) / N < 0.68, 'el movimiento no lo delata');
}

// ---------- Escapado: normal, confirma siempre. Nadie recibe su punto.
{
  const s = await abrir([1, 2, 3, 4], { modo: 'normal', quien: 'elegir', oculto: U(3), foto: true });
  let r = await jugar(1, s, 'empezar'); const cod = (await partida(s)).codigo;
  assert.equal(r.sala.datos.fase, 'escondiendo'); assert.equal(r.sala.datos.oculto, U(3)); assert.equal(r.sala.datos.n, 5);
  assert.match(cod, /^[A-HJ-NP-Z2-9]{4}$/);
  assert.equal((await mio(3, s)).mi.codigo, cod);
  const casa = a(G, 300, -210), visto = [];
  const espia = async () => { for (const n of [1, 2, 4]) { const x = await mio(n, s); assert.equal(x.mi.codigo, undefined); assert.ok(!JSON.stringify(x).includes(cod)); assert.equal(x.mi.punto ?? null, null, 'no toca ver el punto'); visto.push(...coords(x)); } };
  await jugar(3, s, 'punto', { p: [lee(casa)] }); await espia();
  await jugar(2, s, 'salida'); assert.deepEqual((await mio(1, s)).sala.datos.listos, [U(2)]);
  await jugar(3, s, 'escondido', { p: [lee(casa)] });
  assert.equal((await mio(1, s)).sala.datos.fase, 'buscando', 'empieza antes');
  await espia(); await mal(jugar(2, s, 'confirma', { p: [lee(casa)] }), /quien se esconde/); await mal(jugar(3, s, 'codigo', { c: cod }), /los demás/);
  let antes = (await mio(2, s)).mi.circulo;
  for (let k = 1; k <= 5; k++) {
    r = await pasan(s, 235); assert.equal(r.sala.datos.pide ?? null, null); assert.equal(r.mi.prox, null);
    r = await pasan(s, 6); assert.equal(r.sala.datos.pide, k, 'un minuto antes'); assert.equal(r.mi.prox, null);
    await jugar(3, s, 'confirma', { p: [lee(casa), lee(casa)] }); await espia();
    assert.equal((await mio(2, s)).sala.datos.pide ?? null, null);
    if (k !== 2) await jugar(3, s, 'foto', { n: k, foto: 'data:image/jpeg;base64,/9j/4AAQ' });
    r = await pasan(s, 50); const nuevo = r.mi.prox; assert.ok(nuevo, '10 s antes'); assert.equal(r.mi.circulo.n, k - 1, 'pero aun no se ha cerrado');
    assert.ok(dista(antes, nuevo) + nuevo.r <= antes.r + 0.01); assert.ok(dista(nuevo, casa) <= nuevo.r && dista(nuevo, casa) >= nuevo.r * 0.19); await espia();
    r = await pasan(s, 9.5); assert.equal(r.sala.datos.k, k); assert.equal(r.mi.circulo.n, k); assert.equal(r.sala.datos.fotos[k], k !== 2); assert.equal(r.sala.datos.vale, Math.round(250 - 38 * k)); antes = nuevo; await espia();
  }
  assert.ok(Math.abs(antes.r - 40) < 0.01);
  assert.match(await uno(2, 'select caza_foto($1, 1)', [s]), /^data:image/); assert.equal(await uno(5, 'select caza_foto($1, 1)', [s]), null, 'quien no juega no la ve');
  const reales = new Set([String(casa.lat), String(casa.lng), casa.lat.toFixed(6), casa.lng.toFixed(6)]);
  assert.ok(visto.length && visto.every((c) => !reales.has(c)), 'ningun cazador ha recibido la posicion');
  r = await pasan(s, 300); assert.equal(r.sala.datos.como, 'escapado'); assert.equal(r.sala.datos.puntos[U(3)], 300); assert.equal(r.sala.datos.puntos[U(2)], 0);
  assert.ok(r.mi.recorrido.length); assert.equal((await mio(5, s)), null);
  // Lo que se guarda fuera del esquema: ni coordenadas ni codigo, en ninguna tabla que entre en las copias ni en lo que manda Realtime.
  for (const t of ['juegos_salas', 'juegos_secretos', 'avisos', 'push_cola', 'juegos_avisadas', 'juegos_partidas']) assert.equal(coords((await db.query(`select * from public.${t}`)).rows).length, 0, t);
  const m = JSON.stringify((await db.query('select payload from realtime.messages')).rows); assert.equal(coords(m).length, 0); assert.ok(!m.includes(cod));
  const copia = JSON.stringify((await db.query('select copia_datos() c').catch(() => db.query('select 1 c'))).rows); assert.ok(!copia.includes('"caza"')); assert.equal(coords(copia).length, 0);
  for (const t of ['partidas', 'puntos', 'circulos', 'fotos', 'sitios', 'intentos']) await mal(como(2, `select * from caza.${t}`), /permission denied/);
  await mal(como(2, "select caza.mi(x, auth.uid()) from juegos_salas x"), /permission denied/); await mal(como(2, 'select caza_tic()'), /permission denied/);

  // Siguiente ronda: se esconde otro, los puntos siguen y 4 lo encuentra.
  await mal(jugar(1, s, 'siguiente'), /Elige quién/);
  r = await jugar(1, s, 'siguiente', { oculto: U(2) }); assert.equal(r.sala.ronda, 2); assert.equal(r.sala.datos.puntos[U(3)], 300); assert.equal((await fila('caza.fotos', s)).length, 0);
  const c2 = (await partida(s)).codigo;
  await jugar(2, s, 'escondido', { p: [lee(casa)] });
  await jugar(4, s, 'codigo', { c: 'AAAA' }); r = await jugar(4, s, 'codigo', { c: 'AAAA' }); assert.equal(r.mi.malos, 2); assert.ok(r.mi.espera);
  r = await jugar(4, s, 'codigo', { c: c2 }); assert.equal(r.sala.datos.fase, 'buscando', 'un minuto sin poder probar');
  await pasan(s, 150, 4); r = await jugar(4, s, 'codigo', { c: c2.toLowerCase() });
  assert.deepEqual([r.sala.datos.como, r.sala.datos.quien, r.sala.datos.sumas[U(4)], r.sala.datos.sumas[U(2)], r.sala.datos.sumas[U(1)] ?? 0], ['encontrado', U(4), 250, 10, 0]);
  assert.equal(r.sala.datos.puntos[U(3)], 300);
  // Se cierra la sala: no queda nada.
  for (const n of [1, 2, 3, 4]) await uno(n, 'select juegos_sala_salir($1)', [s]);
  for (const t of ['partidas', 'puntos', 'circulos', 'fotos', 'sitios', 'intentos']) assert.equal((await fila(`caza.${t}`, s)).length, 0, t);
}

// ---------- Fuera del circulo, una sola lectura mala, y sin confirmar
{
  const s = await abrir([1, 2, 3], { modo: 'normal', quien: 'elegir', oculto: U(2), foto: false }, 400);
  await jugar(1, s, 'empezar'); const casa = a(G, 100, 100), lejos = a(G, 520, 0);
  await jugar(2, s, 'escondido', { p: [lee(casa)] });
  await jugar(2, s, 'punto', { p: [lee(lejos)] }); assert.equal((await mio(1, s)).mi.punto, null, 'una lectura mala no salta');
  await jugar(2, s, 'punto', { p: [lee(casa)] });
  await jugar(2, s, 'punto', { p: [lee(a(G, 410, 0), 20), lee(a(G, 412, 0), 20), lee(a(G, 414, 0), 20)] }); assert.equal((await mio(1, s)).mi.punto, null, 'dentro del margen del GPS');
  await jugar(2, s, 'punto', { p: [lee(lejos, 300), lee(lejos, 300), lee(lejos, 300)] }); assert.equal((await mio(1, s)).mi.punto, null, 'lecturas demasiado malas');
  await jugar(2, s, 'punto', { p: [lee(lejos)] }); await jugar(2, s, 'punto', { p: [lee(lejos)] }); let r = await jugar(2, s, 'punto', { p: [lee(lejos)] });
  assert.equal(r.sala.datos.visible, 'fuera'); r = await mio(1, s); assert.ok(dista(r.mi.punto, lejos) < 1); assert.equal(coords(r.sala).length, 0);
  await jugar(2, s, 'punto', { p: [lee(casa)] }); r = await mio(1, s); assert.equal(r.mi.punto, null, 'al volver deja de verse'); assert.equal(r.sala.datos.visible, null);
  // No confirma el primer cierre
  r = await pasan(s, 300, 1); assert.equal(r.sala.datos.visible, 'falta'); assert.ok(dista(r.mi.punto, casa) < 1, 'su ultima posicion');
  await jugar(2, s, 'confirma', { p: [lee(casa), lee(casa)] }); r = await mio(3, s); assert.equal(r.mi.punto, null); assert.equal(r.sala.datos.fase, 'buscando');
  // El segundo seguido: se acaba y no puntua
  r = await pasan(s, 300, 1); assert.equal(r.sala.datos.como, 'nula'); assert.deepEqual(r.sala.datos.puntos, { [U(1)]: 0, [U(2)]: 0, [U(3)]: 0 });
  // Otra: falla uno, confirma el siguiente (con la app cerrada hasta entonces y ya fuera) y falla otro: sigue.
  await jugar(1, s, 'siguiente', { oculto: U(3) }); await jugar(3, s, 'escondido', { p: [lee(casa)] });
  await pasan(s, 300, 1); await pasan(s, 250, 1); await jugar(3, s, 'confirma', { p: [lee(lejos), lee(lejos)] }); r = await mio(1, s); assert.equal(r.sala.datos.visible, 'fuera'); assert.ok(dista(r.mi.punto, lejos) < 1);
  await pasan(s, 50, 1); r = await pasan(s, 300, 1); assert.equal(r.sala.datos.fase, 'buscando'); assert.equal(r.sala.datos.visible, 'fuera'); assert.equal((await partida(s)).fallos, 1);
  // Sale el escondido
  await uno(3, 'select juegos_sala_salir($1)', [s]); r = await mio(1, s); assert.equal(r.sala.datos.como, 'abandona'); assert.equal(r.sala.datos.puntos[U(1)], 0);
  const n = (await fila('caza.puntos', s)).length; await mal(jugar(3, s, 'punto', { p: [lee(casa)] }), /Has salido/); assert.equal((await fila('caza.puntos', s)).length, n, 'deja de compartir');
  // A las dos horas se borra aunque la sala siga
  await db.query("update caza.partidas set creada = creada - interval '2 hours'; "); await db.query('select caza.caduca()'); assert.equal((await fila('caza.partidas', s)).length, 0); assert.equal((await fila('caza.puntos', s)).length, 0); assert.ok((await mio(1, s)).mi.perdida);
}

// ---------- Quieto, equipos, parar, la app cerrada de todos y quien vuelve
{
  const s = await abrir([1, 2, 3, 4, 5], { modo: 'rapida', quien: 'elegir', oculto: U(5), quieto: true, foto: false, equipos: true, lados: { [U(1)]: 0, [U(2)]: 0, [U(3)]: 1, [U(4)]: 1 } });
  let r = await jugar(1, s, 'empezar'); assert.equal(r.sala.datos.n, 9); const casa = a(G, 50, 200);
  await mal(jugar(2, s, 'parar'), /quien lleva la sala/);
  await jugar(5, s, 'escondido', { p: [lee(casa)] });
  await pasan(s, 65, 1); await jugar(5, s, 'confirma', { p: [lee(a(casa, 30, 0))] }); assert.equal((await mio(1, s)).mi.punto, null); await pasan(s, 60, 1);
  await pasan(s, 60, 1); await jugar(5, s, 'confirma', { p: [lee(a(casa, 0, 80))] }); r = await mio(1, s); assert.equal(r.sala.datos.visible, 'lejos'); assert.ok(dista(r.mi.punto, a(casa, 0, 80)) < 1);
  // El reloj del servidor cierra solo, y nadie le quita la sala a quien lleva el movil en el bolsillo
  await db.query("update juegos_presencia set visto_en = now() - interval '20 minutes'; "); await db.query("update caza.partidas set hasta = hasta - interval '60 seconds', empieza = empieza - interval '60 seconds', fin = fin - interval '60 seconds', toca = toca - interval '60 seconds'");
  await db.query('select caza_tic()'); await db.query("select juegos_salas_cerrar()"); assert.equal((await db.query('select estado, creador, datos from juegos_salas where id = $1', [s])).rows[0].datos.k, 2);
  r = await mio(2, s); assert.equal(r.sala.creador, U(1)); assert.equal(r.sala.estado, 'jugando');
  await uno(4, 'select juegos_sala_salir($1)', [s]); r = await mio(2, s); assert.ok(!r.sala.datos.juegan.includes(U(4))); assert.equal(r.sala.datos.salio.u, U(4));
  await uno(4, 'select juegos_sala_entrar($1)', [s]); assert.ok((await mio(4, s)).mi.circulo);
  await uno(6, 'select juegos_sala_entrar($1)', [s]); r = await mio(6, s); assert.equal(r.mi.circulo, undefined, 'quien llega a mitad mira'); await mal(jugar(6, s, 'codigo', { c: 'AAAA' }), /ronda siguiente/);
  r = await jugar(3, s, 'codigo', { c: (await partida(s)).codigo }); const v = Math.round(250 - 190 * 2 / 9); assert.deepEqual([r.sala.datos.sumas[U(3)], r.sala.datos.sumas[U(4)], r.sala.datos.sumas[U(1)] ?? 0], [v, v, 0]);
  assert.equal((await mio(6, s)).mi.recorrido, undefined, 'el recorrido, solo quien ha jugado'); assert.ok((await mio(2, s)).mi.recorrido.length);
  await jugar(1, s, 'siguiente', { oculto: U(1) }); r = await jugar(1, s, 'parar'); assert.equal(r.sala.datos.como, 'parada'); assert.equal(r.sala.datos.puntos[U(3)], v);
  r = await jugar(1, s, 'otra'); assert.equal(r.sala.estado, 'esperando'); r = await jugar(1, s, 'opciones', { equipos: false, quien: 'azar' }); r = await jugar(1, s, 'empezar'); assert.equal(r.sala.datos.puntos[U(3)], v, 'cambiar ajustes no quita los puntos'); assert.ok(![U(5), U(1)].includes(r.sala.datos.oculto), 'se esconde quien menos lo ha hecho');
}
// Avisos: la caza no se guarda para despues aunque este el "no molestar".
assert.ok(JSON.stringify((await db.query('select avisos_tipos() t')).rows).includes('juegos-caza'));
console.log('La caza: bien');
