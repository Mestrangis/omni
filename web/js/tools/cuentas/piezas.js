// Lo comun de Cuentas: cabecera, cifras (verde si te deben, rojo si debes), caras, iconos y fotos a pantalla completa.
import { html, crudo, crear } from '../../core/html.js';
import { abrirCapa } from '../../core/ui.js';
import { avatar, miniatura } from '../../core/gente.js';
import { botonVolver } from '../../core/volver.js';
import { icono as comun } from '../../core/iconos.js';
import * as datos from './datos.js';

// Iconos del diseno, en dos tonos.
const DOS = {
  ajustes: '<g opacity=".35"><rect x="3" y="5" width="18" height="2.6" rx="1.3"/><rect x="3" y="16.4" width="18" height="2.6" rx="1.3"/></g><circle cx="8" cy="6.3" r="3.2"/><circle cx="16" cy="17.7" r="3.2"/>',
  buscar: '<g opacity=".35"><circle cx="10.5" cy="10.5" r="6"/></g><path fill-rule="evenodd" d="M10.5 3a7.5 7.5 0 0 1 6 12l4.7 4.7-2.1 2.1-4.7-4.7A7.5 7.5 0 1 1 10.5 3zm0 2.6a4.9 4.9 0 1 0 0 9.8a4.9 4.9 0 1 0 0-9.8z"/>',
  campana: '<g opacity=".35"><path d="M12 3a6.5 6.5 0 0 1 6.5 6.5V14l2 3H3.5l2-3V9.5A6.5 6.5 0 0 1 12 3z"/></g><path d="M9.2 18.5h5.6a2.8 2.8 0 0 1-5.6 0z"/><rect x="10.8" y="1" width="2.4" height="3" rx="1.2"/>',
  hecho: '<path d="M9.5 15.6 4.9 11l-2.1 2.1 6.7 6.7L21.3 8 19.2 5.9z"/>',
  mas: '<path d="M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z"/>',
  menos: '<path d="M4 10.5h16v3H4z"/>',
  lapiz: '<path d="M15.5 3.5l5 5L9 20H4v-5z"/>',
  equis: '<path d="M6.1 4 12 9.900 17.900 4 20 6.100 14.100 12 20 17.900 17.900 20 12 14.100 6.100 20 4 17.900 9.900 12 4 6.100z"/>',
  sigue: '<path d="M8.500 3.500 17 12l-8.500 8.500-2.100-2.100 6.400-6.400-6.400-6.400z"/>',
};
export const icono = (n, t = 18) => (DOS[n] ? crudo(`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${DOS[n]}</svg>`) : comun(n, t));
export const FLECHA = (t = 34) => crudo(`<svg class="cu-flecha" width="${t}" height="${Math.round(t * 14 / 34)}" viewBox="0 0 34 14" aria-hidden="true"><path d="M2 7H30M24 2l6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`);

// titulo centrado opcional; extra: el boton de la derecha (si no hay, queda su hueco).
export const cabecera = (titulo = '', extra = '') => html`<header class="cu-cab">${botonVolver('')}<h1>${titulo}</h1>${extra || html`<span class="cu-hueco"></span>`}</header>`;

// Cifra con el simbolo mas pequeno. signo: con + o − delante; el color sale de la clase.
export const dinero = (c, { signo = false, clase = '', ajusta = 0 } = {}) =>
  html`<span class="cu-din ${clase}" ${ajusta ? html`data-ajusta="${ajusta}"` : ''}>${signo && c ? (c > 0 ? '+' : '\u2212') : ''}${datos.cifra(signo ? Math.abs(c) : c)}<i>\u20ac</i></span>`;
export const tono = (c) => (c > 0 ? 'pos' : c < 0 ? 'neg' : '');
// Como dicen los textos: de mi (te deben / debes) o de otra persona (le deben / debe).
export const frase = (c, mio = true) => (c > 0 ? (mio ? 'te deben' : 'le deben') : c < 0 ? (mio ? 'debes' : 'debe') : 'en paz');
export const caras = (ids, t = 26, max = 6) => html`<span class="cu-caras">${ids.slice(0, max).map((u) => avatar(u, t))}${ids.length > max && html`<small>+${ids.length - max}</small>`}</span>`;
export const cargando = (texto, donde = '') => html`<div class="pagina cu">${cabecera(donde)}<p class="cu-vacio">${texto}</p></div>`;

export const METODOS = [['bizum', 'Bizum'], ['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['otro', 'Otro']];
export const metodoDe = (m) => METODOS.find(([x]) => x === m)?.[1] ?? '';

export function verFoto(url, texto) {
  const el = crear(html`<div class="cu-foto" role="dialog" aria-modal="true" aria-label="${texto}"><img src="${miniatura(url, 1600)}" alt="${texto}"><button type="button">Cerrar</button></div>`);
  const capa = abrirCapa(el);
  el.addEventListener('click', () => capa.cerrar());
  el.querySelector('button').focus({ preventScroll: true });
}
// Reduce la letra de las cifras grandes ([data-ajusta] es el minimo) hasta que caben.
export function ajustar(raiz) {
  raiz.querySelectorAll('[data-ajusta]').forEach((el) => {
    el.style.fontSize = '';
    const min = +el.dataset.ajusta;
    let f = parseFloat(getComputedStyle(el).fontSize);
    for (let n = 0; n < 30 && f > min && el.scrollWidth > el.clientWidth + 1; n++) { f = Math.max(min, f * 0.93); el.style.fontSize = `${f}px`; }
  });
}
export function ajustarSiempre(raiz) {
  const f = () => ajustar(raiz);
  document.fonts?.ready.then(f);
  addEventListener('resize', f);
  return () => removeEventListener('resize', f);
}
