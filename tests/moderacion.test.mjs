// Novedades (puntos del inicio) y moderacion: quien puede, que hace cada accion, los castigos y el registro.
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
const U = (n) => `00000000-0000-0000-0000-00000000000${n}`, C = (n) => `10000000-0000-0000-0000-00000000000${n}`, NADIE = '90000000-0000-0000-0000-000000000000';
const como = async (n, sql, p) => { await db.exec(`set role ${n ? 'authenticated' : 'anon'}; select set_config('app.uid', '${n ? U(n) : ''}', false)`); try { return (await db.query(sql, p)).rows; } finally { await db.exec(`reset role; select set_config('app.uid', '', false)`); } };
const v = async (n, sql, p) => Object.values((await como(n, sql, p))[0])[0];
const falla = (n, sql, p, re) => assert.rejects(() => como(n, sql, p), re, sql);
const uno = async (sql, p) => (await db.query(sql, p)).rows[0];
for (const [n, x] of [[1, 'BOT-1'], [2, 'BOT-2'], [3, 'BOT-3'], [4, 'BOT-4']]) { await db.query('insert into auth.users values ($1)', [U(n)]); await db.query('select crear_perfil($1, $2)', [U(n), x]); }
const puntos = async (n) => (await v(n, 'select novedades()')).sort();
const entra = (n, h) => v(n, 'select novedades_entrar($1)', [h]);
const que = async (n, h) => (await entra(n, h)).map((x) => x.que).sort();
const dentro = (h) => new Date(Date.now() + h * 36e5).toISOString(), manana = dentro(24);
const FOTO = 'https://res.cloudinary.com/demo/image/upload/a.jpg';

// Novedades -----------------------------------------------------------------
assert.deepEqual(await puntos(2), [], 'al registrarse no hay nada nuevo');
const marcador = (n, id, o = {}, m = []) => como(n, 'select guardar_contador($1, $2)', [JSON.stringify({ id, titulo: 'Marcador', tipo: 'contador', color_fondo: '#111111', color_numero: '#FFFFFF', tipografia: 'cartel', visibilidad: 'grupo', grupo_permiso: 'sumar', valor_inicial: 5, ...o }), JSON.stringify(m)]);
await marcador(2, C(1)); await marcador(2, C(2), { visibilidad: 'privado', titulo: 'Privado' });
assert.deepEqual(await puntos(2), [], 'lo mio no cuenta'); assert.deepEqual(await puntos(3), ['contadores']);
assert.deepEqual(await entra(3, 'contadores'), [{ que: 'contador', id: C(1) }], 'el privado no');
assert.deepEqual(await puntos(3), [], 'entrar lo apaga'); assert.deepEqual(await entra(3, 'contadores'), []);
assert.deepEqual(await puntos(4), ['contadores'], 'cada uno lo suyo');
await marcador(2, C(3), { tipo: 'competicion', titulo: 'Kills', participantes: [U(2), U(3)] });
assert.deepEqual(await que(3, 'contadores'), ['competicion', 'contador']); assert.deepEqual(await que(4, 'contadores'), ['contador', 'contador']);
await como(4, 'insert into contador_participantes (contador_id, usuario_id) values ($1, $2)', [C(3), U(4)]); assert.deepEqual(await puntos(4), [], 'apuntarme yo no es nuevo');

const carta = (n, id, claves, o = {}) => como(n, 'select cartas_guardar($1)', [JSON.stringify({ id, nombre: 'SECRETO', rareza: 'comun', claves, foto_url: FOTO, descripcion: 'SECRETO', estadisticas: [], ...o })]);
await carta(2, C(1), [['paella']]);
assert.deepEqual(await puntos(2), []); assert.deepEqual(await entra(3, 'cartas'), [{ que: 'por_descubrir' }], 'sin decir cual');
await como(2, 'select cartas_regalar($1, $2)', [C(1), JSON.stringify([U(3)])]); assert.deepEqual(await entra(3, 'cartas'), [{ que: 'regalada', id: C(1) }]);
await carta(2, C(2), [['karaoke']], { comunitaria: true }); await entra(3, 'cartas'); await entra(4, 'cartas');
await como(4, "select cartas_revelar('karaoke')"); assert.deepEqual(await que(3, 'cartas'), ['comunitaria']); assert.deepEqual(await puntos(4), [], 'descubrirla yo no');
await db.query('select cartas_publicar_pistas()'); assert.deepEqual(await puntos(3), [], 'las pistas no cuentan');

const porra = (n, o = {}, m = []) => v(n, 'select porras_crear($1, $2)', [JSON.stringify({ pregunta: '¿Llueve?', tipo: 'opcion', opciones: ['Sí', 'No', 'Quizá'], cierre: dentro(48), ...o }), m.map(U)]);
const P = await porra(2), P2 = await porra(2, { visibilidad: 'personas', pregunta: 'Secreta' }, [4]);
assert.deepEqual(await que(3, 'porras'), ['nueva']); assert.deepEqual(await que(4, 'porras'), ['nueva', 'nueva']); assert.deepEqual(await puntos(2), []);
await db.query("update porras set cierre = now() + interval '1 hour', creado_en = now() - interval '5 hours' where id = $1", [P]);
assert.deepEqual(await puntos(3), [], 'ya entro estando a punto de cerrar');
await db.query("update visitas set en = now() - interval '3 hours' where usuario = $1 and herramienta = 'porras'", [U(3)]);
assert.deepEqual(await puntos(3), [], 'la porra es de antes de que llegara');
await db.query("update usuarios set creado_en = now() - interval '1 day' where id = $1", [U(3)]);
assert.deepEqual(await que(3, 'porras'), ['cierra']);
await db.query("update visitas set en = now() - interval '3 hours' where usuario = $1 and herramienta = 'porras'", [U(3)]); await como(3, 'select porras_apostar($1, opcion => 0)', [P]);
assert.deepEqual(await puntos(3), [], 'ya he apostado'); await como(4, 'select porras_apostar($1, opcion => 1)', [P]);
await como(2, 'select porras_resolver($1, opcion => 0)', [P]); assert.deepEqual(await que(3, 'porras'), ['resuelta']); assert.deepEqual(await puntos(2), []); await entra(4, 'porras');

const T = await v(2, 'select tier_guardar($1)', [JSON.stringify({ titulo: 'Pizzas', niveles: [{ nombre: 'S', color: '#FF0000' }, { nombre: 'D', color: '#00FF00' }], elementos: [{ nombre: 'Barbacoa' }, { nombre: 'Margarita' }, { nombre: 'Hawaiana' }] })]);
assert.deepEqual(await que(3, 'tierlists'), ['plantilla']); await entra(4, 'tierlists');
const elems = (await db.query('select id from tier_elementos where plantilla_id = $1 order by orden', [T])).rows.map((x) => x.id);
for (const n of [2, 3, 4]) await db.query('insert into tier_envios (plantilla_id, usuario_id) values ($1, $2)', [T, U(n)]);
await como(3, "select tier_comentar($1, 'Rica')", [T]);
assert.deepEqual((await entra(2, 'tierlists')).map((x) => [x.que, x.en]), [['comentario', T]], 'en mi plantilla'); assert.deepEqual(await puntos(4), []);
const c1 = (await uno('select id from tier_comentarios')).id;
await como(4, "select tier_comentar($1, 'No', padre => $2)", [T, c1]); assert.deepEqual(await que(3, 'tierlists'), ['comentario'], 'responden al mio');
const c2 = (await uno("select id from tier_comentarios where texto = 'No'")).id;
await entra(4, 'tierlists'); await como(2, "select tier_comentar($1, 'Que si', padre => $2)", [T, c2]); assert.deepEqual(await que(4, 'tierlists'), ['comentario'], 'aunque el hilo sea de otro');
await entra(2, 'tierlists'); await entra(3, 'tierlists');

const S = await v(2, "select juegos_sala_crear(array['suave'], $1, false)", [[U(3)]]);
assert.deepEqual(await puntos(3), ['juegos']); await como(3, 'select juegos_sala_entrar(s => $1)', [S]); assert.deepEqual(await puntos(3), [], 'ya esta dentro');
for (let i = 0; i < 16; i++) await como(2, "select juegos_anadir('bingo', $1, null, true)", [`frase ${'abcdefghijklmnop'[i].repeat(4)}`]);
const B = await v(2, "select bingo_crear('Noche', $1, 4)", [[U(3)]]); assert.deepEqual(await que(3, 'bingo'), ['partida']);
const J = await v(2, 'select piques_juego_guardar(null, $1)', [{ nombre: 'FIFA', icono: 'mando', color: '#22C55E', reglas: '' }]);
const D = await v(2, 'select piques_duelo_guardar(null, $1)', [{ juego: J, a: [U(2)], b: [U(3)], pa: 3, pb: 1 }]);
assert.deepEqual(await entra(3, 'piques'), [{ que: 'duelo', id: D, en: J }]); assert.deepEqual(await puntos(2), []);
const G = await v(2, 'select cuentas_grupo_guardar($1)', [JSON.stringify({ nombre: 'Viaje', miembros: [U(3), U(4)] })]);
const gasto = (n, de) => v(n, 'select cuentas_gasto_guardar($1, $2)', [G, JSON.stringify({ concepto: 'Cena', importe: 1200, pagador: U(n), fecha: new Date().toISOString().slice(0, 10), modo: 'igual', reparto: de.map((x) => ({ usuario: U(x) })) })]);
const K = await gasto(2, [2, 3]);
assert.deepEqual(await que(3, 'cuentas'), ['gasto', 'grupo']); assert.deepEqual(await que(4, 'cuentas'), ['grupo'], 'en ese gasto no participa');
await como(3, 'select cuentas_pagar($1, $2, $3, 600)', [G, U(3), U(2)]); assert.deepEqual(await que(2, 'cuentas'), ['pago']); assert.deepEqual(await puntos(3), []);
const X = await v(2, 'select capsula_crear($1)', [{ mensaje: 'SECRETO SELLADO', fotos: [], predicciones: [], para: [U(3)], dia: dentro(72).slice(0, 10) }]);
assert.deepEqual(await puntos(3), []); await db.query('update capsulas set abre = now() where id = $1', [X]);
assert.deepEqual(await puntos(3), ['capsulas']); assert.deepEqual(await puntos(4), []); assert.deepEqual(await que(3, 'capsulas'), ['capsula']);
await db.query('update capsulas set abre = $2 where id = $1', [X, dentro(48)]);
await como(2, `insert into azar_listas (nombre, visibilidad, opciones) values ('Cenas', 'grupo', '[{"texto":"Pizza","color":"#AA0000"}]')`); assert.deepEqual(await puntos(3), [], 'Azar, nunca');
const L = (await uno('select id from azar_listas')).id;
await falla(null, 'select novedades()', [], /permission denied/); await falla(2, 'select * from novedades_mias()', [], /permission denied/);

// Nadie que no sea el admin: ni las funciones ni las tablas -----------------------------------------------------------
const MOD = { mod_lista: "('porras')", mod_ver: `('porra', '${P}')`, mod_carta: `('${C(1)}')`, mod_editar: `('porra', '${P}', '{}')`, mod_borrar: `('porra', '${P}')`, mod_porra_reabrir: `('${P}', now() + interval '1 day')`,
  mod_porra_resultado: `('${P}', opcion => 1)`, mod_borrar_todo: `('${U(2)}', 'BOT-2')`, mod_castigar: `('${U(2)}', 'todas', 3)`, mod_levantar: `('${U(2)}', 'todas')`, mod_resumen: '()', mod_registro_leer: '()', mod_bote: "('bingo')",
  juegos_fusionar: `('${P}', '${P}')`, cartas_admin: '()', cartas_admin_ver: `('${P}')`, cartas_admin_borrar: `('${P}')`, cartas_admin_castigar: `('${P}', 3)`, cartas_admin_ignorar: `('${P}')` };
for (const [f, a] of Object.entries(MOD)) { await falla(2, `select ${f}${a}`, [], /Solo el admin/); await falla(null, `select ${f}${a}`, [], /permission denied/); }
for (const f of [`mod_quitar('porra', '${P}')`, 'mod_cosas()', `mod_cosa('porra', '${P}')`, `mod_campos('porra', '${P}')`, `mod_apuntar('x', 'x', null, 'x', null)`, `castigo_de('${U(2)}', 'cartas')`, `tier_comentario_quitar('${c1}')`]) for (const n of [1, 2]) await falla(n, `select ${f}`, [], /permission denied/);
for (const t of ['castigos', 'mod_registro', 'visitas']) for (const n of [1, 2]) { await falla(n, `select * from ${t}`, [], /permission denied/); await falla(n, `delete from ${t}`, [], /permission denied/); }
// Todas las mod_ que se pueden llamar estan en la lista de arriba.
const abiertas = (await db.query(`select proname from pg_proc where proname ~ '^mod_' and has_function_privilege('authenticated', oid, 'execute')`)).rows.map((x) => x.proname);
assert.ok(abiertas.length > 10); assert.deepEqual(abiertas.filter((f) => !MOD[f]), []);
// Y dentro de las herramientas, el admin es uno mas.
assert.equal((await como(1, 'select * from contadores where id = $1', [C(2)])).length, 0);
for (const [s, p] of [['select porras_borrar($1)', P], ['select tier_borrar($1)', T], ['select piques_juego_borrar($1)', J], ['select tier_comentario_borrar($1)', c1], ['select cartas_borrar($1)', C(1)]]) await falla(1, s, [p], /quien|tus comentarios/i);
await como(1, 'delete from contadores where id = $1', [C(1)]); await como(1, 'delete from azar_listas'); await como(1, 'select juegos_quitar($1)', [(await uno('select id from juegos_entradas limit 1')).id]);
assert.ok(await uno('select 1 from contadores where id = $1', [C(1)])); assert.ok(await uno('select 1 from azar_listas')); assert.equal((await uno('select count(*)::int n from juegos_entradas')).n, 38 + 167 + 35);

// Moderacion -----------------------------------------------------------------
const mod = (f, ...a) => v(1, `select ${f}(${a.map((_, i) => '$' + (i + 1))})`, a);
const ver = (t, id) => mod('mod_ver', t, id), ed = (t, id, d) => mod('mod_editar', t, id, d), borra = (t, id) => mod('mod_borrar', t, id);
for (const h of ['contadores', 'porras', 'cartas', 'tierlists', 'juegos', 'bingo', 'piques', 'cuentas', 'capsulas', 'azar']) assert.ok((await mod('mod_lista', h)).length, h);
assert.ok((await mod('mod_lista', 'contadores')).some((x) => x.titulo === 'Privado' && x.privado));
assert.ok((await mod('mod_lista', 'porras')).some((x) => x.titulo === 'Secreta'));
assert.ok((await mod('mod_resumen')).por_persona[U(2)] > 10);
// Ni rastro de lo sellado ni de los nombres de las cartas que no tiene
const todo = []; for (const x of await mod('mod_lista')) todo.push(x, await ver(x.t, x.id));
assert.ok(!JSON.stringify(todo).includes('SELLADO')); assert.ok(!JSON.stringify(todo.filter((x) => x.t === 'carta' && x.id === C(1) || x.cosa?.id === C(1) && x.cosa.t === 'carta')).includes('SECRETO'));
assert.equal((await mod('mod_carta', C(1))).nombre, 'SECRETO', 'con su aviso, entera');
assert.ok(!(await uno("select string_agg(titulo, ' ') s from mod_registro")).s.includes('SECRETO'));
for (const [t, id] of [['capsula', X], ['grupo', G], ['carta', C(1)]]) await falla(1, "select mod_editar($1, $2, '{}')", [t, id], /no se puede editar/);
await falla(1, 'select mod_editar($1, $2, $3)', ['porra', P, { estado: 'abierta' }], /no se puede cambiar/); await falla(1, 'select mod_editar($1, $2, $3)', ['porra', P, { pregunta: ' ' }], /Rellena/);

// Contadores: titulo, valor e historico, entradas
const suma = (n, id, texto = null) => v(n, "insert into contador_entradas (id, contador_id, tipo, texto) values (gen_random_uuid(), $1, 'suma', $2) returning id", [id, texto]);
const e1 = await suma(3, C(1), 'ofensivo'); await suma(4, C(1));
const val = async () => (await uno('select valor from contadores where id = $1', [C(1)])).valor;
await ed('contador', C(1), { titulo: 'Corregido', valor: 20 }); assert.equal(await val(), 20);
assert.equal((await uno('select max(valor) m from contador_entradas where contador_id = $1', [C(1)])).m, 20);
await ed('contador', C(1), { valor: 1 }); assert.equal(await val(), 1, 'por debajo de lo sumado'); await ed('contador', C(1), { valor: 8 }); assert.equal(await val(), 8);
await ed('entrada', e1, { texto: 'limpio' }); await borra('entrada', e1); assert.equal(await val(), 7);
assert.equal((await ver('contador', C(1))).partes.length, 1);
// Porras: apuestas, resultado, reabrir y opciones
await ed('porra', P, { pregunta: '¿Nieva?', opciones: 'Claro\nNo\nQuizá' }); assert.deepEqual((await uno('select opciones from porras where id = $1', [P])).opciones, ['Claro', 'No', 'Quizá']);
await falla(1, 'select mod_editar($1, $2, $3)', ['porra', P, { opciones: 'Una\nDos' }], /3 opciones/);
const gana = async () => (await uno('select ganadores from porras where id = $1', [P])).ganadores;
assert.deepEqual(await gana(), [U(3)]); await v(1, 'select mod_porra_resultado($1, opcion => 1)', [P]); assert.deepEqual(await gana(), [U(4)]);
await v(1, "select mod_borrar('apuesta', $1, $2)", [P, U(4)]); assert.deepEqual(await gana(), []); assert.equal((await uno('select apuestas n from porras where id = $1', [P])).n, 1);
await falla(1, 'select mod_porra_reabrir($1, now())', [P], /futura/); await mod('mod_porra_reabrir', P, manana);
assert.deepEqual(await uno('select estado, ganadores, resultado_opcion, resuelta_en from porras where id = $1', [P]), { estado: 'abierta', ganadores: [], resultado_opcion: null, resuelta_en: null });
await como(4, 'select porras_apostar($1, opcion => 2)', [P]);
await ed('porra', P2, { pregunta: 'Otra cosa' }); await borra('porra', P2);
// Tier lists
await ed('tier', T, { titulo: 'Pizzas buenas' }); await ed('elemento', elems[0], { nombre: 'BBQ' }); await borra('elemento', elems[2]); await falla(1, "select mod_borrar('elemento', $1)", [elems[1]], /dos elementos/);
await borra('comentario', c1); assert.equal((await uno('select borrado from tier_comentarios where id = $1', [c1])).borrado, true, 'con respuestas, se queda el hueco');
// Juegos, bingo, piques
const f1 = (await uno("select id from juegos_entradas where bote not in ('diales','temas','contesta','impostor') order by texto limit 1")).id, f2 = (await uno("select id from juegos_entradas where bote not in ('diales','temas','contesta','impostor') order by texto desc limit 1")).id;
await ed('bote', f1, { texto: 'Otra cosa distinta' }); assert.equal((await uno('select normal = juegos_normal(texto) b from juegos_entradas where id = $1', [f1])).b, true);
await falla(1, 'select mod_editar($1, $2, $3)', ['bote', f2, { texto: '¡otra COSA distinta!' }], /otra igual/); await mod('juegos_fusionar', f1, f2); await borra('bote', f1);
await borra('sala', S); await ed('partida', B, { nombre: 'Viernes' }); await borra('partida', B);
await ed('juego', J, { reglas: 'Seis minutos.' }); const rk = async () => (await uno('select ranking from piques_juegos where id = $1', [J])).ranking.map((x) => x.u);
assert.equal((await rk())[0], U(2)); await ed('duelo', D, { pa: 0, pb: 2 }); assert.equal((await rk())[0], U(3), 'se recalcula'); await borra('duelo', D); assert.deepEqual(await rk(), []); await borra('juego', J);
// Cuentas, capsulas, cartas, azar
await borra('gasto', K); await borra('grupo', G); await borra('capsula', X); await borra('carta', C(1)); await ed('lista', L, { nombre: 'Comidas' }); await borra('lista', L);
await falla(1, "select mod_borrar('capsula', $1)", [NADIE], /ya no existe/); await falla(1, "select mod_borrar('usuario', $1)", [U(2)], /ya no existe|no se puede/);

// Castigos -------------------------------------------------------------------
await falla(1, "select mod_castigar($1, 'todas', 3)", [U(1)], /no se le castiga/); await falla(1, "select mod_castigar($1, 'otra', 3)", [U(2)]);
await mod('mod_castigar', U(2), 'porras', 3, 'Spam'); await assert.rejects(() => porra(2), /No puedes crear nada aquí hasta el \d\d\/\d\d\/\d{4} a las/); await marcador(2, C(4));
await mod('mod_castigar', U(2), 'todas', 5);
const NO = /No puedes crear nada en Putedex/;
await assert.rejects(() => marcador(2, C(5)), NO); await assert.rejects(() => carta(2, C(6), [['globo']]), NO); await falla(2, "select juegos_anadir('palabras', 'Silla')", [], NO);
await falla(2, "select juegos_sala_crear(array['suave'], $1, false)", [[U(3)]], NO); await falla(2, 'select piques_juego_guardar(null, $1)', [{ nombre: 'Mus', icono: 'mando', color: '#22C55E', reglas: '' }], NO);
await falla(2, 'select cuentas_grupo_guardar($1)', [JSON.stringify({ nombre: 'Otro', miembros: [U(3)] })], NO); await falla(2, "select tier_comentar($1, 'Hola')", [T], NO);
await falla(2, 'select capsula_crear($1)', [{ mensaje: 'x', fotos: [], predicciones: [], para: [U(3)], dia: dentro(72).slice(0, 10) }], NO); await falla(2, `insert into azar_listas (nombre, visibilidad, opciones) values ('C', 'grupo', '[{"texto":"P","color":"#AA0000"}]')`, [], NO);
await assert.rejects(() => suma(2, C(1), 'nota'), NO); const s2 = await suma(2, C(1)); await falla(2, "update contador_entradas set texto = 'x' where id = $1", [s2], NO); // sumar, si
assert.equal((await v(2, 'select cartas_novedades()')).castigo.motivo, null);
assert.equal((await mod('mod_resumen')).castigos.length, 2); await mod('mod_levantar', U(2), 'todas'); await mod('mod_levantar', U(2), 'porras'); await porra(2); await marcador(2, C(5));

// Borrarlo todo: pide el nombre, no toca lo ajeno y las sumas se quedan sin lo escrito
await marcador(3, C(7), { titulo: 'De BOT-3' }); await suma(2, C(7), 'de BOT-2');
await falla(1, "select mod_borrar_todo($1, 'BOT-9')", [U(2)], /no coincide/); await falla(1, "select mod_borrar_todo($1, 'BOT-1')", [U(1)], /Lo tuyo/);
const r = await mod('mod_borrar_todo', U(2), 'bot-2'); assert.equal(r.quedan, 0); assert.ok(r.borradas > 5);
assert.deepEqual(await mod('mod_lista', null, U(2)), []); assert.equal((await uno('select valor from contadores where id = $1', [C(7)])).valor, 6);
// Registro
const reg = await mod('mod_registro_leer'); assert.equal(reg[0].accion, 'borrar_todo'); assert.equal(reg[0].persona_nombre, 'BOT-2'); assert.equal(reg[0].admin, U(1));
const hechas = new Set((await db.query('select accion from mod_registro')).rows.map((x) => x.accion)); for (const a of ['editar', 'borrar', 'reabrir', 'resultado', 'fusionar', 'castigar', 'levantar', 'ver']) assert.ok(hechas.has(a), a);
assert.ok((await uno("select detalle from mod_registro where tipo = 'contador' and accion = 'editar' order by id limit 1")).detalle.includes('Título: «Marcador» → «Corregido»'));
await db.query('delete from auth.users where id = $1', [U(2)]); assert.equal((await mod('mod_registro_leer'))[0].persona_nombre, 'BOT-2', 'el registro sobrevive');
console.log('Novedades y moderacion: todo bien');
