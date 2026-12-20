// Cabecera con las tres pestanas y pasos numericos.
import { html, pintar } from '../../core/html.js';
import { vibrar } from '../../core/ui.js';
import { alCambiar } from '../../core/gente.js';
import * as novedades from '../../core/novedades.js';
import * as datos from './datos.js';
import { icono } from './carta.js';
import { boton } from '../../core/tutorial.js';
import { anterior } from '../../core/rutas.js';
import { botonVolver, cabeceraDentro } from '../../core/volver.js';

// Hay cartas nuevas que no tengo: se dice en Descubrir, sin decir cuales.
const hayNuevas = () => novedades.es('por_descubrir');
const marcaDe = (r) => r === 'descubrir' && html`<em class="marca-nuevo" data-por-descubrir ${!hayNuevas() && 'hidden'}>Nuevo</em>`;
novedades.alCambiar(() => document.querySelectorAll('[data-por-descubrir]').forEach((x) => { x.hidden = !hayNuevas(); }));
const TABS = [['', 'Colección'], ['descubrir', 'Descubrir'], ['pistas', 'Pistas']];
export const cabecera = (activa) => html`<header class="cabecera crt-cabeza">${botonVolver()}<h1>Cartas</h1>
    ${boton('cartas')}<a class="cuadrado" href="#/cartas/rapido" aria-label="Modo rápido: crear varias cartas">${icono('rayo', 18)}</a><a class="cuadrado" href="#/cartas/nueva" aria-label="Nueva carta">${icono('mas', 18)}</a></header>
  <nav class="crt-tabs" aria-label="Secciones">${TABS.map(([r, n]) => html`<a href="#/cartas${r && `/${r}`}" data-pestana="#/cartas" ${r === activa ? html`aria-current="page"` : ''}>${n}${marcaDe(r)}</a>`)}</nav>`;
// En el PC, la columna de la izquierda.
export function lateral(el, activa) {
  const t = [['', 'Colección', 'cartas'], ['descubrir', 'Descubrir', 'buscar'], ['pistas', 'Pistas', 'aviso'], ['creadas', 'Mis creadas', 'editar']];
  const dibujar = () => pintar(el, html`<header>${botonVolver()}<h1>Cartas</h1>${boton('cartas')}</header>
    <nav aria-label="Secciones">${t.map(([r, n, i]) => html`<a href="#/cartas${r && `/${r}`}" data-pestana="#/cartas" ${r === activa ? html`aria-current="page"` : ''}>${icono(i, 18)}${n}${marcaDe(r)}</a>`)}</nav>
    <div class="crt-lado-mas"><a class="boton principal" href="#/cartas/nueva">${icono('mas', 16)}Crear carta</a><a class="boton secundario" href="#/cartas/rapido">${icono('rayo', 16)}Modo rápido</a></div>`);
  dibujar();
  return alCambiar(dibujar);
}
// Pantallas de dentro: se vuelve a la anterior de Cartas, y el boton dice cual es.
const NOMBRES = { casi: 'Casi encontradas', descubrir: 'Descubrir', pistas: 'Pistas', creadas: 'Mis cartas creadas', rapido: 'Modo rápido', ajustes: 'Ajustes del juego' };
export const deDonde = () => {
  const [a, b] = (anterior('#/cartas') ?? '#/cartas').split('/').slice(2);
  return !a ? 'Cartas' : a === 'casi' && b ? 'Casi encontrada' : NOMBRES[a] ?? 'Carta';
};
export const sub = (titulo, nombre = deDonde()) => cabeceraDentro(nombre, titulo);
export const pasos = (id, valor, min, max, sufijo, nombre) => html`<div class="crt-mm"><button type="button" data-mm="${id}" data-d="-1" ${valor <= min ? 'disabled' : ''} aria-label="Menos: ${nombre}">${icono('menos', 15)}</button>
  <output>${valor}${sufijo && html` <small>${sufijo}</small>`}</output><button type="button" data-mm="${id}" data-d="1" ${valor >= max ? 'disabled' : ''} aria-label="Más: ${nombre}">${icono('mas', 15)}</button></div>`;

// Casi encontradas: tocar una busca sus palabras (alTocar recibe la carta a medias); mantenerla pulsada
// abre su detalle velado. Los elementos llevan data-casi="<id>".
export function casiPulsables(raiz, alTocar) {
  let t = 0, largo = false, x0 = 0, y0 = 0;
  const detalle = (id) => { location.hash = `#/cartas/casi/${id}`; };
  const parar = () => { clearTimeout(t); t = 0; };
  const abajo = (e) => {
    const a = e.target.closest('[data-casi]');
    if (!a || e.button > 0) return;
    largo = false; x0 = e.clientX; y0 = e.clientY; parar();
    t = setTimeout(() => { t = 0; largo = true; vibrar(12); detalle(a.dataset.casi); }, 480);
  };
  const mover = (e) => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) parar(); };
  const tocar = (e) => {
    const a = e.target.closest('[data-casi]');
    if (!a) return;
    e.preventDefault();
    if (largo) { largo = false; return; }
    const c = datos.todo()?.casi.find((x) => x.id === a.dataset.casi);
    if (c) alTocar(c); else detalle(a.dataset.casi);
  };
  const ev = [['pointerdown', abajo], ['pointermove', mover], ['pointerup', parar], ['pointercancel', parar], ['click', tocar]];
  ev.forEach(([n, f]) => raiz.addEventListener(n, f));
  return () => { parar(); ev.forEach(([n, f]) => raiz.removeEventListener(n, f)); };
}
export const palabrasCasi = (c) => html`<div class="crt-palabras crt-casi-pal">${c.palabras.split(/\s+/).filter(Boolean).map((w) => html`<span>${w}</span>`)}</div>`;
