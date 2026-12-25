// La lista: las que se abren hoy arriba, y debajo Cerradas (con su cuenta atras) o Abiertas.
import { html, pintar } from '../../core/html.js';
import { hueco } from '../../core/lista.js';
import { cada } from '../../core/vida.js';
import * as novedades from '../../core/novedades.js';
import { nombreDe } from '../../core/gente.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, lacre, cielo, volverA, manchas, cara, deQuien, titulo, paraQuien, dia, diaOHoy, esHoy, cuenta, COMO, pantalla } from './piezas.js';
import { esperar } from '../../core/espera.js';

let vista = 'cerradas';
const RECIENTE = 45 * 864e5;

export function montar(raiz, { ancho = false, elegida = '' } = {}) {
  pintar(raiz, html`<div class="${ancho ? 'cp-lista' : 'pagina cp cp-lista'}">${!ancho && cielo}<header class="cp-cab">${volverA('Volver al inicio')}<h1></h1><a class="cp-redondo tinta" href="#/capsulas/nueva" aria-label="Nueva cápsula">${icono('mas')}</a></header>
    <div class="cp-titulo"><h1>Cápsulas</h1><p>Lo que dejamos para más adelante</p></div><div data-h="hoy" class="cp-hoyes"></div><div data-h="tabs"></div><div data-h="lista" class="cp-tarjetas"></div><div data-h="hace"></div></div>`);
  const h = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)]));
  let firma = '';
  const estados = () => datos.todas().map((c) => datos.estado(c)).join();
  const actual = (c) => (c.id === elegida ? html`aria-current="true"` : '');
  // Una frase de dentro para reconocerla: la primera prediccion o el principio del mensaje.
  function abierta(c) {
    const k = datos.contenido(c.id), p = k?.predicciones[0], r = p && datos.resultado(p).gana, frase = p?.t ?? k?.mensaje;
    return html`<a class="cp-abierta" href="#/capsulas/${c.id}" ${actual(c)}>${cara(c.autor, 38)}<span><b>${frase ? `«${frase}»` : titulo(c)}</b><small>${datos.mia(c) ? 'Tuya' : nombreDe(c.autor)} · abierta ${esHoy(datos.abiertaPorMi(c.id)) ? 'hoy' : `el ${dia(datos.abiertaPorMi(c.id))}`}${r && ` · ${COMO[r].replace('Se cumplió: sí', 'se cumplió').replace('Se cumplió: no', 'no se cumplió').replace('Empate', 'empate')}`}</small></span></a>`;
  }
  function dibujar() {
    if (!datos.listo()) return h.lista(html`<p class="cp-texto">${esperar()}</p>`);
    firma = estados();
    const por = { sellada: [], lista: [], abierta: [] };
    for (const c of datos.todas()) por[datos.estado(c)].push(c);
    por.abierta.sort((a, b) => datos.abiertaPorMi(b.id).localeCompare(datos.abiertaPorMi(a.id)));
    h.hoy(html`${por.lista.map((c) => html`<a class="cp-hoy" href="#/capsulas/${c.id}" ${actual(c)}>${cara(c.autor, 52, 'doble')}<span><em>${esHoy(c.abre) ? 'Se abre hoy' : 'Sin abrir'}</em><b>${titulo(c)}${novedades.marca(c.id)}</b><small>Dejada el ${dia(c.creado_en)}</small></span><strong>Abrir</strong></a>`)}`);
    h.tabs(html`<div class="cp-seg" role="tablist" aria-label="Cápsulas">${[['cerradas', 'Cerradas', por.sellada], ['abiertas', 'Abiertas', por.abierta]].map(([k, n, l]) => html`<button type="button" role="tab" data-tab="${k}" aria-selected="${String(k === vista)}">${n} · ${l.length}</button>`)}</div>`);
    h.lista(html`${vista === 'cerradas' ? (por.sellada.length ? por.sellada.map((c) => html`<a class="cp-tarjeta" href="#/capsulas/${c.id}" ${actual(c)}>${manchas(c)}<span class="quien">${cara(c.autor)}<span><b>${deQuien(c)}</b><small>${paraQuien(c)} · dejada ${diaOHoy(c.creado_en)}</small></span>${lacre(34)}</span>
        <span class="cuando"><span><em>Se abre en</em><strong data-cuenta="${c.id}">${cuenta(c.abre)}</strong></span><time>${dia(c.abre)}</time></span></a>`)
      : html`<div class="cp-vacio"><b>No hay nada sellado</b><p>Deja un mensaje, fotos o una predicción, y que se abra cuando toque.</p></div>`)
      : por.abierta.length ? por.abierta.map(abierta) : html`<p class="cp-texto">Aquí irán las que hayas abierto.</p>`}`);
    const hace = vista === 'cerradas' ? por.abierta.filter((c) => Date.now() - new Date(datos.abiertaPorMi(c.id)) < RECIENTE).slice(0, 3) : [];
    h.hace(hace.length > 0 && html`<section class="cp-sec"><h2>Abiertas hace poco</h2>${hace.map(abierta)}</section>`);
  }
  // Cada segundo solo cambian los numeros; si a alguna le llega la hora, se redibuja.
  const latido = () => {
    if (!datos.listo()) return;
    if (estados() !== firma) return dibujar();
    for (const el of raiz.querySelectorAll('[data-cuenta]')) { const c = datos.capsula(el.dataset.cuenta), t = c && cuenta(c.abre); if (t && el.textContent !== t) el.textContent = t; }
  };
  const pulsar = (e) => { const t = e.target.closest('[data-tab]'); if (t) { vista = t.dataset.tab; dibujar(); raiz.querySelector(`[data-tab=${vista}]`)?.focus({ preventScroll: true }); } };
  const fin = pantalla(raiz, dibujar, pulsar, () => volver('#/')), para = cada(1000, latido);
  return () => { fin(); para(); };
}
