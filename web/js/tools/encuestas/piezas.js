// Piezas de Encuestas: iconos, cabeceras, fechas y el monton de caras.
import { html, crudo, crear } from '../../core/html.js';
import { persona, iniciales, miniatura, anchoPara, colorVivo, nombreDe } from '../../core/gente.js';
import { miId } from '../../core/nube.js';
import { hora } from '../../core/ui.js';
import { botonVolver } from '../../core/volver.js';
import * as datos from './datos.js';

export const COLORES = ['#FF6B4A', '#5B8CFF', '#FFD23F', '#3DDC97', '#FF85C0', '#A685FF', '#3CC8E8', '#FFA43A', '#C2F03A', '#FF5E7E'];
const I = {
  mas: '<path d="M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z"/>',
  pega: '<path d="M12 2a10 10 0 0 1 10 10c0 .6 0 1.2-.2 1.8H17a3.2 3.2 0 0 0-3.2 3.2v4.8c-.6.1-1.2.2-1.8.2A10 10 0 0 1 12 2z"/><path d="M15.6 21.4V17a1.4 1.4 0 0 1 1.4-1.4h4.4a10 10 0 0 1-5.8 5.8z"/>',
  cara: '<path fill-rule="evenodd" d="M12 2a10 10 0 0 1 9.8 12H17a3 3 0 0 0-3 3v4.8A10 10 0 1 1 12 2zM8.6 8a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zm6.8 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM7.4 13.4a4.8 4.8 0 0 0 7.2 2.4l-1-1.6a2.9 2.9 0 0 1-4.4-1.5z"/><path d="M15.8 21.6V17a1.2 1.2 0 0 1 1.2-1.2h4.6a10 10 0 0 1-5.8 5.8z"/>',
  hecho: '<path d="M9.4 15.6 5.2 11.4l-2 2 6.2 6.2L20.8 8.2l-2-2z"/>',
  oculto: '<path fill-rule="evenodd" d="M3.6 2.2 21.8 20.4l-1.6 1.6-3.4-3.4A10.6 10.6 0 0 1 12 19.8C6.6 19.8 3.2 15 2 12.6a15 15 0 0 1 4-4.8L2 3.8zM12 5.4c5.4 0 8.8 4.8 10 7.2a14.8 14.8 0 0 1-2.8 3.8L8.4 5.8A11 11 0 0 1 12 5.4z"/>',
  corona: '<path d="M3 7.5 7.6 11 12 4.2l4.4 6.8L21 7.5l-1.8 10H4.8z"/><rect x="4.8" y="18.8" width="14.4" height="2.4" rx="1.2"/>',
  puntos: '<circle cx="5" cy="12" r="2.4"/><circle cx="12" cy="12" r="2.4"/><circle cx="19" cy="12" r="2.4"/>',
  una: '<circle cx="12" cy="12" r="9"/>',
  gente: '<circle cx="9" cy="8" r="3.6"/><path d="M2 19.5c.4-4 3.2-6.2 7-6.2s6.6 2.2 7 6.2z"/><circle cx="16.6" cy="7.4" r="2.9"/><path d="M17.6 19.5c-.2-2.6-1.2-4.6-2.8-5.8 3.8-.8 6.8 1.2 7.2 5.8z"/>',
  varias: '<rect x="3" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="3" y="13" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13" width="7.5" height="7.5" rx="2" opacity=".35"/>',
  directo: '<circle cx="12" cy="12" r="5"/><path d="M4.4 5.6 6 7.2a6.8 6.8 0 0 0 0 9.6l-1.6 1.6a9 9 0 0 1 0-12.8zm15.2 0a9 9 0 0 1 0 12.8L18 16.8a6.8 6.8 0 0 0 0-9.6z"/>',
  candado: '<path fill-rule="evenodd" d="M7.5 10V7.6a4.5 4.5 0 0 1 9 0V10h.5A2 2 0 0 1 19 12v7.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2zm2.3 0h4.4V7.6a2.2 2.2 0 0 0-4.4 0z"/>',
  ruleta: '<path d="M12 4a8 8 0 0 1 7.3 4.8H22l-3.8 4.8-3.8-4.8h2.4A5.8 5.8 0 1 0 17.6 14l2.1.8A8 8 0 1 1 12 4z"/>',
  antifaz: '<path fill-rule="evenodd" d="M2 8.4C2 6.6 3.6 5.4 5.4 5.8c2.2.5 4.4.8 6.6.8s4.4-.3 6.6-.8C20.4 5.4 22 6.6 22 8.4v2.2c0 4.6-3 8-6.4 8-1.6 0-2.6-1-3.6-2.6-1 1.6-2 2.6-3.6 2.6C5 18.6 2 15.2 2 10.6zm4.6 1.8a2.2 2.2 0 0 0 0 .8c.6 1 1.6 1.4 2.6 1.2.6-.2.9-.6.8-1.2-1-.8-2.4-1.1-3.4-.8zm10.8 0c-1-.3-2.4 0-3.4.8-.1.6.2 1 .8 1.2 1 .2 2-.2 2.6-1.2a2.2 2.2 0 0 0 0-.8z"/>',
  cerrar: '<path d="M6.2 4.4 12 10.2l5.8-5.8 1.8 1.8-5.8 5.8 5.8 5.8-1.8 1.8-5.8-5.8-5.8 5.8-1.8-1.8 5.8-5.8-5.8-5.8z"/>',
  abajo: '<path d="M5.6 8.4 12 14.8l6.4-6.4 1.8 1.8L12 18.4l-8.2-8.2z"/>',
  dia: '<path fill-rule="evenodd" d="M7 2h2.4v2h5.2V2H17v2h1.6A2.4 2.4 0 0 1 21 6.4v12.2a2.4 2.4 0 0 1-2.4 2.4H5.4A2.4 2.4 0 0 1 3 18.6V6.4A2.4 2.4 0 0 1 5.4 4H7zM5.4 9.6v9h13.2v-9z"/>',
  editar: '<path d="M15.2 3.6a2 2 0 0 1 2.8 0l2.4 2.4a2 2 0 0 1 0 2.8L9.6 19.6 3.4 21l1.4-6.2z"/>',
  parar: '<rect x="5" y="5" width="14" height="14" rx="3"/>',
  borrar: '<path d="M9 2.6h6l.8 1.8H20v2.6H4V4.4h4.2zM5.4 8.4h13.2l-1 11.4a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8z"/>',
  foto: '<path fill-rule="evenodd" d="M8.5 4h7l1.5 2.5h3A2 2 0 0 1 22 8.5V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2h3zM12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>',
};
export const icono = (id, t = 20) => crudo(`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${I[id]}</svg>`);

export const redondo = (que, ic, nombre, clase = '') => html`<button type="button" class="en-redondo ${clase}" data-x="${que}" aria-label="${nombre}">${icono(ic, 20)}</button>`;
export const cabecera = (titulo = '', extra = '') => html`<header class="en-cab">${botonVolver()}<b>${titulo}</b>${extra || html`<i></i>`}</header>`;
export const ficha = (ic, texto, clase = '') => html`<span class="en-ficha ${clase}">${ic && icono(ic, 14)}${texto}</span>`;
export const votos = (n) => (n === 1 ? '1 voto' : `${n} votos`);
export const juntar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
export const texto = (o) => (o.u ? persona(o.u)?.nombre ?? o.t : o.t);

// Fechas: "hoy 23:00", "mañana 23:00", "el viernes", "el 3 de enero".
const DIA = 864e5, cero = (f) => new Date(f).setHours(0, 0, 0, 0);
export function cuando(f, conHora = false) {
  const n = Math.round((cero(f) - cero(Date.now())) / DIA), h = hora(f);
  if (n === 0) return `hoy ${h}`;
  if (n === 1) return `mañana ${h}`;
  if (n === -1) return `ayer ${h}`;
  const d = new Date(f), t = n > 1 && n < 7 ? `el ${d.toLocaleDateString('es-ES', { weekday: 'long' })}` : `el ${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) })}`;
  return conHora ? `${t}, ${h}` : t;
}
export const cierre = (e, conHora) => (datos.cerrada(e) ? `cerrada ${cuando(e.cerrada_en ?? e.cierra_en, conHora)}` : e.cierra_en ? `cierra ${cuando(e.cierra_en, conHora)}` : 'sin fecha');

// Quien va en cabeza: { ids, n }, o null si no hay votos a la vista.
export function cabeza(e) {
  if (!e.ve) return null;
  const n = Math.max(...e.opciones.map((o) => o.n ?? 0));
  return n > 0 ? { n, ids: e.opciones.filter((o) => o.n === n).map((o) => o.id) } : null;
}
export const ganadora = (e) => { const c = cabeza(e); return e.desempate?.gana ?? (c?.ids.length === 1 ? c.ids[0] : null); };

// Caras ---------------------------------------------------------------------------------------------------------------------
export function dentro(u, t = 54) {
  const p = persona(u);
  return html`<span class="en-foto" style="background:${colorVivo(u ?? '')}">${p?.foto_url ? html`<img src="${miniatura(p.foto_url, anchoPara(t))}" alt="" decoding="async">` : html`<b>${iniciales(p?.nombre)}</b>`}</span>`;
}
export const cara = (u, t = 28) => html`<span class="en-cara" style="--t:${t}px" ${u ? html`title="${nombreDe(u)}"` : ''}>${u ? dentro(u, t) : crudo('<span class="en-foto bola"></span>')}</span>`;

// Siempre el mismo giro para cada persona: el monton no baila al llegar votos.
const azar = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return (h >>> 0) / 2 ** 32; };
// Tamano y sitio de n caras en un monton: filas en piramide, mas pequenas segun se llena. Devuelve { t, ancho, alto, sitios }.
export function reparto(n, { ancho = 300, bajo = false } = {}) {
  let t = bajo ? (n <= 3 ? 34 : n <= 7 ? 30 : n <= 16 ? 26 : 23) : n <= 2 ? 54 : n <= 5 ? 50 : n <= 8 ? 46 : n <= 12 ? 42 : n <= 18 ? 38 : n <= 26 ? 33 : 28;
  const filas = n <= 2 ? 1 : n <= (bajo ? 22 : 7) ? 2 : n <= 32 || bajo ? 3 : 4, base = Math.ceil((n + (filas * (filas - 1)) / 2) / filas), PASO = 0.62, SUBE = 0.46;
  const mide = (x) => x * (1 + PASO * (base - 1));
  t = Math.max(18, Math.min(t, t * (ancho / mide(t))));
  const alto = t * (1 + SUBE * (filas - 1)), sitios = [];
  for (let f = 0, q = n; f < filas && q > 0; f++) {
    const k = f === filas - 1 ? q : Math.min(q, base - f);
    for (let i = 0; i < k; i++) sitios.push({ x: t * PASO * (i + f / 2), y: alto - t - t * SUBE * f });
    q -= k;
  }
  return { t, ancho: Math.max(0, ...sitios.map((s) => s.x + t)), alto, sitios };
}
const LADO = 54; // todas miden lo mismo y se escalan: solo se anima "transform"
const poner = (s, t, giro, sx = 0, sy = 0) => `translate(${(s.x + sx + (t - LADO) / 2).toFixed(1)}px, ${(s.y + sy + (t - LADO) / 2).toFixed(1)}px) rotate(${giro.toFixed(1)}deg) scale(${(t / LADO).toFixed(3)})`;
// Pone las caras en "el". claves: ids de persona, o "b0", "b1"... en las anonimas. Las que ya estaban se mueven; las nuevas caen.
// Devuelve la cara de "mia", si esta.
export function monton(el, claves, { ancho, bajo = false, mia = null, animar = true } = {}) {
  const r = reparto(claves.length, { ancho, bajo }), hay = new Map([...el.children].filter((x) => !x.dataset.fuera).map((x) => [x.dataset.k, x]));
  el.style.width = `${Math.ceil(r.ancho)}px`; el.style.height = `${claves.length ? Math.ceil(r.alto) : 0}px`;
  const nuevas = claves.filter((k) => !hay.has(k)).length;
  claves.forEach((k, i) => {
    let x = hay.get(k);
    const nueva = !x, giro = (azar(k) - 0.5) * 24, j = r.t * 0.05, tr = poner(r.sitios[i], r.t, giro, (azar(`${k}x`) - 0.5) * j, (azar(`${k}y`) - 0.5) * j);
    if (nueva) { x = crear(html`<span class="en-pega" data-k="${k}">${k[0] === 'b' && k.length < 5 ? crudo('<span class="en-foto bola"></span>') : dentro(k)}</span>`); el.append(x); }
    hay.delete(k);
    x.classList.toggle('mia', k === mia);
    x.style.zIndex = i + 1; x.style.transform = tr;
    if (nueva && animar && nuevas < 7 && k !== mia) x.animate([{ opacity: 0, transform: `translateY(-22px) ${tr} scale(1.5)` }, { opacity: 1, transform: tr }], { duration: 260, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  });
  for (const x of hay.values()) x.remove();
  return mia && [...el.children].find((x) => x.dataset.k === mia);
}
export const claves = (e, o) => (e.anonima ? Array.from({ length: o.n ?? 0 }, (_, i) => `b${i}`) : o.q ?? []);
// Un monton que no se anima, para listas e inicio: solo HTML.
export function montoncito(l, t = 26, max = 9) {
  const ver = l.slice(0, max);
  return ver.length > 0 && html`<span class="en-fila" style="--t:${t}px">${ver.map((u) => html`<span class="en-cara${u === miId() ? ' mia' : ''}" style="transform:rotate(${Math.round((azar(u ?? Math.random()) - 0.5) * 22)}deg) translateY(${Math.round((azar(`${u}y`) - 0.5) * 6)}px)">${u && !/^b\d+$/.test(u) ? dentro(u, t) : crudo('<span class="en-foto bola"></span>')}</span>`)}${l.length > max && html`<small>+${l.length - max}</small>`}</span>`;
}
// Quienes han votado, para la tarjeta de la lista. Solo si se pueden ver.
export const quienes = (e) => (!e.ve ? [] : e.anonima ? Array.from({ length: e.n }, (_, i) => `b${i}`) : [...new Set(e.opciones.flatMap((o) => o.q ?? []))]);

// Hojas de abajo con el estilo de la herramienta.
export const hoja = (titulo, dentroDe, clase = '') => crear(html`<div class="velo en-velo"><section class="hoja en-hoja ${clase}" role="dialog" aria-modal="true" aria-label="${titulo}"><i class="en-asa"></i>${dentroDe}</section></div>`);
