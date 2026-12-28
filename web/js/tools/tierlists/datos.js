// Datos de Tier lists: cache local, en directo y mi version, que se guarda sola (tambien si se corta la red a medias).
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';
import * as copia from '../../core/copia.js';
import { persona } from '../../core/gente.js';
import { diaCorto, hora } from '../../core/ui.js';
import { alCambiarPlano } from '../../core/vida.js';
import { falta, retraso } from '../../core/calma.js';

let plantillas = null, cargando = null;
// servidor: lo ultimo que ha mandado. detalles: eso mismo con lo que acabo de cambiar yo encima. Es lo que se pinta.
const servidor = new Map(), detalles = new Map(), coinciden = new Map(), oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

export const todas = () => plantillas;
export const detalle = (id) => detalles.get(id) ?? null;
// Con quien coincido: undefined si aun no se sabe, null si todavia no puedo verlo.
export const coincidencias = (id) => coinciden.get(id);

const K = (id) => `tier-${id}`;
export async function cargarCache(id) {
  await leerBorradores();
  if (!plantillas) { const l = await copia.leer('tierlists2'); if (l && !plantillas) { plantillas = l; emitir(); } }
  if (id && !detalles.has(id)) { const d = await copia.leer(K(id)); if (d && !detalles.has(id)) { servidor.set(id, abrir(d)); componer(id); emitir(); } }
  if (id && !coinciden.has(id)) { const l = await copia.leer(`coinciden-${id}`); if (l && !coinciden.has(id)) { coinciden.set(id, l); emitir(); } }
}
export function refrescar() {
  cargando ??= copia.traer('tierlists2').then((l) => {
    if (l === undefined) return;
    plantillas = l;
    copia.guardar('tierlists2', l);
    // Lo que ya no puedo ver desaparece de aqui.
    const hay = new Set(l.map((p) => p.id));
    for (const m of [servidor, detalles, cambios, coinciden]) for (const id of m.keys()) if (!hay.has(id)) m.delete(id);
    copia.podar('tier-', [...hay]);
    copia.podar('tierlists2-', []); // las de versiones anteriores
    copia.podar('coinciden-', [...hay]);
    emitir();
  }).finally(() => { cargando = null; });
  return cargando;
}

// Los votos vienen juntos por persona y tier ("persona tier": [elementos]), para que al votar uno solo baje lo suyo. Aqui se sueltan.
function abrir(r) {
  const votos = [];
  for (const [k, l] of Object.entries(r.votos)) { const [u, n] = k.split(' '); for (const e of l) votos.push({ u, e, n }); }
  return conGrupo({ ...r, votos });
}
// La del grupo sale de los votos, y la echa cada movil: el servidor no la repite para cada uno. La primera tier es la que mas vale.
const redondo = (x) => Math.round(x * 1e4) / 1e4;
function conGrupo(d) {
  if (!d.ve_resto) return { ...d, grupo: [] };
  const vale = new Map(d.niveles.map((n, i) => [n.id, d.niveles.length - i])), si = new Set(d.enviados), de = new Map();
  for (const v of d.votos) {
    const n = si.has(v.u) && vale.get(v.n);
    if (!n) continue;
    const x = de.get(v.e) ?? { c: 0, s: 0, q: 0 };
    x.c++; x.s += n; x.q += n * n;
    de.set(v.e, x);
  }
  const grupo = [...de].map(([elemento, { c, s, q }]) => {
    const puntos = Math.floor((2 * s + c) / (2 * c)), desviacion = redondo(Math.sqrt(c * q - s * s) / c);
    return { elemento, votos: c, media: redondo(s / c), puntos, nivel: d.niveles[d.niveles.length - puntos].id, desviacion, polemico: desviacion > d.limite };
  });
  return { ...d, grupo: grupo.sort((a, b) => b.media - a.media || b.votos - a.votos || (a.elemento < b.elemento ? -1 : 1)) };
}

// Lo que cambio yo se ve al momento y sin volver a pedir nada. Se queda puesto encima de lo del servidor hasta que llega una respuesta
// pedida despues de guardarse, que ya lo trae. poner(d) devuelve la plantilla cambiada y se puede repetir sin que cambie de resultado.
const cambios = new Map(); // plantilla -> [{ que, poner, hecho }]
function componer(id) {
  const s = servidor.get(id);
  if (!s) return detalles.delete(id);
  const l = cambios.get(id) ?? [], antes = detalles.get(id), d = l.length ? conGrupo(l.reduce((x, c) => c.poner(x), s)) : s;
  detalles.set(id, d);
  resumir(d);
  if (antes && (JSON.stringify(antes.votos) !== JSON.stringify(d.votos) || antes.enviados.join() !== d.enviados.join())) envejecer(id);
}
function cambiar(id, que, poner) {
  const c = { que, poner, hecho: Infinity };
  if (!servidor.has(id)) return c;
  cambios.set(id, [...(cambios.get(id) ?? []).filter((x) => x.que !== que), c]);
  componer(id); emitir();
  return c;
}
function descartar(id, que) {
  const l = cambios.get(id), q = l?.filter((x) => x.que !== que);
  if (!l || q.length === l.length) return;
  cambios.set(id, q); componer(id); emitir();
}
const hecho = (c) => { c.hecho = performance.now(); };
// Los numeros de la lista de plantillas, a la par.
function resumir(d) {
  const i = plantillas?.findIndex((p) => p.id === d.id) ?? -1;
  if (i < 0) return;
  const yo = miId(), mios = d.votos.filter((v) => v.u === yo), p = plantillas[i];
  const n = { ...p, elementos: d.elementos.length, votaron: d.enviados.length, votantes: d.votantes.length, comentarios: d.comentarios_n, enviada: enviada(d), mios: mios.length,
    niveles: d.niveles.map((x) => ({ color: x.color, n: mios.filter((v) => v.n === x.id).length })) };
  if (Object.keys(n).every((k) => JSON.stringify(n[k]) === JSON.stringify(p[k]))) return;
  plantillas = plantillas.map((x, j) => (j === i ? n : x));
  copia.tocada('tierlists2');
}

// Solo vale la ultima respuesta pedida de cada plantilla: las anteriores esperan a esa.
const enCurso = new Map();
export function refrescarDetalle(id) {
  const desde = performance.now();
  const p = copia.traer(K(id)).then((r) => {
    if (enCurso.get(id) !== p) return enCurso.get(id);
    const l = cambios.get(id), quedan = l?.filter((c) => c.hecho >= desde);
    if (r === undefined && (!l || quedan.length === l.length)) return;
    if (quedan?.length) cambios.set(id, quedan); else cambios.delete(id);
    if (r) servidor.set(id, abrir(r)); else if (r === null) { servidor.delete(id); cambios.delete(id); } // ya no existe o ya no es para mi
    if (r !== undefined) copia.guardar(K(id), r);
    componer(id);
    emitir();
  });
  enCurso.set(id, p);
  return p;
}

// Las coincidencias comparan a todos con todos: solo se piden con su pestana abierta, y con los votos moviendose, cada 20 segundos o mas.
const CADA = 20e3, pidiendo = new Map(), alTanto = new Map(); // alTanto: plantilla -> { n, al, ultima, reloj }
const de = (id) => { if (!alTanto.has(id)) alTanto.set(id, { n: 0, al: false, ultima: -Infinity, reloj: 0 }); return alTanto.get(id); };
export function refrescarCoinciden(id) {
  const x = de(id);
  clearTimeout(x.reloj); x.reloj = 0;
  x.al = true; x.ultima = performance.now();
  const p = copia.traer(`coinciden-${id}`).then((l) => {
    if (pidiendo.get(id) !== p) return pidiendo.get(id);
    if (l === undefined) return;
    coinciden.set(id, l);
    copia.guardar(`coinciden-${id}`, l);
    emitir();
  });
  p.catch(() => { x.al = false; });
  pidiendo.set(id, p);
  return p;
}
function envejecer(id) {
  const x = de(id);
  x.al = false;
  if (x.n) x.reloj ||= setTimeout(() => refrescarCoinciden(id).catch(console.warn), Math.max(1000, x.ultima + CADA * (1 + Math.random() * 0.3) - performance.now()));
}
// Mientras se miran. mal(): no se han podido pedir. Devuelve como dejar de mirarlas.
export function seguirCoinciden(id, mal = () => {}) {
  const x = de(id);
  x.n++;
  if (!x.al) refrescarCoinciden(id).catch((e) => { console.warn(e); mal(); });
  return () => { if (--x.n) return; clearTimeout(x.reloj); x.reloj = 0; };
}

// Un canal por plantilla que se este mirando y otro para la lista, sin repetirlos: en el PC miran a la vez la lista, el tablero y los
// comentarios. El aviso solo dice que algo ha cambiado; el servidor manda uno por segundo como mucho, y aqui se espera algo mas.
const miradas = new Map();
export function enDirecto(id) {
  const k = id ? `tier:${id}` : 'tierlists';
  if (!miradas.has(k)) miradas.set(k, { n: 0, parar: escuchar(k, [], () => (id ? refrescarDetalle(id) : refrescar()).catch(console.warn), { difusion: true, espera: 1200, cada: 3000 }) });
  const m = miradas.get(k);
  m.n++;
  let vivo = true;
  return () => { if (!vivo) return; vivo = false; if (!--m.n) { m.parar(); miradas.delete(k); } };
}

export const gestiona = (p) => p.creador === miId();
export const MAX_ELEMENTOS = 200;
export const puedeAnadir = (p) => !cerrada(p) && (gestiona(p) || p.abierta);
// Quien la creo, cualquiera. Quien lo anadio, el suyo mientras no lo haya colocado nadie mas.
export const puedeQuitar = (p, e) => gestiona(p) || (e.autor === miId() && !e.votado);
export const guardar = async (d) => {
  const r = await pedir(sb.rpc('tier_guardar', { d }));
  await Promise.all([refrescar(), d.id && refrescarDetalle(d.id)]).catch(console.warn);
  return r;
};
export const borrar = async (p) => {
  await pedir(sb.rpc('tier_borrar', { p }));
  for (const m of [servidor, detalles, cambios, coinciden]) m.delete(p);
  copia.guardar(K(p), null);
  copia.guardar(`coinciden-${p}`, null);
  await refrescar().catch(console.warn);
};
// Cada elemento lleva puesta su clave desde aqui (nueva): si se repite la peticion, no se anade dos veces.
export const clave = () => crypto.randomUUID();
export async function anadir(p, elementos) {
  const l = await pedir(sb.rpc('tier_anadir', { p, elementos }));
  if (!servidor.has(p)) return refrescar().catch(console.warn);
  hecho(cambiar(p, `mas ${l.map((e) => e.id)}`, (d) => { const hay = new Set(d.elementos.map((e) => e.id)); return { ...d, elementos: [...d.elementos, ...l.filter((e) => !hay.has(e.id))] }; }));
}
// Cuantos votos se pierden al quitar esos elementos.
export const votosDe = (p, l) => pedir(sb.rpc('tier_elementos_votos', { p, l }));
export async function borrarElemento(p, e) {
  const c = cambiar(p, `menos ${e}`, (d) => ({ ...d, elementos: d.elementos.filter((x) => x.id !== e), votos: d.votos.filter((v) => v.e !== e), comentarios: d.comentarios.map((x) => (x.elemento === e ? { ...x, elemento: null } : x)) }));
  try { const n = await pedir(sb.rpc('tier_elemento_borrar', { e })); hecho(c); return n; } catch (x) { descartar(p, `menos ${e}`); throw x; }
}
// Lo que se acaba de quitar, de vuelta con sus votos.
export async function deshacerBorrado(p, l) {
  try { for (const e of l) { await pedir(sb.rpc('tier_elemento_deshacer', { e })); descartar(p, `menos ${e}`); } }
  finally { await refrescarDetalle(p).catch(console.warn); }
}
const charla = async (f, d, p) => { await pedir(sb.rpc(f, d)); await refrescarDetalle(p).catch(console.warn); };
export const comentar = (p, c) => charla('tier_comentar', { p, ...c }, p); // c: { texto, imagen, padre, elemento }
export const borrarComentario = (p, c) => charla('tier_comentario_borrar', { c }, p);
export async function gusta(p, c, si) {
  const k = cambiar(p, `gusta ${c}`, (d) => ({ ...d, comentarios: d.comentarios.map((x) => (x.id === c && x.me_gusta !== si ? { ...x, me_gusta: si, gustos: x.gustos + (si ? 1 : -1) } : x)) }));
  try { await pedir(sb.rpc('tier_gusta', { c, si })); hecho(k); } catch (x) { descartar(p, `gusta ${c}`); throw x; }
}

// Un elemento que es alguien de la app ensena su foto y su nombre de ahora.
// Los demas pueden no tener nombre: entonces los identifica su foto.
export const nombreEl = (e) => persona(e.usuario)?.nombre ?? e.nombre;
export const fotoEl = (e) => (persona(e.usuario) ? persona(e.usuario).foto_url : e.foto_url);

export const cerrada = (p) => !!p.cierra_en && new Date(p.cierra_en) <= Date.now();
export const enviada = (d, u = miId()) => d.enviados.includes(u);

// Versiones ------------------------------------------------------------------
// Una version es { <tier>: [elementos en orden] }; lo que no sale en ella esta sin colocar.
export function version(d, u) {
  const r = {};
  for (const v of d.votos) if (v.u === u) (r[v.n] ??= []).push(v.e);
  return r;
}
// Mi version: lo que aun no se ha guardado manda sobre lo del servidor, quitando lo que ya no exista en la plantilla.
export function mia(d) {
  const b = borradores[d.id];
  if (!b || cerrada(d)) return version(d, miId());
  const hay = new Set(d.elementos.map((e) => e.id)), r = {};
  for (const n of d.niveles) { const l = (b[n.id] ?? []).filter((e) => hay.has(e)); if (l.length) r[n.id] = l; }
  return r;
}
export const colocados = (v) => new Set(Object.values(v).flat());
// Copia de v con el elemento en la posicion k de la tier (al final si no se da) o sin colocar (sin tier).
export function mover(v, e, nivel, k = Infinity) {
  const r = {};
  for (const [n, l] of Object.entries(v)) { const q = l.filter((x) => x !== e); if (q.length) r[n] = q; }
  if (nivel) { const l = [...(r[nivel] ?? [])]; l.splice(k, 0, e); r[nivel] = l; }
  return r;
}

let borradores = {}, leidos = null, curso = null, reloj = 0, fallo = false, malas = 0;
const vez = {};
const leerBorradores = () => (leidos ??= cache.leer('tierlists-borradores').then((b) => {
  borradores = { ...b, ...borradores };
  pendiente();
}));
export const estadoGuardado = (id) => (!borradores[id] ? 'Guardado' : fallo ? 'Sin guardar: se reintentará' : 'Guardando\u2026');
export function ponerMia(id, v) {
  borradores = { ...borradores, [id]: v };
  vez[id] = (vez[id] ?? 0) + 1;
  cache.guardar('tierlists-borradores', borradores);
  clearTimeout(reloj);
  reloj = setTimeout(mandar, 700);
  emitir();
}
const quitarBorrador = (id) => {
  const { [id]: _, ...resto } = borradores;
  borradores = resto;
  cache.guardar('tierlists-borradores', borradores);
};
function mandar() {
  clearTimeout(reloj);
  return curso ??= mandarTodo().finally(() => { curso = null; });
}
// Mis votos ya guardados, sin preguntar por ellos.
const ponerVotos = (id, v) => {
  const yo = miId();
  hecho(cambiar(id, 'votos', (d) => {
    const hay = new Set(d.elementos.map((e) => e.id));
    return { ...d, votos: [...d.votos.filter((x) => x.u !== yo), ...d.niveles.flatMap((n) => (v[n.id] ?? []).filter((e) => hay.has(e)).map((e) => ({ u: yo, e, n: n.id })))] };
  }));
};
async function mandarTodo() {
  try {
    for (let id; (id = Object.keys(borradores)[0]);) {
      const n = vez[id];
      const v = borradores[id], ok = await pedir(sb.rpc('tier_version_guardar', { p: id, v }));
      fallo = false; malas = 0;
      if (ok) ponerVotos(id, v); else await refrescarDetalle(id); // se ha cerrado o ya no es para mi: manda lo del servidor
      if (vez[id] !== n) continue; // se ha movido algo mientras tanto
      quitarBorrador(id);
      emitir();
    }
  } catch (e) {
    console.warn(e);
    fallo = true;
    reloj = setTimeout(mandar, Math.max(falta(), retraso(++malas, 10e3, 120e3)));
    emitir();
  }
}
// Envia mi version: desde entonces cuenta en la del grupo. Antes espera a lo que se este guardando.
export async function enviar(id) {
  await curso;
  clearTimeout(reloj);
  const n = vez[id];
  try {
    const v = mia(detalle(id));
    await pedir(sb.rpc('tier_enviar', { p: id, v }));
    ponerVotos(id, v);
    if (vez[id] === n) quitarBorrador(id);
  } finally { pendiente(); }
  await refrescarDetalle(id).catch(console.warn); // ahora ya puedo ver las de los demas
  emitir();
}
function pendiente() { if (Object.keys(borradores).length) mandar(); }
addEventListener('online', pendiente);
alCambiarPlano((v) => { if (v || !fallo) pendiente(); else clearTimeout(reloj); });

export const decimal = (n, hasta = 1) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: hasta });
// "Cierra el domingo", "Cierra hoy a las 20:00", "Cerrada el 1 dic"...
export function cierre(p) {
  if (!p.cierra_en) return 'Sin fecha de cierre';
  const d = new Date(p.cierra_en), dia0 = (x) => new Date(x).setHours(0, 0, 0, 0), n = Math.round((dia0(d) - dia0(Date.now())) / 864e5);
  if (d <= Date.now()) return `Cerrada el ${diaCorto(d)}`;
  return n === 0 ? `Cierra hoy a las ${hora(d)}` : n === 1 ? `Cierra mañana a las ${hora(d)}` : n < 7 ? `Cierra el ${d.toLocaleDateString('es-ES', { weekday: 'long' })}` : `Cierra el ${diaCorto(d)}`;
}
