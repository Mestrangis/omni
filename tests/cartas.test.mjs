// Reglas de Cartas en un Postgres en memoria: node tests/cartas.test.mjs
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
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create publication supabase_realtime;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));

const U = (n) => `00000000-0000-0000-0000-00000000000${n}`, C = (n) => `20000000-0000-0000-0000-00000000000${n}`;
async function como(n, sql, p) {
  await db.exec(`set role authenticated; select set_config('app.uid', '${U(n)}', false)`);
  try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); }
}
const rpc = async (n, f, ...a) => (await como(n, `select ${f}(${a.map((_, i) => `$${i + 1}`)}) r`, a.map((x) => (x && typeof x === 'object' ? JSON.stringify(x) : x))))[0].r;
const falla = (re, ...a) => assert.rejects(() => rpc(...a), re);
const sql = async (q, p) => (await db.query(q, p)).rows;
const alta = async (n, x) => { await sql('insert into auth.users values ($1)', [U(n)]); await sql('select crear_perfil($1, $2)', [U(n), x]); };
for (const [n, x] of [[1, 'PRUEBA-1'], [2, 'PRUEBA-2'], [3, 'PRUEBA-3']]) await alta(n, x);
await rpc(1, 'cartas_admin_ajustes', { palabras: 6, pistas: 3, antiguedad: 30, rotacion: 24 });
const carta = (n, claves, o = {}) => ({ id: C(n), nombre: `Carta ${n}`, descripcion: 'x', foto_url: 'https://res.cloudinary.com/a/x.jpg', rareza: 'epica',
  estadisticas: [{ nombre: 'Fuego', valor: 100 }], fecha: '2026-11-02T00:30:00Z', lugar: 'Aquí', comunitaria: false, claves, ...o });
const revela = (n, t) => rpc(n, 'cartas_revelar', t);

// Validacion
for (const v of ['ab', '1234', '???', '12 a']) await falla(/3 letras/, 1, 'cartas_guardar', carta(1, [[v]]));
await falla(/repetida/, 1, 'cartas_guardar', carta(1, [['Fuego'], ['fuégo']]));
await falla(/buscador/, 1, 'cartas_guardar', carta(1, [['uno dos tres cuatro'], ['cinco seis siete']]));
await falla(/4 estad/, 1, 'cartas_guardar', carta(1, [['fuego']], { estadisticas: Array(5).fill({ nombre: 'a', valor: 1 }) }));
await falla(/valor de 0 a 100/, 1, 'cartas_guardar', carta(1, [['fuego']], { estadisticas: [{ nombre: 'a', valor: 101 }] }));
assert.equal((await sql('select * from cartas')).length, 0);

// Nadie lee las tablas directamente
for (const t of ['cartas', 'carta_variantes', 'carta_coleccion', 'carta_casi', 'carta_pistas', 'castigos', 'cartas_ajustes']) {
  await assert.rejects(() => como(1, `select * from ${t}`), /permission denied/);
}
for (const f of ['cartas_claves_de($1)', 'cartas_publicar_pistas()']) {
  await assert.rejects(() => como(1, `select ${f}`, f.includes('$') ? [C(1)] : []), /permission denied/);
}

// Parcial, sin acumular, y completa
await rpc(1, 'cartas_guardar', carta(1, [['Farola', 'Linterna'], ['en llamas', 'on fire', 'fuego'], ['guindilla']], { claves_necesarias: 2, rareza: 'mitica' }));
let r = await revela(2, 'farola linterna');
assert.deepEqual(r.parciales, [{ id: C(1), rareza: 'mitica', aciertos: 1, necesarias: 2 }]);
assert.equal(JSON.stringify(r).includes('Carta 1'), false);
r = await revela(2, 'guindillas perro');
assert.equal(r.resultado, 'casi', 'no se acumula entre busquedas');
assert.equal((await rpc(2, 'cartas_estado')).casi[0].palabras, 'guindillas', 'solo las palabras que cuentan');
assert.equal((await revela(2, 'prueba en fue guindilla')).resultado, 'casi');
assert.equal((await rpc(2, 'cartas_estado')).casi[0].palabras, 'en fue guindilla', 'y los principios utiles');
await revela(2, 'guindillas perro');
assert.equal((await revela(2, 'llamas')).resultado, 'nada', 'la frase va entera');
assert.equal((await revela(2, 'on the fire')).resultado, 'nada');
assert.equal((await revela(1, 'farola fuego')).resultado, 'nada', 'la propia no sale');
r = await revela(2, '¡FAROA, en LLAMAS!');
assert.equal(r.resultado, 'carta'); assert.equal(r.carta.nombre, 'Carta 1'); assert.equal('claves' in r.carta, false);
assert.equal(r.carta.tienen, 2); assert.equal(r.carta.descubierta_por, U(2));
assert.equal((await rpc(2, 'cartas_estado')).casi.length, 0);
assert.equal((await revela(2, 'farola fuego')).resultado, 'nada', 'agotadas');
assert.equal(JSON.stringify(await rpc(2, 'cartas_estado')).includes('guindilla'), false);

// Plurales y erratas
const igual = async (a, b) => (await sql('select cartas_palabra_igual($1, $2) r', [a, b]))[0].r;
for (const [a, b] of [['flores', 'flor'], ['coche', 'coches'], ['luces', 'luz'], ['fuegoo', 'fuego'], ['fueg', 'fuego'], ['guindilas', 'guindilla']]) assert.ok(await igual(a, b), `${a}=${b}`);
for (const [a, b] of [['gato', 'pato'], ['mar', 'mal'], ['20251', '20252'], ['perro', 'gorro']]) assert.ok(!(await igual(a, b)), `${a}!=${b}`);

// Varias con las mismas palabras: de una en una
for (const n of [2, 3]) await rpc(1, 'cartas_guardar', carta(n, [['rotonda']]));
const x = (await revela(3, 'rotonda')).carta.id, y = (await revela(3, 'rotonda')).carta.id;
assert.deepEqual([x, y].sort(), [C(2), C(3)]);
assert.equal((await revela(3, 'rotonda')).resultado, 'nada');

// Regalos
await rpc(1, 'cartas_guardar', carta(4, [['trompeta'], ['calcetín']]));
await falla(/Solo puede regalarla/, 2, 'cartas_regalar', C(4), [U(3)]);
await revela(2, 'trompeta');
assert.equal(await rpc(1, 'cartas_regalar', C(4), [U(2), U(1)]), 1);
let c4 = (await rpc(1, 'cartas_creadas')).find((k) => k.id === C(4));
assert.deepEqual([c4.la_tienen, c4.a_medias], [1, 0]);
assert.equal((await rpc(2, 'cartas_estado')).cartas.find((k) => k.id === C(4)).origen, 'regalada');

// Quien la tiene: solo si es tuya, o siendo admin desde moderacion
let q = await rpc(2, 'cartas_tienen', C(1));
assert.deepEqual([q.tienen.map((x) => [x.usuario, x.como]), q.faltan], [[[U(1), 'creada'], [U(2), 'primera']], [U(3)]]);
q = await rpc(2, 'cartas_tienen', C(4));
assert.deepEqual(q.tienen.map((x) => [x.como, x.de]), [['creada', null], ['regalada', U(1)]]);
await falla(/no está en tu colección/, 3, 'cartas_tienen', C(1)); await falla(/no está en tu colección/, 2, 'cartas_tienen', C(2)); await falla(/no está en tu colección/, 3, 'cartas_tienen', U(9));

// Comunitaria
await rpc(1, 'cartas_guardar', carta(5, [['paraguas']], { comunitaria: true, rareza: 'legendaria' }));
r = await revela(3, 'paragua');
assert.equal(r.desbloqueada, true); assert.equal(r.carta.tienen, 3);
assert.equal((await rpc(2, 'cartas_estado')).cartas.find((k) => k.id === C(5)).origen, 'comunitaria');
await alta(4, 'PRUEBA-4');
assert.deepEqual((await rpc(4, 'cartas_estado')).cartas.map((k) => k.id), [C(5)]);

// Pistas: cada uno las suyas, de cartas que no tiene; primero las que nadie ha descubierto (los regalos no cuentan)
await rpc(2, 'cartas_guardar', carta(6, [['asdfgh', 'qwerty'], ['zxcvb']]));
await rpc(2, 'cartas_guardar', carta(7, [['reciente']]));
await sql(`update cartas set creado_en = now() - interval '41 days' where id <> $1`, [C(7)]);
await rpc(1, 'cartas_admin_ajustes', { palabras: 6, pistas: 2, antiguedad: 30, rotacion: 24 });
const tanda = async (n) => (await sql('select carta_id from carta_pistas where usuario = $1 and turno = cartas_turno() order by 1', [U(n)])).map((p) => p.carta_id);
const pulso = async () => String((await sql('select en from cartas_pulso'))[0].en);
await sql('select cartas_publicar_pistas()');
const antes = JSON.stringify(await sql('select * from carta_pistas order by id')), en = await pulso();
await sql('select cartas_publicar_pistas()');
assert.equal(JSON.stringify(await sql('select * from carta_pistas order by id')), antes, 'estables en todo el turno');
assert.equal(await pulso(), en, 'sin pistas nuevas no se avisa a nadie');
assert.deepEqual(await tanda(3), [C(4), C(6)], 'las antiguas sin descubrir');
assert.deepEqual(await tanda(1), [C(6), C(7)], 'nunca la propia; baja la antiguedad antes de ir a las descubiertas');
assert.deepEqual(await tanda(2), [C(2), C(3)], 'creo dos y le regalaron otra: pistas de cartas que otros ya descubrieron');
let t = await rpc(2, 'cartas_tablon');
assert.deepEqual([t.pistas.map((p) => [p.palabra, p.descubierta, p.por]), t.todas], [[['rotonda', false, null], ['rotonda', false, null]], false], 'ya descubierta por otros no sale tachada');
t = await rpc(3, 'cartas_tablon');
assert.equal(JSON.stringify(t).includes(C(4)) || 'avisos' in t.pistas[0] || 'de_todos' in t, false);
assert.equal(t.pistas.length, 2, 'el tablon no repite la tanda del turno');
// Sorteo con semilla: rehacer la tanda da lo mismo
await sql('begin');
const de3 = async () => JSON.stringify(await sql('select usuario, carta_id, palabra from carta_pistas order by 1, 2'));
const uno = await de3(); await sql('delete from carta_pistas where true'); await sql('select cartas_publicar_pistas()');
assert.equal(await de3(), uno);
// Con mas hueco, de las descubiertas primero la que tiene menos gente; la reciente sin descubrir va antes que todas ellas
await sql('update cartas_ajustes set pistas = 4 where id = 1');
await sql(`insert into carta_coleccion (usuario, carta_id, origen) values ($1, $2, 'regalada')`, [U(3), C(4)]);
await sql('delete from carta_coleccion where usuario = $1 and carta_id in ($2, $3)', [U(3), C(5), C(2)]);
await sql('delete from carta_pistas where true'); await sql('select cartas_publicar_pistas()');
assert.deepEqual(await tanda(3), [C(1), C(2), C(6), C(7)], 'la 5 la tienen mas personas');
// Quien la saca la ve tachada y no se repone; si la descubre otro, tambien
await sql(`insert into carta_coleccion (usuario, carta_id, origen) values ($1, $2, 'descubierta')`, [U(3), C(1)]);
await sql('update cartas set descubierta_en = now(), descubierta_por = $1 where id = $2', [U(1), C(6)]);
t = await rpc(3, 'cartas_tablon');
assert.deepEqual(t.pistas.filter((p) => p.descubierta).map((p) => p.por).sort(), [U(1), U(3)]);
assert.equal(t.pistas.length, 4);
// En el turno siguiente, tanda nueva; la de antes queda en el historial
await sql("update carta_pistas set turno = turno - interval '1 day' where true");
t = await rpc(3, 'cartas_tablon');
assert.equal(t.pistas.filter((p) => p.turno === t.turno).length, 4, 'las cuatro que le faltan');
assert.equal(t.pistas.length, 8);
// Todas: solo cuando las tiene todas, aunque nadie haya descubierto alguna
await sql(`insert into carta_coleccion (usuario, carta_id, origen) select $1, id, 'regalada' from cartas on conflict do nothing`, [U(3)]);
await sql('delete from carta_pistas where true');
t = await rpc(3, 'cartas_tablon');
assert.deepEqual([t.todas, t.pistas.length], [true, 0]);
await sql('update cartas set descubierta_en = now() where true');
assert.equal((await rpc(2, 'cartas_tablon')).todas, false, 'todas descubiertas, pero a esta persona le faltan');
await sql('rollback');

// Frio / caliente por carta: id, rareza y nivel de las tres mejores; nada mas
await rpc(1, 'cartas_guardar', carta(9, [['farolaon'], ['en llamas', 'fuegote'], ['plaza mayor']], { claves_necesarias: 2, rareza: 'rara' }));
await rpc(1, 'cartas_guardar', carta('a', [['farola negra'], ['plazuela']], { claves_necesarias: 2 }));
const calor = (x) => rpc(3, 'cartas_calor', x);
const nivel = async (x, n) => (await calor(x)).cartas.find((c) => c.id === C(n))?.nivel ?? 0;
let k = await calor('nada que ver');
assert.deepEqual(k, { cartas: [], claves: false, segura: false });
k = await calor('qwerty');
assert.deepEqual(k.cartas, [{ id: C(6), rareza: 'epica', nivel: 0.5 }]); assert.equal(k.claves, true); assert.equal(k.segura, false);
assert.deepEqual(Object.keys(k).sort(), ['cartas', 'claves', 'segura']);
assert.equal(JSON.stringify(k).includes('qwerty') || JSON.stringify(k).includes('zxcvb'), false, 'no sale ninguna clave');
k = await calor('qwerty zxcvb'); assert.equal(k.cartas[0].nivel, 1); assert.equal(k.segura, true);
// Letra a letra sube; el espacio, el orden y las palabras de mas no bajan nada
assert.equal(await nivel('z', 6), 0.1); assert.equal(await nivel('zx', 6), 0.2); assert.equal(await nivel('zxc', 6), 0.3);
assert.equal(await nivel('zxc ', 6), 0.3); assert.equal(await nivel('zxc perro gato', 6), 0.3); assert.equal(await nivel('perro zxc', 6), 0.3);
assert.equal(await nivel('zxq', 6), 0, 'si se desvia, esa palabra no suma'); assert.equal((await calor('zxq')).cartas.length, 0);
assert.equal(await nivel('zxcvb qwe', 6), 0.75); assert.equal(await nivel('qwe zxcvb', 6), 0.75);
// Palabras de cartas distintas: cada carta con lo suyo
k = await calor('farolaon plazuela');
assert.equal(await nivel('farolaon plazuela', 9), 0.5); assert.equal(await nivel('farolaon plazuela', 'a'), 0.5, 'farolaon no es el principio de farola negra'); assert.equal(await nivel('farola plazuela', 'a'), 0.77);
assert.equal(k.claves, true); assert.equal(k.segura, false);
assert.equal(await nivel('far', 9), 0.19); assert.equal(await nivel('far', 'a'), 0.14);
// Variantes de dos palabras, por orden
assert.equal(await nivel('en', 9), 0.13); assert.equal(await nivel('en ll', 9), 0.25); assert.equal(await nivel('en llamas', 9), 0.5);
assert.equal(await nivel('farolaon en llamas', 9), 1); assert.equal(await nivel('en llamas casa farolaon', 9), 1);
assert.equal(await nivel('llamas en', 9), 0.38, 'desordenada solo cuenta lo que encaja');
// Erratas y plurales como siempre
assert.equal(await nivel('faolaon', 9), 0.5); assert.equal(await nivel('plazas mayores', 9), 0.5);
// Solo las tres mejores y nunca las que ya tienes
await rpc(1, 'cartas_guardar', carta('b', [['zebra']])); await rpc(1, 'cartas_guardar', carta('c', [['zeta']]));
assert.equal((await calor('z')).cartas.length, 3);
assert.equal((await rpc(1, 'cartas_calor', 'farolaon')).cartas.some((c) => c.id === C(9)), false);
for (const n of [9, 'a', 'b', 'c']) await rpc(1, 'mod_borrar', 'carta', C(n));
// La misma palabra en las pistas de dos personas: los avisos se suman y lo que decide el admin vale para las dos
await sql("update carta_pistas set palabra = 'asdfgh' where carta_id = $1", [C(6)]);
const pDe = async (n) => (await sql('select id from carta_pistas where carta_id = $1 and usuario = $2', [C(6), U(n)]))[0].id, p6 = await pDe(3);
await rpc(3, 'cartas_avisar', p6, true); await rpc(3, 'cartas_avisar', p6, true); await rpc(1, 'cartas_avisar', await pDe(1), true);
{
  const a = await rpc(1, 'cartas_admin'), x = a.de_todos[0];
  assert.deepEqual([x.palabra, x.avisos, x.personas], ['asdfgh', 2, [U(1), U(3), U(4)]]);
  const tab = await rpc(1, 'cartas_tablon'); assert.equal(tab.de_todos, undefined, 'en Cartas, el admin es uno mas'); assert.ok(tab.pistas.every((p) => p.avisos === undefined));
}

// Admin
for (const a of [['cartas_admin'], ['cartas_admin_ver', p6], ['cartas_admin_castigar', p6, 3], ['cartas_admin_borrar', p6], ['cartas_admin_ignorar', p6], ['cartas_admin_ajustes', {}]]) await falla(/Solo el admin/, 3, ...a);
assert.deepEqual((await rpc(1, 'cartas_admin')).sospechosas.map((x) => x.avisos), [2]);
assert.deepEqual((await rpc(1, 'cartas_admin_ver', p6)).claves, [['asdfgh', 'qwerty'], ['zxcvb']]);
await rpc(1, 'cartas_admin_castigar', p6, 7);
assert.equal((await rpc(1, 'cartas_admin')).sospechosas.length, 0);
await falla(/No puedes crear nada aquí hasta/, 2, 'cartas_guardar', carta(8, [['nuevaa']]));
await rpc(2, 'cartas_guardar', carta(7, [['reciente']], { nombre: 'Editada' }));
await rpc(1, 'mod_levantar', U(2), 'cartas');
await rpc(2, 'cartas_guardar', carta(8, [['nuevaa']]));
await falla(/quien la cre/, 3, 'cartas_para_editar', C(8)); await falla(/quien la cre/, 3, 'cartas_guardar', carta(8, [['robada']]));
await falla(/quien la cre/, 3, 'cartas_borrar', C(8)); await rpc(2, 'cartas_borrar', C(8));
await rpc(2, 'cartas_regalar', C(7), [U(3)]); await falla(/más gente/, 2, 'cartas_borrar', C(7));
await rpc(1, 'cartas_admin_borrar', p6);
assert.equal((await sql('select 1 from cartas where id = $1', [C(6)])).length, 0);

// Sin limite de busquedas; solo el de palabras
await rpc(1, 'cartas_admin_ajustes', { palabras: 2, pistas: 3, antiguedad: 30, rotacion: 24 });
await falla(/2 palabras/, 4, 'cartas_revelar', 'uno dos tres');
for (let i = 0; i < 15; i++) assert.equal((await revela(4, 'nada')).resultado, 'nada');
await sql('update usuarios set activo = false where id = $1', [U(3)]);
await falla(/permiso/, 3, 'cartas_estado');
// Novedades: solo lo cambiado desde la marca, y lo mismo que pedirlo entero.
{
  await db.exec("alter table cartas disable trigger marcar; update cartas set cambiado_en = now() - interval '1 day' where true; alter table cartas enable trigger marcar; update carta_coleccion set creado_en = now() - interval '1 day' where true");
  const todo = await rpc(1, 'cartas_novedades', null), marca = todo.marca;
  assert.ok(todo.cartas.length >= 1);
  assert.equal(todo.cuantas, todo.cartas.length);
  assert.ok(!('cambiado_en' in todo.cartas[0]), 'la marca no sale en la carta');
  assert.deepEqual((await rpc(1, 'cartas_estado')).cartas, todo.cartas, 'las apps antiguas reciben lo mismo');
  assert.equal((await rpc(1, 'cartas_novedades', marca)).cartas.length, 0, 'sin cambios no baja nada');
  await rpc(1, 'cartas_guardar', carta('d', [['novedosa']]));
  let nov = await rpc(1, 'cartas_novedades', marca);
  assert.deepEqual(nov.cartas.map((c) => c.id), [C('d')], 'una nueva');
  assert.equal(nov.cuantas, todo.cuantas + 1);
  await db.exec("alter table cartas disable trigger marcar; update cartas set cambiado_en = now() - interval '1 day' where true; alter table cartas enable trigger marcar");
  await sql("update carta_coleccion set creado_en = now() - interval '1 day' where true");
  await sql(`insert into cartas (id, creador, nombre, foto_url, rareza, fecha, claves_total, claves_necesarias) values ($1, $2, 'Ajena', 'https://res.cloudinary.com/a/x.jpg', 'rara', now(), 1, 1)`, [C('e'), U(3)]);
  nov = await rpc(1, 'cartas_novedades', marca);
  assert.equal(nov.cartas.length, 0, 'lo que no es tuyo no llega');
  assert.equal(nov.total, todo.total + 2);
  await rpc(1, 'cartas_regalar', C('d'), [U(4)]);
  nov = await rpc(1, 'cartas_novedades', marca);
  assert.deepEqual(nov.cartas.map((c) => [c.id, c.tienen]), [[C('d'), 2]], 'cambia cuantos la tienen');
  await sql('update usuarios set activo = false where id = $1', [U(4)]);
  assert.equal((await rpc(1, 'cartas_novedades', marca)).cartas.find((c) => c.id === C('d')).tienen, 1, 'y si alguien deja de estar');
  await sql('update usuarios set activo = true where id = $1', [U(4)]);
  await rpc(1, 'mod_borrar', 'carta', C('d')); await sql('delete from cartas where id = $1', [C('e')]);
  nov = await rpc(1, 'cartas_novedades', marca);
  assert.equal(nov.cuantas, todo.cuantas, 'al borrar, la cuenta baja y la app lo nota');
  assert.ok(!JSON.stringify(nov).includes('novedosa'));
}
// Numero y totales: de 1 a N sin huecos aunque se borre una de en medio, y la misma cuenta en todas partes.
{
  const [a, b, c] = ['7', '8', '9'].map((x) => `0000000${x}-0000-4000-8000-00000000000${x}`);
  for (const [i, p] of [[a, 'primerisima'], [b, 'intermedia'], [c, 'ultimisima']]) await rpc(1, 'cartas_guardar', { ...carta('d', [[p]]), id: i });
  await sql("insert into carta_coleccion (usuario, carta_id, origen) select $1, id, 'regalada' from cartas on conflict do nothing", [U(1)]);
  const antes = await rpc(1, 'cartas_novedades', null), N = antes.cuenta.total;
  const seguidos = (l) => assert.deepEqual(l.map((x) => x.numero).sort((x, y) => x - y), l.map((_, i) => i + 1));
  seguidos(antes.cartas);
  assert.equal(antes.cartas.find((x) => x.id === c).numero, N);
  await db.exec("alter table cartas disable trigger marcar; update cartas set cambiado_en = now() - interval '1 day' where true; alter table cartas enable trigger marcar; update carta_coleccion set creado_en = now() - interval '1 day' where true");
  await rpc(1, 'mod_borrar', 'carta', b);
  const inc = await rpc(1, 'cartas_novedades', antes.marca), luego = await rpc(1, 'cartas_novedades', null);
  assert.equal(inc.cartas.find((x) => x.id === c).numero, N - 1, 'a las apps les llega el numero nuevo');
  seguidos(luego.cartas);
  assert.deepEqual([luego.cuenta.total, luego.cuenta.tengo, luego.cuenta.faltan], [N - 1, N - 1, 0]);
  const tab = await rpc(1, 'cartas_tablon');
  assert.deepEqual(tab.cuenta, luego.cuenta); assert.equal(tab.todas, true);
  assert.equal((await rpc(1, 'cartas_creadas')).length, luego.cuenta.creadas);
  await rpc(1, 'mod_borrar', 'carta', a); await rpc(1, 'mod_borrar', 'carta', c);
}

// Borrar a quien descubrio no la vuelve "sin descubrir"
await sql('delete from auth.users where id = $1', [U(2)]);
assert.ok((await sql('select descubierta_en from cartas where id = $1', [C(1)]))[0].descubierta_en);
await db.exec('set role anon'); assert.equal((await sql('select sigo_aqui() r'))[0].r, true);
await assert.rejects(() => sql('select cartas_estado()'), /permission denied/);
await assert.rejects(() => sql('select cartas_novedades(null)'), /permission denied/);
await db.exec('reset role');
// La API de Supabase rechaza los DELETE y UPDATE sin WHERE, y PGlite no: se busca en todas las funciones.
for (const { proname, prosrc } of await sql(`select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace`)) {
  for (const orden of prosrc.replace(/--.*/g, '').split(';')) {
    const m = /\b(delete\s+from|update\s+[\w.]+\s+(as\s+)?(\w+\s+)?set)\b/i.exec(orden);
    if (m) assert.match(orden.slice(m.index), /\bwhere\b/i, `${proname}: ${m[0]} sin WHERE`);
  }
}
console.log('Cartas correcto');
process.exit(0);
