// Orden de las herramientas en el inicio, de cada persona: por uso (las mas usadas primero) o el que haya puesto a mano.
// Se guarda en su cuenta (herramientas_orden); aqui queda una copia para pintar al instante.
import { sb, pedir, miId } from './nube.js';
import { HERRAMIENTAS } from '../tools/manifiesto.js';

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
export function lista() {
  const { usos, pend, orden } = leer(), n = (h) => (usos[h.id] ?? 0) + (pend[h.id] ?? 0);
  const sitio = (h) => { const i = orden?.indexOf(h.id) ?? -1; return i < 0 ? Infinity : i; };
  // A igualdad, el orden del manifiesto; las herramientas nuevas, detras de las ordenadas a mano.
  return HERRAMIENTAS.map((h, i) => ({ h, i })).sort((a, b) => {
    const x = sitio(a.h), y = sitio(b.h);
    return x !== y ? (x < y ? -1 : 1) : n(b.h) - n(a.h) || a.i - b.i;
  }).map((x) => x.h);
}

let cambios = 0, enCurso = null;
// Manda los usos pendientes y trae lo de la cuenta. Devuelve si cambia algo.
export function sincronizar() {
  enCurso ??= (async () => {
    const antes = JSON.stringify(lista().map((h) => h.id)) + aMano(), v = cambios, { pend } = leer();
    if (Object.keys(pend).length) {
      await pedir(sb.rpc('herramientas_usar', { nuevos: pend }));
      const g = leer();
      for (const [k, n] of Object.entries(pend)) { g.usos[k] = (g.usos[k] ?? 0) + n; g.pend[k] -= n; if (!(g.pend[k] > 0)) delete g.pend[k]; }
      escribir(g);
    }
    const f = (await pedir(sb.from('herramientas_orden').select('usos, orden').eq('usuario', miId())))[0];
    const g = leer();
    // Si se ha reordenado mientras tanto, manda lo de aqui.
    if (f) escribir({ ...g, usos: f.usos, orden: v === cambios ? f.orden : g.orden });
    return JSON.stringify(lista().map((h) => h.id)) + aMano() !== antes;
  })().finally(() => { enCurso = null; });
  return enCurso;
}
// ids en el orden elegido, o null para volver al orden por uso.
export async function ordenar(ids) {
  cambios++;
  const g = leer(), antes = g.orden;
  escribir({ ...g, orden: ids });
  try { await pedir(sb.rpc('herramientas_ordenar', { nuevo: ids })); }
  catch (e) { cambios++; escribir({ ...leer(), orden: antes }); throw e; }
}
