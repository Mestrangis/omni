// Datos de Bingo. Todo se hace por funciones de la base de datos; la partida entera viene en su fila.
import { sb, pedir, miId, escuchar } from '../../core/nube.js';
import * as copia from '../../core/copia.js';

// Las noches acabadas y las ideas tienen copia en el movil. Las partidas en juego, no: siempre del servidor.
let viejas = null, abiertas = null, ideas = null;
export const completas = () => !!abiertas; // ya se sabe si hay alguna en juego
export const guardadas = () => viejas && [...abiertas ?? [], ...viejas];
export async function cargarCache() { if (!viejas) { const v = await copia.leer('bingo'); viejas ??= v; } }
export async function partidas() {
  const [a, v] = await Promise.all([copia.traer('bingo-abiertas'), copia.traer('bingo')]);
  if (a) abiertas = a;
  if (v) { viejas = v; copia.guardar('bingo', v); }
  return guardadas();
}
export async function frasesGuardadas() { if (!ideas) { const v = await copia.leer('bingo-ideas'); ideas ??= v; } return ideas; }
export async function frases() {
  const v = await copia.traer('bingo-ideas');
  if (v) { ideas = v; copia.guardar('bingo-ideas', v); }
  return ideas ?? [];
}
export const crear = (d) => pedir(sb.rpc('bingo_crear', d));
// casillas: [{ i, texto, id }] de mi carton (id: la idea del bote, si es tal cual). Sin texto, se vacia.
export const escribir = (p, casillas) => pedir(sb.rpc('bingo_escribir', { p, casillas }));
export const marcar = (p, f) => pedir(sb.rpc('bingo_marcar', { p, f }));
export const deshacer = (p, marca) => pedir(sb.rpc('bingo_deshacer', { p, marca }));
export const terminar = (p) => pedir(sb.rpc('bingo_terminar', { p }));
export const borrar = (p) => pedir(sb.rpc('bingo_borrar', { p }));
export const enDirecto = (f) => escuchar('bingo', ['bingo_partidas'], f);

// La partida abierta, guardada para pasar de una pantalla a otra sin esperar. Nunca se vuelve a un estado anterior.
let ultima = null;
export const guardada = (id) => (ultima?.id === id ? ultima : null);
export async function partida(id) {
  const k = `partida-${id}`, r = await copia.traer(k), p = r === undefined ? copia.actual(k) : r; // con cada marca baja la marca, no la partida
  if (!p) { if (ultima?.id === id) ultima = null; return null; }
  if (ultima?.id !== id || p.cambios >= ultima.cambios) ultima = p;
  return ultima;
}
export const enPartida = (id, f) => escuchar(`bingo:${id}`, ['bingo_partidas'], f, { filtro: `id=eq.${id}`, espera: 0, cada: 1000 });

// Cuentas sobre un carton -----------------------------------------------------
const hechas = new Map();
export function lineas(lado, diagonales) {
  const k = `${lado}${diagonales}`, r = Array.from({ length: lado }, (_, i) => i);
  if (!hechas.has(k)) {
    hechas.set(k, [...r.map((f) => r.map((c) => f * lado + c)), ...r.map((c) => r.map((f) => f * lado + c)),
      ...(diagonales ? [r.map((i) => i * (lado + 1)), r.map((i) => (i + 1) * (lado - 1))] : [])]);
  }
  return hechas.get(k);
}
export const marcasDe = (p) => new Map(p.marcas.map((m) => [m.f, m]));
// Como va un jugador: cuantas lleva, cuantas le faltan para linea (o para bingo, si ya tiene linea) y que casillas se lo dan.
export function situacion(p, u, m = marcasDe(p)) {
  const carton = p.cartones[u] ?? [], si = carton.map((f) => m.has(f)), n = si.filter(Boolean).length;
  const linea = p.premios.find((x) => x.u === u && x.tipo === 'linea'), bingo = p.premios.find((x) => x.u === u && x.tipo === 'bingo');
  const huecos = (l) => l.filter((i) => !si[i]), porLinea = lineas(p.lado, p.diagonales).map(huecos);
  let faltan, casi;
  if (linea || porLinea.some((x) => !x.length)) { casi = huecos(carton.map((_, i) => i)); faltan = casi.length; }
  else { faltan = Math.min(...porLinea.map((x) => x.length)); casi = porLinea.filter((x) => x.length === 1).flat(); }
  return { carton, n, total: carton.length, linea, bingo, faltan, casi: new Set(faltan === 1 ? casi : []) };
}
// Las casillas de la linea que le dio el premio (la que se cerro con esa marca).
export function ganadoras(p, u, premio) {
  const carton = p.cartones[u] ?? [], orden = new Map(p.marcas.map((m, i) => [m.f, i])), tope = p.marcas.findIndex((m) => m.id === premio?.m);
  if (tope < 0) return new Set();
  return new Set(lineas(p.lado, p.diagonales).filter((l) => Math.max(...l.map((i) => orden.get(carton[i]) ?? Infinity)) === tope).flat());
}
// Cada jugador tiene sus casillas (cartones[u]: que posiciones de "frases" son suyas) y las escribe el.
export const textos = (p, u) => (p.cartones[u] ?? []).map((f) => p.frases[f]?.texto ?? null);
export const porEscribir = (p, u) => textos(p, u).filter((t) => !t).length;
// Con la primera marca, el carton se cierra.
export const cerrado = (p, u) => { const suyas = new Set(p.cartones[u]); return p.marcas.some((m) => suyas.has(m.f)); };
export const soyYo = (u) => u === miId();
