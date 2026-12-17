// Buscador de cartas y lo que sale de cada busqueda.
import { html, pintar } from '../../core/html.js';
import { mensaje } from '../../core/nube.js';
import { aviso, vibrar } from '../../core/ui.js';
import * as datos from './datos.js';
import { icono, velada } from './carta.js';
import { cabecera } from './piezas.js';
import { revelado } from './revelar.js';

export function montar(raiz) {
  const b = datos.busqueda;
  let vivo = true, ocupado = false, pistas = [], calor = null, pide = 0, espera = 0;
  pintar(raiz, html`<div class="pagina crt-pag">${cabecera('descubrir')}<div data-intro></div>
    <form class="panel crt-busca"><label>${icono('buscar', 20)}<input type="text" aria-label="Palabras para buscar" placeholder="Quién, qué, dónde…" maxlength="200" autocomplete="off" autocapitalize="none" enterkeyhint="search" value="${b.texto}"><button type="button" data-limpiar aria-label="Borrar lo escrito">${icono('cerrar', 12)}</button></label>
      <div class="crt-uso" role="note" hidden>Las cartas suelen necesitar varias palabras: prueba a añadir quién, qué o dónde.</div>
      <div class="crt-calor" aria-hidden="true"><i></i></div>
      <div class="crt-cuenta"></div><button class="boton principal" data-revelar>${icono('destello', 18)}<span>Revelar</span></button></form>
    <div data-res style="display:contents"></div></div>`);
  const $ = (q) => raiz.querySelector(q), $in = $('.crt-busca input'), $res = $('[data-res]');

  // Frio o caliente: lo calcula el servidor con la mejor carta que aun no tienes. Solo llega el nivel.
  const TEMPLES = [[0, 'Frío'], [0.2, 'Templado'], [0.45, 'Caliente'], [0.7, 'Muy caliente'], [1, 'Carta segura']];
  function pedirCalor() {
    clearTimeout(espera);
    const texto = b.texto, n = ++pide;
    if (!datos.palabrasDe(texto).length) { calor = null; return cuenta(); }
    espera = setTimeout(async () => {
      try {
        const r = await datos.calor(texto);
        if (!vivo || n !== pide) return;
        if (r.segura && !calor?.segura) vibrar(15);
        calor = r; cuenta();
      } catch (x) { console.warn(x); }
    }, 300);
  }
  function cuenta() {
    const e = datos.todo(), max = e?.reglas.palabras ?? 6, n = datos.palabrasDe(b.texto).length;
    const nivel = n && n <= max ? calor?.nivel ?? 0 : 0, temple = TEMPLES.filter(([d]) => nivel >= d).pop()[1];
    pintar($('.crt-cuenta'), html`<span class="${n > max ? 'mal' : ''}">${n} de ${max} ${max === 1 ? 'palabra' : 'palabras'}</span>
      <span role="status">${n > max ? 'Sobran palabras' : n ? temple : ''}</span>`);
    const barra = $('.crt-calor i');
    barra.style.width = `${nivel * 100}%`;
    barra.style.backgroundSize = `${100 / Math.max(nivel, 0.02)}% 100%`;
    $('.crt-calor').dataset.nivel = nivel >= 1 ? 'tope' : nivel >= 0.45 ? 'caliente' : 'frio';
    $('.crt-uso').hidden = n !== 1;
    const boton = $('[data-revelar]');
    boton.disabled = ocupado || !n || n > max || !calor?.claves;
    boton.classList.toggle('cargado', !boton.disabled && !!calor?.segura);
    $('[data-limpiar]').hidden = !b.texto;
  }
  function resto() {
    const r = b.resultado, e = datos.todo();
    pintar($('[data-intro]'), r ? '' : html`<h2>¿Qué habéis visto?</h2><p class="suave" style="margin-top:6px">Escribe quién, qué, dónde… La barra te dice si vas bien; Revelar se enciende cuando aciertas alguna clave.</p>`);
    $('[data-intro]').hidden = !!r;
    if (r?.resultado === 'casi') {
      const n = r.parciales.length;
      pintar($res, html`<div role="status"><h2>Vas por buen camino</h2><p class="suave" style="margin-top:6px">Has acertado parte de las claves de ${n === 1 ? 'una carta' : `${n} cartas`}. Prueba otras palabras, todas a la vez.</p></div>
        <div class="crt-medias">${r.parciales.map((c) => html`<a class="crt-velada-ir" href="#/cartas/casi/${c.id}" aria-label="Ver esta carta a medias">${velada(c)}</a>`)}</div><a class="crt-ir" style="align-self:center;margin:0" href="#/cartas/casi">${icono('hecho', 14)}Guardadas en Casi encontradas</a>`);
    } else if (r?.resultado === 'nada') {
      pintar($res, html`<div class="crt-nada" role="status"><div class="crt-caja"><div class="crt r-dorso"><div class="crt-int crt-hueco">?</div></div></div><h2>No hay nada ${b.salio === b.texto && 'más '}con estas palabras</h2>
        <p class="suave">O lo habéis llamado de otra forma, o todavía no existe. Si lo has visto, hazle tú la carta.</p>
        <div class="crt-dos"><a class="boton principal" href="#/cartas/nueva">${icono('mas', 16)}Crear esta carta</a><button class="boton secundario" data-otras>Otras palabras</button></div></div>`);
    } else {
      pintar($res, html`${e?.casi.length > 0 && html`<div class="crt-tit"><h2 class="etiqueta">Casi encontradas</h2>${e.casi.length > 4 && html`<a class="crt-ir" href="#/cartas/casi">Ver las ${e.casi.length}${icono('adelante', 12)}</a>`}</div>
          <div class="crt-tira">${e.casi.slice(0, 4).map((c) => html`<a class="crt-velada-ir" href="#/cartas/casi/${c.id}" aria-label="Ver esta carta a medias">${velada(c)}</a>`)}</div>`}
        ${pistas.length > 0 && html`<div class="crt-tit"><h2 class="etiqueta">Pistas de ahora</h2><a class="crt-ir" href="#/cartas/pistas">Tablón${icono('adelante', 12)}</a></div>
          <div class="crt-palabras">${pistas.map((p) => html`<span>${p.descubierta ? html`<s>${p.palabra}</s>` : p.palabra}</span>`)}</div>`}`);
    }
  }
  const todo = () => { if (vivo) { cuenta(); if (!b.resultado) resto(); } };

  $in.addEventListener('input', () => { b.texto = $in.value; if (b.resultado) { b.resultado = null; resto(); } cuenta(); pedirCalor(); });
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
    } catch (x) { aviso(mensaje(x)); }
    // El texto se queda: la barra se recalcula por si quedan mas cartas con esas palabras.
    finally { ocupado = false; if (vivo) { $('[data-revelar] span').textContent = 'Revelar'; calor = null; cuenta(); pedirCalor(); } }
  });
  const pulsar = (ev) => {
    if (!ev.target.closest('[data-limpiar],[data-otras]')) return;
    b.texto = $in.value = ''; b.resultado = null; resto(); pedirCalor(); $in.focus();
  };
  raiz.addEventListener('click', pulsar);
  const bajas = [datos.alCambiar(todo), datos.enDirecto(() => {})];
  cuenta(); resto(); pedirCalor();
  datos.cargarCache();
  datos.refrescar().catch((x) => aviso(mensaje(x)));
  datos.tablon().then((r) => { pistas = r.pistas.filter((p) => p.turno === r.turno); todo(); }).catch(console.warn);
  return () => { vivo = false; clearTimeout(espera); raiz.removeEventListener('click', pulsar); bajas.forEach((f) => f()); };
}
