// Datos de Cartas. Todo llega por funciones del servidor; las claves ajenas nunca salen de alli.
import { sb, pedir, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';

let estado = null, cargando = null;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
const llamar = (f, d) => pedir(sb.rpc(f, d));

export const todo = () => estado;
// Lo que tengo y lo que hay, igual en toda la app: solo cartas que existen (publicadas y sin borrar). El numero de la
// ultima carta no vale como total: al borrar alguna quedan huecos.
export const cuenta = () => ({ tengo: estado?.cartas.length ?? 0, total: estado?.total ?? 0 });
let indice = new Map();
export const una = (id) => indice.get(id) ?? null;
function poner(e) { estado = e; indice = new Map(e.cartas.map((c) => [c.id, c])); emitir(); }
export async function cargarCache() {
  if (estado) return;
  const g = await cache.leer('cartas');
  if (g && !estado) poner(g);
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
  if (!entero && m.size !== n.cuantas) return null;
  cambia ||= m.size !== indice.size;
  return { cambia, estado: { ...n, cartas: cambia || !estado ? [...m.values()].sort(porFecha) : estado.cartas } };
}
const resumen = ({ cartas, marca, ...resto }) => JSON.stringify(resto);
export function refrescar() {
  cargando ??= (async () => {
    try {
      await cargarCache();
      const n = await llamar('cartas_novedades', { desde: estado?.marca ?? null });
      // Si sobran cartas, se ha borrado alguna: se pide todo.
      const e = juntar(n) ?? juntar(await llamar('cartas_novedades', { desde: null }), true);
      const igual = estado && !e.cambia && resumen(e.estado) === resumen(estado);
      if (igual) estado.marca = e.estado.marca; else { cache.guardar('cartas', e.estado); poner(e.estado); }
    } finally { cargando = null; }
  })();
  return cargando;
}
const miradas = new Set();
let parar = null;
export function enDirecto(f) {
  miradas.add(f);
  parar ??= escuchar('cartas', ['cartas_pulso'], async () => {
    await refrescar().catch(console.warn);
    miradas.forEach((g) => g());
  });
  return () => { miradas.delete(f); if (!miradas.size) { parar?.(); parar = null; } };
}

// Lo escrito en el buscador y su ultimo resultado se conservan al ir y volver.
export const busqueda = { texto: '', resultado: null };
export const palabrasDe = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
export async function revelar(texto) {
  const r = await llamar('cartas_revelar', { texto });
  refrescar().catch(console.warn);
  return r;
}

const cambia = async (f, d) => { const r = await llamar(f, d); await refrescar().catch(console.warn); return r; };
export const guardar = (d) => cambia('cartas_guardar', { d });
export const guardarSinRefrescar = (d) => llamar('cartas_guardar', { d }); // para publicar muchas seguidas
export const borrar = (c) => cambia('cartas_borrar', { c });
export const regalar = (c, personas) => cambia('cartas_regalar', { c, personas });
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
  levantar: (persona) => llamar('cartas_admin_levantar', { persona }),
  borrar: (pista) => cambia('cartas_admin_borrar', { pista }),
  ignorar: (pista) => llamar('cartas_admin_ignorar', { pista }),
};
