// Datos de Cartas. Todo llega por funciones del servidor; las claves ajenas nunca salen de alli.
import { sb, pedir, escuchar } from '../../core/nube.js';
import * as cache from '../../core/cache.js';

let estado = null, cargando = null;
const oyentes = new Set();
const emitir = () => oyentes.forEach((f) => f());
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
const llamar = (f, d) => pedir(sb.rpc(f, d));

export const todo = () => estado;
export const una = (id) => estado?.cartas.find((c) => c.id === id) ?? null;
export async function cargarCache() {
  if (estado) return;
  const g = await cache.leer('cartas');
  if (g && !estado) { estado = g; emitir(); }
}
export function refrescar() {
  cargando ??= (async () => {
    try {
      estado = await llamar('cartas_estado');
      cache.guardar('cartas', estado);
      emitir();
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
  if (estado) { estado.quedan = r.quedan; estado.espera = r.espera; emitir(); }
  refrescar().catch(console.warn);
  return r;
}

const cambia = async (f, d) => { const r = await llamar(f, d); await refrescar().catch(console.warn); return r; };
export const guardar = (d) => cambia('cartas_guardar', { d });
export const guardarSinRefrescar = (d) => llamar('cartas_guardar', { d }); // para publicar muchas seguidas
export const borrar = (c) => cambia('cartas_borrar', { c });
export const regalar = (c, personas) => cambia('cartas_regalar', { c, personas });
export const quienTiene = (c) => llamar('cartas_quien_tiene', { c });
export const paraEditar = (c) => llamar('cartas_para_editar', { c });
export const creadas = () => llamar('cartas_creadas');
export const tablon = () => llamar('cartas_tablon');
export const avisar = (pista, si) => llamar('cartas_avisar', { pista, si });
export const actividad = (cuantas) => llamar('cartas_actividad', { cuantas });
export const admin = {
  estado: () => llamar('cartas_admin'),
  ajustes: (d) => cambia('cartas_admin_ajustes', { d }),
  ver: (pista) => llamar('cartas_admin_ver', { pista }),
  castigar: (pista, dias) => llamar('cartas_admin_castigar', { pista, dias }),
  levantar: (persona) => llamar('cartas_admin_levantar', { persona }),
  borrar: (pista) => cambia('cartas_admin_borrar', { pista }),
  ignorar: (pista) => llamar('cartas_admin_ignorar', { pista }),
};
