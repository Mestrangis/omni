// Tu coleccion, las cartas a medias y las que has creado.
import { html, pintar } from '../../core/html.js';
import { hace, fecha } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { icono, anverso, velada, gema, RAREZAS, ORIGENES } from './carta.js';
import { cabecera, sub } from './piezas.js';
import { volver } from '../../app.js';
import { brillar } from './brillo.js';

const FILTROS = [['todas', 'Todas'], ['creada', 'Creadas', 'editar'], ['descubierta', 'Descubiertas', 'buscar'], ['regalada', 'Regaladas', 'regalo'], ['comunitaria', 'Comunitarias', 'grupo']];
let filtro = 'todas';
const entra = (c) => filtro === 'todas' || c.origen === filtro || (filtro === 'comunitaria' && c.comunitaria);
// La carta anterior o siguiente de la coleccion, con el filtro de ahora.
export function vecina(id, paso) {
  const l = datos.todo()?.cartas.filter(entra) ?? [], i = l.findIndex((c) => c.id === id);
  return i < 0 ? null : l[i + paso]?.id ?? null;
}

// Pinta con los datos guardados y vuelve a pintar cuando llegan los nuevos.
export function conEstado(raiz, dibujar) {
  let vivo = true, fallo = null, antes = '';
  const ver = () => {
    if (!vivo) return;
    const s = String(dibujar(datos.todo(), fallo));
    if (s !== antes) { antes = s; const x = raiz.querySelector('.crt-chips')?.scrollLeft; raiz.innerHTML = s; if (x) raiz.querySelector('.crt-chips').scrollLeft = x; }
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
    const l = e.cartas.filter(entra), faltan = Math.max(0, e.total - e.cartas.length);
    return html`<div class="pagina crt-pag">${cabecera('')}
      <section class="panel crt-prog"><div><span>${!e.total ? 'Aún no hay cartas' : faltan ? `${faltan} por descubrir` : 'Las tienes todas'}</span><span class="crt-num">${e.cartas.length} / ${e.total}</span></div>
        <div class="crt-via"><i style="width:${e.total ? (e.cartas.length / e.total) * 100 : 0}%"></i></div>
        ${e.casi.length > 0 && html`<div><a class="crt-ir" href="#/cartas/casi${e.casi.length === 1 ? `/${e.casi[0].id}` : ''}">${e.casi.length === 1 ? '1 casi encontrada' : `${e.casi.length} casi encontradas`}${icono('adelante', 12)}</a></div>`}</section>
      <div class="crt-chips" role="group" aria-label="Filtro">${FILTROS.map(([id, n, i]) => html`<button data-f="${id}" aria-pressed="${String(filtro === id)}">${i && icono(i, 14)}${n}</button>`)}</div>
      <div class="crt-tit"><h2 class="etiqueta">${filtro === 'todas' ? 'Tu colección' : FILTROS.find((f) => f[0] === filtro)[1]} · ${l.length}</h2><a class="crt-ir" href="#/cartas/creadas">Mis cartas creadas${icono('adelante', 12)}</a></div>
      ${l.length ? html`<div class="crt-rejilla">${l.map((c) => html`<a href="#/cartas/${c.id}">${anverso(c, { ancho: 480 })}<span>${c.nombre}</span>
          <small>${icono(ORIGENES[c.origen][1], 12)}${c.origen === 'regalada' ? `Regalo de ${gente.nombreDe(c.de)}` : ORIGENES[c.origen][0]}</small></a>`)}</div>`
        : html`<p class="vacio">${filtro !== 'todas' ? 'No hay ninguna aquí.' : 'Todavía no tienes cartas. Prueba palabras en Descubrir o crea la primera con el botón de arriba.'}</p>`}</div>`;
  });
  const pulsar = (ev) => { const b = ev.target.closest('[data-f]'); if (b) { filtro = b.dataset.f; vista.ver(); } };
  raiz.addEventListener('click', pulsar);
  return () => { raiz.removeEventListener('click', pulsar); vista.fin(); };
}

export function montarCasi(raiz, id = null) {
  if (id) return montarUnaCasi(raiz, id);
  const vista = conEstado(raiz, (e, fallo) => html`<div class="pagina crt-pag">${sub('Casi encontradas')}
    <p class="suave">Cartas de las que acertaste parte de las claves. El progreso no se acumula: hay que acertarlas en la misma búsqueda.</p>
    ${!e ? cargando(fallo) : !e.casi.length ? html`<p class="vacio">No tienes ninguna a medias.</p>`
      : html`<div class="crt-medias">${e.casi.map((c) => html`<article class="panel"><a class="crt-velada-ir" href="#/cartas/casi/${c.id}" aria-label="Ver esta carta a medias">${velada(c)}</a><p>con <b>${c.palabras}</b><small>${hace(c.fecha)}</small></p>
        <button class="boton secundario" data-r="${c.id}">${icono('reiniciar', 16)}Reintentar</button></article>`)}</div>`}</div>`);
  const pulsar = (ev) => {
    if (ev.target.closest('[data-volver]')) return volver('#/cartas');
    const b = ev.target.closest('[data-r]');
    if (!b) return;
    datos.busqueda.texto = datos.todo().casi.find((c) => c.id === b.dataset.r).palabras;
    datos.busqueda.resultado = null;
    location.hash = '#/cartas/descubrir';
  };
  raiz.addEventListener('click', pulsar);
  return () => { raiz.removeEventListener('click', pulsar); vista.fin(); };
}

// Una carta a medias, en grande: su fraccion, las palabras que usaste y reintentar.
function montarUnaCasi(raiz, id) {
  const vista = conEstado(raiz, (e, fallo) => {
    const c = e?.casi.find((x) => x.id === id);
    return html`<div class="pagina crt-pag">${sub('Casi encontrada')}
    ${!e ? cargando(fallo) : !c ? html`<p class="vacio">Esta carta ya no está a medias: o la tienes o ha desaparecido.</p>` : html`
      <div class="crt-casi-una">${velada(c)}</div>
      <div class="panel crt-casi-dato"><span class="etiqueta">Usaste</span><b>${c.palabras}</b><small>${hace(c.fecha)} · ${c.aciertos} de ${c.necesarias} ${c.necesarias === 1 ? 'clave' : 'claves'} · ${RAREZAS[c.rareza].nombre}</small></div>
      <p class="suave">Hay que acertar todas las claves en la misma búsqueda. Prueba otras palabras junto a las que ya acertaste.</p>
      <button class="boton principal" data-r="${c.id}">${icono('reiniciar', 16)}Reintentar con estas palabras</button>`}</div>`;
  });
  const pulsar = (ev) => {
    if (ev.target.closest('[data-volver]')) return volver('#/cartas/casi');
    const b = ev.target.closest('[data-r]');
    if (!b) return;
    datos.busqueda.texto = datos.todo().casi.find((c) => c.id === b.dataset.r).palabras;
    datos.busqueda.resultado = null;
    location.hash = '#/cartas/descubrir';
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
  const pulsar = (ev) => { if (ev.target.closest('[data-volver]')) volver('#/cartas'); };
  raiz.addEventListener('click', pulsar);
  return () => { raiz.removeEventListener('click', pulsar); baja(); vista.fin(); };
}
