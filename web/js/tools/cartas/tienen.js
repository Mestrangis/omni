// "Quien la tiene": quien tiene una carta, como la consiguio y a quien le falta. La API solo lo da si la carta es tuya (o eres admin).
import { html, crear, pintar } from '../../core/html.js';
import { abrirCapa, diaCorto } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { icono } from './carta.js';
import { esperar } from '../../core/espera.js';

export const botonTienen = (c) => html`<button type="button" class="crt-quien" data-a="tienen">Quién la tiene · ${c.tienen}${icono('adelante', 11)}</button>`;

const COMO = { creada: 'Creador', primera: '1.º en descubrirla', descubierta: 'Descubierta', comunitaria: 'Comunitaria' };
const como = (x) => (x.como === 'regalada' ? (x.de ? `Regalada por ${x.de === miId() ? 'ti' : gente.nombreDe(x.de)}` : 'Regalada') : COMO[x.como]);
const quien = (u) => (u === miId() ? 'Tú' : gente.nombreDe(u));

export async function abrirTienen(c) {
  const el = crear(html`<div class="velo crt-velo-quien"><section class="hoja" role="dialog" aria-modal="true" aria-label="Quién la tiene">
    <header><div><h2>Quién la tiene</h2><p>${c.nombre}</p></div><button type="button" class="cuadrado" data-cerrar aria-label="Cerrar">${icono('cerrar', 16)}</button></header>
    <div data-lista><p class="vacio">${esperar('poco')}</p></div></section></div>`), $l = el.querySelector('[data-lista]');
  const capa = abrirCapa(el);
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-cerrar]')) capa.cerrar(); });
  el.querySelector('[data-cerrar]').focus({ preventScroll: true });
  try {
    const { tienen, faltan } = await datos.tienen(c.id);
    pintar($l, html`<h3 class="etiqueta">La tienen · ${tienen.length}</h3><ul>${tienen.map((x) => html`<li>${gente.avatar(x.usuario, 38)}<span><b>${quien(x.usuario)}</b><em class="${x.como}">${como(x)}</em></span><time>${diaCorto(x.fecha)}</time></li>`)}</ul>
      ${faltan.length > 0 && html`<h3 class="etiqueta">Aún no la tienen · ${faltan.length}</h3><ul class="faltan">${faltan.map((u) => html`<li>${gente.avatar(u, 38)}<span><b>${quien(u)}</b></span></li>`)}</ul>`}`);
  } catch (x) { pintar($l, html`<p class="vacio">${mensaje(x)}</p>`); }
}
