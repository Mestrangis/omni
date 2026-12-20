// Lo comun de Tier lists: cabecera, elementos, tablero, iconos y la hoja con lo que ha votado cada uno.
import { html, crudo, crear } from '../../core/html.js';
import { abrirCapa } from '../../core/ui.js';
import { avatar, nombreDe, miniatura, anchoPara, PALETA_PERSONAS } from '../../core/gente.js';
import { miId } from '../../core/nube.js';
import { botonVolver } from '../../core/volver.js';
import { icono as comun } from '../../core/iconos.js';
import * as datos from './datos.js';

// Iconos del diseno, en dos tonos.
const DOS = {
  comentarios: '<g opacity=".35"><path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></g><rect x="6" y="7" width="12" height="2.2" rx="1.1"/><rect x="6" y="11" width="8" height="2.2" rx="1.1"/>',
  camara: '<g opacity=".35"><path d="M4 6.5h16a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2z"/></g><path d="M8.5 4h7l1.5 2.5H7z"/><circle cx="12" cy="13" r="4"/>',
  imagen: '<g opacity=".35"><rect x="2" y="3" width="20" height="18" rx="3"/></g><path d="M4.5 18.5 9.5 12l3 3.6 2.5-3 4.5 5.9z"/><circle cx="8" cy="8" r="2"/>',
  gente: '<g opacity=".35"><circle cx="17" cy="8.5" r="3.2"/><path d="M14 20.5c0-3.6 1.7-6 4.5-6s4.500 2.400 4.500 6z"/></g><circle cx="9" cy="8" r="4"/><path d="M1.500 21c0-4.200 3.300-7 7.500-7s7.500 2.800 7.500 7z"/>',
  llama: '<g opacity=".35"><path d="M12 2c1 3.500 6 6 6 11.500A6 6 0 0 1 6 13.500c0-2.600 1.400-4.200 2.600-5.300.2 1.800 1 3 2.200 3.300C10.300 8 11 4.500 12 2z"/></g><path d="M12 12c.6 1.600 3 2.700 3 5a3 3 0 0 1-6 0c0-1.300.7-2.100 1.300-2.600.1.900.5 1.400 1.100 1.600-.2-1.600.2-3.200.6-4z"/>',
  elemento: '<g opacity=".35"><rect x="9.500" y="3" width="12" height="5" rx="1.300"/><rect x="9.500" y="16" width="7" height="5" rx="1.300"/></g><rect x="2.500" y="3" width="5" height="5" rx="1.300"/><rect x="2.500" y="9.500" width="5" height="5" rx="1.300"/><rect x="9.500" y="9.500" width="9.500" height="5" rx="1.300"/><rect x="2.500" y="16" width="5" height="5" rx="1.300"/>',
  asa: '<circle cx="9" cy="6" r="1.700"/><circle cx="15" cy="6" r="1.700"/><circle cx="9" cy="12" r="1.700"/><circle cx="15" cy="12" r="1.700"/><circle cx="9" cy="18" r="1.700"/><circle cx="15" cy="18" r="1.700"/>',
  mas: '<path d="M10.500 4h3v6.500H20v3h-6.500V20h-3v-6.500H4v-3h6.500z"/>',
  equis: '<path d="M6.100 4 12 9.900 17.900 4 20 6.100 14.100 12 20 17.900 17.900 20 12 14.100 6.100 20 4 17.900 9.900 12 4 6.100z"/>',
  lapiz: '<path d="M15.500 3.500l5 5L9 20H4v-5z"/>',
  enviar: '<path d="M8.500 3.500 17 12l-8.500 8.500-2.100-2.100 6.400-6.400-6.400-6.400z"/>',
  candado: '<g opacity=".35"><path d="M7 10V7.500a5 5 0 0 1 10 0V10h-2.600V7.500a2.400 2.400 0 0 0-4.800 0V10z"/></g><rect x="4" y="10" width="16" height="11" rx="2.500"/>',
};
export const icono = (n, t = 18) => (DOS[n] ? crudo(`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${DOS[n]}</svg>`) : comun(n, t));

export const cabecera = (titulo, extra = '') => html`<header class="tl-cab">${botonVolver('')}<h1>${titulo}</h1>${extra || html`<span class="tl-hueco"></span>`}</header>`;
export const color = (c) => crudo(`--c:${c}`); // los colores vienen comprobados del servidor
export const letra = (n) => html`<span class="tl-letra${n.nombre.length > 3 ? ' larga' : ''}">${n.nombre}</span>`;
// En los tableros, debajo va el texto de la tier. Si no cabe se corta, y al tocarla se lee entero.
const letraTabla = (n) => (n.descripcion ? html`<button type="button" class="tl-letra con${n.nombre.length > 3 ? ' larga' : ''}" data-tier-texto="${n.id}" title="${n.descripcion}" aria-label="${n.nombre}: ${n.descripcion}"><b>${n.nombre}</b><small>${n.descripcion}</small></button>` : letra(n));
// Lo de dentro de los botones para mandar a una tier.
export const enBoton = (n) => html`${n.nombre}${n.descripcion && html`<span class="tl-txt">${n.descripcion}</span>`}`;
export const conTexto = (n) => `${n.nombre}${n.descripcion ? `: ${n.descripcion}` : ''}`;
export function hojaTier(n) {
  const el = hoja(`Tier ${n.nombre}`, html`<div class="tl-tier-entera" style="${color(n.color)}">${letra(n)}<p>${n.descripcion}</p></div>`), capa = abrirCapa(el);
  el.addEventListener('click', (x) => { if (x.target === el || x.target.closest('.tl-tirador')) capa.cerrar(); });
}
const huella = (s) => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);

// La foto a sangre; sin ella, un color fijo para ese nombre y su inicial.
export function foto(e, t = 52) {
  const n = datos.nombreEl(e), u = datos.fotoEl(e), url = e.blob ? e.foto_url : u && miniatura(u, anchoPara(t));
  return html`<span class="tl-foto" style="${crudo(`--p:${PALETA_PERSONAS[huella(e.usuario ?? n) % PALETA_PERSONAS.length]}`)}">${url ? html`<img src="${url}" alt="" loading="lazy" decoding="async">` : html`<i>${([...n.trim()][0] ?? '?').toLocaleUpperCase('es')}</i>`}</span>`;
}
// marca: lo que va en la esquina (la media o la flecha). dice: lo mismo, para quien no lo ve.
export const ficha = (e, { t = 52, marca, dice, polemico, atributo } = {}) => html`<button type="button" class="tl-el${polemico ? ' polemico' : ''}" ${atributo ?? html`data-el="${e.id}"`} style="${crudo(`--t:${t}px`)}"
  aria-label="${datos.nombreEl(e) || 'Sin nombre'}${dice ? `, ${dice}` : ''}${polemico ? ', polémico' : ''}">${foto(e, t)}${datos.nombreEl(e) && html`<b>${datos.nombreEl(e)}</b>`}${marca && html`<em>${marca}</em>`}${polemico && html`<u>!</u>`}</button>`;
export const fichita = (e, t = 24) => html`<span class="tl-el quieta" style="${crudo(`--t:${t}px`)}">${foto(e, t)}</span>`;
// de(nivel) -> las fichas de esa tier; vacio: lo que pone si no hay ninguna.
export const tablero = (niveles, de, vacio = '') => html`<div class="tl-tablero">${niveles.map((n) => { const l = de(n); return html`<div class="tl-nivel" style="${color(n.color)}">${letraTabla(n)}<div class="tl-zona" data-zona="${n.id}">${l}${!l.length && vacio && html`<small>${vacio}</small>`}</div></div>`; })}</div>`;
// Tamano de los elementos en las tres vistas. Se recuerda para cada usuario en este aparato (no hace falta el mismo en el movil y en el PC).
const TAMANOS = { p: ['Pequeño', 40, 9], m: ['Mediano', 54, 13], g: ['Grande', 78, 18] };
const claveTam = () => `tl-tamano-${miId()}`;
export const tamano = () => { let t; try { t = localStorage.getItem(claveTam()); } catch { /* sin almacenamiento */ } return TAMANOS[t] ? t : 'm'; };
export const ponerTamano = (t) => { try { localStorage.setItem(claveTam(), t); } catch { /* sin almacenamiento */ } };
export const pixeles = (t = tamano()) => Math.round(TAMANOS[t][1] * (innerWidth >= 1600 ? 1.9 : innerWidth >= 1024 ? 1.6 : innerWidth >= 900 ? 1.3 : 1));
export const tamanos = () => html`<div class="tl-linea"><small>Tamaño</small><div class="tl-tams" role="group" aria-label="Tamaño de los elementos">${Object.entries(TAMANOS).map(([k, [n, , l]]) => html`<button type="button" data-tam-a="${k}" aria-label="${n}" aria-pressed="${String(k === tamano())}" style="${crudo(`--l:${l}px`)}"><i></i></button>`)}</div></div>`;
// La tier que pide una tecla: su numero (1-9), su nombre, o su inicial si solo hay una que empiece asi.
export function tierDeTecla(niveles, tecla) {
  const k = tecla.toLocaleUpperCase('es'), como = (n) => n.nombre.toLocaleUpperCase('es');
  if (/^[1-9]$/.test(k)) return niveles[k - 1];
  if (k.length !== 1) return null;
  const inicial = niveles.filter((n) => como(n).startsWith(k));
  return niveles.find((n) => como(n) === k) ?? (inicial.length === 1 ? inicial[0] : null);
}
export const votosTexto = (n) => (n === 1 ? '1 voto' : `${n} votos`);
// Filas de colores con cuadraditos. n: cuantos he puesto en cada tier; si no he puesto ninguno, un dibujo fijo.
export function miniaturaTiers(niveles, t = 84) {
  const l = niveles.slice(0, 5), hay = l.some((n) => n.n), k = t / 84;
  return html`<span class="tl-mini" style="${crudo(`--t:${t}px;--k:${k}`)}" aria-hidden="true">${l.map((n, i) => html`<span style="${color(n.color)}"><i></i>${Array.from({ length: Math.min(4, hay ? n.n : [2, 4, 3, 2, 1][i]) }, () => html`<b></b>`)}</span>`)}</span>`;
}
export const hoja = (titulo, dentro) => crear(html`<div class="velo tl-velo"><section class="hoja tl-hoja" role="dialog" aria-modal="true" aria-label="${titulo}"><span class="tl-tirador"></span>${dentro}</section></div>`);

// La media de un elemento y que tier le ha dado cada uno.
export function detalleVotos(d, e) {
  const g = d.grupo.find((x) => x.elemento === e.id), votos = d.votos.filter((v) => v.e === e.id && datos.enviada(d, v.u));
  return html`<div class="tl-hoja-cab">${fichita(e, datos.nombreEl(e) ? 60 : 84)}<div>${datos.nombreEl(e) && html`<h2>${datos.nombreEl(e)}</h2>`}
      <span>${g ? `Media ${datos.decimal(g.media)} \u00b7 ${votosTexto(g.votos)}` : 'Nadie lo ha colocado todavía'}${g?.polemico && html`<em>Polémico</em>`}</span></div></div>
    <div class="tl-quienes">${d.niveles.map((n) => { const l = votos.filter((v) => v.n === n.id); return html`<div style="${color(n.color)}">${letra(n)}<span>${l.map((v) => html`<span class="tl-uno">${avatar(v.u, 28)}${v.u === miId() ? 'Tú' : nombreDe(v.u)}</span>`)}</span><b>${l.length || ''}</b></div>`; })}</div>
    <small>${d.niveles[0].nombre} vale ${d.niveles.length} y ${d.niveles.at(-1).nombre} vale 1. Polémico: los votos se separan más de ${datos.decimal(d.limite, 2)} de la media.</small>`;
}
export function hojaVotos(d, e) {
  const el = hoja(`Detalle de ${datos.nombreEl(e) || 'un elemento'}`, detalleVotos(d, e));
  const capa = abrirCapa(el);
  el.addEventListener('click', (x) => { if (x.target === el || x.target.closest('.tl-tirador')) capa.cerrar(); });
}
