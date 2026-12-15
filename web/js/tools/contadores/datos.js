// Datos de Contadores: cache local, sumas optimistas y cambios en directo.
import { sb, pedir, miId, escuchar, mensaje } from '../../core/nube.js';
import * as cache from '../../core/cache.js';
import { yo, nombreDe, persona, refrescar as refrescarGente } from '../../core/gente.js';
import { aviso } from '../../core/ui.js';

let lista = null, miembros = [], cargando = null, cola = Promise.resolve();
const pendientes = new Map(); // id -> { contador, delta } aun sin confirmar
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };

// Los widgets de Android se actualizan con lo que ya sabe la app (sin pedir nada a la red).
const Widgets = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.registerPlugin('Widgets') : null;
let avisoWidgets = 0;
function avisarWidgets() {
  if (!Widgets || !lista) return;
  clearTimeout(avisoWidgets);
  avisoWidgets = setTimeout(() => {
    const campos = ['id', 'titulo', 'tipo', 'valor', 'desde', 'hasta', 'imagen_url', 'color_fondo', 'color_numero', 'tipografia', 'creador', 'visibilidad', 'grupo_permiso'];
    Widgets.contadores({ lista: lista.map((c) => Object.fromEntries(campos.map((k) => [k, c[k] ?? null]))) }).catch(() => {});
  }, 400);
}

export const todos = () => lista;
export const uno = (id) => lista?.find((c) => c.id === id) ?? null;
export const miembrosDe = (id) => miembros.filter((m) => m.contador_id === id);
export function valorDe(c) {
  let v = c.valor;
  for (const p of pendientes.values()) if (p.contador === c.id) v += p.delta;
  return Math.max(0, v);
}
export const esMio = (c) => c.creador === miId();
export const gestiona = (c) => esMio(c) || (!c.creador && !!yo()?.es_admin);
export const puedeSumar = (c) => gestiona(c) || (c.visibilidad === 'grupo' && c.grupo_permiso === 'sumar')
  || (c.visibilidad === 'personas' && miembrosDe(c.id).some((m) => m.usuario_id === miId() && m.permiso === 'sumar'));

export const origen = (c) => (c.visibilidad === 'grupo' ? 'grupo' : esMio(c) ? 'mio' : 'compartido');
export function procedencia(c, n = miembrosDe(c.id).length) {
  if (c.visibilidad === 'grupo') return { texto: 'Del grupo', icono: 'grupo' };
  if (c.visibilidad === 'privado') return { texto: 'Tuyo · privado', icono: 'privado' };
  return esMio(c) ? { texto: `Compartido con ${n}`, icono: 'persona' }
    : { texto: `Compartido por ${nombreDe(c.creador)}`, icono: 'persona' };
}
// Contadores fijados en el inicio de cada persona (en su perfil, igual en todos sus dispositivos).
export const fijadosEnInicio = () => yo()?.inicio_contadores ?? [];
export const fijadoEnInicio = (id) => fijadosEnInicio().includes(id);
export async function fijarEnInicio(id, si) {
  const ahora = fijadosEnInicio().filter((x) => x !== id && (!lista || lista.some((c) => c.id === x)));
  if (si && ahora.length >= 12) throw new Error('Como mucho 12 fijados en el inicio.');
  await pedir(sb.from('usuarios').update({ inicio_contadores: si ? [...ahora, id] : ahora }).eq('id', miId()));
  await refrescarGente();
}
export const sujeto = (c) => persona(c.sujeto_usuario)?.nombre ?? c.sujeto_texto ?? null;

export async function cargarCache() {
  if (lista) return;
  const g = await cache.leer('contadores');
  if (g && !lista) { ({ lista, miembros } = g); emitir(); }
}
export function refrescar() {
  cargando ??= (async () => {
    try {
      const [l, m] = await Promise.all([
        pedir(sb.from('contadores').select('*').order('creado_en', { ascending: false })),
        pedir(sb.from('contador_miembros').select('*'))]);
      lista = l; miembros = m;
      cache.guardar('contadores', { lista, miembros });
      emitir();
      avisarWidgets();
    } finally { cargando = null; }
  })();
  return cargando;
}
// Un unico canal para toda la herramienta, abierto mientras alguien mire.
const miradas = new Set();
let parar = null;
export function enDirecto(f) {
  miradas.add(f);
  parar ??= escuchar('contadores', ['contadores', 'contador_miembros', 'contador_entradas'], async () => {
    await refrescar().catch(console.warn);
    miradas.forEach((g) => g());
  });
  return () => { miradas.delete(f); if (!miradas.size) { parar?.(); parar = null; } };
}

const enCola = (f) => { const r = cola.then(f); cola = r.catch(() => {}); return r; };

// Apunta una entrada. Las sumas se ven al momento y se mandan en orden.
export function apuntar(c, tipo, extra = {}) {
  const id = crypto.randomUUID();
  const delta = { suma: 1, resta: -1 }[tipo] ?? 0;
  if (delta) { pendientes.set(id, { contador: c.id, delta }); emitir(); }
  const promesa = enCola(async () => {
    try {
      const e = await pedir(sb.from('contador_entradas').insert({ id, contador_id: c.id, tipo, ...extra }).select().single());
      const k = uno(c.id);
      if (k) {
        if (e.valor !== null) k.valor = e.valor;
        if (tipo === 'reinicio') { k.desde = e.creado_en; k.record_segundos = Math.max(k.record_segundos ?? 0, e.racha_segundos); }
        k.ultima_en = e.creado_en;
      }
      avisarWidgets();
      return e;
    } catch (e) { aviso(mensaje(e)); throw e; }
    finally { pendientes.delete(id); emitir(); }
  });
  promesa.catch(() => {});
  return { id, delta, promesa };
}
export function deshacer(c, { id, delta }) {
  const marca = `quitar-${id}`;
  if (delta) { pendientes.set(marca, { contador: c.id, delta: -delta }); emitir(); }
  return enCola(async () => {
    try {
      const quitadas = await pedir(sb.from('contador_entradas').delete().eq('id', id).select('id'));
      const k = uno(c.id);
      if (quitadas.length && k) k.valor -= delta;
      avisarWidgets();
    } catch (e) { aviso(mensaje(e)); throw e; }
    finally { pendientes.delete(marca); emitir(); }
  });
}
export const anotar = (id, cambios) => pedir(sb.from('contador_entradas').update(cambios).eq('id', id).select().single());

export async function guardar(d, gente) {
  await pedir(sb.rpc('guardar_contador', { d, miembros: gente }));
  await refrescar();
}
export async function archivar(id, archivado) {
  await pedir(sb.from('contadores').update({ archivado }).eq('id', id));
  await refrescar();
}
export async function eliminar(id) {
  await pedir(sb.from('contadores').delete().eq('id', id));
  lista = lista?.filter((c) => c.id !== id) ?? null;
  emitir();
  refrescar().catch(console.warn);
}

export const entradas = (id, cuantas) =>
  pedir(sb.from('contador_entradas').select('*').eq('contador_id', id).order('creado_en', { ascending: false }).limit(cuantas));
export const rachas = (id) =>
  pedir(sb.from('contador_entradas').select('*').eq('contador_id', id).eq('tipo', 'reinicio').order('creado_en', { ascending: false }));
export const estadisticas = (id) =>
  pedir(sb.rpc('contador_estadisticas', { c: id, zona: Intl.DateTimeFormat().resolvedOptions().timeZone }));
export const actividad = (cuantas) =>
  pedir(sb.from('contadores_actividad').select('*').order('creado_en', { ascending: false }).limit(cuantas));
