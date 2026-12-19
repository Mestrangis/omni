// Buscador de cartas y lo que sale de cada busqueda.
import { crear, crudo, html, pintar } from '../../core/html.js';
import { mensaje } from '../../core/nube.js';
import { aviso, vibrar } from '../../core/ui.js';
import * as datos from './datos.js';
import { icono, gema, velada, RAREZAS } from './carta.js';
import { cabecera, casiPulsables } from './piezas.js';
import { revelado } from './revelar.js';
import { hueco } from '../../core/lista.js';
import { pc } from '../../core/pc.js';
import { hace } from '../../core/ui.js';

// Como de cerca esta: el 100 % es una carta segura y enciende el boton en dorado.
const temple = (n) => (n >= 1 ? 'Carta segura' : n > 0.55 ? 'Caliente' : n >= 0.3 ? 'Templado' : 'Frío');

export function montar(raiz) {
  const b = datos.busqueda;
  let vivo = true, ocupado = false, pistas = [], calor = null, pide = 0, espera = 0;
  // En el PC, tres columnas: casi encontradas y pista de hoy, el buscador, y las candidatas.
  const ancho = pc.matches, buscador = html`<form class="panel crt-busca"><label>${icono('buscar', 20)}<textarea rows="2" aria-label="Palabras para buscar" placeholder="Palabras sueltas…" maxlength="200" autocomplete="off" autocapitalize="none" enterkeyhint="search">${b.texto}</textarea><button type="button" data-limpiar aria-label="Borrar lo escrito">${icono('cerrar', 12)}</button></label>
      <div class="crt-cuenta"></div>
      <div class="crt-uso" role="status" hidden>${crudo('<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 1 4 12.700V17H8v-2.300A7 7 0 0 1 12 2zM8.500 18.500h7V20h-7zm1.500 2.500h4v1.500h-4z"/></svg>')}<span><b>Prueba con varias palabras.</b> Las cartas tienen varias claves y hay que acertarlas a la vez.</span></div>
      <button class="boton crt-rev" data-revelar>${icono('destello', 18)}<span>Revelar</span><i class="crt-linea" aria-hidden="true"></i></button></form>
    <div data-res style="display:contents"></div>`, cerca = html`<section class="crt-cerca"><div class="crt-tit"><h2 class="etiqueta">Te estás acercando a</h2><a class="crt-ir" href="#/cartas/casi">Casi encontradas${icono('adelante', 12)}</a></div>
      <div class="panel"><div class="crt-cands"></div><p class="crt-lejos"></p></div></section>`, deHoy = html`<div data-pistas style="display:contents"></div>`;
  pintar(raiz, html`<div class="pagina crt-pag">${cabecera('descubrir')}
    ${ancho ? html`<div class="crt-d"><div class="crt-d-izq"><div data-medias style="display:contents"></div>${deHoy}</div><div class="crt-d-cen">${buscador}</div><div class="crt-d-der">${cerca}</div></div>` : html`${buscador}${cerca}${deHoy}`}</div>`);
  const $ = (q) => raiz.querySelector(q), $in = $('.crt-busca textarea'), $res = $('[data-res]');

  // Frio o caliente por carta: el servidor da las tres cartas que no tienes que mas se parecen a lo escrito
  // (solo id, rareza y nivel). Se quedan pintadas entre respuesta y respuesta para que no parpadeen.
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
  // Lo que ha cambiado una carta con la ultima letra: "+8 %" un momento junto a su barra, que da un pulso.
  // La barra va redondeada, pero un cambio menor del 1 % tambien se dice. Si no cambia nada, no sale nada.
  function cambio(el, antes, ahora) {
    const d = (ahora - antes) * 100, lado = d > 0 ? 'sube' : 'baja', barra = el.querySelector('.crt-cand-barra');
    if (Math.abs(d) < 0.05) return;
    const n = Math.abs(d), dice = n < 1 ? n.toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : Math.round(n);
    el.querySelector('.crt-cambio')?.remove();
    const marca = crear(html`<span class="crt-cambio ${lado}" aria-hidden="true">${crudo(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d > 0 ? 'M12 20V5M5 12l7-7 7 7' : 'M12 4v15M5 12l7 7 7-7'}"/></svg>`)}${d > 0 ? '+' : '\u2212'}${dice} %</span>`);
    el.querySelector('em').before(marca);
    barra.classList.remove('sube', 'baja');
    barra.getBoundingClientRect(); // para que el pulso empiece otra vez
    barra.classList.add(lado);
    clearTimeout(el.quita);
    el.quita = setTimeout(() => { marca.remove(); barra.classList.remove(lado); }, 2000);
  }
  // Mueve cada carta a su sitio nuevo desde donde estaba (FLIP); las nuevas entran y las que salen se van.
  function candidatas(lista) {
    const caja = $('.crt-cands'), antes = new Map();
    for (const el of caja.children) if (!el.classList.contains('sale')) antes.set(el.dataset.id, el.getBoundingClientRect().top);
    const quedan = new Set(lista.map((c) => c.id));
    for (const el of [...caja.children]) {
      if (quedan.has(el.dataset.id) || el.classList.contains('sale')) continue;
      el.classList.add('sale'); el.style.top = `${el.offsetTop}px`;
      setTimeout(() => el.remove(), 260);
    }
    for (const c of lista) {
      let el = [...caja.children].find((x) => x.dataset.id === c.id && !x.classList.contains('sale'));
      if (!el) el = crear(html`<div class="crt-cand entra r-${c.rareza}" data-id="${c.id}"><div>${gema(c.rareza)}<b>${RAREZAS[c.rareza].nombre}</b><em></em></div><div class="crt-cand-barra" role="meter" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>`);
      const t = temple(c.nivel), m = el.querySelector('[role=meter]'), pct = Math.round(c.nivel * 100);
      if (el.nivel !== undefined) cambio(el, el.nivel, c.nivel);
      el.nivel = c.nivel;
      el.style.setProperty('--p', c.nivel);
      el.dataset.nivel = c.nivel > 0.55 ? 'caliente' : c.nivel >= 0.3 ? 'templado' : 'frio';
      el.querySelector('em').textContent = t;
      m.setAttribute('aria-valuenow', pct); m.setAttribute('aria-valuetext', t); m.setAttribute('aria-label', `Carta ${RAREZAS[c.rareza].nombre.toLowerCase()}`);
      caja.append(el);
    }
    for (const el of caja.children) {
      const y = antes.get(el.dataset.id);
      if (y == null || el.classList.contains('sale')) continue;
      const dy = y - el.getBoundingClientRect().top;
      if (!dy) continue;
      el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`;
      el.getBoundingClientRect();
      el.style.transition = ''; el.style.transform = '';
    }
    requestAnimationFrame(() => caja.querySelectorAll('.entra').forEach((el) => el.classList.remove('entra')));
  }
  function cuenta() {
    const e = datos.todo(), max = e?.reglas.palabras ?? 6, n = datos.palabrasDe(b.texto).length;
    const vale = n && n <= max, lista = vale ? calor?.cartas ?? [] : [];
    pintar($('.crt-cuenta'), html`<span class="crt-tramos" aria-hidden="true">${Array.from({ length: max }, (_, i) => html`<i class="${i < n ? 'si' : ''}"></i>`)}</span>
      <span class="num${n > max ? ' mal' : ''}" aria-label="${n} de ${max} palabras">${n} / ${max}</span>${n > max && html`<span class="mal" role="status">Sobran palabras</span>`}`);
    candidatas(lista);
    const lejos = $('.crt-lejos');
    lejos.hidden = lista.length > 0;
    lejos.textContent = n && vale && calor ? 'Con esas palabras no te acercas a ninguna carta que te falte.' : 'Escribe quién, qué o dónde y aquí verás a qué cartas te acercas.';
    $('.crt-uso').hidden = n !== 1;
    const boton = $('[data-revelar]');
    boton.disabled = ocupado || !n || n > max || !calor?.claves;
    boton.classList.toggle('cargado', !boton.disabled && !!calor?.segura);
    boton.style.setProperty('--p', lista[0]?.nivel ?? 0);
    $('[data-limpiar]').hidden = !b.texto;
  }
  const ponerPistas = hueco($('[data-pistas]')), ponerMedias = ancho && hueco($('[data-medias]'));
  function resto() {
    const r = b.resultado, medias = ancho && (datos.todo()?.casi ?? []);
    if (medias) ponerMedias(html`<div class="crt-tit"><h2 class="etiqueta">Casi encontradas</h2>${medias.length > 0 && html`<a class="crt-ir" href="#/cartas/casi">${medias.length > 6 ? `Ver las ${datos.cuenta().casi}` : 'Ver'}${icono('adelante', 12)}</a>`}</div>
      ${medias.length ? html`<div class="panel crt-d-medias">${medias.slice(0, 6).map((c) => html`<a href="#/cartas/casi/${c.id}" data-casi="${c.id}" aria-label="Buscar ${c.palabras}">${velada(c)}<span><b>${c.palabras}</b><small>${c.aciertos} de ${c.necesarias} \u00b7 ${hace(c.fecha)}</small></span></a>`)}</div>` : html`<p class="suave">Cuando aciertes parte de las claves de una carta, se quedará aquí.</p>`}`);
    ponerPistas(pistas.length ? html`<div class="crt-tit"><h2 class="etiqueta">Pista de hoy</h2><a class="crt-ir" href="#/cartas/pistas">Tablón${icono('adelante', 12)}</a></div>
      <div class="crt-palabras">${pistas.map((p) => html`<span>${p.descubierta ? html`<s>${p.palabra}</s>` : p.palabra}</span>`)}</div>` : '');
    if (r?.resultado === 'casi') {
      const n = r.parciales.length;
      pintar($res, html`<div role="status"><h2>Vas por buen camino</h2><p class="suave" style="margin-top:6px">Has acertado parte de las claves de ${n === 1 ? 'una carta' : `${n} cartas`}. Prueba otras palabras, todas a la vez.</p></div>
        <div class="crt-medias">${r.parciales.map((c) => html`<a class="crt-velada-ir" href="#/cartas/casi/${c.id}" data-casi="${c.id}" aria-label="Buscar sus palabras">${velada(c)}</a>`)}</div><a class="crt-ir" style="align-self:center;margin:0" href="#/cartas/casi">${icono('hecho', 14)}Guardadas en Casi encontradas</a>`);
    } else if (r?.resultado === 'nada') {
      pintar($res, html`<div class="crt-nada" role="status"><div class="crt-caja"><div class="crt r-dorso"><div class="crt-int crt-hueco">?</div></div></div><h2>No hay nada ${b.salio === b.texto && 'más '}con estas palabras</h2>
        <p class="suave">O lo habéis llamado de otra forma, o todavía no existe. Si lo has visto, hazle tú la carta.</p>
        <div class="crt-dos"><a class="boton principal" href="#/cartas/nueva">${icono('mas', 16)}Crear esta carta</a><button class="boton secundario" data-otras>Otras palabras</button></div></div>`);
    } else pintar($res, '');
  }
  const todo = () => { if (vivo) { cuenta(); resto(); } };

  $in.addEventListener('input', () => { b.texto = $in.value; if (b.resultado) { b.resultado = null; resto(); } cuenta(); pedirCalor(); });
  // Intro busca; el campo tiene dos lineas solo para que quepan las palabras.
  $in.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); $('form').requestSubmit(); } });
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
  if (ancho) $in.focus({ preventScroll: true });
  datos.cargarCache();
  datos.refrescar().catch((x) => aviso(mensaje(x)));
  datos.tablon().then((r) => { pistas = r.pistas.filter((p) => p.turno === r.turno); todo(); }).catch(console.warn);
  return () => { vivo = false; clearTimeout(espera); raiz.removeEventListener('click', pulsar); bajas.forEach((f) => f()); };
}
