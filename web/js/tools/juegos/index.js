// Entrada de la herramienta Juegos (ver tools/manifiesto.js). Usa la mesa de Azar (azar.css) con su propio acento.
import { diferido } from '../../core/diferido.js';
import { mostrarBarra } from '../../app.js';
import * as datos from './datos.js';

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
  location.replace('#/juegos');
  return () => {};
}

// El aviso de la app: una sala a la que te han invitado y en la que aun no has entrado.
export async function resumen() {
  const l = await datos.invitaciones();
  if (l.length) return { texto: 'Te esperan en una sala', novedad: l.length === 1 ? '1 sala' : `${l.length} salas` };
  const t = await datos.totales().catch(() => null);
  return { texto: t ? `${t.palabras} palabras y ${t.preguntas} preguntas en el bote` : 'Quién soy y quién es más probable', novedad: null };
}
export const escucharCambios = (f) => datos.enDirecto(f);
export const montarAdmin = (el) => diferido(el, () => import('./bote.js'), (m) => m.filaAdmin(el));
