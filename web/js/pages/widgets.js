// Perfil > Widgets (#/perfil/widgets): los que hay en la pantalla de inicio y anadir mas. Solo en la app de Android.
import { html, pintar } from '../core/html.js';
import { icono } from '../core/iconos.js';
import { aviso } from '../core/ui.js';
import { mensaje } from '../core/nube.js';
import { Widgets } from '../core/widgets.js';
import { alCambiarPlano } from '../core/vida.js';
import { volver } from '../app.js';
import { cabeceraDentro } from '../core/volver.js';
import { esperar } from '../core/espera.js';

const TIPOS = {
  contador: ['Contador', 'Un contador y su botón +1', 'contador'],
  clasificacion: ['Clasificación de esta noche', 'Quién va ganando y tu +1', 'competicion'],
  carrusel: ['Carrusel de cartas', 'Las de tu colección, una detrás de otra', 'cartas'],
  accesos: ['Accesos', 'Cuatro herramientas a un toque', 'inicio'],
};

export function montar(raiz) {
  let vivo = true, hay = null;
  const dibujar = () => pintar(raiz, html`<div class="pagina">${cabeceraDentro('Perfil', 'Widgets')}
    ${hay?.lista.length > 0 && html`<section class="bloque"><h2 class="etiqueta">En tu pantalla de inicio</h2><div class="panel">
      ${hay.lista.filter((w) => TIPOS[w.tipo]).map((w) => html`<button class="fila" data-ver="${w.id}">${icono(TIPOS[w.tipo][2], 20)}<span class="crece">${TIPOS[w.tipo][0]}<small>${w.detalle || 'Tocar para configurarlo'}</small></span>${icono('adelante', 14)}</button>`)}</div></section>`}
    ${hay?.anadir && html`<section class="bloque"><h2 class="etiqueta">Añadir</h2><div class="panel">
      ${Object.entries(TIPOS).map(([id, [n, d, i]]) => html`<button class="fila" data-mas="${id}">${icono(i, 20)}<span class="crece">${n}<small>${d}</small></span>${icono('mas', 14)}</button>`)}</div></section>`}
    <p class="suave">${!hay ? esperar('poco') : hay.anadir ? 'También puedes añadirlos dejando pulsada la pantalla de inicio. El tamaño se cambia estirándolos.' : 'Para añadir uno, deja pulsada la pantalla de inicio, entra en Widgets y busca Putedex.'}</p></div>`);
  const leer = () => Widgets?.colocados().then((r) => { hay = r; if (vivo) dibujar(); }, () => { if (vivo) pintar(raiz, html`<div class="pagina">${cabeceraDentro('Perfil', 'Widgets')}<p class="vacio">Actualiza la app para usar los widgets nuevos.</p></div>`); });
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/perfil');
    const b = e.target.closest('[data-ver], [data-mas]');
    if (!b) return;
    try { await (b.dataset.ver ? Widgets.configurar({ id: +b.dataset.ver }) : Widgets.anadir({ tipo: b.dataset.mas })); } catch (x) { aviso(mensaje(x)); }
  };
  raiz.addEventListener('click', pulsar);
  dibujar(); leer();
  const baja = alCambiarPlano((v) => { if (v) leer(); });
  return () => { vivo = false; baja?.(); raiz.removeEventListener('click', pulsar); };
}
