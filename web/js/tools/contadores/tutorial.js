// Ilustraciones de los tutoriales de Contadores: el gesto corto, el largo, lo que hay dentro, la foto y el margen.
import { html } from '../../core/html.js';
import { icono } from '../../core/iconos.js';

const franja = (paso) => html`<div class="tutc-franja ${paso}"><div class="tutc-uno">${icono('mas', 18)}<b>+1</b></div>${paso === 'largo' && html`<div class="tutc-dos">${icono('camara', 26)}<b>+1 y foto</b></div>`}
  <div class="tutc-capa"><span>Contador</span><b>Cubatas</b><strong><i>7</i><i>8</i></strong></div><i class="tutc-dedo"></i></div>`;
const clase = 'tut-contadores';
export const tutorialUsar = { clase, ilustraciones: {
  corto: () => franja('corto'),
  largo: () => franja('largo'),
  dentro: () => html`<div class="tutc-noches"><small>Noches anteriores</small><p>Sábado 19: <b>Ana</b>, 7</p><p>Viernes 18: <b>Leo y Ana</b>, 4</p><span>${icono('tiempo', 16)}Anotar una olvidada</span></div>`,
} };
export const tutorialCrear = { clase, ilustraciones: {
  foto: () => html`<div class="tutc-foto"><b>+1</b><span>${icono('camara', 44)}</span></div>`,
  margen: () => html`<div class="tutc-margen"><p><b>Noche</b><b>Margen</b></p><div><i></i></div><small><span>Provisional</span><span>Definitivo</span></small></div>`,
} };
