// Tu coleccion, las cartas a medias y las que has creado.
import { html, pintar } from '../../core/html.js';
import { hace, fecha } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { icono, anverso, velada, gema, RAREZAS, ORIGENES } from './carta.js';
import { cabecera, sub, casiPulsables, palabrasCasi } from './piezas.js';
import { atras, irAPestana } from '../../core/rutas.js';
import { brillar } from './brillo.js';

const FILTROS = [['todas', 'Todas'], ['creada', 'Creadas', 'editar'], ['descubierta', 'Descubiertas', 'buscar'], ['regalada', 'Regaladas', 'regalo'], ['comunitaria', 'Comunitarias', 'grupo']];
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
const pref = { origen: 'todas', rareza: 'todas', orden: 'conseguida', desc: true };
try {
  const g = JSON.parse(localStorage.getItem(GUARDA)) ?? {};
  if (FILTROS.some(([id]) => id === g.origen)) pref.origen = g.origen;
  if (RAREZAS[g.rareza]) pref.rareza = g.rareza;
  if (ORDENES.some(([id]) => id === g.orden)) { pref.orden = g.orden; pref.desc = !!g.desc; }
} catch { /* sin almacenamiento */ }
const guardar = () => { try { localStorage.setItem(GUARDA, JSON.stringify(pref)); } catch { /* sin espacio */ } };
const entra = (c) => (pref.origen === 'todas' || c.origen === pref.origen || (pref.origen === 'comunitaria' && c.comunitaria))
  && (pref.rareza === 'todas' || c.rareza === pref.rareza);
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

// Pinta con los datos guardados y vuelve a pintar cuando llegan los nuevos.
export function conEstado(raiz, dibujar) {
  let vivo = true, fallo = null, antes = '';
  const ver = () => {
    if (!vivo) return;
    const s = String(dibujar(datos.todo(), fallo));
    if (s !== antes) { antes = s; const x = [...raiz.querySelectorAll('.crt-chips')].map((f) => f.scrollLeft); raiz.innerHTML = s; raiz.querySelectorAll('.crt-chips').forEach((f, i) => { if (x[i]) f.scrollLeft = x[i]; }); }
  };
  const bajas = [datos.alCambiar(ver), gente.alCambiar(ver), datos.enDirecto(() => {}), brillar(raiz)];
  ver();
  datos.cargarCache().then(ver);
  datos.refrescar().then(() => { fallo = null; ver(); }, (e) => { fallo = mensaje(e); ver(); });
  return { ver, fin: () => { vivo = false; bajas.forEach((f) => f()); } };
}
export const cargando = (fallo) => html`<p class="vacio">${fallo ?? 'Cargando…'}</p>`;

export function montar(raiz) {
  const vista = conEstado(raiz, (e, fallo) => {
    if (!e) return html`<div class="pagina crt-pag">${cabecera('')}${cargando(fallo)}</div>`;
    const l = elegidas(e.cartas), filtrada = pref.origen !== 'todas' || pref.rareza !== 'todas', faltan = Math.max(0, e.total - e.cartas.length);
    return html`<div class="pagina crt-pag">${cabecera('')}
      <section class="panel crt-prog"><div><span>${!e.total ? 'Aún no hay cartas' : faltan ? `${faltan} por descubrir` : 'Las tienes todas'}</span><span class="crt-num">${e.cartas.length} / ${e.total}</span></div>
        <div class="crt-via"><i style="width:${e.total ? (e.cartas.length / e.total) * 100 : 0}%"></i></div>
        ${e.casi.length > 0 && html`<div><a class="crt-ir" href="#/cartas/casi">${e.casi.length === 1 ? '1 casi encontrada' : `${e.casi.length} casi encontradas`}${icono('adelante', 12)}</a></div>`}</section>
      <div class="crt-chips" role="group" aria-label="Filtrar por origen">${FILTROS.map(([id, n, i]) => html`<button data-f="${id}" aria-pressed="${String(pref.origen === id)}">${i && icono(i, 14)}${n}</button>`)}</div>
      <div class="crt-chips" role="group" aria-label="Filtrar por rareza">${[['todas', 'Cualquier rareza'], ...PESO.map((r) => [r, RAREZAS[r].nombre])].map(([id, n]) => html`<button data-rareza="${id}" aria-pressed="${String(pref.rareza === id)}">${id !== 'todas' && gema(id)}${n}</button>`)}</div>
      <div class="crt-orden"><label><span>Ordenar por</span><select data-orden>${ORDENES.map(([id, n]) => html`<option value="${id}" ${id === pref.orden ? 'selected' : ''}>${n}</option>`)}</select></label>
        <button type="button" data-sentido aria-label="Orden ${pref.desc ? 'descendente' : 'ascendente'}. Cambiar">${pref.desc ? 'Desc.' : 'Asc.'}<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="${pref.desc ? 'M12 4v15M6 13l6 6 6-6' : 'M12 20V5M6 11l6-6 6 6'}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
      <div class="crt-tit"><h2 class="etiqueta">${pref.origen === 'todas' ? 'Tu colección' : FILTROS.find((f) => f[0] === pref.origen)[1]} · ${l.length}</h2><a class="crt-ir" href="#/cartas/creadas">Mis cartas creadas${icono('adelante', 12)}</a></div>
      ${l.length ? html`<div class="crt-rejilla">${l.map((c) => html`<a href="#/cartas/${c.id}">${anverso(c, { ancho: 480 })}<span>${c.nombre}</span>
          <small>${icono(ORIGENES[c.origen][1], 12)}${c.origen === 'regalada' ? `Regalo de ${gente.nombreDe(c.de)}` : ORIGENES[c.origen][0]}</small></a>`)}</div>`
        : html`<p class="vacio">${filtrada ? 'No hay ninguna con estos filtros.' : 'Todavía no tienes cartas. Prueba palabras en Descubrir o crea la primera con el botón de arriba.'}</p>`}</div>`;
  });
  const cambiar = (cambios, foco) => { Object.assign(pref, cambios); guardar(); vista.ver(); raiz.querySelector(foco)?.focus({ preventScroll: true }); };
  const pulsar = (ev) => {
    const b = ev.target.closest('[data-f],[data-rareza],[data-sentido]');
    if (!b) return;
    if (b.dataset.f) cambiar({ origen: b.dataset.f }, `[data-f="${b.dataset.f}"]`);
    else if (b.dataset.rareza) cambiar({ rareza: b.dataset.rareza }, `[data-rareza="${b.dataset.rareza}"]`);
    else cambiar({ desc: !pref.desc }, '[data-sentido]');
  };
  const elegir = (ev) => {
    const o = ev.target.matches('[data-orden]') && ORDENES.find(([id]) => id === ev.target.value);
    if (o) cambiar({ orden: o[0], desc: o[3] }, '[data-orden]');
  };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('change', elegir);
  return () => { raiz.removeEventListener('click', pulsar); raiz.removeEventListener('change', elegir); vista.fin(); };
}

export function montarCasi(raiz, id = null) {
  if (id) return montarUnaCasi(raiz, id);
  const vista = conEstado(raiz, (e, fallo) => html`<div class="pagina crt-pag">${sub('Casi encontradas')}
    <p class="suave">Cartas de las que acertaste parte de las claves, con las palabras que contaron. Toca una para buscarlas en Descubrir; mantenla pulsada para verla.</p>
    ${!e ? cargando(fallo) : !e.casi.length ? html`<p class="vacio">No tienes ninguna a medias.</p>`
      : html`<div class="crt-medias">${e.casi.map((c) => html`<a class="panel crt-casi-it" href="#/cartas/casi/${c.id}" data-casi="${c.id}" aria-label="Buscar ${c.palabras} en Descubrir">
        <span class="crt-velada-ir">${velada(c)}</span>${palabrasCasi(c)}<small>${hace(c.fecha)}</small></a>`)}</div>`}</div>`);
  const buscar = (c) => { datos.busqueda.texto = c.palabras; datos.busqueda.resultado = null; irAPestana('#/cartas/descubrir', '#/cartas'); };
  const quitar = casiPulsables(raiz, buscar);
  const pulsar = (ev) => { if (ev.target.closest('[data-volver]')) atras('#/cartas', '#/cartas'); };
  raiz.addEventListener('click', pulsar);
  return () => { raiz.removeEventListener('click', pulsar); quitar(); vista.fin(); };
}

// Una carta a medias, en grande: su fraccion, las palabras que usaste y reintentar.
function montarUnaCasi(raiz, id) {
  const vista = conEstado(raiz, (e, fallo) => {
    const c = e?.casi.find((x) => x.id === id);
    return html`<div class="pagina crt-pag">${sub('Casi encontrada')}
    ${!e ? cargando(fallo) : !c ? html`<p class="vacio">Esta carta ya no está a medias: o la tienes o ha desaparecido.</p>` : html`
      <div class="crt-casi-una">${velada(c)}</div>
      <div class="panel crt-casi-dato"><span class="etiqueta">Palabras que contaron</span>${palabrasCasi(c)}<small>${hace(c.fecha)} · ${c.aciertos} de ${c.necesarias} ${c.necesarias === 1 ? 'clave' : 'claves'} · ${RAREZAS[c.rareza].nombre}</small></div>
      <p class="suave">Hay que acertar todas las claves en la misma búsqueda. Prueba otras palabras junto a las que ya acertaste.</p>
      <button class="boton principal" data-r="${c.id}">${icono('reiniciar', 16)}Reintentar con estas palabras</button>`}</div>`;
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
  const nota = (c, s) => {
    if (c.comunitaria && c.descubierta_en) return `${gente.nombreDe(c.descubierta_por)} la desbloqueó para el grupo. ${fecha(c.descubierta_en)}.`;
    const reg = s.regaladas ? `Regalada a ${s.regaladas === 1 ? '1 persona, que no cuenta' : `${s.regaladas} personas, que no cuentan`}. ` : '';
    if (s.descubierta || c.descubierta_en) return reg;
    return `${reg}Nadie la ha encontrado. ${s.dias_para_pistas > 0 ? `Puede salir en el tablón de pistas dentro de ${s.dias_para_pistas} ${s.dias_para_pistas === 1 ? 'día' : 'días'}.` : 'Ya puede salir en el tablón de pistas.'}`;
  };
  const vista = conEstado(raiz, (e, fallo) => {
    const l = est?.map((s) => [e?.cartas.find((c) => c.id === s.id), s]).filter(([c]) => c);
    const suma = (k) => l.reduce((n, [, s]) => n + s[k], 0);
    return html`<div class="pagina crt-pag">${sub('Mis cartas creadas')}${!l ? cargando(error ?? fallo) : html`
      <section class="panel crt-tres"><span><b>${l.length}</b>creadas</span><span><b>${suma('descubierta')}</b>${suma('descubierta') === 1 ? 'descubrimiento' : 'descubrimientos'}</span><span><b>${suma('a_medias')}</b>a medias</span></section>
      <p class="suave">Solo cuentan los descubrimientos con claves; las cartas regaladas no suman.</p>
      ${l.map(([c, s]) => html`<a class="panel crt-creada r-${c.rareza}" href="#/cartas/${c.id}">${anverso(c, { ancho: 220 })}<div>
        <div class="crt-tit"><span>${gema(c.rareza)}${RAREZAS[c.rareza].nombre}</span>${c.comunitaria && html`<em>Comunitaria</em>`}</div><strong>${c.nombre}</strong>
        <p>${c.comunitaria && c.descubierta_en ? html`<b>Todos</b> la tienen` : html`<b>${s.descubierta}</b> la ${s.descubierta === 1 ? 'ha' : 'han'} descubierto <b>${s.a_medias}</b> a medias`}</p><p>${nota(c, s)}</p></div></a>`)}
      ${!l.length && html`<p class="vacio">Todavía no has creado ninguna.</p><a class="boton principal" href="#/cartas/nueva">${icono('mas', 18)}Crear carta</a><a class="boton secundario" href="#/cartas/rapido">${icono('rayo', 16)}Modo rápido</a>`}`}</div>`;
  });
  const cargar = () => datos.creadas().then((r) => { est = r; vista.ver(); }, (x) => { error = mensaje(x); vista.ver(); });
  cargar();
  const baja = datos.enDirecto(cargar);
  const pulsar = (ev) => { if (ev.target.closest('[data-volver]')) atras('#/cartas', '#/cartas'); };
  raiz.addEventListener('click', pulsar);
  return () => { raiz.removeEventListener('click', pulsar); baja(); vista.fin(); };
}
