// Boton de volver: siempre arriba a la izquierda y del mismo tamano; cada seccion le pone su material (clase .volver).
// En la pantalla principal de una herramienta va solo la flecha (al inicio); dentro, la flecha y el nombre de adonde lleva.
import { html } from './html.js';
import { dibujo } from './iconos.js';

const FLECHA = 'M15.5 3.5 7 12l8.5 8.5 2.1-2.1L11.2 12l6.4-6.4z';
// atributo: como lo reconoce cada pantalla para hacer su "volver" (el boton de atras de Android pulsa este mismo).
export const botonVolver = (nombre = '', atributo = html`data-volver`) =>
  html`<button type="button" class="volver${nombre ? ' con' : ''}" ${atributo} aria-label="${nombre ? `Volver a ${nombre}` : 'Volver al inicio'}">${dibujo(FLECHA, 18, true)}${nombre && html`<span>${nombre}</span>`}</button>`;
// Cabecera de una pantalla interior: volver y acciones arriba, el titulo debajo.
export const cabeceraDentro = (nombre, titulo, extra = '', atributo) =>
  html`<header class="cabecera dentro">${botonVolver(nombre, atributo)}${extra && html`<span class="acciones">${extra}</span>`}<h1>${titulo}</h1></header>`;
