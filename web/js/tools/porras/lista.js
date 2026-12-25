// Lista de porras en tres pestanas: abiertas, cerradas (falta el resultado) y resueltas (con las canceladas).
import { html, pintar } from '../../core/html.js';
import { miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { nombreDe } from '../../core/gente.js';
import { volver } from '../../app.js';
import { cada } from '../../core/vida.js';
import { boton } from '../../core/tutorial.js';
import { botonVolver } from '../../core/volver.js';
import { hueco, porLotes } from '../../core/lista.js';
import * as novedades from '../../core/novedades.js';
import * as datos from './datos.js';
import { icono, tono, portada, caras, cuenta, queda, urgente, sello, boleto, hanApostado, apuestasTexto } from './piezas.js';
import { esperar } from '../../core/espera.js';

const PESTANAS = [['abierta', 'Abiertas'], ['cerrada', 'Cerradas'], ['resuelta', 'Resueltas']];
const VACIAS = { abierta: ['No hay porras abiertas', 'Abre una con el botón +.'], cerrada: ['Ninguna espera resultado', 'Aquí salen al llegar su cierre.'], resuelta: ['Aún no hay ninguna resuelta', 'Aquí se verá quién ganó.'] };
const deCual = (p) => { const e = datos.estado(p); return e === 'cancelada' ? 'resuelta' : e; };
// Se recuerdan al ir y volver.
let pestana = 'abierta', altura = 0;

export function montar(raiz, { ancho = false, actual = '' } = {}) {
  let vivo = true, fallo = false;
  pintar(raiz, html`<div class="pagina po po-lista">
      <header class="po-cab">${botonVolver()}${ancho && html`<h1>Porras</h1>`}<span class="po-aire"></span>${boton('porras', '', 'po-redondo')}
        <a class="po-redondo" href="#/porras/clasificacion" aria-label="Cuadro de honor">${icono('copa')}</a>
        ${ancho ? html`<a class="po-nueva" href="#/porras/nueva">${icono('mas', 16)}Nueva</a>` : html`<a class="po-redondo" href="#/porras/nueva" aria-label="Nueva porra">${icono('mas')}</a>`}</header>
      ${!ancho && html`<h1>Porras</h1>`}<div class="po-pestanas" role="tablist"></div><div class="po-tarjetas"></div><div data-vacia></div></div>`);
  const pest = hueco(raiz.querySelector('.po-pestanas')), vacia = hueco(raiz.querySelector('[data-vacia]'));
  const lista = porLotes(raiz.querySelector('.po-tarjetas'), { plantilla: ancho ? fila : tarjeta, lote: 8 });
  // En el PC, al abrir una porra se ensena su pestana (salvo que se acabe de elegir otra a mano).
  let abierta = ancho && actual ? actual : '';

  function dibujar(desdeArriba = false) {
    if (!vivo) return;
    const l = datos.todas();
    if (abierta && l) { const p = datos.una(abierta); if (p) pestana = deCual(p); abierta = ''; }
    pest(PESTANAS.map(([k, n]) => {
      const c = l?.filter((p) => deCual(p) === k).length;
      return html`<button type="button" role="tab" data-pestana="${k}" aria-selected="${String(k === pestana)}">${n}${c > 0 && k !== 'resuelta' ? ` · ${c}` : ''}${k !== pestana && l?.some((p) => deCual(p) === k && novedades.es(p.id)) && html`<i class="marca-punto" role="img" aria-label="Con algo nuevo"></i>`}</button>`;
    }).join(''));
    const cuando = { abierta: (a, b) => new Date(a.cierre) - new Date(b.cierre), cerrada: (a, b) => new Date(b.cierre) - new Date(a.cierre), resuelta: (a, b) => new Date(b.resuelta_en ?? b.cierre) - new Date(a.resuelta_en ?? a.cierre) }[pestana];
    const ver = (l ?? []).filter((p) => deCual(p) === pestana).sort(cuando);
    lista.poner(ver, desdeArriba);
    vacia(l ? !ver.length && html`<p class="po-vacio"><b>${VACIAS[pestana][0]}</b>${VACIAS[pestana][1]}</p>`
      : html`<p class="po-vacio">${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : esperar()}</p>`);
  }
  // Lo que se puede hacer o lo que paso, a la derecha del pie.
  function estado(p, e) {
    if (e === 'abierta') return datos.miApuesta(p.id) ? html`<span class="po-pill">${icono('hecho', 14)}Apostaste</span>` : html`<span class="po-pill lleno">Apostar</span>`;
    if (e === 'cerrada') return p.creador === miId() ? html`<span class="po-pill lleno">Poner resultado</span>` : html`<span class="po-pill">Falta el resultado</span>`;
    if (e === 'cancelada') return html`<span class="po-pill gris">Cancelada</span>`;
    const g = p.ganadores;
    return html`<span class="po-pill">${g.length ? icono('copa', 14) : ''}${!g.length ? 'Nadie acertó' : g.length > 1 ? `Ganan ${g.length}` : g[0] === miId() ? 'Ganaste' : `Gana ${nombreDe(g[0])}`}</span>`;
  }
  function tarjeta(p) {
    const e = datos.estado(p), gente = e === 'resuelta' && p.ganadores.length ? p.ganadores : p.apostadores ?? [];
    return html`<a class="po-tarjeta po-porra" href="#/porras/${p.id}" style="${tono(p.color)}">
      ${portada(p, { dentro: html`${boleto(p)}${e === 'abierta' ? cuenta(p) : sello(e)}` })}
      <div class="po-pregunta"><b>${p.pregunta}${novedades.marca(p.id)}</b><span>${icono(p.tipo, 20)}</span></div>
      <i class="po-troquel"></i>
      <div class="po-pie">${gente.length > 0 && caras(gente)}<small>${e === 'abierta' ? hanApostado(p.apuestas) : e === 'resuelta' ? html`Resultado: <b>${datos.texto(p, p)}</b>` : apuestasTexto(p.apuestas)}</small>${estado(p, e)}</div></a>`;
  }
  // En el PC, mas compacta.
  function fila(p) {
    const e = datos.estado(p), g = p.ganadores, mia = datos.miApuesta(p.id);
    const dice = e === 'abierta' ? (mia ? html`${icono('hecho', 13)}Apostaste` : 'Te falta') : e === 'cerrada' ? (p.creador === miId() ? 'Pon el resultado' : 'Falta el resultado')
      : e === 'cancelada' ? 'Cancelada' : !g.length ? 'Nadie acertó' : g.length > 1 ? `Ganan ${g.length}` : g[0] === miId() ? 'Ganaste' : `Gana ${nombreDe(g[0])}`;
    return html`<a class="po-tarjeta po-fila" href="#/porras/${p.id}" style="${tono(p.color)}" ${p.id === actual ? 'aria-current=page' : ''}>${portada(p, { alto: 260, ancho: 260 })}
      <div><span class="po-linea1"><i>${datos.numeroDe(p)}</i>${icono(p.tipo, 14)}${e === 'abierta' && html`<em class="${urgente(p.cierre) ? 'ya' : ''}">${icono('reloj', 13)}${queda(p.cierre)}</em>`}</span>
        <b>${p.pregunta}${novedades.marca(p.id)}</b><span class="po-linea3">${p.apostadores?.length ? caras(e === 'resuelta' && g.length ? g : p.apostadores, 24) : html`<small>Sin apuestas</small>`}<strong>${dice}</strong></span></div></a>`;
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/');
    const b = e.target.closest('[data-pestana]');
    if (b && b.dataset.pestana !== pestana) { pestana = b.dataset.pestana; dibujar(true); }
  };
  raiz.addEventListener('click', pulsar);
  const sitio = () => { if (ancho && altura) raiz.scrollTop = altura; };
  const baja = () => { altura = raiz.scrollTop; };
  dibujar(); sitio();
  if (ancho) raiz.addEventListener('scroll', baja, { passive: true });
  datos.cargarCache().then(() => dibujar());
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  const t = cada(60e3, () => dibujar()); // solo para la cuenta atras
  const q = [datos.alCambiar(() => dibujar()), novedades.alCambiar(() => dibujar()), gentes.alCambiar(() => dibujar()), datos.enDirecto(() => {})];
  return () => { vivo = false; t(); lista.fin(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('scroll', baja); q.forEach((f) => f()); };
}
