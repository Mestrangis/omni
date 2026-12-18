// Datos de Porras: cache local y en directo. Las apuestas de los demas solo llegan cuando la porra ya ha cerrado (RLS).
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';
import { yo, persona } from '../../core/gente.js';
import { alCambiarPlano } from '../../core/vida.js';

let ultima = '', porras = null, apuestas = [], miembros = [], cargando = null;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

export const todas = () => porras;
export const una = (id) => porras?.find((p) => p.id === id) ?? null;
export const apuestasDe = (id) => apuestas.filter((a) => a.porra_id === id);
export const miApuesta = (id) => apuestas.find((a) => a.porra_id === id && a.usuario_id === miId()) ?? null;
export const miembrosDe = (id) => miembros.filter((m) => m.porra_id === id).map((m) => m.usuario_id);
export const gestiona = (p) => p.creador === miId() || !!yo()?.es_admin;

// abierta, cerrada (paso la fecha limite, falta el resultado), resuelta o cancelada.
export const estado = (p) => (p.estado === 'abierta' && new Date(p.cierre) <= Date.now() ? 'cerrada' : p.estado);

export async function cargarCache() {
  if (porras) return;
  const g = await cache.leer('porras');
  if (g && !porras) { ({ porras, apuestas, miembros } = g); emitir(); }
}
export function refrescar() {
  cargando ??= (async () => {
    try {
      const [p, a, m] = await Promise.all([
        pedir(sb.from('porras').select('*').order('creado_en', { ascending: false })),
        pedir(sb.from('porra_apuestas').select('*')),
        pedir(sb.from('porra_miembros').select('*')),
      ]);
      const s = JSON.stringify([p, a, m]);
      if (s === ultima) return;
      ultima = s; porras = p; apuestas = a; miembros = m;
      cache.guardar('porras', { porras, apuestas, miembros });
      emitir();
    } finally { cargando = null; }
  })();
  return cargando;
}
const miradas = new Set();
let parar = null, bajaPlano = null, reloj = 0;
const aviso = async () => { await refrescar().catch(console.warn); miradas.forEach((g) => g()); programar(); };
// Al pasar la fecha limite se destapan las apuestas: una sola peticion justo despues del cierre mas cercano.
function programar() {
  clearTimeout(reloj); reloj = 0;
  if (!parar || document.hidden) return;
  const prox = Math.min(...(porras ?? []).filter((p) => p.estado === 'abierta' && new Date(p.cierre) > Date.now()).map((p) => +new Date(p.cierre)));
  if (Number.isFinite(prox) && prox - Date.now() < 2 ** 31 - 1) reloj = setTimeout(aviso, prox - Date.now() + 1500);
}
export function enDirecto(f) {
  miradas.add(f);
  if (!parar) {
    // Cada apuesta actualiza tambien su porra; la tabla de apuestas no se publica para no delatar las que no ves.
    parar = escuchar('porras', ['porras'], aviso);
    bajaPlano = alCambiarPlano(programar);
    programar();
  }
  return () => { miradas.delete(f); if (!miradas.size) { parar?.(); bajaPlano?.(); clearTimeout(reloj); parar = null; } };
}

export async function crear(d, gente) {
  const id = await pedir(sb.rpc('porras_crear', gente.length ? { d, miembros: gente } : { d }));
  await refrescar();
  return id;
}
// Solo se manda el campo del tipo de la porra; los demas valen null por defecto.
const valor = (p, v) => ({ [p.tipo]: v });
export async function apostar(p, v) { await pedir(sb.rpc('porras_apostar', { p: p.id, ...valor(p, v) })); await refrescar(); }
export async function resolver(p, v) { await pedir(sb.rpc('porras_resolver', { p: p.id, ...valor(p, v) })); await refrescar(); }
export async function cancelar(p) { await pedir(sb.rpc('porras_cancelar', { p: p.id })); await refrescar(); }
// Editar: si cambia el tipo o las opciones y ya hay apuestas, devuelve { estado: 'hay_apuestas', apuestas } sin tocar nada.
export async function editar(id, d, borrarApuestas = false) {
  const r = await pedir(sb.rpc('porras_editar', { p: id, d, borrar_apuestas: borrarApuestas }));
  if (r?.estado === 'guardada') await refrescar();
  return r;
}
export async function borrar(p) { await pedir(sb.rpc('porras_borrar', { p: p.id })); await refrescar(); }
export const clasificacion = () => pedir(sb.rpc('porras_clasificacion'));

// Una opcion: texto y, si los lleva, la persona de la app o la foto. El nombre de una persona es el que tenga ahora.
export function opcion(p, i) {
  const guardado = p.opciones[i] ?? '', d = p.opciones_datos?.[guardado] ?? {}, quien = d.usuario && persona(d.usuario);
  return { guardado, texto: quien?.nombre ?? guardado, usuario: quien ? d.usuario : null, imagen: d.imagen_url ?? null };
}
// Lo que se ve de una respuesta.
export function texto(p, a) {
  if (!a) return '';
  if (p.tipo === 'numero') return Number(a.numero ?? a.resultado_numero).toLocaleString('es-ES', { maximumFractionDigits: 4 });
  if (p.tipo === 'fecha') return new Date(`${a.fecha ?? a.resultado_fecha}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  return opcion(p, a.opcion ?? a.resultado_opcion).texto;
}
export const resultado = (p) => ({ numero: p.resultado_numero, fecha: p.resultado_fecha, opcion: p.resultado_opcion });

// Ranking de quien estuvo mas cerca; los empatados comparten puesto.
export function ranking(p) {
  const r = resultado(p);
  const dist = (a) => p.tipo === 'numero' ? Math.abs(Number(a.numero) - Number(r.numero))
    : p.tipo === 'fecha' ? Math.round(Math.abs(new Date(a.fecha) - new Date(r.fecha)) / 864e5)
      : a.opcion === r.opcion ? 0 : 1;
  const l = apuestasDe(p.id).map((a) => ({ ...a, dist: dist(a), gana: p.ganadores.includes(a.usuario_id) })).sort((x, y) => x.dist - y.dist);
  let puesto = 0;
  l.forEach((a, i) => { if (i === 0 || a.dist !== l[i - 1].dist) puesto = i + 1; a.puesto = puesto; });
  return l;
}
