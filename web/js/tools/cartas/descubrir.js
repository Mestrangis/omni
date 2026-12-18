// Buscador de cartas y lo que sale de cada busqueda.
import { crear, html, pintar } from '../../core/html.js';
import { mensaje } from '../../core/nube.js';
import { aviso, vibrar } from '../../core/ui.js';
import * as datos from './datos.js';
import { icono, silueta, velada } from './carta.js';
import { cabecera, casiPulsables } from './piezas.js';
import { revelado } from './revelar.js';

export function montar(raiz) {
  const b = datos.busqueda;
  let vivo = true, ocupado = false, pistas = [], calor = null, pide = 0, espera = 0;
  pintar(raiz, html`<div class="pagina crt-pag">${cabecera('descubrir')}<div data-intro></div>
    <form class="panel crt-busca"><label>${icono('buscar', 20)}<input type="text" aria-label="Palabras para buscar" placeholder="Quién, qué, dónde…" maxlength="200" autocomplete="off" autocapitalize="none" enterkeyhint="search" value="${b.texto}"><button type="button" data-limpiar aria-label="Borrar lo escrito">${icono('cerrar', 12)}</button></label>
      <div class="crt-uso" role="note" hidden>Las cartas suelen necesitar varias palabras: prueba a añadir quién, qué o dónde.</div>
      <div class="crt-cands" aria-hidden="true"></div>
      <div class="crt-cuenta"></div><button class="boton principal" data-revelar>${icono('destello', 18)}<span>Revelar</span></button></form>
    <div data-res style="display:contents"></div></div>`);
  const $ = (q) => raiz.querySelector(q), $in = $('.crt-busca input'), $res = $('[data-res]');

  // Frio o caliente por carta: el servidor da las tres cartas que no tienes que mas se parecen a lo escrito
  // (solo id, rareza y nivel). Se quedan pintadas entre respuesta y respuesta para que no parpadeen.
  const TEMPLES = [[0, 'Frío'], [0.2, 'Templado'], [0.45, 'Caliente'], [0.7, 'Muy caliente'], [1, 'Carta segura']];
  function pedirCalor() {
    clearTimeout(espera);
    const texto = b.texto, n = ++pide;
    if (!datos.palabrasDe(texto).length) { calor = null; return cuenta(); }
    espera = setTimeout(async () => {
      try {
        const r = await datos.calor(texto);
        if (!vivo || n !== pide) return;
        if (r.segura && !calor?.segura) vibrar([15, 60, 25]);
        calor = r; cuenta();
      } catch (x) { console.warn(x); }
    }, 250);
  }
  // Mueve cada carta a su sitio nuevo desde donde estaba (FLIP); las nuevas entran y las que salen se van.
  function candidatas(lista) {
    const caja = $('.crt-cands'), antes = new Map();
    for (const el of caja.children) if (!el.classList.contains('sale')) antes.set(el.dataset.id, el.getBoundingClientRect().left);
    const quedan = new Set(lista.map((c) => c.id));
    for (const el of [...caja.children]) {
      if (quedan.has(el.dataset.id) || el.classList.contains('sale')) continue;
      el.classList.add('sale'); el.style.left = `${el.offsetLeft}px`; el.style.width = `${el.offsetWidth}px`;
      setTimeout(() => el.remove(), 260);
    }
    for (const c of lista) {
      let el = [...caja.children].find((x) => x.dataset.id === c.id && !x.classList.contains('sale'));
      if (!el) el = crear(html`<div class="crt-cand entra" data-id="${c.id}">${silueta(c.rareza)}<div class="crt-cand-barra"><i></i></div><small></small></div>`);
      el.style.setProperty('--p', c.nivel);
      el.dataset.nivel = c.nivel >= 1 ? 'tope' : c.nivel >= 0.45 ? 'caliente' : 'frio';
      el.querySelector('small').textContent = `${Math.round(c.nivel * 100)} %`;
      caja.append(el);
    }
    for (const el of caja.children) {
      const x = antes.get(el.dataset.id);
      if (x == null || el.classList.contains('sale')) continue;
      const dx = x - el.getBoundingClientRect().left;
      if (!dx) continue;
      el.style.transition = 'none'; el.style.transform = `translateX(${dx}px)`;
      el.getBoundingClientRect();
      el.style.transition = ''; el.style.transform = '';
    }
    requestAnimationFrame(() => caja.querySelectorAll('.entra').forEach((el) => el.classList.remove('entra')));
  }
  function cuenta() {
    const e = datos.todo(), max = e?.reglas.palabras ?? 6, n = datos.palabrasDe(b.texto).length;
    const vale = n && n <= max, lista = vale ? calor?.cartas ?? [] : [];
    const nivel = lista[0]?.nivel ?? 0, temple = TEMPLES.filter(([d]) => nivel >= d).pop()[1];
    pintar($('.crt-cuenta'), html`<span class="${n > max ? 'mal' : ''}">${n} de ${max} ${max === 1 ? 'palabra' : 'palabras'}</span>
      <span role="status">${n > max ? 'Sobran palabras' : n && calor ? temple : ''}</span>`);
    candidatas(lista);
    $('.crt-uso').hidden = n !== 1;
    const boton = $('[data-revelar]');
    boton.disabled = ocupado || !n || n > max || !calor?.claves;
    boton.classList.toggle('cargado', !boton.disabled && !!calor?.segura);
    $('[data-limpiar]').hidden = !b.texto;
  }
  function resto() {
    const r = b.resultado, e = datos.todo();
    pintar($('[data-intro]'), r ? '' : html`<h2>¿Qué habéis visto?</h2><p class="suave" style="margin-top:6px">Escribe quién, qué, dónde… Debajo verás las cartas a las que más te acercas, cada una con su barra; Revelar se enciende cuando aciertas alguna clave.</p>`);
    $('[data-intro]').hidden = !!r;
    if (r?.resultado === 'casi') {
      const n = r.parciales.length;
      pintar($res, html`<div role="status"><h2>Vas por buen camino</h2><p class="suave" style="margin-top:6px">Has acertado parte de las claves de ${n === 1 ? 'una carta' : `${n} cartas`}. Prueba otras palabras, todas a la vez.</p></div>
        <div class="crt-medias">${r.parciales.map((c) => html`<a class="crt-velada-ir" href="#/cartas/casi/${c.id}" data-casi="${c.id}" aria-label="Buscar sus palabras">${velada(c)}</a>`)}</div><a class="crt-ir" style="align-self:center;margin:0" href="#/cartas/casi">${icono('hecho', 14)}Guardadas en Casi encontradas</a>`);
    } else if (r?.resultado === 'nada') {
      pintar($res, html`<div class="crt-nada" role="status"><div class="crt-caja"><div class="crt r-dorso"><div class="crt-int crt-hueco">?</div></div></div><h2>No hay nada ${b.salio === b.texto && 'más '}con estas palabras</h2>
        <p class="suave">O lo habéis llamado de otra forma, o todavía no existe. Si lo has visto, hazle tú la carta.</p>
        <div class="crt-dos"><a class="boton principal" href="#/cartas/nueva">${icono('mas', 16)}Crear esta carta</a><button class="boton secundario" data-otras>Otras palabras</button></div></div>`);
    } else {
      pintar($res, html`${e?.casi.length > 0 && html`<div class="crt-tit"><h2 class="etiqueta">Casi encontradas</h2>${e.casi.length > 4 && html`<a class="crt-ir" href="#/cartas/casi">Ver las ${e.casi.length}${icono('adelante', 12)}</a>`}</div>
          <div class="crt-tira">${e.casi.slice(0, 4).map((c) => html`<a class="crt-velada-ir" href="#/cartas/casi/${c.id}" data-casi="${c.id}" aria-label="Buscar sus palabras">${velada(c)}</a>`)}</div>`}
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
    finally { ocupado = false; if (vivo) { $('[data-revelar] span').textContent = 'Revelar'; cuenta(); pedirCalor(); } }
  });
  const pulsar = (ev) => {
    if (!ev.target.closest('[data-limpiar],[data-otras]')) return;
    b.texto = $in.value = ''; b.resultado = null; resto(); pedirCalor(); $in.focus();
  };
  raiz.addEventListener('click', pulsar);
  // Tocar una casi encontrada pone sus palabras en el buscador.
  const quitarCasi = casiPulsables(raiz, (c) => {
    b.texto = $in.value = c.palabras; b.resultado = null;
    resto(); cuenta(); pedirCalor();
    raiz.querySelector('.crt-busca')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  const bajas = [datos.alCambiar(todo), datos.enDirecto(() => {}), quitarCasi];
  cuenta(); resto(); pedirCalor();
  datos.cargarCache();
  datos.refrescar().catch((x) => aviso(mensaje(x)));
  datos.tablon().then((r) => { pistas = r.pistas.filter((p) => p.turno === r.turno); todo(); }).catch(console.warn);
  return () => { vivo = false; clearTimeout(espera); raiz.removeEventListener('click', pulsar); bajas.forEach((f) => f()); };
}
