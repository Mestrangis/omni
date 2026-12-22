// Copias de seguridad: abrirlas y restaurarlas. Nunca toca la base real.
//   node scripts/copias.mjs clave                    crea las claves (la privada, en firma/; la publica se imprime)
//   node scripts/copias.mjs probar <archivo.copia>   la restaura en una base local en memoria y comprueba que esta todo
//   node scripts/copias.mjs sql <archivo> <carpeta>  ademas deja 1-estructura.sql y 2-datos.sql para una base nueva
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { generateKeyPairSync, privateDecrypt, createDecipheriv, constants } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const RAIZ = fileURLToPath(new URL('..', import.meta.url)), PRIVADA = join(RAIZ, 'firma', 'copias-privada.pem'), MIG = join(RAIZ, 'supabase', 'migrations');
const id = (x) => `"${x.replaceAll('"', '""')}"`, lit = (x) => `'${x.replaceAll("'", "''")}'`, nombre = (t) => `${id(t.esquema)}.${id(t.tabla)}`;

// PTDX1 | 2 bytes: largo de la clave cifrada | clave AES cifrada con RSA | 12 bytes de iv | gzip cifrado con AES-GCM (16 bytes de sello al final)
export function abrir(b, pem) {
  if (b.subarray(0, 5).toString('latin1') !== 'PTDX1') throw new Error('No es una copia de Putedex.');
  const n = b.readUInt16BE(5), clave = privateDecrypt({ key: pem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, b.subarray(7, 7 + n));
  const d = createDecipheriv('aes-256-gcm', clave, b.subarray(7 + n, 19 + n));
  d.setAuthTag(b.subarray(-16));
  return JSON.parse(gunzipSync(Buffer.concat([d.update(b.subarray(19 + n, -16)), d.final()])).toString('utf8'));
}

export async function estructura(c) {
  const v = c.tablas.find((t) => t.esquema === 'supabase_migrations'), puestas = v && new Set(JSON.parse(v.datos).map((x) => x.version));
  const f = (await readdir(MIG)).filter((x) => x.endsWith('.sql') && (!puestas || puestas.has(x.split('_')[0]))).sort();
  if (puestas && f.length !== puestas.size) throw new Error(`Faltan migraciones: la copia tiene ${puestas.size} y aquí hay ${f.length}.`);
  return Promise.all(f.map((x) => readFile(join(MIG, x), 'utf8')));
}

export function datos(c) {
  const con = c.tablas.filter((t) => t.columnas.length);
  return ['begin;', "set local session_replication_role = replica;", "set local timezone = 'UTC';",
    'create schema if not exists supabase_migrations;', 'create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);',
    `truncate ${con.map(nombre).join(', ')};`,
    ...con.filter((t) => t.filas).map((t) => { const k = t.columnas.map((x) => id(x[0])).join(', ');
      return `insert into ${nombre(t)} (${k}) overriding system value select ${k} from jsonb_populate_recordset(null::${nombre(t)}, ${lit(t.datos)}::jsonb);`; }),
    ...Object.entries(c.secuencias).map(([s, v]) => `select setval(${lit(`public.${id(s)}`)}, ${v});`), 'commit;'].join('\n');
}

export async function probar(c) {
  const { PGlite } = await import('@electric-sql/pglite'), { pgcrypto } = await import('@electric-sql/pglite/contrib/pgcrypto'), { fuzzystrmatch } = await import('@electric-sql/pglite/contrib/fuzzystrmatch');
  const db = new PGlite({ extensions: { pgcrypto, fuzzystrmatch } });
  await db.exec(`create schema auth; create schema extensions; create role anon; create role authenticated; create role service_role bypassrls;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, public, extensions to anon, authenticated, service_role;
    create publication supabase_realtime;`);
  for (const m of await estructura(c)) await db.exec(m);
  // Las tablas de cuentas las pone Supabase, no las migraciones: aqui se imitan con las columnas que dice la copia.
  for (const t of c.tablas.filter((x) => x.esquema === 'auth')) {
    await db.exec(`create table if not exists ${nombre(t)} ()`);
    for (const [k, tipo] of t.columnas) await db.exec(`alter table ${nombre(t)} add column if not exists ${id(k)} ${tipo.startsWith('auth.') ? 'text' : tipo}`);
  }
  await db.exec(datos(c));
  const hay = new Map((await db.query('select public.copia_datos() c')).rows[0].c.tablas.map((t) => [nombre(t), t]));
  const mal = c.tablas.filter((t) => { const h = hay.get(nombre(t)); return !h || h.filas !== t.filas || h.suma !== t.suma; }).map(nombre);
  return { db, mal, tablas: c.tablas.length, filas: c.tablas.reduce((a, t) => a + t.filas, 0) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [que, archivo, carpeta] = process.argv.slice(2);
  if (que === 'clave') {
    if (existsSync(PRIVADA)) throw new Error('Ya hay una clave. Si se cambia, las copias viejas solo se abren con la vieja.');
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 4096 });
    await writeFile(PRIVADA, privateKey.export({ type: 'pkcs8', format: 'pem' }), { flag: 'wx' });
    console.log(publicKey.export({ type: 'spki', format: 'der' }).toString('base64'));
  } else if ((que === 'probar' || que === 'sql') && archivo) {
    const c = abrir(await readFile(archivo), await readFile(PRIVADA, 'utf8')), r = await probar(c);
    console.log(`Copia del ${c.hecha}: ${r.tablas} tablas, ${r.filas} filas.`);
    console.log(r.mal.length ? `NO COINCIDEN: ${r.mal.join(', ')}` : 'Restaurada en local: todas las tablas coinciden, fila a fila.');
    if (r.mal.length) process.exit(1);
    if (que === 'sql') {
      await mkdir(carpeta, { recursive: true });
      await writeFile(join(carpeta, '1-estructura.sql'), (await estructura(c)).join('\n'));
      await writeFile(join(carpeta, '2-datos.sql'), datos(c));
      console.log('Ojo: 2-datos.sql va sin cifrar. Bórralo al terminar.');
    }
  } else console.log('Uso: clave | probar <archivo> | sql <archivo> <carpeta>');
}
