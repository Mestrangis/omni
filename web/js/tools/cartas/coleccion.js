// Tu coleccion, las cartas a medias y las que has creado.
import { html, pintar, crear } from '../../core/html.js';
import { hace, abrirCapa } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as novedades from '../../core/novedades.js';
import * as datos from './datos.js';
import { icono, anverso, velada, gema, anchoFoto, anchoRejilla, RAREZAS, ORIGENES } from './carta.js';
import { adelantar, guardarTodas } from './fotos.js';
import { cabecera, sub, casiPulsables, palabrasCasi } from './piezas.js';
import { atras, irAPestana } from '../../core/rutas.js';
import { brillar } from './brillo.js';
import { hueco, porLotes } from '../../core/lista.js';
import { pc } from '../../core/pc.js';

const ANCHO_CREADA = 72; // .crt-creada .crt-caja
const FILTROS = [['todas', 'Todas'], ['creada', 'Creadas', 'editar'], ['descubierta', 'Descubiertas', 'buscar'], ['regalada', 'Regaladas', 'regalo'], ['comunitaria', 'Comunitarias', 'grupo'], ['favoritas', 'Favoritas', 'estrella']];
// Orden: [id, nombre, valor, descendente de entrada]. Los empates, por numero de carta.
const PESO = Object.keys(RAREZAS);
const ORDENES = [
  ['conseguida', 'Fecha en que la conseguí', (c) => Date.parse(c.conseguida_en) || 0, true],
  ['creada', 'Fecha de creación', (c) => Date.parse(c.creado_en) || 0, true],
  ['rareza', 'Rareza', (c) => PESO.indexOf(c.rareza), true],
  ['numero', 'Número de carta', (c) => c.numero, false],
  ['nombre', 'Nombre', (c) => c.nombre, false],
  ['creador', 'Creador', (c) => gente.nombreDe(c.creador), false],
];
// La ultima eleccion se recuerda en este dispositivo.
const GUARDA = 'cartas-coleccion';
const DE_ENTRADA = { origen: 'todas', rareza: 'todas', orden: 'conseguida', desc: true }, pref = { ...DE_ENTRADA };
// Lo escrito en el buscador: dura mientras la app este abierta. Sin tildes ni mayusculas.
let busca = '';
const plano = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const deEntrada = () => pref.orden === DE_ENTRADA.orden && pref.desc === DE_ENTRADA.desc;
const nombreOrigen = () => FILTROS.find(([id]) => id === pref.origen)[1];
const trazo = (d) => html`<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const flecha = (baja) => trazo(baja ? 'M12 4v15M6 13l6 6 6-6' : 'M12 20V5M6 11l6-6 6 6'), FILTRAR = trazo('M4 7h16M7 12h10M10 17h4');
try {
  const g = JSON.parse(localStorage.getItem(GUARDA)) ?? {};
  if (FILTROS.some(([id]) => id === g.origen)) pref.origen = g.origen;
  if (RAREZAS[g.rareza]) pref.rareza = g.rareza;
  if (ORDENES.some(([id]) => id === g.orden)) { pref.orden = g.orden; pref.desc = !!g.desc; }
} catch { /* sin almacenamiento */ }
const guardar = () => { try { localStorage.setItem(GUARDA, JSON.stringify(pref)); } catch { /* sin espacio */ } };
const entra = (c) => (pref.origen === 'todas' || c.origen === pref.origen || (pref.origen === 'comunitaria' && c.comunitaria) || (pref.origen === 'favoritas' && datos.esFavorita(c.id)))
  && (pref.rareza === 'todas' || c.rareza === pref.rareza) && (!plano(busca) || plano(c.nombre).includes(plano(busca)));
function elegidas(cartas) {
  const valor = ORDENES.find(([id]) => id === pref.orden)[2], s = pref.desc ? -1 : 1;
  const compara = (a, b) => (typeof a === 'string' ? a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true }) : a - b);
  return cartas.filter(entra).map((c) => [valor(c), c]).sort(([a, c], [b, d]) => s * compara(a, b) || s * (c.numero - d.numero)).map(([, c]) => c);
}
// La carta anterior o siguiente de la coleccion, con el filtro y el orden de ahora.
export function vecina(id, paso) {
  const l = elegidas(datos.todo()?.cartas ?? []), i = l.findIndex((c) => c.id === id);
  return i < 0 ? null : l[i + paso]?.id ?? null;
}

// Lo mismo en "Mis cartas creadas".
let creadasAhora = [];
export const vecinaCreada = (id, paso) => { const i = creadasAhora.indexOf(id); return i < 0 ? null : creadasAhora[i + paso] ?? null; };

// Llama a "dibujar" con los datos guardados y otra vez cuando cambia algo. Cada pantalla repinta solo lo suyo.
export function conEstado(raiz, dibujar) {
  let vivo = true, fallo = null;
  const ver = () => { if (vivo) dibujar(datos.todo(), fallo); };
  const bajas = [datos.alCambiar(ver), gente.alCambiar(ver), novedades.alCambiar(ver), datos.enDirecto(() => {}), brillar(raiz)];
  ver();
  if (!datos.todo()) datos.cargarCache();
  datos.refrescar().then(() => { if (fallo) { fallo = null; ver(); } }, (e) => { fallo = mensaje(e); ver(); });
  return { ver, fin: () => { vivo = false; bajas.forEach((f) => f()); } };
}
// Una pantalla con cabecera fija, un trozo de arriba y una lista larga por lotes.
function pantallaLista(raiz, cabeza, clase, opciones) {
  pintar(raiz, html`<div class="pagina crt-pag">${cabeza}<div class="crt-arriba" hidden></div><div class="${clase}" hidden></div></div>`);
  const $arriba = raiz.querySelector('.crt-arriba'), $lista = raiz.querySelector('.crt-arriba').nextElementSibling;
  const arriba = hueco($arriba), lista = porLotes($lista, opciones);
  return {
    poner(plantilla, l, desdeArriba) { arriba(plantilla); $arriba.hidden = !$arriba.firstChild; $lista.hidden = !l.length; lista.poner(l, desdeArriba); },
    arriba: $arriba, fin: lista.fin,
  };
}
export const cargando = (fallo) => html`<p class="vacio">${fallo ?? 'Cargando…'}</p>`;

const enRejilla = (c) => html`<a href="#/cartas/${c.id}">${anverso(c)}<span>${c.nombre}${novedades.marca(c.id)}</span>
  <small>${icono(ORIGENES[c.origen][1], 12)}${c.origen === 'regalada' ? `Regalo de ${gente.nombreDe(c.de)}` : ORIGENES[c.origen][0]}</small></a>`;

// Desde el inicio: las primeras fotos, ya en memoria para cuando se abra.
export const preparar = () => adelantar(elegidas(datos.todo()?.cartas ?? []).slice(0, 4).map((c) => c.foto_url), anchoRejilla());

export function montar(raiz) {
  const ancho = pc.matches; // en el PC los filtros estan siempre a la vista
  pintar(raiz, html`<div class="pagina crt-pag">${cabecera('')}
    <section class="panel crt-prog" hidden></section>
    <div class="crt-tit" hidden><h2 class="etiqueta"></h2><a class="crt-ir" href="#/cartas/creadas">Mis cartas creadas${icono('adelante', 12)}</a></div>
    <button class="crt-filtros" aria-haspopup="dialog" hidden></button>
    <div class="crt-rejilla" hidden></div><p class="vacio"></p></div>${ancho && html`<aside class="crt-panel-filtros crt-hoja-filtros" aria-label="Filtros">${camposFiltros()}<button class="boton secundario" data-quitar>Restablecer</button></aside>`}`);
  raiz.classList.toggle('crt-con-filtros', ancho);
  const $ = (q) => raiz.querySelector(q), $rejilla = $('.crt-rejilla'), $vacio = $('.vacio');
  const prog = hueco($('.crt-prog')), boton = hueco($('.crt-filtros')), titulo = hueco($('.crt-tit h2'));
  const controles = raiz.querySelectorAll('.crt-prog, .crt-filtros, .crt-tit');
  const rejilla = porLotes($rejilla, { plantilla: enRejilla, ...(ancho ? { lote: 24, paso: 14 } : { lote: 6 }) });
  let primera = true, bajadas = null;
  // El boton dice que hay puesto; el punto, si algo no esta como de entrada.
  function mandos() {
    const orden = ORDENES.find(([id]) => id === pref.orden);
    const puesto = [plano(busca) && `\u00ab${busca.trim()}\u00bb`, pref.origen !== 'todas' && nombreOrigen(), pref.rareza !== 'todas' && RAREZAS[pref.rareza].nombre, deEntrada() ? null : `${orden[1]}, ${pref.desc ? 'descendente' : 'ascendente'}`].filter(Boolean);
    boton(html`${FILTRAR}<span>Filtros</span>${puesto.length > 0 && html`<i aria-hidden="true">${puesto.length}</i>`}<small>${puesto.join(' · ')}</small>`);
    $('.crt-filtros').classList.toggle('activo', !!puesto.length);
  }
  mandos();
  let hoja = null, otra = false; // filtro u orden recien cambiados
  const vista = conEstado(raiz, (e, fallo) => {
    if (!e) { $vacio.textContent = fallo ?? 'Cargando…'; return; }
    const l = elegidas(e.cartas);
    if (primera) adelantar(l.slice(0, 4).map((c) => c.foto_url), anchoRejilla());
    const filtrada = plano(busca) || pref.origen !== 'todas' || pref.rareza !== 'todas', { tengo, total, faltan, casi } = datos.cuenta();
    prog(html`<div><span>${!total ? 'Aún no hay cartas' : faltan ? `${faltan} por descubrir` : 'Las tienes todas'}</span><span class="crt-num">${tengo} / ${total}</span></div>
      <div class="crt-via"><i style="width:${total ? (tengo / total) * 100 : 0}%"></i></div>
      ${casi > 0 && html`<div><a class="crt-ir" href="#/cartas/casi">${casi === 1 ? '1 casi encontrada' : `${casi} casi encontradas`}${icono('adelante', 12)}</a></div>`}`);
    titulo(html`${pref.origen === 'todas' ? 'Tu colección' : nombreOrigen()} · ${l.length}`);
    $rejilla.hidden = !l.length; $vacio.hidden = !!l.length;
    $vacio.textContent = plano(busca) ? 'No tienes ninguna carta así con estos filtros.' : filtrada ? 'No hay ninguna con estos filtros.' : 'Todavía no tienes cartas. Prueba palabras en Descubrir o crea la primera con el botón de arriba.';
    rejilla.poner(l, otra);
    if (primera) { primera = false; controles.forEach((x) => { x.hidden = false; }); }
    if (e.cartas !== bajadas) { bajadas = e.cartas; guardarTodas(e.cartas.map((c) => c.foto_url), anchoRejilla()); }
  });
  const cambiar = (cambios) => { Object.assign(pref, cambios); guardar(); mandos(); otra = true; vista.ver(); otra = false; };
  if (ancho) enlazarFiltros(raiz.querySelector('.crt-panel-filtros'), cambiar);
  const pulsar = (ev) => { if (ev.target.closest('.crt-filtros')) hoja = hojaFiltros(cambiar, () => { hoja = null; }); };
  raiz.addEventListener('click', pulsar);
  return () => { raiz.removeEventListener('click', pulsar); raiz.classList.remove('crt-con-filtros'); hoja?.cerrar(); rejilla.fin(); vista.fin(); };
}
// Rareza, origen y orden. Se aplican al momento, con la hoja abierta.
function camposFiltros() {
  const opcion = (grupo, id, dentro) => html`<button data-g="${grupo}" data-v="${id}">${dentro}</button>`;
  return html`<h2>Filtros</h2>
    <input type="search" class="crt-buscar" data-busca value="${busca}" placeholder="Buscar por nombre" aria-label="Buscar por nombre entre tus cartas" maxlength="60" autocomplete="off" spellcheck="false" enterkeyhint="search">
    <h3 class="etiqueta">Rareza</h3><div class="crt-chips" role="group" aria-label="Rareza">${opcion('rareza', 'todas', 'Todas')}${PESO.map((r) => opcion('rareza', r, html`${gema(r)}${RAREZAS[r].nombre}`))}</div>
    <h3 class="etiqueta">Origen</h3><div class="crt-chips" role="group" aria-label="Origen">${FILTROS.map(([id, n, i]) => opcion('origen', id, html`${i && icono(i, 14)}${n}`))}</div>
    <h3 class="etiqueta">Ordenar por</h3><div class="crt-chips" role="group" aria-label="Ordenar por">${ORDENES.map(([id, n]) => opcion('orden', id, n))}</div>
    <div class="crt-chips" role="group" aria-label="Sentido">${opcion('desc', '', html`${flecha(false)}Ascendente`)}${opcion('desc', '1', html`${flecha(true)}Descendente`)}</div>`;
}
function hojaFiltros(cambiar, alCerrar) {
  const el = crear(html`<div class="velo"><section class="hoja crt-hoja-filtros" role="dialog" aria-modal="true" aria-label="Filtros">${camposFiltros()}
    <div class="crt-dos"><button class="boton secundario" data-quitar>Restablecer</button><button class="boton principal" data-listo>Listo</button></div></section></div>`);
  const capa = abrirCapa(el, alCerrar);
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-listo]')) capa.cerrar(); });
  enlazarFiltros(el, cambiar);
  el.querySelector('[data-listo]').focus({ preventScroll: true });
  return capa;
}
function enlazarFiltros(el, cambiar) {
  const marcar = () => {
    el.querySelectorAll('[data-g]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === (b.dataset.g === 'desc' ? (pref.desc ? '1' : '') : pref[b.dataset.g]))));
    el.querySelector('[data-quitar]').disabled = !busca && deEntrada() && pref.origen === 'todas' && pref.rareza === 'todas';
  };
  marcar();
  const campo = el.querySelector('[data-busca]');
  campo.addEventListener('input', () => { busca = campo.value; cambiar({}); marcar(); });
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') campo.blur(); });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-g]');
    if (e.target.closest('[data-quitar]')) { busca = campo.value = ''; cambiar({ ...DE_ENTRADA }); }
    else if (b) {
      const { g, v } = b.dataset;
      cambiar(g === 'desc' ? { desc: !!v } : g === 'orden' ? { orden: v, desc: ORDENES.find(([id]) => id === v)[3] } : { [g]: v });
    } else return;
    marcar();
  });
}

export function montarCasi(raiz, id = null) {
  if (id) return montarUnaCasi(raiz, id);
  const p = pantallaLista(raiz, html`${sub('Casi encontradas')}
    <p class="suave">Cartas de las que acertaste parte de las claves, con las palabras que contaron. Toca una para buscarlas en Descubrir; mantenla pulsada para verla.</p>`, 'crt-medias', {
    plantilla: (c) => html`<a class="panel crt-casi-it" href="#/cartas/casi/${c.id}" data-casi="${c.id}" aria-label="Buscar ${c.palabras} en Descubrir">
        <span class="crt-velada-ir">${velada(c)}</span>${palabrasCasi(c)}<small>${hace(c.fecha)}</small></a>` });
  const vista = conEstado(raiz, (e, fallo) => p.poner(!e ? cargando(fallo) : !e.casi.length && html`<p class="vacio">No tienes ninguna a medias.</p>`, e?.casi ?? []));
  const buscar = (c) => { datos.busqueda.texto = c.palabras; datos.busqueda.resultado = null; irAPestana('#/cartas/descubrir', '#/cartas'); };
  const quitar = casiPulsables(raiz, buscar);
  const pulsar = (ev) => { if (ev.target.closest('[data-volver]')) atras('#/cartas', '#/cartas'); };
  raiz.addEventListener('click', pulsar);
  return () => { raiz.removeEventListener('click', pulsar); quitar(); p.fin(); vista.fin(); };
}

// Una carta a medias, en grande: su fraccion, las palabras que usaste y reintentar.
function montarUnaCasi(raiz, id) {
  const todo = hueco(raiz);
  const vista = conEstado(raiz, (e, fallo) => {
    const c = e?.casi.find((x) => x.id === id);
    todo(html`<div class="pagina crt-pag">${sub('Casi encontrada')}
    ${!e ? cargando(fallo) : !c ? html`<p class="vacio">Esta carta ya no está a medias: o la tienes o ha desaparecido.</p>` : html`
      <div class="crt-casi-una">${velada(c)}</div>
      <div class="panel crt-casi-dato"><span class="etiqueta">Palabras que contaron</span>${palabrasCasi(c)}<small>${hace(c.fecha)} · ${c.aciertos} de ${c.necesarias} ${c.necesarias === 1 ? 'clave' : 'claves'} · ${RAREZAS[c.rareza].nombre}</small></div>
      <p class="suave">Hay que acertar todas las claves en la misma búsqueda. Prueba otras palabras junto a las que ya acertaste.</p>
      <button class="boton principal" data-r="${c.id}">${icono('reiniciar', 16)}Reintentar con estas palabras</button>`}</div>`);
  });
  const pulsar = (ev) => {
    if (ev.target.closest('[data-volver]')) return atras('#/cartas', '#/cartas');
    const b = ev.target.closest('[data-r]');
    if (!b) return;
    datos.busqueda.texto = datos.todo().casi.find((c) => c.id === b.dataset.r).palabras;
    datos.busqueda.resultado = null;
    irAPestana('#/cartas/descubrir', '#/cartas');
  };
  raiz.addEventListener('click', pulsar);
  return () => { raiz.removeEventListener('click', pulsar); vista.fin(); };
}

export function montarCreadas(raiz) {
  let est = null, error = null;
  const tienen = (s) => s.la_tienen ?? 0; // sin contarme, por cualquier via
  const p = pantallaLista(raiz, sub('Mis cartas creadas'), 'crt-creadas', {
    clave: ([c]) => c.id,
    plantilla: ([c, s]) => html`<a class="panel crt-creada r-${c.rareza}" href="#/cartas/${c.id}">${anverso(c, { ancho: anchoFoto(ANCHO_CREADA) })}<div>
        <div class="crt-tit"><span>${gema(c.rareza)}${RAREZAS[c.rareza].nombre}</span>${c.comunitaria && html`<em>Comunitaria</em>`}</div><strong>${c.nombre}</strong>
        <p>${tienen(s) === 1 ? 'La tiene' : 'La tienen'} <b>${tienen(s)}</b> · <b>${s.a_medias}</b> a medias</p>
        ${!c.descubierta_en && s.dias_para_pistas === 0 && html`<small>Puede salir en pistas</small>`}</div></a>` });
  const vista = conEstado(raiz, (e, fallo) => {
    const l = e && est?.map((s) => [datos.una(s.id), s]).filter(([c]) => c);
    creadasAhora = l ? l.map(([c]) => c.id) : [];
    const suma = (k) => l.reduce((n, [, s]) => n + s[k], 0);
    p.poner(!l ? cargando(error ?? fallo) : html`
      <section class="panel crt-tres"><span><b>${datos.cuenta().creadas}</b>creadas</span><span><b>${l.reduce((n, [, s]) => n + tienen(s), 0)}</b>la tienen</span><span><b>${suma('a_medias')}</b>a medias</span></section>
      ${!l.length && html`<p class="vacio">Todavía no has creado ninguna.</p><a class="boton principal" href="#/cartas/nueva">${icono('mas', 18)}Crear carta</a><a class="boton secundario" href="#/cartas/rapido">${icono('rayo', 16)}Modo rápido</a>`}`, l ?? []);
  });
  const cargar = () => datos.creadas().then((r) => { est = r; vista.ver(); }, (x) => { error = mensaje(x); vista.ver(); });
  cargar();
  const baja = datos.enDirecto(cargar);
  const pulsar = (ev) => { if (ev.target.closest('[data-volver]')) atras('#/cartas', '#/cartas'); };
  raiz.addEventListener('click', pulsar);
  return () => { raiz.removeEventListener('click', pulsar); baja(); p.fin(); vista.fin(); };
}
