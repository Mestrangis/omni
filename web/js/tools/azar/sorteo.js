// ¿Quien paga? / ¿Quien va?: se van eliminando uno a uno hasta que queda el elegido.
import { html, pintar, crudo } from '../../core/html.js';
import { vibrar } from '../../core/ui.js';
import * as gentes from '../../core/gente.js';
import { volver } from '../../app.js';
import { cabecera, jugadores, barajar, botonPublicar, publicar, cara, tinta, MONOGRAMA, ajustar, ajustarSiempre } from './piezas.js';

// Fichas de laton repartidas por la mesa en el momento final: [izquierda %, arriba px, tamano, giro].
const FICHAS = [[7, 120, 34, -20], [82, 160, 28, 15], [15, 520, 26, 30], [77, 470, 38, -8], [38, 90, 22, 0]];
const ficha = ([x, y, t, g]) => html`<span class="az-ficha-laton" style="--t:${t}px;left:${x}%;top:${y}px;transform:rotate(${g}deg)">${crudo(`<svg width="${Math.round(t * 0.55)}" height="${Math.round(t * 0.55)}" viewBox="0 0 100 100" aria-hidden="true"><path d="${MONOGRAMA}" fill="none" stroke="#8F7136" stroke-width="10"/></svg>`)}</span>`;

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const TEXTOS = {
  paga: { titulo: '¿Quién paga?', verbo: 'Le toca pagar', empezar: 'A ver quién paga', publica: (n, k) => `ha sorteado quién paga entre ${k}: paga ${n}` },
  va: { titulo: '¿Quién va?', verbo: 'Le toca ir', empezar: 'A ver quién va', publica: (n, k) => `ha sorteado quién va entre ${k}: va ${n}` },
};

export function montar(raiz, modo) {
  const T = TEXTOS[modo], j = jugadores();
  let fase = 'elegir', ronda = null, publicado = false, vivo = true, tm = 0;

  const modos = html`<div class="az-seg" role="group" aria-label="Qué se sortea">${Object.entries(TEXTOS).map(([m, x]) => html`<button type="button" data-modo="${m}" aria-pressed="${String(m === modo)}">${x.titulo}</button>`)}</div>`;

  function dibujar() {
    if (!vivo) return;
    if (fase === 'elegir') {
      const n = j.lista().length;
      pintar(raiz, html`<div class="pagina az">${cabecera(T.titulo)}${modos}
        ${j.pintar()}
        <div class="az-pie"><button class="az-btn oro" data-empezar ${n < 2 ? 'disabled' : ''}><span data-ajusta="16">${n < 2 ? 'Faltan jugadores' : T.empezar}</span></button></div></div>`);
      return ajustar(raiz);
    }
    const fin = fase === 'fin', g = ronda.orden.at(-1), juntas = ronda.lista.length > 8;
    pintar(raiz, html`<div class="pagina az">${cabecera(T.titulo)}
      <div class="az-fichas${juntas ? ' juntas' : ''}">${ronda.lista.map((p) => html`<div class="az-ficha${ronda.fuera.has(p.id) ? ' fuera' : ''}" data-id="${p.id}" style="--c:${p.color};--i:${tinta(p.color)}">${cara(p, juntas ? 40 : 52, { p: 0 })}<b data-ajusta="12">${p.texto}</b><em>Se libra</em></div>`)}</div>
      <div class="az-pie" style="flex-direction:row;align-items:center;gap:14px"><div class="az-quedan"><span>Quedan</span><b data-quedan>${ronda.orden.length - ronda.fuera.size}</b></div></div>
      ${fin && html`<div class="az-foco" role="dialog" aria-label="${T.verbo} ${g.texto}" style="--c:${g.color}">
        <div class="az-cono" aria-hidden="true"></div>${FICHAS.map(ficha)}
        <div class="az-centro-foco">${cara(g, 168, { p: 5 })}
          <span class="az-etq" style="margin-top:8px">${T.verbo}</span>
          <span class="az-nombre" data-ajusta="36">${g.texto}</span>
          <div class="az-libraron"><span>Se libraron</span><span class="az-pila">${ronda.lista.filter((p) => p.id !== g.id).slice(0, 10).map((p) => cara(p, 24))}</span></div></div>
        <div class="az-botones">${botonPublicar(publicado, 'oro')}
          <button class="az-btn linea" data-otra><span>Otra ronda</span></button>
          <button class="az-btn nada" data-cambiar><span>Cambiar quién juega</span></button></div></div>`}</div>`);
    ajustar(raiz);
  }

  function empezar() {
    const lista = j.lista();
    if (lista.length < 2) return;
    ronda = { lista, orden: barajar(lista), fuera: new Set() };
    fase = 'jugando'; publicado = false;
    dibujar();
    const n = lista.length, paso = quieto.matches ? 220 : Math.max(380, Math.min(900, 5200 / n));
    const siguiente = (k) => {
      if (!vivo) return;
      if (k >= n - 1) { fase = 'fin'; vibrar(70); return dibujar(); }
      const p = ronda.orden[k];
      ronda.fuera.add(p.id);
      vibrar(12);
      raiz.querySelector(`.az-ficha[data-id="${CSS.escape(p.id)}"]`)?.classList.add('fuera', 'ahora');
      const quedan = raiz.querySelector('[data-quedan]');
      if (quedan) quedan.textContent = n - ronda.fuera.size;
      // Los dos ultimos, con mas suspense.
      tm = setTimeout(() => siguiente(k + 1), k >= n - 3 ? paso * 1.8 : paso);
    };
    tm = setTimeout(() => siguiente(0), quieto.matches ? 200 : 700);
  }

  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/azar');
    if (fase === 'jugando') return;
    if (t('[data-modo]') && t('[data-modo]').dataset.modo !== modo) return location.replace(`#/azar/${t('[data-modo]').dataset.modo}`);
    if (fase === 'elegir' && j.pulsar(e)) return dibujar();
    if (t('[data-empezar]') || t('[data-otra]')) return empezar();
    if (t('[data-cambiar]')) { fase = 'elegir'; return dibujar(); }
    if (t('[data-publicar]')) {
      const nombres = ronda.lista.length;
      publicado = await publicar(t('[data-publicar]'), modo, T.publica(ronda.orden.at(-1).texto, `${nombres} personas`)) || publicado;
    }
  };
  const anadir = (e) => { if (e.target.matches('[data-anade]')) { e.preventDefault(); if (j.anadir(e.target)) { dibujar(); raiz.querySelector('[data-anade] input')?.focus(); } } };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('submit', anadir);
  dibujar();
  const finAjuste = ajustarSiempre(raiz);
  const q = gentes.alCambiar(() => fase === 'elegir' && dibujar());
  return () => { vivo = false; clearTimeout(tm); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', anadir); q(); finAjuste(); };
}
