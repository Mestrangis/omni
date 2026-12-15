// Equipos: eliges quien juega y cuantos equipos, y se reparten al azar.
import { html, pintar } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { aviso, vibrar } from '../../core/ui.js';
import * as gentes from '../../core/gente.js';
import { avatar } from '../../core/gente.js';
import { volver } from '../../app.js';
import { cabecera, jugadores, barajar, botonPublicar, publicar, PALETA, tinta, icono } from './piezas.js';

export function montar(raiz) {
  const j = jugadores();
  let cuantos = 2, equipos = null, publicado = false;

  function dibujar() {
    const n = j.lista().length, max = Math.max(2, Math.min(8, n));
    cuantos = Math.min(cuantos, max);
    pintar(raiz, html`<div class="pagina az">${cabecera('Equipos')}
      ${!equipos ? html`<p class="suave">Marca quién juega. Por defecto, los que están hoy.</p>${j.pintar()}
        <div class="panel fila"><span class="crece"><b>Equipos</b><small>${n < 2 ? 'Elige al menos a dos' : `${n} personas, ${reparto(n, cuantos)}`}</small></span>
          <div class="az-paso"><button class="cuadrado" data-menos aria-label="Menos equipos" ${cuantos <= 2 ? 'disabled' : ''}>${comun('menos', 18)}</button><b>${cuantos}</b>
          <button class="cuadrado" data-mas aria-label="Más equipos" ${cuantos >= max ? 'disabled' : ''}>${comun('mas', 18)}</button></div></div>
        <button class="boton principal" data-repartir ${n < 2 ? 'disabled' : ''}>Repartir</button>`
      : html`<div class="az-equipos">${equipos.map((e, i) => html`<section class="panel az-equipo"><h2 style="--c:${PALETA[i % PALETA.length]};--t:${tinta(PALETA[i % PALETA.length])}"><span>${i + 1}</span>Equipo ${i + 1}</h2>
          ${e.map((p) => html`<div class="az-miembro">${p.persona ? avatar(p.persona, 30, true) : html`<span class="avatar vivo" aria-hidden="true" style="width:30px;height:30px;font-size:12px;background:${p.color};color:${tinta(p.color)}">${[...p.texto][0]?.toLocaleUpperCase('es')}</span>`}<span>${p.texto}</span></div>`)}</section>`)}</div>
        <div class="az-acciones"><button class="boton principal" data-repartir>${comun('reiniciar', 18)}Volver a repartir</button>
          <div class="az-dos"><button class="boton secundario" data-copiar>${icono('copiar', 18)}Copiar</button><button class="boton secundario" data-compartir>${comun('compartir', 18)}Compartir</button></div>
          ${botonPublicar(publicado)}<button class="boton fantasma" data-cambiar>Cambiar quién juega</button></div>`}</div>`);
  }
  const reparto = (n, k) => {
    const a = Math.floor(n / k), r = n % k;
    return r ? `equipos de ${a} y ${a + 1}` : `equipos de ${a}`;
  };
  function repartir() {
    const l = barajar(j.lista());
    if (l.length < 2) return;
    equipos = Array.from({ length: cuantos }, () => []);
    // Se empieza a repartir por un equipo al azar para que el que tiene uno mas no sea siempre el primero.
    l.forEach((p, i) => equipos[i % cuantos].push(p));
    equipos = barajar(equipos);
    publicado = false;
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
    if (!equipos && j.pulsar(e)) return dibujar();
    if (t('[data-menos]')) { cuantos = Math.max(2, cuantos - 1); return dibujar(); }
    if (t('[data-mas]')) { cuantos += 1; return dibujar(); }
    if (t('[data-repartir]')) return repartir();
    if (t('[data-cambiar]')) { equipos = null; return dibujar(); }
    if (t('[data-copiar]')) return copiar();
    if (t('[data-compartir]')) return compartir();
    if (t('[data-publicar]')) publicado = await publicar(t('[data-publicar]'), 'equipos', `ha hecho ${equipos.length} equipos. ${texto().replace(/\n/g, '. ')}`) || publicado;
  };
  const anadir = (e) => { if (e.target.matches('[data-anade]')) { e.preventDefault(); if (j.anadir(e.target)) { dibujar(); raiz.querySelector('[data-anade] input')?.focus(); } } };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('submit', anadir);
  dibujar();
  const q = gentes.alCambiar(() => !equipos && dibujar());
  return () => { raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', anadir); q(); };
}
