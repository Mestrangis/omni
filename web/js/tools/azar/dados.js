// Dados (de 1 a 6) y moneda, con su animacion.
import { html, pintar, crudo } from '../../core/html.js';
import { vibrar } from '../../core/ui.js';
import { volver } from '../../app.js';
import { cabecera, alAzar, MONOGRAMA } from './piezas.js';

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
// Se recuerdan mientras la app este abierta.
let cuantos = 2, ultimas = [], lanzadas = [];
// Posiciones de los puntos en la cara (7 huecos posibles) y el giro con el que se asienta cada dado.
const HUECOS = [[28, 28], [72, 28], [28, 50], [50, 50], [72, 50], [28, 72], [72, 72]];
const PUNTOS = { 1: [3], 2: [0, 6], 3: [0, 3, 6], 4: [0, 1, 5, 6], 5: [0, 1, 3, 5, 6], 6: [0, 1, 2, 4, 5, 6] };
const GIROS = [-8, 6, -3, 9, -6, 4];
const dado = (v, i) => html`<div class="az-dado" style="--r:${GIROS[i]}deg;--n:${i}">${crudo(`<svg viewBox="0 0 100 100" aria-label="${v}" role="img"><rect x="4" y="4" width="92" height="92" rx="20" fill="#F3EBDD"/><rect x="4" y="4" width="92" height="92" rx="20" fill="none" stroke="rgba(0,0,0,.12)" stroke-width="2"/>${PUNTOS[v].map((p) => `<circle cx="${HUECOS[p][0]}" cy="${HUECOS[p][1]}" r="9" fill="#0B1F1A"/>`).join('')}</svg>`)}</div>`;

export function montar(raiz, modo) {
  let valores = Array.from({ length: cuantos }, () => alAzar(6) + 1), tirando = false, tm = 0, moneda = null, giros = 0, vista = 0, vivo = true, recien = false;
  const modos = html`<div class="az-seg" role="group" aria-label="Dados o moneda"><button type="button" data-modo="dados" aria-pressed="${String(modo === 'dados')}">Dados</button><button type="button" data-modo="moneda" aria-pressed="${String(modo === 'moneda')}">Moneda</button></div>`;

  function dibujar() {
    if (modo === 'moneda') {
      return pintar(raiz, html`<div class="pagina az">${cabecera('Dados y moneda')}${modos}
        <div class="az-mesa-moneda" data-tirar role="button" aria-label="Lanzar la moneda">
          <div class="az-moneda-caja"><div class="az-moneda" style="transform:rotateY(${vista * 180}deg)">
            <span>${crudo(`<svg width="140" height="140" viewBox="0 0 100 100" aria-hidden="true"><path d="${MONOGRAMA}" fill="none" stroke="#8F7136" stroke-width="9"/></svg>`)}</span>
            <span><b>Cruz</b><small>Putedex · ${new Date().getFullYear()}</small></span></div></div>
          <div class="az-salio" aria-live="polite"><span class="az-etq">${moneda ? 'Ha salido' : 'Toca para lanzar'}</span>${moneda && html`<b class="${recien ? 'sale' : ''}">${moneda}</b>`}</div>
          <div class="az-historial" aria-label="Últimas tiradas">${lanzadas.map((x) => html`<span class="${x === 'Cara' ? 'c' : ''}" title="${x}">${x === 'Cara' ? 'C' : 'X'}</span>`)}</div></div>
        <button class="az-btn oro" data-tirar ${tirando ? 'disabled' : ''}><span>Lanzar</span></button></div>`);
    }
    const total = valores.reduce((a, b) => a + b, 0);
    pintar(raiz, html`<div class="pagina az">${cabecera('Dados y moneda')}${modos}
      <div class="az-cuantos-dados"><span class="az-etq">Cuántos dados</span>
        <div class="az-num">${[1, 2, 3, 4, 5, 6].map((n) => html`<button type="button" data-cuantos="${n}" aria-pressed="${String(n === cuantos)}" ${tirando ? 'disabled' : ''}>${n}</button>`)}</div></div>
      <div class="az-bandeja${recien ? ' rueda' : ''}" data-tirar role="button" aria-label="Tirar los dados"><div>${valores.map(dado)}</div></div>
      <div class="az-marcador" aria-live="polite"><div><span class="az-etq">Total</span><span class="az-total${recien ? ' sale' : ''}">${total}</span></div>
        <div><span class="az-etq">Últimas</span><span class="az-ultimas">${ultimas.join(' · ') || '—'}</span></div></div>
      <div class="az-pie"><button class="az-btn oro" data-tirar ${tirando ? 'disabled' : ''}><span>Tirar</span></button></div></div>`);
  }

  // Los dados caen girando, rebotan y se asientan; el total aparece al final.
  function tirarDados() {
    ultimas = [valores.reduce((a, b) => a + b, 0), ...ultimas].slice(0, 3);
    valores = Array.from({ length: cuantos }, () => alAzar(6) + 1);
    tirando = true; recien = true;
    vibrar(10);
    dibujar();
    const dura = quieto.matches ? 100 : 700 + cuantos * 40;
    tm = setTimeout(() => { if (!vivo) return; tirando = false; vibrar(40); raiz.querySelectorAll('[data-tirar], [data-cuantos]').forEach((b) => { b.disabled = false; }); }, dura);
  }
  // La moneda gira en 3D unas seis vueltas y el resultado aparece al aterrizar (con retraso en el CSS).
  function lanzarMoneda() {
    tirando = true; recien = true;
    const sale = alAzar(2); // 0 cara, 1 cruz
    vista = giros;
    giros += quieto.matches ? 2 : 12;
    if ((giros % 2) !== sale) giros += 1;
    moneda = sale ? 'Cruz' : 'Cara';
    dibujar();
    const m = raiz.querySelector('.az-moneda');
    void m.offsetWidth;
    vista = giros;
    m.style.transform = `rotateY(${giros * 180}deg)`;
    vibrar(10);
    tm = setTimeout(() => {
      if (!vivo) return;
      lanzadas = [moneda, ...lanzadas].slice(0, 6); tirando = false; recien = false; vibrar(40);
      dibujar();
    }, quieto.matches ? 200 : 1600);
  }

  const pulsar = (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/azar');
    if (t('[data-modo]') && t('[data-modo]').dataset.modo !== modo) return location.replace(`#/azar/${t('[data-modo]').dataset.modo}`);
    if (tirando) return;
    if (t('[data-cuantos]')) {
      cuantos = +t('[data-cuantos]').dataset.cuantos; recien = false;
      while (valores.length < cuantos) valores.push(alAzar(6) + 1);
      valores = valores.slice(0, cuantos);
      return dibujar();
    }
    if (t('[data-tirar]')) return modo === 'moneda' ? lanzarMoneda() : tirarDados();
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  return () => { vivo = false; clearTimeout(tm); raiz.removeEventListener('click', pulsar); };
}
