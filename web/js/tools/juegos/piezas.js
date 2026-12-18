// Piezas de Juegos: las de la mesa de Azar mas el acento propio.
import { html } from '../../core/html.js';
import { botonVolver } from '../../core/volver.js';
import { dibujo } from '../../core/iconos.js';
import { icono as iconoAzar, cara, caraDe, dePersona, ajustar, ajustarSiempre } from '../azar/piezas.js';

export const ACENTO = '#E9B824';
const TRAZOS = {
  // Interrogante en un bocadillo, una tarjeta que se tapa y un voto.
  pregunta: 'M12 3.5c3 0 5 1.8 5 4.3 0 2-1.2 3-2.6 3.8-1 .6-1.4 1-1.4 2v.9h-3v-1.2c0-1.9 1-2.9 2.3-3.6.9-.5 1.6-1 1.6-1.9 0-1-.8-1.6-1.9-1.6-1.2 0-2 .7-2.1 1.9H7c.1-2.8 2.1-4.6 5-4.6zM10 16.5h3v3h-3z',
  tapar: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zm10-3.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM3.6 2.2 21.8 20.4l-1.4 1.4L2.2 3.6z',
  ver: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zm10-3.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  bote: 'M7 2h10v3H7zM6 6h12l1 3v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9z',
  sala: 'M8 3.1a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zm8 0a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zM2 18c0-3.6 2.7-6 6-6s6 2.4 6 6v2H2zm12.6-5.6c.4-.1.9-.4 1.4-.4 3.3 0 6 2.4 6 6v2h-6.2v-2c0-2.3-.5-4.1-1.2-5.6z',
  papelera: 'M9 2h6v2h5v3H4V4h5zM5.5 8.5h13L17.3 22H6.7z',
  unir: 'M10 7 15 12l-5 5-1.8-1.8 2-2H3v-2.4h7.2l-2-2zM13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6v-2.4h5.6V5.4H13z',
};
export const icono = (n, t = 20) => (TRAZOS[n] ? dibujo(TRAZOS[n], t, n === 'tapar' || n === 'ver') : iconoAzar(n, t));
export { cara, caraDe, dePersona, ajustar, ajustarSiempre };
export const cabecera = (titulo, extra = '', donde = 'Juegos') => html`<header class="az-cab dentro">${botonVolver(donde)}<h1><span data-ajusta="18">${titulo}</span></h1>${extra}</header>`;
export const TONO_COLOR = { suave: '#9FD3B8', picante: '#F2543D', negro: '#0B0B0C', verde: '#9BD12E' };
export const tono = (t) => html`<span class="jg-tono" style="--c:${TONO_COLOR[t]}">${{ suave: 'Suave', picante: 'Picante', negro: 'Negro', verde: 'Verde' }[t]}</span>`;
