// Calendario de las respuestas de fecha: dias, rejillas de mes y de ano, saltos rapidos y fecha escrita a mano.
import { html, pintar, crudo } from '../../core/html.js';
import { vibrar } from '../../core/ui.js';
import { icono, CIRCULO } from './piezas.js';

const dos = (n) => String(n).padStart(2, '0');
const iso = (d) => `${String(d.getFullYear()).padStart(4, '0')}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const de = (v) => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const mayus = (t) => t.replace(/^./, (x) => x.toUpperCase());
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const SALTOS = [['7d', '+1 semana'], ['1m', '+1 mes'], ['12m', '+1 año'], ['60m', '+5 años']];
const MIN = 1000, MAX = 9999, ANOS = 12;
const enAnos = (y) => Math.max(MIN, Math.min(MAX, y));

// "3/4/2031" -> "2031-04-03"; null si no es una fecha de verdad.
function leer(t) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim());
  if (!m || +m[3] < MIN) return null;
  const d = new Date(+m[3], m[2] - 1, +m[1], 12);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[1] ? iso(d) : null;
}
const escrita = (v) => { if (!v) return ''; const [y, m, d] = v.split('-'); return `${d}/${m}/${y}`; };
function sumar(v, salto) {
  const d = v ? de(v) : new Date(), n = parseInt(salto, 10);
  if (salto.endsWith('d')) d.setDate(d.getDate() + n);
  else {
    // El 31 mas un mes es el ultimo dia del mes siguiente, no el 1 del otro.
    const dia = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  return d.getFullYear() > MAX ? v : iso(d);
}

// Estado de un calendario: v (elegida), mes (a la vista), vista (dias, meses o anos), txt (lo que se esta escribiendo).
export const nuevo = (v = '') => ({ v: v ?? '', mes: v ? de(v) : new Date(), vista: 'dias', txt: null });
// Lo escrito no es una fecha: no se puede mandar.
export const malEscrita = (c) => !!c?.txt && !leer(c.txt);

function mesHtml(c) {
  const y = c.mes.getFullYear(), m = c.mes.getMonth(), base = Math.floor(y / ANOS) * ANOS;
  const flechas = { dias: ['Mes anterior', 'Mes siguiente'], meses: ['Año anterior', 'Año siguiente'], anos: ['Años anteriores', 'Años siguientes'] }[c.vista];
  const hoy = iso(new Date());
  let dentro;
  if (c.vista === 'meses') {
    dentro = html`<div class="pr-cal-rejilla">${MESES.map((n, i) => html`<button type="button" data-cmes="${i}" aria-pressed="${String(i === m)}">${n}</button>`)}</div>`;
  } else if (c.vista === 'anos') {
    dentro = html`<div class="pr-cal-rejilla">${Array.from({ length: ANOS }, (_, i) => base + i).map((a) => html`<button type="button" data-cano="${a}" aria-pressed="${String(a === y)}" ${a < MIN || a > MAX ? 'disabled' : ''}>${a}</button>`)}</div>`;
  } else {
    const hueco = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
    dentro = html`<div class="pr-dias">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => html`<span>${d}</span>`)}${crudo('<span></span>'.repeat(hueco))}
      ${Array.from({ length: n }, (_, i) => iso(new Date(y, m, i + 1))).map((d, i) => html`<button type="button" class="${d < hoy ? 'antes' : d === hoy ? 'hoy' : ''}" data-cdia="${d}" aria-pressed="${String(c.v === d)}">${i + 1}${c.v === d ? CIRCULO : ''}</button>`)}</div>`;
  }
  return html`<div class="pr-cal-cab"><button type="button" class="pr-cuadro" data-cir="-1" aria-label="${flechas[0]}">${icono('atras')}</button>
      <div><button type="button" data-cvista="meses" aria-pressed="${String(c.vista === 'meses')}" aria-label="Elegir mes: ${MESES[m]}">${MESES[m]}</button><button type="button" data-cvista="anos" aria-pressed="${String(c.vista === 'anos')}" aria-label="Elegir año: ${y}">${y}</button></div>
      <button type="button" class="pr-cuadro" data-cir="1" aria-label="${flechas[1]}">${icono('sigue')}</button></div>${dentro}`;
}
const dichoHtml = (c) => (c.v ? mayus(de(c.v).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) : '—');

export const plantilla = (c, nombre, resolver) => html`<div class="pr-cal" data-cal="${nombre}"><input type="hidden" name="${nombre}" value="${c.v}">
  <div class="pr-cal-mes">${mesHtml(c)}</div>
  <div class="pr-cal-saltos">${SALTOS.map(([s, n]) => html`<button type="button" data-csalto="${s}">${n}</button>`)}</div>
  <label class="pr-cal-escribe"><span>O escríbela</span><input class="pr-entrada" data-cescribe inputmode="numeric" autocomplete="off" maxlength="10" placeholder="dd/mm/aaaa" value="${c.txt ?? escrita(c.v)}"></label>
  <div class="pr-dicho"><span>${resolver ? 'Fue el' : 'Has dicho'}</span><b>${dichoHtml(c)}</b></div></div>`;

// Repinta solo este calendario (sin tocar lo que se esta escribiendo si "teclado").
function repintar(el, c, teclado) {
  pintar(el.querySelector('.pr-cal-mes'), mesHtml(c));
  el.querySelector('input[type=hidden]').value = c.v;
  el.querySelector('.pr-dicho b').textContent = dichoHtml(c);
  if (!teclado) el.querySelector('[data-cescribe]').value = c.txt ?? escrita(c.v);
}

// Un toque dentro de un calendario. estados: { nombre: estado }. Devuelve si era suyo.
export function pulsar(e, estados) {
  const el = e.target.closest('.pr-cal'), b = e.target.closest('.pr-cal button'), c = estados[el?.dataset.cal];
  if (!b || !c) return false;
  const d = b.dataset, y = c.mes.getFullYear(), m = c.mes.getMonth();
  const elegir = (v) => { c.v = v; c.txt = null; if (v) c.mes = de(v); vibrar(8); };
  if (d.cir) {
    const n = +d.cir;
    c.mes = c.vista === 'dias' ? new Date(y, m + n, 1) : new Date(enAnos(y + n * (c.vista === 'anos' ? ANOS : 1)), m, 1);
    if (c.mes.getFullYear() < MIN || c.mes.getFullYear() > MAX) c.mes = new Date(y, m, 1);
  } else if (d.cvista) c.vista = c.vista === d.cvista ? 'dias' : d.cvista;
  else if (d.cano) { c.mes = new Date(+d.cano, m, 1); c.vista = 'meses'; }
  else if (d.cmes) { c.mes = new Date(y, +d.cmes, 1); c.vista = 'dias'; }
  else if (d.csalto) { elegir(sumar(c.v, d.csalto)); c.vista = 'dias'; }
  else if (d.cdia) elegir(d.cdia);
  repintar(el, c, false);
  return true;
}
// Escribiendo: pone las barras solas y, en cuanto la fecha esta completa, la elige.
export function escribir(e, estados) {
  const i = e.target.closest('[data-cescribe]'), el = i?.closest('.pr-cal'), c = estados[el?.dataset.cal];
  if (!c) return false;
  let t = i.value.replace(/[.\-\s]/g, '/').replace(/[^\d/]/g, '').replace(/\/+/g, '/');
  const solo = /^\d{3,8}$/.exec(t); // pegada o escrita sin barras
  if (solo) t = [t.slice(0, 2), t.slice(2, 4), t.slice(4)].filter(Boolean).join('/');
  if (!e.inputType?.startsWith('delete') && /^(\d{2}|\d{1,2}\/\d{2})$/.test(t)) t += '/';
  if (t !== i.value) i.value = t;
  c.txt = t;
  const v = leer(t);
  c.v = v ?? '';
  if (v) { c.mes = de(v); c.vista = 'dias'; }
  repintar(el, c, true);
  return true;
}
