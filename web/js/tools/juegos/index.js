// Entrada de la herramienta Juegos (ver tools/manifiesto.js). Usa la mesa de Azar (azar.css) con su propio acento.
import { diferido } from '../../core/diferido.js';
import { hojas } from '../../core/espera.js';
import { reemplazar } from '../../core/rutas.js';
import { JUEGOS } from './nuevos.js';
import { juegoDe } from './datos.js';

await hojas(import.meta.url, '../azar/azar.css', './juegos.css', './mesas.css');

export function montarAdmin(el) {
  let fin = null, vivo = true;
  import('./admin.js').then((m) => { if (vivo) fin = m.montarAdmin(el); }).catch(console.warn);
  return () => { vivo = false; fin?.(); };
}
export function montar(raiz, [a = '', b]) {
  const abrir = (cargar, f) => diferido(raiz, cargar, f);
  if (a === '') return abrir(() => import('./portada.js'), (m) => m.montar(raiz));
  // Los cinco nuevos: su pantalla, su contenido y su sala.
  if (a === 'impostor' && b === 'un-movil') return abrir(() => import('./unmovil.js'), (m) => m.montar(raiz));
  if (JUEGOS[a]) return abrir(() => import('./partida.js'), (m) => m.montarJuego(raiz, a));
  if (a === 'bote' && Object.values(JUEGOS).some((j) => j.bote === b)) return abrir(() => import('./contenido.js'), (m) => m.montar(raiz, b));
  if (a === 'bote') return abrir(() => import('./bote.js'), (m) => m.montar(raiz, b === 'preguntas' ? 'preguntas' : 'palabras'));
  if (a === 'quien-soy') return abrir(() => import('./quiensoy.js'), (m) => m.montar(raiz));
  if (a === 'sala' && !b) return abrir(() => import('./sala.js'), (m) => m.montarNueva(raiz));
  if (a === 'sala') return abrir(async () => { const j = await juegoDe(b).catch(() => null); if (j === 'caza') return import('./caza.js'); return j && j !== 'probable' ? import('./partida.js') : import('./sala.js'); }, (m) => m.montarSala(raiz, b));
  reemplazar('#/juegos');
  return () => {};
}
