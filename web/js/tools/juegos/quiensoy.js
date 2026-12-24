// ¿Quien soy?: sale una palabra del bote en grande para ensenarla. Opcionalmente, por turnos entre los que juegan.
import { html, pintar } from '../../core/html.js';
import { aviso, vibrar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { volver } from '../../app.js';
import { jugadores } from '../azar/piezas.js';
import { noMola } from './nomola.js';
import * as lote from './lote.js';
import { icono, cabecera, cara, ajustar, ajustarSiempre } from './piezas.js';

export function montar(raiz) {
  const j = jugadores();
  let vivo = true, turnos = false, palabra = null, tapada = false, turno = 0, salidas = [], ocupado = false, eligiendo = false;
  const quien = () => (turnos && j.lista().length ? j.lista()[turno % j.lista().length] : null);
  function dibujar() {
    if (!vivo) return;
    const p = quien();
    if (!palabra || eligiendo) {
      pintar(raiz, html`<div class="pagina az jg">${cabecera(eligiendo ? '¿Quién juega?' : '¿Quién soy?', '', eligiendo ? '¿Quién soy?' : 'Juegos')}
        <p class="az-texto">Sale una palabra del bote. Enséñasela a todos menos a quien tiene que adivinarla, y que pregunte hasta dar con ella.</p>
        <button type="button" class="az-agitar jg-interr" role="switch" aria-checked="${String(turnos)}" data-turnos><span class="az-interr"></span>Por turnos: elegir quién juega</button>
        ${turnos && j.pintar('¿Quién juega? En este orden')}
        <div class="az-pie"><button class="az-btn oro" data-sacar ${ocupado || (turnos && !j.lista().length) ? 'disabled' : ''}>${icono('pregunta', 22)}<span>${palabra ? 'Seguir' : 'Sacar palabra'}</span></button></div></div>`);
      return ajustar(raiz);
    }
    pintar(raiz, html`<div class="pagina az jg jg-palabra-pag">${cabecera('¿Quién soy?', turnos ? html`<button class="az-cuadro" data-elegir aria-label="Cambiar quién juega">${icono('jugadores', 18)}</button>` : '')}
      ${p && html`<div class="jg-para">${cara(p, 44, { p: 3 })}<span>Palabra para <b>${p.texto}</b></span></div>`}
      <button type="button" class="jg-palabra${tapada ? ' tapada' : ''}" data-tapar aria-label="${tapada ? 'Palabra tapada. Toca para verla' : `${palabra.texto}. Toca para taparla`}">
        ${tapada ? html`<span class="jg-tapa">${icono('tapar', 40)}<small>Toca para verla</small></span>` : html`<span class="az-dsp" data-grande>${palabra.texto}</span>`}</button>${noMola('palabras', palabra.id)}
      <div class="az-pie"><button class="az-btn oro" data-sacar ${ocupado ? 'disabled' : ''}>${icono('otra', 20)}<span>${turnos ? 'Siguiente jugador' : 'Otra palabra'}</span></button>
        <button class="az-btn linea" data-tapar>${icono(tapada ? 'ver' : 'tapar', 20)}<span>${tapada ? 'Ver la palabra' : 'Taparla'}</span></button></div></div>`);
    encajar();
  }
  // La palabra lo mas grande que quepa (en una o dos lineas).
  function encajar() {
    const el = raiz.querySelector('[data-grande]'), caja = el?.parentElement;
    if (!el) return;
    let t = 160;
    el.style.fontSize = `${t}px`;
    while (t > 28 && (el.scrollWidth > caja.clientWidth - 24 || el.offsetHeight > caja.clientHeight - 24)) { t -= 4; el.style.fontSize = `${t}px`; }
  }
  async function sacar() {
    if (ocupado) return;
    const siguiente = palabra && !eligiendo;
    eligiendo = false;
    // Sale de las que hay guardadas en el movil. Solo se espera si no queda ninguna.
    let p = lote.sacar(salidas);
    if (!p) {
      ocupado = true; dibujar();
      try { await lote.reponer(salidas); p = lote.sacar(salidas); if (!p) aviso(salidas.length ? 'No quedan más palabras en el bote para esta partida.' : 'El bote de palabras está vacío. Mete alguna.'); } catch (e) { aviso(mensaje(e)); }
      ocupado = false;
      if (!vivo) return;
    }
    if (p) { if (siguiente) turno++; salidas.push(p.id); palabra = p; tapada = false; vibrar(20); }
    dibujar();
    clearTimeout(luego); luego = setTimeout(() => ponerAlDia(5), lote.quedanPocas() ? 200 : 3000);
  }
  let luego = 0;
  const ponerAlDia = (n) => lote.alDia(salidas, typeof n === 'number' ? n : 1).catch(() => {}); // sin hacer esperar a nadie
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return eligiendo ? (eligiendo = false, dibujar()) : volver('#/juegos');
    if (e.target.closest('[data-turnos]')) { turnos = !turnos; turno = 0; return dibujar(); }
    if (e.target.closest('[data-elegir]')) { eligiendo = true; return dibujar(); }
    if (e.target.closest('[data-sacar]')) return eligiendo && palabra ? (eligiendo = false, turno = 0, dibujar()) : sacar();
    if (e.target.closest('[data-tapar]')) { tapada = !tapada; return dibujar(); }
    if (j.pulsar(e)) dibujar();
  };
  const anadir = (e) => { if (e.target.matches('[data-anade]')) { e.preventDefault(); if (j.anadir(e.target)) dibujar(); } };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('submit', anadir);
  const baja = ajustarSiempre(raiz), redimensionar = () => encajar();
  addEventListener('resize', redimensionar); addEventListener('online', ponerAlDia);
  dibujar();
  ponerAlDia();
  return () => { vivo = false; clearTimeout(luego); ponerAlDia(); baja(); removeEventListener('online', ponerAlDia); removeEventListener('resize', redimensionar); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', anadir); };
}
