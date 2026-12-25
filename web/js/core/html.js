// Plantillas que escapan todo por defecto.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapar = (v) => String(v).replace(/[&<>"']/g, (c) => ESC[c]);
class Crudo { constructor(t) { this.t = t; } toString() { return this.t; } }
export const crudo = (t) => new Crudo(t);
const valor = (v) =>
  v === null || v === undefined || v === false || v === true ? ''
    : v instanceof Crudo ? v.t : Array.isArray(v) ? v.map(valor).join('') : escapar(v);
export function html(t, ...v) {
  return new Crudo(t.reduce((s, p, i) => s + valor(v[i - 1]) + p));
}
let despues = null;
export const alPintar = (f) => { despues = f; }; // lo usa core/rueda.js
export function pintar(el, plantilla) { el.innerHTML = String(plantilla); despues?.(el); return el; }
export function crear(plantilla) {
  const t = document.createElement('template');
  t.innerHTML = String(plantilla).trim();
  return t.content.firstElementChild;
}
