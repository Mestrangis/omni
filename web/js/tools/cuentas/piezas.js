// Lo comun de Cuentas: filas de ticket con puntos, estado de mis cuentas y fotos a pantalla completa.
import { html, crear } from '../../core/html.js';
import { abrirCapa } from '../../core/ui.js';
import { miniatura } from '../../core/gente.js';
import * as datos from './datos.js';

export { cabecera, icono, cara, enumerar, ajustar, ajustarSiempre } from '../porras/piezas.js';

// Concepto, linea de puntos y cifra.
export const linea = (nombre, valor, clase = '') => html`<div class="ct-linea ${clase}"><span>${nombre}</span><i></i><b>${valor}</b></div>`;
export const pagado = (golpe = false) => html`<span class="pr-sello rojo${golpe ? ' slam' : ''}">Pagado</span>`;
export function miEstado(g) {
  const s = datos.saldoDe(g).saldo;
  return !s ? { texto: g.gastos ? 'Estás en paz' : 'Sin gastos', clase: '' } : s > 0 ? { texto: 'Te deben', importe: s, clase: 'azul' } : { texto: 'Debes', importe: -s, clase: 'rojo' };
}
export function verFoto(url, texto) {
  const el = crear(html`<div class="ct-foto" role="dialog" aria-modal="true" aria-label="${texto}"><img src="${miniatura(url, 1600)}" alt="${texto}"><button type="button">Cerrar</button></div>`);
  const capa = abrirCapa(el);
  el.addEventListener('click', () => capa.cerrar());
  el.querySelector('button').focus({ preventScroll: true });
}
