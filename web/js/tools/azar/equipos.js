// Equipos: eliges quien juega y cuantos equipos, y se reparten al azar.
import { html, pintar } from '../../core/html.js';
import { aviso, vibrar } from '../../core/ui.js';
import { pc } from '../../core/pc.js';
import * as gentes from '../../core/gente.js';
import { volver } from '../../app.js';
import { cabecera, jugadores, barajar, tinta, icono, cara, ajustar, ajustarSiempre } from './piezas.js';

// Colores de los equipos: los de la mesa, en este orden.
const COLORES = ['#F2543D', '#2E6BF0', '#F5B21B', '#19B7B0', '#E2378E', '#9BD12E', '#FF7A1A', '#4CC3F5'];

export function montar(raiz) {
  const j = jugadores();
  let cuantos = 2, equipos = null;

  function dibujar() {
    const n = j.lista().length, max = Math.max(2, Math.min(8, n));
    cuantos = Math.min(cuantos, max);
    const elegir = html`${j.pintar()}
        <section class="az-sec"><h2 class="az-etq">¿Cuántos equipos?</h2>
          <div class="az-cuantos">${Array.from({ length: max - 1 }, (_, i) => i + 2).map((k) => html`<button type="button" data-cuantos="${k}" aria-pressed="${String(k === cuantos)}"><b>${k}</b><small>equipos</small></button>`)}</div>
          <p class="az-texto">${n < 2 ? 'Elige al menos a dos.' : `Quedarán ${reparto(n, cuantos)}. Si sobra uno, cae en un equipo al azar.`}</p></section>`;
    if (pc.matches) return dibujarPc(n, elegir);
    if (!equipos) {
      pintar(raiz, html`<div class="pagina az">${cabecera('Equipos')}
        ${elegir}
        <div class="az-pie"><button class="az-btn oro" data-repartir ${n < 2 ? 'disabled' : ''}>${icono('otra', 20)}<span>Repartir</span></button></div></div>`);
      return ajustar(raiz);
    }
    pintar(raiz, html`<div class="pagina az">${cabecera('Equipos', html`<button class="az-cuadro" data-cambiar aria-label="Cambiar jugadores">${icono('jugadores', 18)}</button>`)}
      ${tarjetas(equipos)}
      <div class="az-pie"><button class="az-btn oro" data-repartir>${icono('otra', 20)}<span>Volver a repartir</span></button>${COMPARTIR()}</div></div>`);
  }
  const COMPARTIR = () => html`<div class="az-dos"><button class="az-btn linea" data-copiar>${icono('copia', 20)}<span>Copiar</span></button><button class="az-btn linea" data-compartir>${icono('comparte', 20)}<span>Compartir</span></button></div>`;
  // Un jugador vacio (null) es un hueco por repartir.
  function tarjetas(l) {
    let k = 0;
    return html`${l.map((e, i) => html`<section class="az-tarjeta az-equipo" style="--c:${COLORES[i % COLORES.length]};--i:${tinta(COLORES[i % COLORES.length])}">
        <header><b>Equipo ${i + 1}</b><span>${e.length === 1 ? '1 jugador' : `${e.length} jugadores`}</span></header>
        <div>${e.map((p, x) => (!p ? html`<div class="az-jugador hueco"><i></i><b></b><span>${String(x + 1).padStart(2, '0')}</span></div>` : html`<div class="az-jugador" style="animation-delay:${(k++ * 0.12).toFixed(2)}s">${cara(p, 38, { p: 3 })}<b>${p.texto}</b><span>${String(x + 1).padStart(2, '0')}</span></div>`))}</div></section>`)}`;
  }
  // En el PC, los equipos a la izquierda (vacios hasta repartir) y los mandos siempre a la derecha.
  function dibujarPc(n, elegir) {
    const huecos = n < 2 ? [] : Array.from({ length: cuantos }, (_, i) => Array(Math.floor(n / cuantos) + (i < n % cuantos ? 1 : 0)).fill(null));
    pintar(raiz, html`<div class="pagina az">${cabecera('Equipos')}<div class="az-cols">
      <div class="az-juega az-equipos">${n < 2 && !equipos ? html`<p class="az-texto">Elige al menos a dos.</p>` : tarjetas(equipos ?? huecos)}</div>
      <aside class="az-mandos">${elegir}<div class="az-pie"><button class="az-btn oro" data-repartir ${n < 2 ? 'disabled' : ''}>${icono('otra', 20)}<span>${equipos ? 'Volver a repartir' : 'Repartir'}</span></button>${equipos && COMPARTIR()}</div></aside></div></div>`);
    ajustar(raiz);
  }
  const reparto = (n, k) => {
    const a = Math.floor(n / k), r = n % k;
    return r ? `de ${a + 1} y ${a}` : `de ${a}`;
  };
  function repartir() {
    const l = barajar(j.lista());
    if (l.length < 2) return;
    equipos = Array.from({ length: cuantos }, () => []);
    // Se empieza a repartir por un equipo al azar para que el que tiene uno mas no sea siempre el primero.
    l.forEach((p, i) => equipos[i % cuantos].push(p));
    equipos = barajar(equipos);
    vibrar(30);
    dibujar();
  }
  const texto = () => equipos.map((e, i) => `Equipo ${i + 1}: ${e.map((p) => p.texto).join(', ')}`).join('\n');
  async function copiar() {
    try { await navigator.clipboard.writeText(texto()); aviso('Copiado. Pégalo en WhatsApp.'); }
    catch {
      const a = Object.assign(document.createElement('textarea'), { value: texto() });
      document.body.append(a); a.select();
      const ok = document.execCommand('copy'); a.remove();
      aviso(ok ? 'Copiado. Pégalo en WhatsApp.' : 'No se ha podido copiar.');
    }
  }
  async function compartir() {
    if (navigator.share) { try { await navigator.share({ text: texto() }); } catch { /* cancelado */ } return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto())}`, '_blank', 'noopener');
  }

  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/azar');
    if ((!equipos || pc.matches) && j.pulsar(e)) { equipos = null; return dibujar(); }
    if (t('[data-cuantos]')) { equipos = null; cuantos = +t('[data-cuantos]').dataset.cuantos; return dibujar(); }
    if (t('[data-repartir]')) return repartir();
    if (t('[data-cambiar]')) { equipos = null; return dibujar(); }
    if (t('[data-copiar]')) return copiar();
    if (t('[data-compartir]')) return compartir();
  };
  const anadir = (e) => { if (e.target.matches('[data-anade]')) { e.preventDefault(); if (j.anadir(e.target)) { equipos = null; dibujar(); raiz.querySelector('[data-anade] input')?.focus(); } } };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('submit', anadir);
  pc.addEventListener('change', dibujar);
  dibujar();
  const finAjuste = ajustarSiempre(raiz);
  const q = gentes.alCambiar(() => !equipos && dibujar());
  return () => { pc.removeEventListener('change', dibujar); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', anadir); q(); finAjuste(); };
}
