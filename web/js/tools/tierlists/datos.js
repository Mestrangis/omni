// Datos de Tier lists: cache local, en directo y mi version, que se guarda sola (tambien si se corta la red a medias).
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';
import { yo, persona } from '../../core/gente.js';
import { alCambiarPlano } from '../../core/vida.js';

let plantillas = null, ultima = '', cargando = null;
const detalles = new Map(), oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

export const todas = () => plantillas;
export const detalle = (id) => detalles.get(id) ?? null;

export async function cargarCache(id) {
  await leerBorradores();
  if (!plantillas) { const l = await cache.leer('tierlists'); if (l && !plantillas) { plantillas = l; emitir(); } }
  if (id && !detalles.has(id)) { const d = await cache.leer(`tierlists-${id}`); if (d && !detalles.has(id)) { detalles.set(id, d); emitir(); } }
}
export function refrescar() {
  cargando ??= pedir(sb.rpc('tier_resumen')).then((l) => {
    const s = JSON.stringify(l);
    if (s === ultima) return;
    ultima = s; plantillas = l;
    cache.guardar('tierlists', l);
    emitir();
  }).finally(() => { cargando = null; });
  return cargando;
}
// Solo vale la ultima respuesta pedida de cada plantilla: las anteriores esperan a esa.
const enCurso = new Map();
export function refrescarDetalle(id) {
  const p = pedir(sb.rpc('tier_detalle', { p: id })).then((d) => {
    if (enCurso.get(id) !== p) return enCurso.get(id);
    if (JSON.stringify(d) === JSON.stringify(detalles.get(id) ?? null)) return;
    if (d) detalles.set(id, d); else detalles.delete(id); // ya no existe o ya no es para mi
    cache.guardar(`tierlists-${id}`, d ?? undefined);
    emitir();
  });
  enCurso.set(id, p);
  return p;
}
const alDia = (id) => Promise.all([refrescar(), id && refrescarDetalle(id)]);
export const enDirecto = (id) => escuchar('tierlists', ['tier_plantillas'], () => (id ? refrescarDetalle(id) : refrescar()).catch(console.warn));

export const gestiona = (p) => p.creador === miId() || !!yo()?.es_admin;
const llamar = async (f, d, id) => { const r = await pedir(sb.rpc(f, d)); await alDia(id).catch(console.warn); return r; };
export const guardar = (d) => llamar('tier_guardar', { d }, d.id);
export const borrar = async (p) => {
  await pedir(sb.rpc('tier_borrar', { p }));
  detalles.delete(p);
  cache.guardar(`tierlists-${p}`, undefined);
  await refrescar().catch(console.warn);
};
export const anadir = (p, elementos) => llamar('tier_anadir', { p, elementos }, p);
export const borrarElemento = (p, e) => llamar('tier_elemento_borrar', { e }, p);
export const comentar = (p, texto) => llamar('tier_comentar', { p, texto }, p);
export const borrarComentario = (p, c) => llamar('tier_comentario_borrar', { c }, p);

// Un elemento que es alguien de la app ensena su foto y su nombre de ahora.
export const nombreEl = (e) => persona(e.usuario)?.nombre ?? e.nombre;
export const fotoEl = (e) => (persona(e.usuario) ? persona(e.usuario).foto_url : e.foto_url);

// Versiones ------------------------------------------------------------------
// Una version es { <tier>: [elementos en orden] }; lo que no sale en ella esta sin colocar.
export const quienes = (d) => [...new Set(d.votos.map((v) => v.u))];
export function version(d, u) {
  const r = {};
  for (const v of d.votos) if (v.u === u) (r[v.n] ??= []).push(v.e);
  return r;
}
// Mi version: lo que aun no se ha guardado manda sobre lo del servidor, quitando lo que ya no exista en la plantilla.
export function mia(d) {
  const b = borradores[d.id];
  if (!b) return version(d, miId());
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

let borradores = {}, leidos = null, guardando = false, reloj = 0, fallo = false;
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
async function mandar() {
  clearTimeout(reloj);
  if (guardando) return;
  guardando = true;
  try {
    for (let id; (id = Object.keys(borradores)[0]);) {
      const n = vez[id], esta = await pedir(sb.rpc('tier_version_guardar', { p: id, v: borradores[id] }));
      fallo = false;
      if (esta) await refrescarDetalle(id);
      if (vez[id] !== n) continue; // se ha movido algo mientras tanto
      const { [id]: _, ...resto } = borradores;
      borradores = resto;
      cache.guardar('tierlists-borradores', borradores);
      emitir();
    }
  } catch (e) {
    console.warn(e);
    fallo = true;
    reloj = setTimeout(mandar, 15000);
    emitir();
  } finally { guardando = false; }
}
function pendiente() { if (Object.keys(borradores).length) mandar(); }
addEventListener('online', pendiente);
alCambiarPlano((v) => { if (v || !fallo) pendiente(); else clearTimeout(reloj); });

export const decimal = (n) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
