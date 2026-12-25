// Datos de Cartas. Todo llega por funciones del servidor; las claves ajenas nunca salen de alli.
import { sb, pedir, escuchar } from '../../core/nube.js';
import * as copia from '../../core/copia.js';
import { refrescarWidgets } from '../../core/widgets.js';

let estado = null, cargando = null;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
const llamar = (f, d) => pedir(sb.rpc(f, d));

export const todo = () => estado;
// Cuantas cartas hay, tengo, me faltan, tengo a medias y he creado. Lo cuenta el servidor (cartas_cuenta) y es lo unico
// que se ensena en toda la app: aqui no se cuenta nada.
const NADA = { total: 0, tengo: 0, faltan: 0, casi: 0, creadas: 0 };
export const cuenta = () => estado?.cuenta ?? NADA;
export const todas = () => cuenta().total > 0 && cuenta().faltan === 0;
let indice = new Map();
export const una = (id) => indice.get(id) ?? null;
function poner(e) { estado = e; indice = new Map(e.cartas.map((c) => [c.id, c])); emitir(); }
export async function cargarCache() {
  if (estado) return;
  const g = await copia.leer('cartas');
  if (g?.cuenta && !estado) poner(g); // lo guardado por versiones sin cuenta no vale
}
// Une las novedades a lo que ya habia. Las cartas que no han cambiado siguen siendo el mismo objeto, y asi
// las listas saben que no hay que volver a pintarlas.
const porFecha = (a, b) => Date.parse(b.conseguida_en) - Date.parse(a.conseguida_en) || b.numero - a.numero;
function juntar(n, entero = !estado?.marca) {
  const m = entero ? new Map() : new Map(indice);
  let cambia = false;
  for (const c of n.cartas) {
    const ya = indice.get(c.id);
    if (ya && JSON.stringify(ya) === JSON.stringify(c)) { m.set(c.id, ya); continue; }
    m.set(c.id, c); cambia = true;
  }
  if (!entero && m.size !== n.cuenta.tengo) return null;
  cambia ||= m.size !== indice.size;
  return { cambia, estado: { ...n, cartas: cambia || !estado ? [...m.values()].sort(porFecha) : estado.cartas } };
}
const resumen = ({ cartas, marca, ...resto }) => JSON.stringify(resto);
export const marca = () => estado?.marca ?? null;
async function pedirNovedades(dado, desde) {
  await cargarCache();
  // Lo dado solo sirve si se pidio desde lo que hay ahora.
  const d = await dado, n = d && desde === marca() ? d : await llamar('cartas_novedades', { desde: estado?.marca ?? null });
  // Si sobran cartas, se ha borrado alguna: se pide todo.
  const e = juntar(n) ?? juntar(await llamar('cartas_novedades', { desde: null }), true);
  const igual = estado && !e.cambia && resumen(e.estado) === resumen(estado);
  if (igual) estado.marca = e.estado.marca; else { copia.guardar('cartas', e.estado); poner(e.estado); }
}
export function refrescar(dado, desde) {
  cargando ??= pedirNovedades(dado, desde).finally(() => { cargando = null; });
  return cargando;
}
// Tras un cambio: lo que ya se estuviera pidiendo puede ser de antes, asi que se espera y se vuelve a pedir.
async function refrescarYa() {
  await cargando?.catch(() => {});
  return refrescar();
}
const miradas = new Set();
let parar = null;
export function enDirecto(f) {
  miradas.add(f);
  parar ??= escuchar('cartas', ['cartas_pulso'], async () => {
    await refrescarYa().catch(console.warn);
    miradas.forEach((g) => g());
  });
  return () => { miradas.delete(f); if (!miradas.size) { parar?.(); parar = null; } };
}

// Lo escrito en el buscador y su ultimo resultado se conservan al ir y volver.
export const busqueda = { texto: '', resultado: null };
export const palabrasDe = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
export async function revelar(texto) {
  const r = await llamar('cartas_revelar', { texto });
  if (estado && r.cuenta) poner({ ...estado, cuenta: r.cuenta });
  refrescarYa().catch(console.warn);
  return r;
}

const cambia = async (f, d) => { const r = await llamar(f, d); await refrescarYa().catch(console.warn); return r; };
export const guardar = (d) => cambia('cartas_guardar', { d });
export const guardarSinRefrescar = (d) => llamar('cartas_guardar', { d }); // para publicar muchas seguidas
export const borrar = (c) => cambia('cartas_borrar', { c });
export const regalar = (c, personas) => cambia('cartas_regalar', { c, personas });
// Las favoritas son mias y solo las veo yo. Sirven para el filtro de la coleccion y para el carrusel de Android.
export const esFavorita = (id) => !!estado?.favoritas?.includes(id);
export async function favorita(id, si) {
  const marcar = (v) => { if (estado) poner({ ...estado, favoritas: [...(estado.favoritas ?? []).filter((x) => x !== id), ...(v ? [id] : [])].sort() }); };
  marcar(si);
  try { await llamar('carta_favorita', { c: id, si }); } catch (e) { marcar(!si); throw e; }
  await refrescarYa().catch(console.warn);
  refrescarWidgets();
}
export const quienTiene = (c) => llamar('cartas_quien_tiene', { c });
export const tienen = (c) => llamar('cartas_tienen', { c });
export const paraEditar = (c) => llamar('cartas_para_editar', { c });
export const creadas = () => llamar('cartas_creadas');
export const calor = (texto) => llamar('cartas_calor', { texto });
export const tablon = () => llamar('cartas_tablon');
export const avisar = (pista, si) => llamar('cartas_avisar', { pista, si });
export const admin = {
  estado: () => llamar('cartas_admin'),
  ajustes: (d) => cambia('cartas_admin_ajustes', { d }),
  ver: (pista) => llamar('cartas_admin_ver', { pista }),
  castigar: (pista, dias) => llamar('cartas_admin_castigar', { pista, dias }),
  borrar: (pista) => cambia('cartas_admin_borrar', { pista }),
  ignorar: (pista) => llamar('cartas_admin_ignorar', { pista }),
};
