// Coincidencias: con quien coincido mas en una plantilla, la comparacion con alguien y el desglose completo.
// El porcentaje y lo que se destaca vienen del servidor (tier_coincidencias); aqui solo se pinta. Diseno: design/putedex-afinidad.html.
import { html, pintar } from '../../core/html.js';
import * as gentes from '../../core/gente.js';
import { aviso } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { esperar } from '../../core/espera.js';
import { seguir } from '../../core/actividad.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, color, icono } from './piezas.js';

const nombre = (u) => gentes.nombreDe(u);
export const ruta = (id, u, todo) => `#/tierlists/${id}/coincidencias${u ? `/${u}` : ''}${todo ? '/todo' : ''}`;
// La letra de un nivel. Los nombres largos, en pequeno.
export const nivel = (n, t) => html`<b class="tc-n${n.nombre.length > 2 ? ' larga' : ''}" style="${color(n.color)};--n:${t}px" title="${n.nombre}"><span>${n.nombre}</span></b>`;
// La imagen de un elemento o, si no tiene, su nombre en grande sobre el color de su nivel (en lo muy pequeno, la inicial).
function imagen(e, n, ancho) {
  const url = datos.fotoEl(e), de = datos.nombreEl(e);
  return url ? html`<img src="${gentes.miniatura(url, gentes.anchoPara(ancho))}" alt="${de}" loading="lazy" decoding="async">`
    : html`<span class="tc-sin${ancho < 70 ? ' poco' : ''}" style="${color(n?.color ?? '#C9C6BC')}"><b>${ancho < 70 ? ([...de.trim()][0] ?? '?').toLocaleUpperCase('es') : de}</b></span>`;
}

// Lo que hace falta para pintar a esa persona: en que nivel esta cada elemento para mi y para ella.
export function mirar(d, u) {
  const niveles = new Map(d.niveles.map((n, i) => [n.id, { ...n, i }])), el = new Map(d.elementos.map((e) => [e.id, e])), yo = new Map(), suyo = new Map();
  for (const v of d.votos) if (v.u === miId()) yo.set(v.e, niveles.get(v.n)); else if (v.u === u) suyo.set(v.e, niveles.get(v.n));
  const juntos = d.elementos.filter((e) => yo.get(e.id) && suyo.get(e.id)), dif = (e) => Math.abs(yo.get(e.id).i - suyo.get(e.id).i);
  const orden = (a, b) => yo.get(a.id).i - yo.get(b.id).i;
  return { niveles, el, yo, suyo, juntos, iguales: juntos.filter((e) => !dif(e)).sort(orden), porUno: juntos.filter((e) => dif(e) === 1).sort(orden), distintos: juntos.filter((e) => dif(e) > 1).sort((a, b) => dif(b) - dif(a) || orden(a, b)) };
}

export const porcentaje = (x) => (x.pct == null ? '' : html`${x.pct}<small>%</small>`);
// La lista de gente. elegida: en el PC, a quien se esta mirando al lado.
export function gente(d, l, { ancho = false, elegida } = {}) {
  if (!l.length) return html`<p class="tl-vacio">Todavía no ha enviado su versión nadie más.</p>`;
  const fila = (x) => {
    const m = mirar(d, x.u);
    return html`${gentes.avatar(x.u, 54)}<span class="tc-quien"><b>${nombre(x.u)}</b>${x.faltan ? html`<small>${x.faltan === 1 ? 'Os falta 1 en común' : `Os faltan ${x.faltan} en común`}</small>`
      : html`<span class="tc-mini">${x.raras.filter((r) => m.el.has(r.e)).map((r) => imagen(m.el.get(r.e), m.yo.get(r.e), 34))}</span>`}</span>${!x.faltan && html`<strong>${porcentaje(x)}</strong>`}`;
  };
  return html`<h2 class="tc-titulo">Con quién coincides más</h2><div class="tc-gente">${l.map((x) => (x.faltan ? html`<div class="tc-persona poca">${fila(x)}</div>`
    : ancho ? html`<button type="button" class="tc-persona" data-con="${x.u}" aria-pressed="${String(x.u === elegida)}">${fila(x)}</button>` : html`<a class="tc-persona" href="${ruta(d.id, x.u)}">${fila(x)}</a>`))}</div>
    ${l.some((x) => !x.faltan) && html`<p class="tl-dato">Las imágenes son lo más raro en lo que coincidís. ${ancho ? 'Haz clic en' : 'Toca a'} alguien para compararte.</p>`}`;
}

// Lo que se dice del grupo en algo en lo que coincidimos. g y solo vienen vacios si hay menos de tres personas mas.
function delGrupo(m, r, corto) {
  const g = r.g && m.niveles.get(r.g);
  if (!g) return '';
  const igual = g.id === m.yo.get(r.e)?.id;
  return corto ? html`${r.solo && html`<em class="solo">Solo vosotros dos</em>`}<em>${igual ? 'El grupo, igual' : `El grupo: ${g.nombre}`}</em>`
    : `${r.solo ? 'Solo vosotros dos. ' : ''}${igual ? 'El grupo también lo pone ahí' : `El grupo lo pone en ${g.nombre}`}`;
}
export function comparacion(d, x, { ancho = false } = {}) {
  const m = mirar(d, x.u), raras = x.raras.filter((r) => m.el.has(r.e) && m.yo.has(r.e)), [una, ...otras] = raras, de = (e) => datos.nombreEl(m.el.get(e));
  const clavadas = x.clavadas.filter((e) => m.el.has(e) && m.yo.has(e)), pegan = x.pegan.filter((e) => m.el.has(e) && m.yo.has(e) && m.suyo.has(e)), grande = ancho ? 640 : 360;
  return html`<div class="tc-duo"><div>${gentes.avatar(miId(), ancho ? 112 : 92)}<span>Tú</span></div><h2>${porcentaje(x)}</h2><div>${gentes.avatar(x.u, ancho ? 112 : 92)}<span>${nombre(x.u)}</span></div></div>
    ${x.frase && html`<p class="tc-frase">${x.frase.replaceAll('{nombre}', nombre(x.u))}</p>`}
    ${una ? html`<section class="tc-bloque"><h3>${x.contra ? 'Contra todo el grupo' : 'Vuestras coincidencias más raras'}${x.contra ? html`<small>Casi nadie más lo ve como vosotros</small>` : una.g && html`<small>Lo que más divide al grupo, y ahí estáis de acuerdo</small>`}</h3>
      <div class="tc-raras n${raras.length}"><div class="tc-hero">${imagen(m.el.get(una.e), m.yo.get(una.e), grande)}<div class="tc-sobre">${nivel(m.yo.get(una.e), 54)}<div>${datos.fotoEl(m.el.get(una.e)) && de(una.e) && html`<h4>${de(una.e)}</h4>`}${una.g && html`<p>${delGrupo(m, una)}</p>`}</div></div></div>
        ${otras.length > 0 && html`<div class="tc-dos">${otras.map((r) => html`<div class="tc-media">${imagen(m.el.get(r.e), m.yo.get(r.e), 200)}<div>${nivel(m.yo.get(r.e), 28)}<span>${datos.fotoEl(m.el.get(r.e)) && de(r.e)}${delGrupo(m, r, true)}</span></div></div>`)}</div>`}</div></section>`
      : html`<section class="tc-bloque"><h3>No coincidís en nada<small>Ni un solo elemento en el mismo nivel</small></h3></section>`}
    ${clavadas.length > 0 && html`<section class="tc-bloque"><h3>También clavadas</h3><div class="tc-clavadas">${clavadas.map((e) => html`<div style="${color(m.yo.get(e).color)}">${imagen(m.el.get(e), m.yo.get(e), 90)}<i></i>${datos.fotoEl(m.el.get(e)) && de(e) && html`<span>${de(e)}</span>`}</div>`)}</div></section>`}
    ${pegan.length > 0 && html`<section class="tc-bloque"><h3>Donde os pegáis</h3><div class="tc-pegan">${pegan.map((e) => html`<div>${imagen(m.el.get(e), m.yo.get(e), 64)}<b class="tc-que">${de(e)}</b><div class="tc-ellos"><span>${gentes.avatar(miId(), 30)}${nivel(m.yo.get(e), 34)}</span><span>${gentes.avatar(x.u, 30)}${nivel(m.suyo.get(e), 34)}</span></div></div>`)}</div></section>`}
    <button type="button" class="tc-compartir" data-compartir="${x.u}">Compartir con ${nombre(x.u)}</button>
    ${ancho ? html`<section class="tc-bloque"><h3>Comparación completa</h3>${completa(d, x.u)}</section>` : html`<a class="tc-todo" href="${ruta(d.id, x.u, true)}">Ver la comparación completa</a>`}`;
}
export function completa(d, u) {
  const m = mirar(d, u), n = m.juntos.length;
  const grupo = (titulo, l) => l.length > 0 && html`<section><h3>${titulo}<i>${l.length}</i></h3>${l.map((e) => html`<div class="tc-fila">${imagen(e, m.yo.get(e.id), 50)}<span>${datos.nombreEl(e)}</span>${nivel(m.yo.get(e.id), 30)}${nivel(m.suyo.get(e.id), 30)}</div>`)}</section>`;
  return html`<div class="tc-cabeza"><span>${n === 1 ? '1 elemento que habéis puesto los dos' : `${n} elementos que habéis puesto los dos`}</span>${gentes.avatar(miId(), 30)}${gentes.avatar(u, 30)}</div>
    <div class="tc-completa">${grupo('Iguales', m.iguales)}${grupo('Por un nivel', m.porUno)}${grupo('Muy distintos', m.distintos)}</div>`;
}

// La imagen se prepara al abrir la comparacion: el iPhone solo deja compartir justo despues de tocar.
let lista = null;
function prepararImagen(d, x) {
  const clave = JSON.stringify([d.id, x, d.titulo, nombre(x.u), miId()]);
  if (lista?.clave !== clave) {
    const p = import('./coincidir-imagen.js').then((k) => k.dibujar(d, x));
    lista = { clave, p };
    p.catch(() => { if (lista?.p === p) lista = null; });
  }
  return lista.p;
}
export function preparar(d, x) { return setTimeout(() => prepararImagen(d, x).catch(console.warn), 900); }
let compartiendo = false;
export async function compartir(d, x) {
  if (compartiendo) return;
  compartiendo = true;
  try {
    const [blob, c] = await seguir(Promise.all([prepararImagen(d, x), import('../../core/compartir.js')]), 'imagen', 'hace');
    await c.compartirImagen(blob, 'coincidencias');
  } catch (e) { console.warn(e); aviso(mensaje(e)); } finally { compartiendo = false; }
}

// En el movil, la comparacion y el desglose van en su pantalla.
export function montar(raiz, id, u, todo = false) {
  let vivo = true, fallo = false, cargada = false, reloj = 0, puesto = '', fin = null;
  const dibujar = () => {
    if (!vivo) return;
    const d = datos.detalle(id), l = datos.coincidencias(id), x = l?.find((k) => k.u === u && !k.faltan);
    const boton = x && html`<button type="button" class="tl-redondo" data-compartir="${u}" aria-label="Compartir">${icono('compartir')}</button>`;
    const h = html`<div class="pagina tl tc">${cabecera(todo ? 'Comparación completa' : d?.titulo ?? 'Coincidencias', boton)}
      ${d && x ? (todo ? completa(d, u) : comparacion(d, x)) : fallo && !l ? html`<p class="tl-vacio">No se ha podido cargar. Comprueba la conexión.</p>` : cargada ? html`<p class="tl-vacio">Esta comparación ya no se puede ver.</p>` : esperar()}</div>`;
    if (String(h) === puesto) return;
    puesto = String(h);
    pintar(raiz, h);
    if (d && x) { clearTimeout(reloj); reloj = preparar(d, x); }
  };
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver(todo ? ruta(id, u) : ruta(id));
    const d = datos.detalle(id), x = datos.coincidencias(id)?.find((k) => k.u === u);
    if (e.target.closest('[data-compartir]') && d && x) compartir(d, x);
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache(id).then(() => Promise.all([datos.refrescarDetalle(id), datos.refrescarCoinciden(id)])).then(() => { cargada = true; if (vivo) fin = datos.seguirCoinciden(id); }).catch((e) => { console.warn(e); fallo = true; }).then(dibujar);
  const q = [() => fin?.(), datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(id)];
  return () => { vivo = false; clearTimeout(reloj); q.forEach((f) => f()); raiz.removeEventListener('click', pulsar); };
}
