// Todas las encuestas: las que me faltan, las abiertas y las cerradas. En el PC, en tres columnas.
import { html, pintar } from '../../core/html.js';
import { hueco } from '../../core/lista.js';
import { aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as novedades from '../../core/novedades.js';
import { cada } from '../../core/vida.js';
import { botonVolver } from '../../core/volver.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, redondo, ficha, montoncito, quienes, cierre, cabeza, ganadora, texto, juntar, votos, COLORES } from './piezas.js';
import { esperar } from '../../core/espera.js';

const TONOS = [2, 4, 6, 3, 7, 5]; // amarillo, rosa, celeste...
const caras = (e) => { const l = quienes(e); return l.length > 0 && montoncito(l, 28, 8); };
const meta = (e, extra = []) => [`${e.n} de ${e.total}`, e.anonima && 'anónima', e.varias && 'varias respuestas', e.opciones.some((o) => o.f) && 'con fotos', ...extra].filter(Boolean).join(' · ');
const tapada = (e) => ({ votar: 'Se ven al votar', cerrar: 'Se ven al cerrar', tres: 'Se verán con 3 votos' }[e.falta]);
export function resultado(e) {
  if (!e.n) return 'Nadie votó';
  if (e.falta === 'tres') return 'No llegó a 3 votos';
  const c = cabeza(e), g = ganadora(e), t = (id) => texto(e.opciones.find((o) => o.id === id));
  return !c ? '' : g ? `Gana ${t(g)}` : `Empate: ${juntar(c.ids.map(t))}`;
}
const falta = (e, i) => html`<a class="en-carta color" style="--c:${COLORES[TONOS[i % 6]]}" href="#/encuestas/${e.id}"><i class="en-rojo"></i><b>${e.pregunta}${novedades.marca(e.id)}</b><small>${meta(e, [cierre(e)])}</small>
  <span>${caras(e) || (e.ve ? '' : html`<em>${icono('oculto', 14)}${tapada(e)}</em>`)}<u>Votar</u></span></a>`;
const abierta = (e) => html`<a class="en-carta" href="#/encuestas/${e.id}"><b>${e.pregunta}</b><small>${meta(e, [cierre(e)])}</small>
  <span>${e.ve ? caras(e) : ficha('oculto', tapada(e))}${datos.pendiente(e.id) ? ficha('', 'Sin enviar') : ficha('hecho', 'Votada')}</span></a>`;
const cerrada = (e) => html`<a class="en-carta fin" href="#/encuestas/${e.id}"><b>${e.pregunta}</b><small>${votos(e.n)} · ${cierre(e)}</small><span class="gana">${icono('corona', 16)}${resultado(e)}</span></a>`;

export function montar(raiz, { ancho = false } = {}) {
  pintar(raiz, html`<div class="pagina en en-lista${ancho ? ' ancho' : ''}"><header class="en-cab">${botonVolver()}${ancho && html`<h1>Encuestas</h1>`}<b></b>
    ${ancho ? html`<button type="button" class="en-boton sol" data-x="nueva">${icono('mas', 20)}Nueva encuesta</button>` : redondo('nueva', 'mas', 'Nueva encuesta', 'sol')}</header>${!ancho && html`<h1>Encuestas</h1>`}<div class="en-cuerpo" data-h></div></div>`);
  const cuerpo = hueco(raiz.querySelector('[data-h]')), pagina = raiz.firstElementChild;
  let vivo = true, fallo = '';
  const seccion = (titulo, l, f, extra = '') => (ancho || l.length > 0) && html`<section><h2>${titulo}</h2>${l.length ? l.map(f) : html`<p class="en-suave">Ninguna.</p>`}${extra}</section>`;
  function dibujar() {
    if (!vivo) return;
    const l = datos.todas();
    pagina.classList.toggle('nada', !!l && !l.length);
    if (!l) return void cuerpo(html`<p class="en-suave">${fallo || esperar()}</p>`);
    if (!l.length) return void cuerpo(html`<div class="en-nada"><div class="en-adorno" aria-hidden="true"><i></i><i>${icono('cara', 56)}</i><i></i></div><h2>Aún no hay ninguna encuesta</h2><p>Pregunta algo al grupo y que peguen sus caras.</p></div>
      <button type="button" class="en-boton sol" data-x="nueva">${icono('mas', 20)}Crear la primera</button>`);
    const faltan = datos.sinVotar(l), fin = l.filter(datos.cerrada).sort((a, b) => new Date(b.cerrada_en ?? b.cierra_en) - new Date(a.cerrada_en ?? a.cierra_en));
    // Primero las que cierran antes.
    faltan.sort((a, b) => new Date(a.cierra_en ?? 8e15) - new Date(b.cierra_en ?? 8e15) || new Date(b.creado_en) - new Date(a.creado_en));
    cuerpo(html`${seccion(html`${icono('pega', 14)}Te falta votar${faltan.length > 0 && html`<em>${faltan.length}</em>`}`, faltan, falta)}
      ${seccion('Abiertas', l.filter((e) => !datos.cerrada(e) && !faltan.includes(e)), abierta)}
      ${seccion('Cerradas', fin, cerrada, datos.mas() && html`<button type="button" class="en-anadir" data-x="mas">Ver más</button>`)}`);
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/');
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'nueva') location.hash = '#/encuestas/nueva';
    if (x === 'mas') datos.verMas().catch((q) => aviso(mensaje(q)));
  };
  raiz.addEventListener('click', pulsar);
  const bajas = [datos.alCambiar(dibujar), gente.alCambiar(dibujar), novedades.alCambiar(dibujar), datos.enDirecto(), cada(30e3, dibujar)];
  dibujar();
  datos.cargarCache().then(dibujar);
  datos.refrescar().then(dibujar, (e) => { fallo = mensaje(e); dibujar(); });
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); bajas.forEach((f) => f()); };
}
