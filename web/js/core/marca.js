// El logo: el monograma (una P y su reflejo) y el logotipo horizontal. Toman el color del texto.
import { html } from './html.js';
const TRAZO = 'M50 84V18H36a16 16 0 0 0 0 32H50M50 18H64a16 16 0 0 1 0 32H50';
export const NOMBRE = 'Putedex';
const monograma = (t) => html`<svg width="${t}" height="${t}" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="8.5" aria-hidden="true"><path d="${TRAZO}"/></svg>`;
export const logotipo = (t = 24) => html`<span class="logotipo" style="font-size:${t}px">${monograma(Math.round(t * 1.48))}<span>Pute<i>dex</i></span></span>`;
