// Entrada de la herramienta Juegos (ver tools/manifiesto.js). Usa la mesa de Azar (azar.css) con su propio acento.
import { diferido } from '../../core/diferido.js';
import { mostrarBarra } from '../../app.js';
import { reemplazar } from '../../core/rutas.js';

const hoja = (f) => new Promise((ok) => {
  if (document.querySelector(`link[href$="${f}"]`)) return ok();
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL(f, import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});
await Promise.all([hoja('../azar/azar.css'), hoja('./juegos.css')]);

export function montar(raiz, [a = '', b]) {
  mostrarBarra(a === '');
  const abrir = (cargar, f) => diferido(raiz, cargar, f);
  if (a === '') return abrir(() => import('./portada.js'), (m) => m.montar(raiz));
  if (a === 'bote') return abrir(() => import('./bote.js'), (m) => m.montar(raiz, b === 'preguntas' ? 'preguntas' : 'palabras'));
  if (a === 'revisar') return abrir(() => import('./bote.js'), (m) => m.montarAdmin(raiz, b === 'preguntas' ? 'preguntas' : 'palabras'));
  if (a === 'quien-soy') return abrir(() => import('./quiensoy.js'), (m) => m.montar(raiz));
  if (a === 'sala') return abrir(() => import('./sala.js'), (m) => (b ? m.montarSala(raiz, b) : m.montarNueva(raiz)));
  reemplazar('#/juegos');
  return () => {};
}

export const montarAdmin = (el) => diferido(el, () => import('./bote.js'), (m) => m.filaAdmin(el));
