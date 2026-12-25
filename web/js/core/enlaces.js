// Accesos directos a otras webs: las "herramientas enlace" del lanzador. Los gestiona el admin y viven en la base de datos.
// Cada uno: { id, nombre, url, color, icono_url }. Queda una copia aqui para pintar el inicio al instante.
import { sb, pedir, miId } from './nube.js';

const clave = () => `enlaces-${miId()}`;
export function enlaces() {
  try { return JSON.parse(localStorage.getItem(clave())) ?? []; } catch { return []; }
}
// Devuelve si ha cambiado algo.
export async function refrescar(dado) {
  const k = clave(), nuevo = JSON.stringify((await dado) ?? await pedir(sb.rpc('enlaces_mios')));
  if (localStorage.getItem(k) === nuevo) return false;
  try { localStorage.setItem(k, nuevo); } catch { /* sin espacio */ }
  return true;
}

// Panel de admin.
export const todos = () => pedir(sb.rpc('enlaces_todos'));
export const guardar = (d) => pedir(sb.rpc('enlace_guardar', { d }));
export const borrar = (e) => pedir(sb.rpc('enlace_borrar', { e }));
export const ordenar = (ids) => pedir(sb.rpc('enlaces_ordenar', { ids }));
