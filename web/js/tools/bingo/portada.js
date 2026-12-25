// Portada de Bingo: partidas abiertas, nueva partida, las ideas y las noches anteriores.
import { html, pintar } from '../../core/html.js';
import { aviso, diaCorto, hace } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { volver } from '../../app.js';
import * as gente from '../../core/gente.js';
import * as novedades from '../../core/novedades.js';
import * as datos from './datos.js';
import { totales, totalesGuardados } from '../juegos/datos.js';
import { claro, cambiarTema } from './apariencia.js';
import { icono, cabecera, caras, primeros, nombres, duracion } from './piezas.js';
import { esperar } from '../../core/espera.js';

export function montar(raiz) {
  let vivo = true, l = datos.guardadas(), tot = null;
  const gana = (p, nadie) => {
    const b = primeros(p, 'bingo'), x = primeros(p, 'linea');
    return b.length ? `Bingo: ${nombres(b)}` : x.length ? `Línea: ${nombres(x)}` : nadie;
  };
  function dibujar() {
    if (!vivo) return;
    const abiertas = l?.filter((p) => p.estado === 'abierta') ?? [], viejas = l?.filter((p) => p.estado !== 'abierta') ?? [];
    pintar(raiz, html`<div class="pagina bg">
      ${cabecera('Putebingo', { volver: 'Volver al inicio', extra: html`<button type="button" class="bg-cuadro" data-tema aria-label="${claro() ? 'Poner el tema oscuro' : 'Poner el tema claro'}">${icono(claro() ? 'luna' : 'luz', 18)}</button>` })}
      ${(!l || (!l.length && !datos.completas())) && html`<p class="bg-texto">${esperar()}</p>`}
      ${abiertas.map((p) => html`<a class="bg-partida" href="#/bingo/${p.id}"><span class="crece"><b>${p.nombre}${novedades.marca(p.id)}</b><small>${gana(p, 'Nadie ha cantado línea')} · empezó ${hace(p.creada_en)}</small>${caras(p.jugadores, 6, 24)}</span><i>Entrar</i></a>`)}
      ${l && !l.length && datos.completas() && html`<div class="bg-vacio"><b>Aún no hay partidas</b><p>Cada uno escribe en su cartón lo que cree que va a pasar esa noche y lo va marcando. Gana quien antes lo complete.</p></div>`}
      <a class="bg-boton" href="#/bingo/nueva">${icono('mas', 20)}Nueva partida</a>
      <a class="bg-fila" href="#/bingo/bote"><span class="bg-cuadro">${icono('bote', 20)}</span><span class="crece"><b>Ideas</b><small>${tot ? `${tot.bingo} ${tot.bingo === 1 ? 'suceso' : 'sucesos'} para inspirarse` : '…'}</small></span>${icono('sigue', 14)}</a>
      ${viejas.length > 0 && html`<section class="bg-sec"><h2>Noches anteriores</h2>${viejas.map((p) => html`<a class="bg-linea" href="#/bingo/${p.id}/resumen"><span class="crece"><b>${p.nombre}</b><small>${gana(p, 'Nadie cantó nada')} · ${p.marcas.length} ${p.marcas.length === 1 ? 'suceso' : 'sucesos'} en ${duracion(p)} h</small></span><time>${diaCorto(p.creada_en)}</time></a>`)}</section>`}</div>`);
  }
  async function cargar() {
    try { [l, tot] = await Promise.all([datos.partidas(), totales()]); dibujar(); } catch (e) { if (vivo) aviso(mensaje(e)); }
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/');
    if (e.target.closest('[data-tema]')) { cambiarTema(); dibujar(); }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  Promise.all([datos.cargarCache(), totalesGuardados()]).then(([, t]) => { l ??= datos.guardadas(); tot ??= t; dibujar(); });
  cargar();
  const bajas = [datos.enDirecto(cargar), gente.alCambiar(dibujar), novedades.alCambiar(dibujar)];
  return () => { vivo = false; bajas.forEach((f) => f()); raiz.removeEventListener('click', pulsar); };
}
