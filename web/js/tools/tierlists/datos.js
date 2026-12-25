// Datos de Tier lists: cache local, en directo y mi version, que se guarda sola (tambien si se corta la red a medias).
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';
import * as copia from '../../core/copia.js';
import { persona } from '../../core/gente.js';
import { diaCorto, hora } from '../../core/ui.js';
import { alCambiarPlano } from '../../core/vida.js';
import { falta, retraso } from '../../core/calma.js';

let plantillas = null, cargando = null;
const detalles = new Map(), coinciden = new Map(), oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

export const todas = () => plantillas;
export const detalle = (id) => detalles.get(id) ?? null;
// Con quien coincido: undefined si aun no se sabe, null si todavia no puedo verlo.
export const coincidencias = (id) => coinciden.get(id);

export async function cargarCache(id) {
  await leerBorradores();
  if (!plantillas) { const l = await copia.leer('tierlists2'); if (l && !plantillas) { plantillas = l; emitir(); } }
  if (id && !detalles.has(id)) { const d = await copia.leer(`tierlists2-${id}`); if (d && !detalles.has(id)) { detalles.set(id, d); emitir(); } }
  if (id && !coinciden.has(id)) { const l = await copia.leer(`coinciden-${id}`); if (l && !coinciden.has(id)) { coinciden.set(id, l); emitir(); } }
}
export function refrescar() {
  cargando ??= copia.traer('tierlists2').then((l) => {
    if (l === undefined) return;
    plantillas = l;
    copia.guardar('tierlists2', l);
    // Lo que ya no puedo ver desaparece de aqui.
    const hay = new Set(l.map((p) => p.id));
    for (const m of [detalles, coinciden]) for (const id of m.keys()) if (!hay.has(id)) m.delete(id);
    copia.podar('tierlists2-', [...hay]);
    copia.podar('coinciden-', [...hay]);
    emitir();
  }).finally(() => { cargando = null; });
  return cargando;
}
// Solo vale la ultima respuesta pedida de cada plantilla: las anteriores esperan a esa.
const enCurso = new Map();
export function refrescarDetalle(id) {
  const p = copia.traer(`tierlists2-${id}`).then((d) => {
    if (enCurso.get(id) !== p) return enCurso.get(id);
    if (d === undefined) return;
    if (d) detalles.set(id, d); else detalles.delete(id); // ya no existe o ya no es para mi
    copia.guardar(`tierlists2-${id}`, d);
    if (coinciden.has(id)) refrescarCoinciden(id).catch(console.warn); // han cambiado los votos
    emitir();
  });
  enCurso.set(id, p);
  return p;
}
const pidiendo = new Map();
export function refrescarCoinciden(id) {
  const p = copia.traer(`coinciden-${id}`).then((l) => {
    if (pidiendo.get(id) !== p) return pidiendo.get(id);
    if (l === undefined) return;
    coinciden.set(id, l);
    copia.guardar(`coinciden-${id}`, l);
    emitir();
  });
  pidiendo.set(id, p);
  return p;
}
const alDia = (id) => Promise.all([refrescar(), id && refrescarDetalle(id)]);
// Un unico canal, abierto mientras alguien mire: en el PC miran a la vez la lista, el tablero y los comentarios.
const miradas = new Set();
let parar = null;
export function enDirecto(id) {
  const mirada = { id };
  miradas.add(mirada);
  parar ??= escuchar('tierlists', ['tier_plantillas'], () => { for (const x of new Set([...miradas].map((m) => m.id))) (x ? refrescarDetalle(x) : refrescar()).catch(console.warn); });
  return () => { miradas.delete(mirada); if (!miradas.size) { parar?.(); parar = null; } };
}

export const gestiona = (p) => p.creador === miId();
export const MAX_ELEMENTOS = 200;
export const puedeAnadir = (p) => !cerrada(p) && (gestiona(p) || p.abierta);
// Quien la creo, cualquiera. Quien lo anadio, el suyo mientras no lo haya colocado nadie mas.
export const puedeQuitar = (p, e) => gestiona(p) || (e.autor === miId() && !e.votado);
const llamar = async (f, d, id) => { const r = await pedir(sb.rpc(f, d)); await alDia(id).catch(console.warn); return r; };
export const guardar = (d) => llamar('tier_guardar', { d }, d.id);
export const borrar = async (p) => {
  await pedir(sb.rpc('tier_borrar', { p }));
  detalles.delete(p);
  copia.guardar(`tierlists2-${p}`, null);
  coinciden.delete(p);
  copia.guardar(`coinciden-${p}`, null);
  await refrescar().catch(console.warn);
};
export const anadir = (p, elementos) => llamar('tier_anadir', { p, elementos }, p);
export const borrarElemento = (p, e) => llamar('tier_elemento_borrar', { e }, p);
export const comentar = (p, c) => llamar('tier_comentar', { p, ...c }, p); // c: { texto, imagen, padre, elemento }
export const gusta = (p, c, si) => llamar('tier_gusta', { c, si }, p);
export const borrarComentario = (p, c) => llamar('tier_comentario_borrar', { c }, p);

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
async function mandarTodo() {
  try {
    for (let id; (id = Object.keys(borradores)[0]);) {
      const n = vez[id];
      await pedir(sb.rpc('tier_version_guardar', { p: id, v: borradores[id] }));
      fallo = false; malas = 0;
      await refrescarDetalle(id); // si se ha cerrado o ya no es para mi, manda lo del servidor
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
    await pedir(sb.rpc('tier_enviar', { p: id, v: mia(detalle(id)) }));
    if (vez[id] === n) quitarBorrador(id);
  } finally { pendiente(); }
  await alDia(id).catch(console.warn);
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
