// Entrada de la herramienta Bingo, "Putebingo" (ver tools/manifiesto.js). Sus estilos, en bingo.css.
import { diferido } from '../../core/diferido.js';
import { reemplazar } from '../../core/rutas.js';
import { html, pintar } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { claro, vestir, desvestir } from './apariencia.js';

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./bingo.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});
export { claro };

const UUID = /^[0-9a-f-]{36}$/;
export function montar(raiz, [a = '', b = '']) {
  vestir();
  const abrir = (cargar, f) => { const fin = diferido(raiz, cargar, f); return () => { fin(); desvestir(); }; };
  if (a === '') return abrir(() => import('./portada.js'), (m) => m.montar(raiz));
  if (a === 'nueva') return abrir(() => import('./nueva.js'), (m) => m.montar(raiz));
  if (a === 'bote') return abrir(() => import('./bote.js'), (m) => m.montar(raiz));
  if (UUID.test(a)) return abrir(() => import('./partida.js'), (m) => m.montar(raiz, a, ['pasado', 'cartones', 'registro', 'resumen'].includes(b) ? b : ''));
  reemplazar('#/bingo');
  return desvestir;
}

export function montarAdmin(el) {
  pintar(el, html`<section class="bloque"><h2 class="etiqueta">Bingo</h2><div class="panel">
    <a class="fila" href="#/bingo/bote">${icono('editar', 20)}<span class="crece">Bote de frases<small>Todas, con las posibles repetidas</small></span>${icono('adelante', 16)}</a></div></section>`);
  return () => {};
}
