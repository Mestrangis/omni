// Datos de Azar: listas (cache local y en directo), presentes de hoy y resultados publicados.
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';
import { gente, yo } from '../../core/gente.js';

let listas = null, cargando = null;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export const todas = () => listas;
export const una = (id) => listas?.find((l) => l.id === id) ?? null;
export const puedeEditar = (l) => l.creador === miId() || (l.visibilidad === 'grupo' && !!yo()?.es_admin);

export async function cargarCache() {
  if (listas) return;
  const g = await cache.leer('azar-listas');
  if (g && !listas) { listas = g; emitir(); }
}
export function refrescar() {
  cargando ??= (async () => {
    try {
      listas = await pedir(sb.from('azar_listas').select('*').order('nombre'));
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
  parar ??= escuchar('azar', ['azar_listas', 'azar_resultados'], async () => {
    await refrescar().catch(console.warn);
    miradas.forEach((g) => g());
  });
  return () => { miradas.delete(f); if (!miradas.size) { parar?.(); parar = null; } };
}

export async function guardar(l, nueva) {
  const d = { nombre: l.nombre, visibilidad: l.visibilidad, opciones: l.opciones };
  await pedir(nueva ? sb.from('azar_listas').insert({ id: l.id, ...d }) : sb.from('azar_listas').update(d).eq('id', l.id).select('id').single());
  await refrescar();
}
export async function borrar(id) {
  await pedir(sb.from('azar_listas').delete().eq('id', id));
  listas = listas?.filter((l) => l.id !== id) ?? null;
  emitir();
}
export const publicar = (tipo, texto) => pedir(sb.from('azar_resultados').insert({ tipo, texto: texto.slice(0, 400) }));
export const actividad = (n) => pedir(sb.from('azar_resultados').select('*').order('creado_en', { ascending: false }).limit(n));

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
