// Un juego: el rey, el ranking, sus duelos y sus reglas. En el PC, los ultimos duelos van siempre al lado.
import { html, pintar } from '../../core/html.js';
import { miId } from '../../core/nube.js';
import * as avisos from '../../core/avisos.js';
import * as novedades from '../../core/novedades.js';
import { hueco, porLotes } from '../../core/lista.js';
import { pc } from '../../core/pc.js';
import { volver } from '../../app.js';
import { reemplazar } from '../../core/rutas.js';
import * as datos from './datos.js';
import { icono, volverA, corona, cara, deJuego, degradado, quien, cambio, forma, ultimos, llama, filaDuelo, pantalla } from './piezas.js';
import { esperar } from '../../core/espera.js';

export function montar(raiz, id, vista) {
  const PESTANAS = [['ranking', 'Ranking'], ['duelos', 'Duelos'], ['reglas', 'Reglas']];
  pintar(raiz, html`<div class="pagina pq pq-juego"><div class="izq"><div data-h="cab"></div>
      <nav class="pq-tabs" role="tablist" aria-label="Partes del juego">${PESTANAS.map(([k, n]) => html`<button type="button" role="tab" data-tab="${k}" aria-selected="${String(k === vista)}">${n}${k === 'duelos' && html`<i class="marca-punto" role="img" aria-label="Con algo nuevo" hidden></i>`}</button>`)}</nav>
      <div data-h="cuerpo"></div><div class="pq-lista" data-l="aqui"></div></div>
    <div class="der"><h2 data-h="titulo"></h2><div class="pq-lista" data-l="lado"></div><footer data-h="pie"></footer></div></div>`);
  const h = Object.fromEntries([...raiz.querySelectorAll('[data-h]')].map((el) => [el.dataset.h, hueco(el)]));
  const listas = Object.fromEntries([...raiz.querySelectorAll('[data-l]')].map((el) => [el.dataset.l, porLotes(el, { lote: 20, paso: 10, plantilla: (d) => filaDuelo(d) })]));
  function dibujar() {
    const j = datos.juego(id);
    if (!j) {
      if (datos.todos()) { h.cab(html`<header class="pq-cab">${volverA()}</header><p class="pq-texto">Este juego ya no existe.</p>`); raiz.querySelector('.pq-juego').classList.add('nada'); }
      else { h.cab(html`<header class="pq-cab">${volverA()}</header>`); h.cuerpo(esperar()); }
      return;
    }
    const l = datos.duelosDe(id), rey = j.ranking[0], suyos = (u) => l.filter((d) => datos.lado(d, u));
    raiz.querySelector('.marca-punto').hidden = vista === 'duelos' || pc.matches || !l.some((d) => novedades.es(d.id));
    const deRey = rey ? suyos(rey.u) : [];
    raiz.querySelector('.pq-juego').style.setProperty('--c', j.color);
    h.cab(html`<div class="pq-portico" style="background:${degradado(j.color)}"><header class="pq-cab">${volverA()}<span class="crece"></span>${datos.gestiona(j) && html`<a class="pq-cuadro" href="#/piques/${id}/editar" aria-label="Editar el juego">${icono('editar')}</a>`}</header>
      <div class="nombre">${deJuego(j.icono)}<h1 style="font-size:${j.nombre.length > 14 ? 32 : j.nombre.length > 9 ? 42 : 54}px">${j.nombre}</h1></div>
      ${rey ? html`<a class="pq-rey" href="#/piques/${id}/${rey.u}"><span class="cara">${corona(26)}${cara(rey.u, 62, 'oro')}</span><span class="crece"><em>El rey${rey.u === miId() && ' eres tú'}</em><b>${quien(rey.u)}</b>${forma(ultimos(deRey, rey.u))}${llama(datos.racha(deRey, rey.u), true)}</span>
        <span class="puntos"><b>${rey.p}</b>${deRey.length > 0 && cambio(datos.mio(deRey[0], rey.u).cambio)}</span></a>` : html`<div class="pq-rey"><span class="crece"><em>Trono libre</em><b>Sin rey</b></span></div>`}</div>`);
    h.cuerpo(vista === 'ranking' ? (j.ranking.length ? html`<div class="pq-ranking">${j.ranking.slice(1).map((x, i) => { const s = suyos(x.u);
      return html`<a href="#/piques/${id}/${x.u}" class="${x.u === miId() ? 'yo' : ''}"><i>${i + 2}</i>${cara(x.u, 38)}<span class="crece"><b>${quien(x.u)}${llama(datos.racha(s, x.u))}</b>${forma(ultimos(s, x.u))}</span><span class="puntos"><b>${x.p}</b>${s.length > 0 && cambio(datos.mio(s[0], x.u).cambio)}</span></a>`; })}</div>`
      : html`<p class="pq-texto">El ranking empieza con el primer duelo. Todos salen con 1500 puntos.</p>`)
      : vista === 'reglas' ? html`<div class="pq-reglas">${j.reglas ? html`<p>${j.reglas}</p>` : html`<p class="pq-texto">Este juego no tiene reglas escritas.${datos.gestiona(j) && ' Añádelas desde el lápiz de arriba.'}</p>`}
        <h2>Los puntos</h2><p class="pq-texto">Todos empiezan en 1500. Ganar a quien va por encima da más que ganar a quien va por debajo, y un empate favorece al de menos puntos. El marcador no cuenta: solo ganar, perder o empatar. Los 10 primeros duelos mueven más puntos. En parejas, cada equipo juega con la media de los dos.</p></div>`
        : !l.length && html`<p class="pq-texto">Todavía no hay duelos.</p>`);
    listas.aqui.poner(vista === 'duelos' ? l : []);
    h.titulo(`Últimos duelos de ${j.nombre}`);
    listas.lado.poner(pc.matches ? l : []);
    h.pie(html`<a class="pq-boton rojo" href="#/piques/apuntar/${id}">${icono('mas', 20)}Apuntar resultado</a>`);
  }
  const pulsar = (e) => { const t = e.target.closest('[data-tab]'); if (t) reemplazar(`#/piques/${id}${t.dataset.tab === 'ranking' ? '' : `/${t.dataset.tab}`}`); };
  const fin = pantalla(raiz, dibujar, pulsar, () => volver('#/piques'));
  pc.addEventListener('change', dibujar);
  avisos.ver(id);
  const baja = avisos.alCambiar(() => { if (avisos.sinVer(id)) avisos.ver(id); });
  return () => { fin(); baja(); listas.aqui.fin(); listas.lado.fin(); pc.removeEventListener('change', dibujar); };
}
