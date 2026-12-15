// Ilustraciones del tutorial de Porras: boleto de quiniela, sobres cerrados, sellos y palotes.
import { html, crudo } from '../../core/html.js';
import { ASPA, CIRCULO, icono, palotes } from './piezas.js';

const SOBRE = crudo('<svg width="40" height="30" viewBox="0 0 26 20" aria-hidden="true"><rect x="1" y="1" width="24" height="18" rx="2" fill="#F3EAD6" stroke="#1F2A44" stroke-width="1.2"/><path d="M1.5 2 13 11 24.5 2" fill="none" stroke="#1F2A44" stroke-width="1.2"/><circle cx="13" cy="11" r="3" fill="#C2362B"/></svg>');
const APUESTAS = [[38, 'A'], [74, 'L'], [120, 'M'], [190, 'P']];

const ilustraciones = {
  pregunta: () => html`<div class="tutp-boleto"><span class="pr-etq chica">Porra Nº 12</span>
    <b>¿Cuántos días dura Pablo con su novia?</b>
    <div class="tutp-pie"><span class="pr-etq chica">Cierra</span><span class="tutp-fecha">20 DIC · 23:59</span></div>
    <span class="pr-sello tutp-golpe">Abierta</span></div>`,
  apuesta: () => html`<div class="tutp-apuesta"><div class="tutp-hueco"><span class="pr-etq chica">Tu apuesta</span><b class="tutp-num"><span>45</span><span>60</span></b><small>días</small></div>
    <div class="tutp-sobres">${[0, 1, 2, 3, 4].map((k) => html`<span style="--k:${k}">${SOBRE}</span>`)}</div>
    <span class="pr-etq chica">${icono('privado', 13)} Nadie las ve hasta el cierre</span></div>`,
  resultado: () => html`<div class="tutp-regla"><div class="tutp-linea">
    ${APUESTAS.map(([v, n], k) => html`<span class="tutp-marca${v === 74 ? ' gana' : ''}" style="--x:${v / 2.2}%;--k:${k}"><i>${n}</i><small>${v}</small>${v === 74 && html`<em>${CIRCULO}</em>`}</span>`)}
    <span class="tutp-real" style="--x:${81 / 2.2}%"><b>81</b><small>Resultado</small></span></div>
    <span class="pr-sello rojo tutp-golpe">Resuelta</span></div>`,
  honor: () => html`<div class="tutp-honor"><span class="pr-etq">Cuadro de honor</span>
    ${[['Luis', 7], ['Ana', 5], ['Marcos', 3]].map(([n, v], k) => html`<div class="tutp-fila" style="--k:${k}"><b>${k + 1}.</b><span>${n}</span>${palotes(v)}</div>`)}
    <span class="tutp-aspa">${ASPA}</span></div>`,
};
export default { clase: 'tut-porras', ilustraciones };
