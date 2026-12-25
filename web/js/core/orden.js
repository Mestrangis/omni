// El inicio de cada persona: orden de las herramientas y de sus tarjetas (y cuales oculta).
// Las herramientas van por uso (las mas usadas primero) hasta que se coloca una a mano: desde entonces no se mueven solas.
// Se guarda en su cuenta (herramientas_orden); aqui queda una copia para pintar al instante.
import { sb, pedir, miId } from './nube.js';
import { HERRAMIENTAS, herramientas } from '../tools/manifiesto.js';

const clave = () => `herramientas-${miId()}`;
// usos: los de la cuenta; pend: los de este movil que aun no se han mandado; orden: a mano (null = por uso).
function leer() {
  try {
    const g = JSON.parse(localStorage.getItem(clave()));
    if (g) return { usos: {}, pend: {}, orden: null, ...g };
    // Lo contado antes, cuando el uso solo se guardaba en el movil.
    if (!miId()) return { usos: {}, pend: {}, orden: null };
    const viejos = JSON.parse(localStorage.getItem('inicio-usos')) ?? {};
    localStorage.removeItem('inicio-usos');
    const n = { usos: {}, pend: viejos, orden: null };
    escribir(n);
    return n;
  } catch { return { usos: {}, pend: {}, orden: null }; }
}
const escribir = (g) => { try { localStorage.setItem(clave(), JSON.stringify(g)); } catch { /* sin espacio */ } };

export function contar(id) {
  const g = leer();
  g.pend[id] = (g.pend[id] ?? 0) + 1;
  escribir(g);
}
export const aMano = () => !!leer().orden;
// Todas, tambien los accesos directos que cada uno haya ocultado.
function todas() {
  const { usos, pend, orden } = leer(), n = (h) => (usos[h.id] ?? 0) + (pend[h.id] ?? 0);
  const sitio = (h) => { const i = orden?.indexOf(h.id) ?? -1; return i < 0 ? Infinity : i; };
  // A igualdad, el orden del manifiesto. Con orden a mano el uso no cuenta: lo nuevo va detras.
  return herramientas().map((h, i) => ({ h, i })).sort((a, b) => {
    const x = sitio(a.h), y = sitio(b.h);
    return x !== y ? (x < y ? -1 : 1) : (orden ? 0 : n(b.h) - n(a.h)) || a.i - b.i;
  }).map((x) => x.h);
}
// Las que se ven en el inicio. Siempre enteras: ni se agrupan ni se esconden tras un boton, sean las que sean.
// Solo se pueden quitar los accesos directos (los que tienen url). Las herramientas de Putedex salen siempre: "contadores", "cartas" y
// "encuestas" son tambien nombres de tarjetas, y apagar la tarjeta no quita el icono.
export function lista() { const { ocultos } = bloques(); return todas().filter((h) => !h.url || !ocultos.includes(h.id)); }

// Tarjetas del inicio. Las herramientas se mueven pero no se ocultan: son la unica forma de llegar a ellas.
export const BLOQUES = ['herramientas', 'toca', 'contadores', 'pista', 'cartas', 'encuestas'];
export function bloques() {
  const g = leer().inicio, orden = (g?.orden ?? []).filter((b) => BLOQUES.includes(b));
  return { orden: [...new Set([...orden, ...BLOQUES])], ocultos: (g?.ocultos ?? []).filter((b) => b !== 'herramientas' && !HERRAMIENTAS.some((h) => h.id === b && !BLOQUES.includes(b))) };
}

let cambios = 0;
const foto = () => JSON.stringify([lista().map((h) => h.id), aMano(), bloques()]);
// Los usos por mandar (o null): van con la peticion del inicio.
export const sinMandar = () => { const { pend } = leer(); return Object.keys(pend).length ? pend : null; };
// Lo que ha contestado el servidor: pend son los usos que se le han mandado y f, lo de la cuenta. Devuelve si cambia algo.
export async function sincronizar(pend, apuntados, dado) {
  const v = cambios, van = await apuntados, f = await dado, antes = foto();
  if (pend && van) {
    const g = leer();
    for (const [k, n] of Object.entries(pend)) { g.usos[k] = (g.usos[k] ?? 0) + n; g.pend[k] -= n; if (!(g.pend[k] > 0)) delete g.pend[k]; }
    escribir(g);
  }
  const g = leer();
  // Si se ha reordenado mientras tanto, manda lo de aqui.
  if (f?.usos) escribir({ ...g, usos: f.usos, ...(v === cambios && { orden: f.orden, inicio: f.inicio }) });
  // Lo nuevo se queda con su sitio, al final.
  const { orden } = leer(), faltan = orden ? todas().map((h) => h.id).filter((id) => !orden.includes(id)) : [];
  if (faltan.length) ordenar([...orden, ...faltan]).catch(() => {});
  return foto() !== antes;
}
// ids en el orden elegido, o null para volver al orden por uso.
export async function ordenar(ids) {
  cambios++;
  const g = leer(), antes = g.orden, previo = antes ?? todas().map((h) => h.id);
  // Las que ahora no se ven (un acceso oculto o aun sin cargar) conservan su sitio: detras de la que tenian delante.
  if (ids) previo.forEach((id, i) => { if (!ids.includes(id)) ids = i ? [...ids.slice(0, ids.indexOf(previo[i - 1]) + 1), id, ...ids.slice(ids.indexOf(previo[i - 1]) + 1)] : [id, ...ids]; });
  escribir({ ...g, orden: ids });
  try { await pedir(sb.rpc('herramientas_ordenar', { nuevo: ids })); }
  catch (e) { cambios++; escribir({ ...leer(), orden: antes }); throw e; }
}
export async function guardarBloques(inicio) {
  cambios++;
  const antes = leer().inicio ?? null;
  escribir({ ...leer(), inicio });
  try { await pedir(sb.rpc('inicio_guardar', { nuevo: inicio })); }
  catch (e) { cambios++; escribir({ ...leer(), inicio: antes }); throw e; }
}
