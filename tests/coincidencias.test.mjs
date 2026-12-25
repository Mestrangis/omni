// Coincidencias de Tier lists: el porcentaje, lo que se destaca, las frases y quien puede verlo. Uso: node tests/coincidencias.test.mjs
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
const U = (n) => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
const como = async (n, sql, p) => { await db.exec(`set role ${n ? 'authenticated' : 'anon'}; select set_config('app.uid', '${n ? U(n) : ''}', false)`); try { return (await db.query(sql, p)).rows; } finally { await db.exec(`reset role; select set_config('app.uid', '', false)`); } };
const v = async (n, sql, p) => Object.values((await como(n, sql, p))[0])[0];
for (let n = 1; n <= 15; n++) { await db.query('insert into auth.users values ($1)', [U(n)]); await db.query('select crear_perfil($1, $2)', [U(n), `BOT-${n}`]); }

// Una lista con esas versiones: cada una, el nivel (0 es el de arriba) de cada elemento; '-' es sin colocar.
const LETRAS = 'SABCDEFGHIJK';
async function lista(versiones, { k = 5, ...resto } = {}) {
  const largo = Object.values(versiones)[0].length;
  const p = await v(1, 'select tier_guardar($1)', [JSON.stringify({ titulo: 'Prueba', ver_otros: 'votar', niveles: Array.from({ length: k }, (_, i) => ({ nombre: LETRAS[i], color: '#FF7F7F' })), elementos: Array.from({ length: largo }, (_, i) => ({ nombre: `e${i}` })), ...resto })]);
  const n = (await db.query('select id from tier_niveles where plantilla_id = $1 order by orden', [p])).rows.map((x) => x.id), e = (await db.query('select id from tier_elementos where plantilla_id = $1 order by orden', [p])).rows.map((x) => x.id);
  for (const [u, s] of Object.entries(versiones)) {
    for (const [i, c] of [...s].entries()) if (c !== '-') await db.query('insert into tier_votos (usuario_id, plantilla_id, elemento_id, nivel_id, orden) values ($1, $2, $3, $4, $5)', [U(u), p, e[i], n[parseInt(c, 16)], i]);
    await db.query('insert into tier_envios (plantilla_id, usuario_id) values ($1, $2)', [p, U(u)]);
  }
  return { p, n, e, num: (id) => e.indexOf(id), niv: (id) => n.indexOf(id) };
}
const ver = (n, l) => v(n, 'select tier_coincidencias($1)', [l.p]);
const con = async (n, l, u) => (await ver(n, l)).find((x) => x.u === U(u));

// La cuenta, hecha aparte tal y como esta escrita en el encargo, para comparar.
function aMano(versiones, a, b, k) {
  const x = (c) => parseInt(c, 16) / (k - 1), d = (p, q) => Math.abs(p - q) ** 1.3;
  let D = 0, E = 0, n = 0;
  for (let i = 0; i < versiones[a].length; i++) {
    const A = versiones[a][i], B = versiones[b][i];
    if (A === '-' || B === '-') continue;
    n++; D += d(x(A), x(B));
    const resto = Object.entries(versiones).filter(([u, s]) => u !== String(a) && u !== String(b) && s[i] !== '-').map(([, s]) => x(s[i]));
    const lejos = (y) => { let t = resto.reduce((s, r) => s + d(y, r), 0); for (let j = 0; j < k; j++) t += (2 / k) * d(y, j / (k - 1)); return t / (resto.length + 2); };
    E += (lejos(x(A)) + lejos(x(B))) / 2;
  }
  return D === 0 ? 100 : Math.min(99, Math.round(Math.max(0, 50 + 50 * (1 - D / E) * n / (n + 2))));
}
let azar = 7; const dado = (k) => { azar = (azar * 1103515245 + 12345) % 2147483648; return Math.floor(azar / 65536) % k; };
for (const [k, gente, largo] of [[5, 6, 20], [2, 4, 8], [12, 5, 15], [7, 2, 9], [5, 3, 30]]) {
  const vs = Object.fromEntries(Array.from({ length: gente }, (_, u) => [u + 1, Array.from({ length: largo }, () => (dado(9) === 0 ? '-' : dado(k).toString(16))).join('')]));
  const l = await lista(vs, { k }), r = await ver(1, l);
  assert.equal(r.length, gente - 1);
  for (const x of r) { const u = Number(x.u.slice(-2)); if (x.n >= 5) assert.equal(x.pct, aMano(vs, 1, u, k), `${k} niveles, con ${u}`); }
  for (let u = 2; u <= gente; u++) assert.equal((await con(u, l, 1)).pct, r.find((x) => x.u === U(u)).pct, 'igual visto desde el otro lado');
}
console.log('coincidencias: la cuenta sale igual que a mano');

// Los cuatro casos del encargo, con un grupo de seis.
const pct = async (a, b, resto) => { const vs = { 1: a, 2: b, ...Object.fromEntries(resto.map((s, i) => [i + 3, s])) }; return con(1, await lista(vs), 2); };
const GRUPO = ['001122334411', '001223344401', '011122334412', '000122343411'];
const identicos = (await pct('443322110033', '443322110033', GRUPO)).pct, opuestos = (await pct('000000444444', '444444000000', GRUPO)).pct;
const obvio = ['000001234012', '000004321430', '000002104321', '000003012204']; // los cinco primeros, todos arriba
const soloObvio = (await pct('000004012340', '000000340134', obvio)).pct;
// La misma pareja, cambiando tres: antes coincidian ahi con el grupo; ahora, contra el.
const G3 = ['000222013124', '000222130241', '000222201312', '000222312403'], normal = (await pct('000213402130', '000231021342', G3)).pct, raro = (await pct('444213402130', '444231021342', G3)).pct;
console.log(`  identicos ${identicos} · opuestos ${opuestos} · solo lo obvio ${soloObvio} · sin rarezas ${normal} · con tres rarezas ${raro}`);
assert.equal(identicos, 100); assert.ok(opuestos <= 5); assert.ok(soloObvio < 40); assert.ok(raro >= normal + 15);
assert.equal((await pct('00000', '00000', [])).pct, 100, 'dos solos e identicos');
assert.ok((await pct('0123401234', '0123401233', [])).pct < 100, 'casi identicos no es 100');

// Lo que se destaca. 1 y 2 coinciden en 0, 1, 2 (contra el grupo), 3 y 4 (con el grupo); se pegan en 5 y 6; 7 por un nivel.
let l = await lista({ 1: '04003041', 2: '04003402', 3: '40403222', 4: '40303222', 5: '30403222', 6: '40003222' });
let r = await con(1, l, 2);
assert.equal(r.contra, true); assert.deepEqual(r.raras.map((x) => l.num(x.e)), [1, 0, 2], 'primero, la que mas se aleja');
assert.deepEqual(r.raras.map((x) => l.niv(x.g)), [0, 4, 3], 'el mediano de los demas, sin contarnos');
assert.deepEqual(r.raras.map((x) => x.solo), [true, true, false]);
assert.deepEqual(r.clavadas.map(l.num).sort(), [3, 4]); assert.deepEqual(r.pegan.map(l.num), [5, 6]);
// Sin nada contra el grupo: lo que mas divide.
l = await lista({ 1: '012340', 2: '012340', 3: '012341', 4: '012442', 5: '013340', 6: '022340' }); r = await con(1, l, 2);
assert.equal(r.contra, false); assert.equal(r.raras.length, 3); assert.equal(l.num(r.raras[0].e), 5); assert.ok(r.raras[0].g); assert.equal(r.pegan.length, 0); assert.equal(r.clavadas.length, 3);
// Con dos personas mas no se dice nada del grupo.
l = await lista({ 1: '000000', 2: '000000', 3: '444444', 4: '444444' }); r = await con(1, l, 2);
assert.equal(r.contra, false); assert.ok(r.raras.every((x) => x.g === null && x.solo === false));
// Si el mediano es justo donde lo ponen ellos, no es ir contra nadie aunque la media quede lejos.
l = await lista({ 1: '000000', 2: '000000', 3: '011111', 4: '011111', 5: '011111', 6: '444444', 7: '444444' }); r = await con(1, l, 2);
assert.ok(!r.raras.some((x) => l.niv(x.g) === 0) || !r.contra);
// Pocos en comun, y ninguno igual.
l = await lista({ 1: '01234', 2: '012--', 3: '-----', 4: '12340' }); const t = await ver(1, l);
assert.deepEqual(t.map((x) => [x.u, x.n, x.faltan, x.pct ?? null]), [[U(4), 5, 0, t[0].pct], [U(2), 3, 2, null], [U(3), 0, 5, null]]);
assert.deepEqual([t[0].raras, t[0].clavadas], [[], []]);
console.log('coincidencias: lo que se destaca, bien');

// Quien lo ve.
l = await lista({ 2: '012340', 3: '012341' }, { visibilidad: 'personas', miembros: [U(2), U(3)] });
assert.equal(await ver(4, l), null, 'no es para mi'); assert.equal(await ver(1, l), null, 'la ve, pero no ha enviado la suya');
assert.equal((await ver(2, l)).length, 1); await assert.rejects(() => como(0, 'select tier_coincidencias($1)', [l.p]), /permission denied/);
await db.query("insert into tier_votos select $1, plantilla_id, elemento_id, nivel_id, orden from tier_votos where plantilla_id = $2 and usuario_id = $3", [U(1), l.p, U(2)]);
assert.equal((await ver(2, l)).length, 1, 'una version sin enviar no cuenta ni se ve');
l = await lista({ 1: '012340', 2: '012341' }, { ver_otros: 'cierre', cierra_en: new Date(Date.now() + 36e5).toISOString() });
assert.equal(await ver(1, l), null, 'hasta el cierre, nada'); await db.query("update tier_plantillas set cierra_en = now() where id = $1", [l.p]); assert.equal((await ver(1, l)).length, 1);
assert.equal((await v(1, `select copias($1)`, [JSON.stringify({ [`coinciden-${l.p}`]: null })]))[`coinciden-${l.p}`].v.length, 1);

// Frases.
await db.query("update usuarios set es_admin = true where id = $1", [U(1)]).catch(async () => {});
const frase = async () => [(await con(1, l, 2)).frase, (await con(2, l, 1)).frase];
const f1 = await frase(); assert.ok(f1[0]); assert.equal(f1[0], f1[1], 'la misma para los dos'); assert.deepEqual(await frase(), f1, 'no cambia al volver a mirar');
const todas = await v(1, 'select tier_frases_lista()'); assert.deepEqual(todas.map((x) => x.frases.length), [5, 5, 5, 5, 5, 5, 5]);
const suyo = todas.find((x) => x.frases.includes(f1[0])), otras = suyo.frases.filter((x) => x !== f1[0]);
await como(1, 'select tier_frases_guardar($1, $2)', [suyo.tramo, [f1[0], ...otras.slice(1), ' ', f1[0]]]); assert.deepEqual(await frase(), f1, 'quitar otra no la cambia');
await como(1, 'select tier_frases_guardar($1, $2)', [suyo.tramo, ['Nueva de {nombre}']]); assert.deepEqual(await frase(), Array(2).fill('Nueva de {nombre}'));
await assert.rejects(() => como(1, 'select tier_frases_guardar($1, $2)', [suyo.tramo, ['  ']]), /al menos una/); await assert.rejects(() => como(1, 'select tier_frases_guardar($1, $2)', [7, ['x']]), /no existe/);
for (const q of ['select tier_frases_lista()', "select tier_frases_guardar(0, '{x}')", 'select * from tier_frases']) await assert.rejects(() => como(2, q), /permis/);
const usadas = new Set(); for (let i = 0; i < 200; i++) usadas.add((await db.query('select tier_frase(gen_random_uuid(), $1, $2, 70) f', [U(1), U(2)])).rows[0].f); assert.equal(usadas.size, 5, 'salen todas las del tramo');

// Quince personas y 200 elementos.
l = await lista(Object.fromEntries(Array.from({ length: 15 }, (_, u) => [u + 1, Array.from({ length: 200 }, () => dado(12).toString(16)).join('')])), { k: 12 });
const t0 = performance.now(); assert.equal((await ver(1, l)).length, 14); const ms = Math.round(performance.now() - t0); console.log(`  15 personas y 200 elementos: ${ms} ms`); assert.ok(ms < 3000);
console.log('coincidencias: bien');
process.exit(0);
