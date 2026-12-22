// Datos de Azar: listas (cache local y en directo), y presentes de hoy.
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';
import { gente } from '../../core/gente.js';

let listas = null, cargando = null;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export const todas = () => listas;
export const una = (id) => listas?.find((l) => l.id === id) ?? null;
export const puedeEditar = (l) => l.creador === miId();

export async function cargarCache() {
  if (listas) return;
  const g = await cache.leer('azar-listas');
  if (g && !listas) { listas = g; emitir(); }
}
export function refrescar() {
  cargando ??= (async () => {
    try {
      listas = (await pedir(sb.from('azar_listas').select('*, miembros:azar_listas_miembros(usuario_id)').order('nombre'))).map((l) => ({ ...l, miembros: l.miembros.map((m) => m.usuario_id) }));
      cache.guardar('azar-listas', listas);
      emitir();
    } finally { cargando = null; }
  })();
  return cargando;
}
const miradas = new Set();
let parar = null;
export function enDirecto(f) {
  miradas.add(f);
  parar ??= escuchar('azar', ['azar_listas', 'azar_listas_miembros'], async () => {
    await refrescar().catch(console.warn);
    miradas.forEach((g) => g());
  });
  return () => { miradas.delete(f); if (!miradas.size) { parar?.(); parar = null; } };
}

export async function guardar(l) {
  await pedir(sb.rpc('azar_lista_guardar', { d: { id: l.id, nombre: l.nombre, visibilidad: l.visibilidad, opciones: l.opciones }, miembros: l.miembros }));
  await refrescar();
}
export async function borrar(id) {
  await pedir(sb.from('azar_listas').delete().eq('id', id));
  listas = listas?.filter((l) => l.id !== id) ?? null;
  emitir();
}

// Quien esta hoy: se guarda en este movil y vale solo para el dia de hoy.
const CLAVE = 'azar-presentes', hoy = () => new Date().toLocaleDateString('sv');
const activos = () => gente().filter((p) => p.activo).map((p) => p.id);
export function presentes() {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE));
    if (g?.dia === hoy()) return activos().filter((id) => g.ids.includes(id));
  } catch { /* sin guardar */ }
  return activos();
}
export const ponerPresentes = (ids) => localStorage.setItem(CLAVE, JSON.stringify({ dia: hoy(), ids: [...ids] }));
