// Lo que cada herramienta guarda en el movil para ensenarlo al instante, con la huella que le puso el servidor (funcion copias):
// al ponerse al dia se manda la huella y, si no ha cambiado, no baja nada; si ha cambiado, bajan solo los trozos nuevos (cada elemento
// de sus listas y cada campo). Varias copias pedidas a la vez van en una peticion.
// Nunca se guarda aqui lo que aun no se puede ver: el servidor no lo manda. Y lo que deja de verse (me quitan el acceso, se borra
// o cierro sesion) desaparece con sus fotos.
import { sb, pedir } from './nube.js';
import * as cache from './cache.js';
import { borrarFotos, vaciarFotos, sinTamano } from './guardadas.js';

const huellas = new Map(); // copia -> huella de lo que hay en la memoria
// copia -> { c: { campo: tipo y huellas de sus trozos }, n: { huella: trozo } }: lo ultimo que mando el servidor, sin tocar. Los campos son
// listas ('a'), objetos ('o', trozos [clave, valor]) o valores sueltos ('s'). Ver copia_trozos en la base de datos.
const trozos = new Map();
const LARGO = 10;
const fotos = new Map(); // copia -> direcciones de sus fotos
const fotosDe = (v) => new Set((JSON.stringify(v ?? null).match(/https:\/\/res\.cloudinary\.com\/[^"\\\s)]+/g) ?? []).map(sinTamano));

const leyendo = new Map(); // copia -> su lectura en marcha: antes de preguntar por ella hay que saber que huella tiene
export function leer(k) { const p = leerla(k).finally(() => { if (leyendo.get(k) === p) leyendo.delete(k); }); leyendo.set(k, p); return p; }
async function leerla(k) {
  const g = await cache.leer(k), con = !!g && typeof g === 'object' && 'h' in g && 'v' in g; // sin huella: de una version anterior
  if (con && g.p && !trozos.has(k)) trozos.set(k, g.p);
  if (con && g.h && !huellas.has(k)) huellas.set(k, g.h);
  const v = con ? g.v : g;
  if (v != null && !fotos.has(k)) fotos.set(k, fotosDe(v));
  return v ?? null;
}
export function guardar(k, v) {
  const antes = fotos.get(k), ahora = fotosDe(v), sobran = [...antes ?? []].filter((u) => !ahora.has(u));
  fotos.set(k, ahora);
  if (v == null) trozos.delete(k);
  const fin = cache.guardar(k, v == null ? null : { h: huellas.get(k) ?? null, v, p: trozos.get(k) ?? null });
  if (sobran.length) quitarFotos(sobran);
  return fin;
}
// Se ha cambiado aqui algo que el servidor puede no tener igual: la proxima vez se rehace con lo suyo (sin bajar los trozos que ya estan).
export const tocada = (k) => huellas.delete(k);
const huella = (k) => huellas.get(k) ?? null;
// Lo que se le dice al servidor que ya hay de una copia.
export const tengo = (k) => ({ h: huella(k), c: trozos.get(k)?.c ?? null });

// Junta los trozos que ya habia con los que llegan. null si falta alguno (no deberia).
function juntarTrozos(antes, r) {
  const c = { ...antes?.c, ...r.c }, n = {};
  for (const [campo, s] of Object.entries(c)) {
    if (s == null) { delete c[campo]; continue; }
    for (let i = 1; i < s.length; i += LARGO) { const h = s.slice(i, i + LARGO), x = h in r.n ? r.n[h] : antes?.n[h]; if (x === undefined) return null; n[h] = x; }
  }
  return { c, n };
}
// La copia entera, en objetos nuevos: cada herramienta puede tocar la suya.
export function rehacer({ c, n }) {
  const campo = (s) => { const l = []; for (let i = 1; i < s.length; i += LARGO) l.push(n[s.slice(i, i + LARGO)]); return s[0] === 'a' ? l : s[0] === 'o' ? Object.fromEntries(l) : l[0]; };
  return JSON.parse(JSON.stringify('' in c ? campo(c['']) : Object.fromEntries(Object.entries(c).map(([k, s]) => [k, campo(s)]))));
}

// Lo ultimo que mando el servidor en esta sesion, o null.
export const actual = (k) => (trozos.has(k) ? rehacer(trozos.get(k)) : null);

// Peticiones ---------------------------------------------------------------------------------------------------------------
const ZONA = Intl.DateTimeFormat().resolvedOptions().timeZone;
let lote = null;
function juntar(k, h) {
  if (!lote) {
    const este = lote = { pide: {}, r: null };
    este.r = new Promise((ok) => setTimeout(ok, 5)).then(() => { if (lote === este) lote = null; return pedir(sb.rpc('copias', { pide: este.pide, zona: ZONA })); });
  }
  lote.pide[k] = h;
  return lote.r.then((r) => r[k]);
}
// Lo nuevo, o undefined si no ha cambiado. null: ya no existe o ya no es para mi. dado: la promesa de lo que viene con el inicio.
// resto(r): lo que venga con la respuesta ademas de la copia.
export async function traer(k, dado, resto) {
  let antes = trozos.get(k), r = await dado;
  if (!r) { await leyendo.get(k); antes = trozos.get(k); r = await juntar(k, tengo(k)); }
  let p = r.c && juntarTrozos(antes, r);
  if (r.c ? !p : !('v' in r) && r.h !== huella(k)) { r = await juntar(k, { h: null, c: null }); p = r.c && juntarTrozos(null, r); }
  resto?.(r);
  if (p) { trozos.set(k, p); huellas.set(k, r.h); return rehacer(p); }
  if (!('v' in r)) return undefined;
  trozos.delete(k);
  huellas.set(k, r.h);
  return r.v;
}

// Lo que sobra --------------------------------------------------------------------------------------------------------------
// Las fotos que ya no salen en ninguna copia. Se juntan unos segundos y se miran con todo tranquilo.
let porQuitar = new Set(), reloj = 0;
const oyentes = new Set();
export const alQuitarFotos = (f) => { oyentes.add(f); };
function quitarFotos(l) {
  l.forEach((u) => porQuitar.add(u));
  clearTimeout(reloj);
  reloj = setTimeout(async () => {
    const van = porQuitar; porQuitar = new Set();
    for (const k of await cache.claves()) if (k !== 'cartas-borrosas') for (const u of fotosDe(await cache.leer(k))) van.delete(u);
    if (!van.size) return;
    const b = await cache.leer('cartas-borrosas');
    if (b && Object.keys(b).some((u) => van.has(sinTamano(u)))) await cache.guardar('cartas-borrosas', Object.fromEntries(Object.entries(b).filter(([u]) => !van.has(sinTamano(u)))));
    oyentes.forEach((f) => f(van));
    await borrarFotos(van);
  }, 2500);
}
// Los detalles (cuentas-<id>...) de lo que ya no sale en la lista.
export async function podar(prefijo, ids) {
  const hay = new Set(ids.map((id) => prefijo + id));
  for (const k of await cache.claves()) {
    if (typeof k !== 'string' || !k.startsWith(prefijo) || hay.has(k)) continue;
    await leer(k); // para saber sus fotos
    huellas.delete(k);
    await guardar(k, null);
  }
}

// Al cerrar sesion no queda nada de esta persona: solo el aspecto y los ajustes que son del movil.
// todo: tambien lo que aun no se habia mandado (los +1 sin cobertura y los borradores).
const DEL_MOVIL = new Set(['tema', 'apariencia', 'push-app', 'push-instalar', 'azar-dados', 'azar-ruleta-aspecto', 'bingo-claro']);
const SIN_MANDAR = [['omni-cola', 'sumas'], ['putedex-cartas-rapido', 'borradores'], ['putedex-tierlists-rapido', 'borradores']];
const cuantos = (bd, almacen, borra) => new Promise((ok) => {
  const p = indexedDB.open(bd);
  let nueva = false;
  p.onupgradeneeded = () => { nueva = true; p.transaction.abort(); }; // no existia: no se crea
  p.onerror = () => ok(0);
  p.onsuccess = () => {
    if (nueva || !p.result.objectStoreNames.contains(almacen)) { p.result.close(); return ok(0); }
    const t = p.result.transaction(almacen, borra ? 'readwrite' : 'readonly'), c = t.objectStore(almacen).count();
    if (borra) t.objectStore(almacen).clear();
    t.oncomplete = () => { p.result.close(); ok(c.result); };
    t.onerror = t.onabort = () => { p.result.close(); ok(0); };
  };
});
// { sumas, borradores } que se perderian.
export async function sinMandar() {
  const [sumas, a, b] = await Promise.all(SIN_MANDAR.map(([x, y]) => cuantos(x, y, false)));
  return { sumas, borradores: a + b + Object.keys(await cache.leer('tierlists-borradores') ?? {}).length };
}
export async function borrarTodo(todo) {
  clearTimeout(reloj);
  huellas.clear(); trozos.clear();
  try {
    for (const k of Object.keys(localStorage)) if (!DEL_MOVIL.has(k) && k !== 'omni-sesion' && (todo || !k.startsWith('encuestas-votos-'))) localStorage.removeItem(k);
  } catch { /* sin almacenamiento */ }
  await Promise.all([cache.vaciar(), vaciarFotos(), ...(todo ? SIN_MANDAR.map(([x, y]) => cuantos(x, y, true)) : [])]);
}
