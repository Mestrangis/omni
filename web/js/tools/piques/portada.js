// Portada de Piques: cada juego con su rey.
import { html, pintar } from '../../core/html.js';
import { volver } from '../../app.js';
import * as novedades from '../../core/novedades.js';
import { baldosa } from '../baldosas.js';
import * as datos from './datos.js';
import { icono, volverA, corona, cara, deJuego, quien, cuando, pantalla } from './piezas.js';
import { esperar } from '../../core/espera.js';

export function montar(raiz) {
  function dibujar() {
    const l = datos.todos(), ult = new Map();
    for (const d of datos.duelosDe()) if (!ult.has(d.juego)) ult.set(d.juego, d.fecha);
    const orden = [...(l ?? [])].sort((x, y) => (ult.get(y.id) ?? y.creado_en).localeCompare(ult.get(x.id) ?? x.creado_en));
    pintar(raiz, html`<div class="pagina pq pq-portada">
      <header class="pq-cab">${volverA('Volver al inicio')}<span class="crece"></span>${datos.duelosDe().length > 0 && html`<a class="pq-cuadro con" href="#/piques/cara">Cara a cara</a>`}<a class="pq-cuadro con" href="#/piques/nuevo">${icono('mas', 16)}Juego</a></header>
      <div class="pq-titulo">${baldosa({ id: 'piques' }, 64)}<div><h1>Piques</h1><small>Quién manda en cada juego</small></div></div>
      ${!l && html`<p class="pq-texto">${esperar()}</p>`}
      ${l && !l.length && html`<div class="pq-vacio"><b>Aún no hay juegos</b><p>Crea el primero: FIFA, mus, ping-pong… Lo que os pique.</p></div>`}
      <div class="pq-juegos">${orden.map((j) => { const rey = j.ranking[0];
        return html`<a href="#/piques/${j.id}" style="--c:${j.color}"><span class="corte">${deJuego(j.icono)}</span>
          <span class="crece"><b>${j.nombre}${novedades.marca(j.id)}</b><small>${j.duelos ? `${j.duelos} ${j.duelos === 1 ? 'duelo' : 'duelos'} · ${ult.has(j.id) ? cuando(ult.get(j.id)) : ''}` : 'Sin duelos todavía'}</small></span>
          ${rey && html`<span class="rey">${corona(20)}${cara(rey.u, 40, 'oro')}<em>${quien(rey.u)} · ${rey.p}</em></span>`}</a>`; })}</div>
      ${l?.length > 0 && html`<footer><a class="pq-boton rojo" href="#/piques/apuntar">${icono('mas', 20)}Apuntar resultado</a></footer>`}</div>`);
  }
  return pantalla(raiz, dibujar, null, () => volver('#/'));
}
