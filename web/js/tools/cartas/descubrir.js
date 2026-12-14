// Buscador de cartas y lo que sale de cada busqueda.
import { html, pintar } from '../../core/html.js';
import { mensaje } from '../../core/nube.js';
import { aviso } from '../../core/ui.js';
import * as datos from './datos.js';
import { icono, velada } from './carta.js';
import { cabecera } from './piezas.js';
import { revelado } from './revelar.js';

export function montar(raiz) {
  const b = datos.busqueda;
  let vivo = true, ocupado = false, pistas = [];
  pintar(raiz, html`<div class="pagina crt-pag">${cabecera('descubrir')}<div data-intro></div>
    <form class="panel crt-busca"><label>${icono('buscar', 20)}<input type="text" aria-label="Palabras para buscar" placeholder="Palabras sueltas" maxlength="200" autocomplete="off" autocapitalize="none" enterkeyhint="search" value="${b.texto}"><button type="button" data-limpiar aria-label="Borrar lo escrito">${icono('cerrar', 12)}</button></label>
      <div class="crt-cuenta"></div><button class="boton principal" data-revelar>${icono('destello', 18)}<span>Revelar</span></button></form>
    <div data-res style="display:contents"></div></div>`);
  const $ = (q) => raiz.querySelector(q), $in = $('.crt-busca input'), $res = $('[data-res]');

  function cuenta() {
    const e = datos.todo(), max = e?.reglas.palabras ?? 6, n = datos.palabrasDe(b.texto).length, quedan = e?.quedan;
    pintar($('.crt-cuenta'), html`<span>${max <= 10 && Array.from({ length: max }, (_, i) => html`<i class="${n > max ? 'mal' : i < n ? 'si' : ''}"></i>`)}<span class="crt-num" ${n > max ? html`style="color:var(--c-peligro)"` : ''}>${n} / ${max}</span></span>
      <span role="status">${n > max ? `Como mucho, ${max} palabras` : quedan === undefined ? '' : quedan ? `${quedan === 1 ? 'Queda 1 búsqueda' : `Quedan ${quedan} búsquedas`} esta hora` : `Vuelves a tener en ${Math.max(1, Math.ceil(e.espera / 60))} min`}</span>`);
    $('[data-revelar]').disabled = ocupado || !n || n > max || quedan === 0;
    $('[data-limpiar]').hidden = !b.texto;
  }
  function resto() {
    const r = b.resultado, e = datos.todo();
    pintar($('[data-intro]'), r ? '' : html`<h2>¿Qué habéis visto?</h2><p class="suave" style="margin-top:6px">Escribe palabras sueltas. Si coinciden con las claves de alguna carta, aparece.</p>`);
    $('[data-intro]').hidden = !!r;
    if (r?.resultado === 'casi') {
      const n = r.parciales.length;
      pintar($res, html`<div role="status"><h2>Vas por buen camino</h2><p class="suave" style="margin-top:6px">Has acertado parte de las claves de ${n === 1 ? 'una carta' : `${n} cartas`}. Prueba otras palabras, todas a la vez.</p></div>
        <div class="crt-medias">${r.parciales.map(velada)}</div><a class="crt-ir" style="align-self:center;margin:0" href="#/cartas/casi">${icono('hecho', 14)}Guardadas en Casi encontradas</a>`);
    } else if (r?.resultado === 'nada') {
      pintar($res, html`<div class="crt-nada" role="status"><div class="crt-caja"><div class="crt r-dorso"><div class="crt-int crt-hueco">?</div></div></div><h2>No hay nada ${b.salio === b.texto && 'más '}con estas palabras</h2>
        <p class="suave">O lo habéis llamado de otra forma, o todavía no existe. Si lo has visto, hazle tú la carta.</p>
        <div class="crt-dos"><a class="boton principal" href="#/cartas/nueva">${icono('mas', 16)}Crear esta carta</a><button class="boton secundario" data-otras>Otras palabras</button></div></div>`);
    } else {
      pintar($res, html`${e?.casi.length > 0 && html`<div class="crt-tit"><h2 class="etiqueta">Casi encontradas</h2><a class="crt-ir" href="#/cartas/casi">${e.casi.length === 1 ? 'Verla' : `Ver las ${e.casi.length}`}${icono('adelante', 12)}</a></div>
          <div class="crt-tira">${e.casi.slice(0, 4).map(velada)}</div>`}
        ${pistas.length > 0 && html`<div class="crt-tit"><h2 class="etiqueta">Pistas de la semana</h2><a class="crt-ir" href="#/cartas/pistas">Tablón${icono('adelante', 12)}</a></div>
          <div class="crt-palabras">${pistas.map((p) => html`<span>${p.descubierta ? html`<s>${p.palabra}</s>` : p.palabra}</span>`)}</div>`}`);
    }
  }
  const todo = () => { if (vivo) { cuenta(); if (!b.resultado) resto(); } };

  $in.addEventListener('input', () => { b.texto = $in.value; if (b.resultado) { b.resultado = null; resto(); } cuenta(); });
  $('form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if ($('[data-revelar]').disabled) return;
    ocupado = true; cuenta();
    $('[data-revelar] span').textContent = 'Buscando…';
    $in.blur();
    try {
      const r = await datos.revelar(b.texto);
      // Aunque se haya cambiado de pantalla, una carta conseguida se ensena.
      if (r.resultado === 'carta') { b.salio = b.texto; revelado(r, b.texto); }
      if (!vivo) return;
      b.resultado = r.resultado === 'casi' || r.resultado === 'nada' ? r : null;
      resto();
      if (r.resultado === 'limite') aviso('No te quedan búsquedas esta hora.');
    } catch (x) { aviso(mensaje(x)); }
    finally { ocupado = false; if (vivo) { $('[data-revelar] span').textContent = 'Revelar'; cuenta(); } }
  });
  const pulsar = (ev) => {
    if (!ev.target.closest('[data-limpiar],[data-otras]')) return;
    b.texto = $in.value = ''; b.resultado = null; resto(); cuenta(); $in.focus();
  };
  raiz.addEventListener('click', pulsar);
  const bajas = [datos.alCambiar(todo), datos.enDirecto(() => {})];
  cuenta(); resto();
  datos.cargarCache();
  datos.refrescar().catch((x) => aviso(mensaje(x)));
  datos.tablon().then((r) => { pistas = r.pistas.filter((p) => p.semana === r.semana); todo(); }).catch(console.warn);
  // Al agotarse las busquedas, cuenta atras hasta recuperar una.
  const t = setInterval(() => {
    const e = datos.todo();
    if (!e || e.quedan) return;
    e.espera -= 15;
    if (e.espera <= 0) datos.refrescar().catch(() => {}); else cuenta();
  }, 15000);
  return () => { vivo = false; clearInterval(t); raiz.removeEventListener('click', pulsar); bajas.forEach((f) => f()); };
}
