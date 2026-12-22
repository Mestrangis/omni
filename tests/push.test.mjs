// Notificaciones: a quien le llega cada aviso, con que texto, agrupado y con el "no molestar". Sin red: se mira lo que
// push_tomar() le daria a OneSignal.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite({ extensions: { pgcrypto, fuzzystrmatch } });
await db.exec(`create schema auth; create schema extensions; create role anon; create role authenticated; create role service_role bypassrls;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth, public, extensions to anon, authenticated, service_role; create publication supabase_realtime;`);
for (const f of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync('supabase/migrations/' + f, 'utf8'));

const U = (n) => `00000000-0000-0000-0000-00000000000${n}`, D = (n) => `d0000000-0000-0000-0000-00000000000${n}`, C = (n) => `10000000-0000-0000-0000-00000000000${n}`;
const como = async (n, sql, p) => { await db.exec(`set role authenticated; select set_config('app.uid', '${n ? U(n) : ''}', false)`); try { return (await db.query(sql, p)).rows; } finally { await db.exec(`reset role; select set_config('app.uid', '', false)`); } };
const v = async (n, sql, p) => Object.values((await como(n, sql, p))[0])[0];
const falla = (n, sql, p) => assert.rejects(() => como(n, sql, p), undefined, sql);
const reloj = () => db.query('select avisos_reloj()');
// Lo que saldria ahora: [persona, titulo, texto, ruta]
const salen = async () => {
  const l = (await db.query('select push_tomar() r')).rows[0].r;
  for (const m of l) await db.query('select push_hecho($1, true)', [m.ids]);
  return l.map((m) => { assert.equal(m.dispositivos.length, 1); return [Number(m.dispositivos[0].at(-1)), m.titulo, m.texto, m.ruta]; }).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
};
const quien = (l) => l.map((x) => x[0]);

for (const [n, x] of [[1, 'PRUEBA-1'], [2, 'PRUEBA-2'], [3, 'PRUEBA-3'], [4, 'PRUEBA-4']]) {
  await db.query('insert into auth.users values ($1)', [U(n)]);
  await db.query('select crear_perfil($1, $2)', [U(n), x]);
  if (n < 4) await como(n, `select push_registrar($1, 'android')`, [D(n)]);
}
await salen();

// Permisos
await falla(2, 'select * from push_dispositivos');
await falla(2, 'select * from push_cola');
await falla(2, 'select push_tomar()');
await falla(2, 'select avisos_reloj()');
await falla(2, `select avisar(array['${U(3)}']::uuid[], 'cuentas-gasto', 'x', 'x', '#/x', '${U(1)}')`);
await falla(2, `select avisos_admin_enviar('Hola', 'Texto')`);
await falla(null, `select push_registrar('${D(9)}', 'web')`);
assert.equal(await v(2, 'select push_app()'), null, 'sin configurar no hay app');
await db.exec(`update secretos set onesignal_app = '${D(8)}', onesignal_clave = 'x'`);
assert.equal(await v(2, 'select push_app()'), D(8));

// Cartas: sin nombre ni datos
const carta = (n, id, claves, o = {}) => como(n, 'select cartas_guardar($1)', [JSON.stringify({ id, nombre: 'SECRETO', rareza: 'comun', claves, foto_url: 'https://res.cloudinary.com/demo/image/upload/a.jpg', descripcion: 'SECRETO', estadisticas: [], ...o })]);
await carta(1, C(1), [['paella']]); await carta(1, C(2), [['karaoke']], { comunitaria: true });
assert.deepEqual(await salen(), [], 'crear cartas no avisa al momento');
await como(1, 'select cartas_regalar($1, $2)', [C(1), JSON.stringify([U(2), U(4)])]);
assert.deepEqual(await salen(), [[2, 'Te han regalado una carta', 'PRUEBA-1 te ha regalado una carta. Ábrela.', `#/cartas/${C(1)}`]], 'PRUEBA-4 no tiene dispositivo');
await como(3, `select cartas_revelar('paella')`);
assert.deepEqual(await salen(), [[1, 'Han descubierto una carta tuya', 'PRUEBA-3 ha dado con una de las cartas que creaste.', `#/cartas/${C(1)}`]]);
await como(3, `select cartas_revelar('karaoke')`);
let l = await salen();
assert.deepEqual(quien(l), [1, 2]); assert.equal(l[0][1], 'Han descubierto una carta tuya'); assert.equal(l[1][1], 'Carta comunitaria desbloqueada');
// Cartas nuevas: una vez al dia, agrupadas
await carta(1, C(3), [['tren']]); await carta(1, C(4), [['barco']]); await carta(2, C(5), [['avion']]);
await db.exec(`update avisos_hechos set clave = 'cartas:2000-01-01', en = now() - interval '1 hour' where clave like 'cartas:%'; update ajustes set aviso_cartas_hora = 0;
  update cartas set creado_en = now() - interval '3 hours' where id in ('${C(1)}', '${C(2)}')`);
await reloj();
l = await salen();
assert.deepEqual(l.map((x) => [x[0], x[2]]), [[1, 'Hay una carta nueva por descubrir.'], [2, 'Hay 2 cartas nuevas por descubrir.'], [3, 'Hay 3 cartas nuevas por descubrir.']]);
await carta(1, C(6), [['globo']]); await reloj();
assert.deepEqual(await salen(), [], 'el mismo dia no se repite');
// Pistas: apagadas de serie
await db.query('select cartas_publicar_pistas()');
assert.deepEqual(await salen(), []);
await como(2, `select avisos_ajustar('cartas-pistas', true)`);
await db.exec(`delete from carta_pistas; select cartas_publicar_pistas(); select cartas_publicar_pistas()`);
l = await salen();
assert.deepEqual(quien(l), [2]); assert.match(l[0][2], /pistas? nuevas?\.$/);
assert.ok(!JSON.stringify((await db.query('select * from avisos')).rows).includes('SECRETO'), 'ningun aviso lleva datos de una carta');

// Porras: solo para PRUEBA-2 y PRUEBA-3
const porra = await v(1, 'select porras_crear($1, $2)', [JSON.stringify({ pregunta: '¿Llueve?', tipo: 'opcion', opciones: ['Sí', 'No'], cierre: new Date(Date.now() + 3 * 864e5).toISOString(), visibilidad: 'personas' }), [U(2)]]);
assert.deepEqual(quien(await salen()), [2], 'PRUEBA-3 no participa');
await reloj(); assert.deepEqual(await salen(), []);
await db.query(`update porras set cierre = now() + interval '100 minutes', creado_en = now() - interval '1 day'`);
await reloj(); l = await salen();
assert.deepEqual(quien(l), [1, 2]); assert.match(l[1][2], /^Cierra a las \d\d:\d\d y no has apostado\.$/);
await reloj(); assert.deepEqual(await salen(), [], 'una sola vez');
await db.query(`update porras set cierre = now() - interval '1 minute'`);
await reloj(); l = await salen();
assert.deepEqual(quien(l), [1]); assert.match(l[0][2], /pon el resultado/);
await como(1, 'select porras_resolver($1, null, null, 0)', [porra]);
assert.deepEqual(quien(await salen()), [2]);

// Contadores
const cont = (id, o = {}) => [JSON.stringify({ id, titulo: 'Cañas', tipo: 'contador', color_fondo: '#111111', color_numero: '#FFFFFF', tipografia: 'cartel', visibilidad: 'grupo', grupo_permiso: 'sumar', valor_inicial: 5, ...o }), '[]'];
const suma = (n, c, para = null) => como(n, `insert into contador_entradas (contador_id, tipo, para) values ($1, 'suma', $2)`, [c, para]);
await como(1, 'select guardar_contador($1, $2)', cont(C(1)));
await suma(2, C(1));
assert.deepEqual(await salen(), [[1, 'Cañas', 'PRUEBA-2 ha sumado 1. Va por 6.', `#/contadores/${C(1)}`]], 'de serie, solo quien lo creo');
await como(3, 'select contador_seguir($1, true)', [C(1)]);
await suma(2, C(1)); await suma(2, C(1)); await suma(3, C(1));
assert.deepEqual(quien(await salen()), [3], 'a PRUEBA-1 se le junta hasta pasados 15 minutos');
await db.exec(`update push_cola set enviar_en = enviar_en - interval '16 minutes', tomado_en = tomado_en - interval '16 minutes'`);
assert.deepEqual((await salen()).filter((x) => x[0] === 1), [[1, 'Cañas', '3 sumas de PRUEBA-2 y PRUEBA-3. Va por 9.', `#/contadores/${C(1)}`]]);
await como(1, 'select contador_seguir($1, false)', [C(1)]); await suma(2, C(1));
assert.ok(!quien(await salen()).includes(1));
// Si deja de verlo mientras esperaba, no sale
await db.exec('delete from push_cola');
await suma(2, C(1)); await db.query(`update contadores set visibilidad = 'privado' where id = $1`, [C(1)]);
assert.deepEqual(await salen(), []);
await falla(3, 'select contador_seguir($1, true)', [C(1)]);
// Adelantamientos
await como(1, 'select guardar_contador($1, $2)', cont(C(2), { tipo: 'competicion', valor_inicial: 0, periodo: 'ninguno', participantes: [U(1), U(2), U(3)] }));
await como(1, 'select contador_seguir($1, false)', [C(2)]);
await suma(1, C(2)); await suma(2, C(2));
assert.deepEqual(await salen(), [], 'empatar no es adelantar');
await suma(2, C(2));
assert.deepEqual(await salen(), [[1, 'Cañas', 'PRUEBA-2 te ha adelantado.', `#/contadores/${C(2)}`]]);

// Tier lists: el texto solo a quien puede leer los comentarios
const niveles = [{ nombre: 'S', color: '#FF7F7F' }, { nombre: 'A', color: '#FFBF7F' }], elementos = [{ nombre: 'Uno' }, { nombre: 'Dos' }];
const tier = await v(1, 'select tier_guardar($1)', [JSON.stringify({ titulo: 'Pizzas', niveles, elementos, visibilidad: 'personas', miembros: [U(2)] })]);
assert.deepEqual(quien(await salen()), [2]);
await db.query('insert into tier_envios (plantilla_id, usuario_id) values ($1, $2)', [tier, U(2)]);
await como(2, 'select tier_comentar($1, $2)', [tier, 'Sin piña']);
assert.equal((await salen())[0][2], 'PRUEBA-2 ha comentado. Envía tu versión para leerlo.');
await db.query('insert into tier_envios (plantilla_id, usuario_id) values ($1, $2)', [tier, U(1)]);
const com = (await db.query('select id from tier_comentarios')).rows[0].id;
await como(1, 'select tier_comentar($1, $2, null, $3)', [tier, 'Con piña', com]);
assert.deepEqual(await salen(), [[2, 'Pizzas', 'PRUEBA-1 te ha respondido: Con piña', `#/tierlists/${tier}`]]);

// Juegos y admin
const sala = await v(1, `select juegos_sala_crear(array['suave'], $1, false)`, [[U(2)]]);
assert.deepEqual((await salen()).map((x) => [x[0], x[3]]), [[2, `#/juegos/sala/${sala}`]]);
assert.equal(await v(1, `select avisos_admin_enviar('Cena', 'El sábado a las 22', null)`), 4);
assert.deepEqual(quien(await salen()), [1, 2, 3]);
assert.equal(await v(1, `select avisos_admin_enviar('Cena', 'Solo PRUEBA-3', $1)`, [[U(3)]]), 1);
assert.deepEqual(quien(await salen()), [3]);

// Apagar un tipo, verlo antes en la app y cambiar de dueno el dispositivo
const aviso = (t = 'cuentas-gasto', o = C(7)) => db.query(`select avisar(array['${U(2)}']::uuid[], $1, 'Viaje', 'Gasto', '#/cuentas/' || $2::text, $2::uuid)`, [t, o]);
await como(2, `select avisos_ajustar('cuentas-gasto', false)`); await aviso(); assert.deepEqual(await salen(), []);
await como(2, `select avisos_ajustar('cuentas-gasto', true)`); await aviso(); await como(2, 'select avisos_ver($1)', [C(7)]); assert.deepEqual(await salen(), []);
await como(4, `select push_registrar($1, 'android')`, [D(2)]); await aviso(); assert.deepEqual(await salen(), [], 'ese dispositivo ya es de PRUEBA-4');
await como(2, `select push_registrar($1, 'android')`, [D(2)]);

// No molestar: se guarda y luego sale junto
await falla(2, `select avisos_silencio('02:00', '02:00')`);
const h = (m) => new Date(Date.now() + m * 6e4).toISOString().slice(11, 16);
await como(2, `select avisos_silencio($1, $2, 'UTC')`, [h(-60), h(60)]);
await aviso(); await aviso('cuentas-pago'); await db.query(`select avisar(array['${U(3)}']::uuid[], 'cuentas-pago', 'Viaje', 'Pago', '#/cuentas', '${C(7)}')`);
assert.deepEqual(quien(await salen()), [3]);
await reloj(); assert.deepEqual(await salen(), []);
await como(2, 'select avisos_silencio(null, null)');
assert.deepEqual(await salen(), [[2, '2 avisos mientras no molestábamos', 'Viaje: Gasto\nViaje: Gasto', '#/avisos']]);
await como(2, `select avisos_silencio($1, $2, 'UTC')`, [h(60), h(-60)]); await aviso(); // franja que cruza la medianoche y no incluye ahora
assert.deepEqual(quien(await salen()), [2]);

// Fallos: se reintenta; un dispositivo que ya no vale se quita
await aviso();
let m = (await db.query('select push_tomar() r')).rows[0].r[0];
await db.query('select push_hecho($1, false)', [m.ids]);
assert.deepEqual(await salen(), [], 'espera antes de repetir');
await db.exec(`update push_cola set enviar_en = now() where estado = 'espera'`);
m = (await db.query('select push_tomar() r')).rows[0].r[0];
await db.query('select push_hecho($1, true, $2)', [m.ids, [D(2)]]);
await aviso(); assert.deepEqual(await salen(), []);
await como(3, 'select push_olvidar($1)', [D(1)]);
assert.equal((await db.query('select count(*)::int n from push_dispositivos')).rows[0].n, 2, 'nadie quita el de otro');
console.log('Push correcto');
