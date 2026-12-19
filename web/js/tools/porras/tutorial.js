// Ilustraciones del tutorial de Porras: portada, caras con candado, la recta con el resultado y el podio.
import { html } from '../../core/html.js';
import { icono, medalla, portada, tono } from './piezas.js';

const punto = (t, c, extra = '') => html`<span class="po-cara ${extra}" style="--t:34px;--k:${c};--i:#fff">${t}</span>`;
const ilustraciones = {
  pregunta: () => html`<div class="po tutp-porra po-tarjeta" style="${tono('naranja')}">${portada({ id: 'tutorial', tipo: 'numero' }, { alto: 120, dentro: html`<span class="po-num">Nº 012</span><span class="po-cuenta">${icono('reloj', 14)}2 días</span>` })}
    <div class="po-pregunta"><b>¿Cuántos días dura Pablo con su novia?</b></div></div>`,
  apuesta: () => html`<div class="po tutp-apuesta" style="${tono('azul')}"><b class="tutp-num"><span>45</span><span>60</span></b>
    <span class="po-caras" style="--m:-10px">${punto('AN', '#F2543D')}${punto('LU', '#19B7B0')}${punto('MA', '#2E6BF0')}</span><small>${icono('candado', 14)}Nadie las ve hasta el cierre</small></div>`,
  resultado: () => html`<div class="po tutp-recta po-tarjeta" style="${tono('naranja')}"><i></i><b>Fueron 81</b>${[['AN', '#F2543D', 14], ['MA', '#2E6BF0', 48, 'm1'], ['LU', '#19B7B0', 84]].map(([t, c, x, e]) => html`<span style="left:${x}%">${punto(t, c, e)}</span>`)}</div>`,
  honor: () => html`<div class="po tutp-honor" style="${tono('mostaza')}">${[['LU', '#19B7B0', 2, 5], ['AN', '#F2543D', 1, 7], ['MA', '#2E6BF0', 3, 3]].map(([t, c, n, v]) => html`<div class="p${n}">${punto(t, c, `m${n}`)}${medalla(n, 22)}<strong>${v}</strong></div>`)}</div>`,
};
export default { clase: 'tut-porras', ilustraciones };
