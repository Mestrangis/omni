// Piezas de Capsulas: iconos, lacre, caras, manchas de color, fechas y cuentas atras.
import * as novedades from '../../core/novedades.js';
import { html, crudo } from '../../core/html.js';
import { aviso, dias } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { alCambiar as alCambiarGente, persona, nombreDe, colorDe, tintaSobre, iniciales, miniatura, anchoPara } from '../../core/gente.js';
import * as datos from './datos.js';

const P = {
  atras: '<path d="M15.500 3.500 7 12l8.500 8.500 2.100-2.100L11.200 12l6.400-6.400z"/>',
  mas: '<path d="M10.500 4h3v6.500H20v3h-6.500V20h-3v-6.500H4v-3h6.500z"/>',
  cerrar: '<path d="M5.500 3.400 12 9.900l6.500-6.500 2.100 2.100L14.100 12l6.500 6.500-2.100 2.100L12 14.100l-6.500 6.500-2.100-2.100L9.900 12 3.400 5.500z"/>',
  mensaje: '<path opacity=".35" d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><rect x="6" y="7" width="12" height="2.200" rx="1.100"/><rect x="6" y="11" width="8" height="2.200" rx="1.100"/>',
  fotos: '<rect opacity=".35" x="2" y="3" width="20" height="18" rx="3"/><path d="M4.500 18.500 9.500 12l3 3.600 2.500-3 4.500 5.900z"/><circle cx="8" cy="8" r="2"/>',
  prediccion: '<path opacity=".35" d="M12 2a7 7 0 0 1 4 12.700V17H8v-2.300A7 7 0 0 1 12 2z"/><rect x="8.500" y="18" width="7" height="2.200" rx="1.100"/><rect x="9.500" y="21" width="5" height="1.800" rx=".9"/>',
  camara: '<path opacity=".35" d="M4 6.500h16a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.500a2 2 0 0 1 2-2z"/><path d="M8.500 4h7L17 6.500H7z"/><circle cx="12" cy="13" r="4"/>',
  candado: '<rect opacity=".35" x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7.500a5 5 0 0 1 10 0V10h-2.800V7.500a2.200 2.200 0 0 0-4.400 0V10z"/><rect x="10.800" y="14" width="2.400" height="4" rx="1.200"/>',
  campana: '<path opacity=".35" d="M12 3a6.500 6.500 0 0 1 6.500 6.500V14l2 3H3.500l2-3V9.500A6.500 6.500 0 0 1 12 3z"/><path d="M9.200 18.500h5.600a2.800 2.800 0 0 1-5.600 0z"/><rect x="10.800" y="1" width="2.400" height="3" rx="1.200"/>',
};
export const icono = (n, t = 18) => crudo(`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${P[n]}</svg>`);
export const lacre = (t = 34) => crudo(`<svg class="cp-lacre" width="${t}" height="${t}" viewBox="0 0 44 44" aria-hidden="true"><path d="M22 2l4.200 3.400 5.300-.6 2.400 4.800 4.800 2.400-.6 5.300L42 22l-3.400 4.200.6 5.300-4.800 2.400-2.400 4.800-5.300-.6L22 42l-4.200-3.400-5.300.6-2.400-4.800-4.800-2.400.6-5.300L2 22l3.400-4.200-.6-5.300 4.800-2.400 2.400-4.800 5.300.6z" fill="var(--cp-lacre)"/><path d="M15 12h14M15 32h14M17 12c0 5 5 7 5 10s-5 5-5 10M27 12c0 5-5 7-5 10s5 5 5 10" fill="none" stroke="#FFF" stroke-width="2.200" stroke-linecap="round"/></svg>`);
export const cielo = crudo('<div class="cp-cielo" aria-hidden="true"></div>');
export const volverA = (nombre = 'Volver') => html`<button type="button" class="volver cp-redondo" data-volver aria-label="${nombre}">${icono('atras')}</button>`;
export const cabecera = (titulo = '', extra = null) => html`<header class="cp-cab">${volverA()}<h1>${titulo}</h1>${extra || html`<i></i>`}</header>`;

// Color de cada autor, en HSL, para las manchas: salen de quien la deja, nunca de lo de dentro.
function hsl(hex) {
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2;
  return [!d ? 0 : M === r ? (((g - b) / d + 6) % 6) * 60 : M === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60, d ? (d / (1 - Math.abs(2 * l - 1))) * 100 : 0, l * 100];
}
const azar = (s) => { let h = [...s].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7) || 1; return (a, b) => { h = (h * 48271) % 2147483647; return a + (h / 2147483647) * (b - a); }; };
export function manchas(c, n = 5) {
  const [h, s] = hsl(colorDe(c.autor)), r = azar(c.id), S = Math.min(95, Math.max(62, s));
  return html`<div class="cp-manchas" aria-hidden="true">${Array.from({ length: n }, (_, i) => html`<i style="${crudo(`left:${Math.round((i / (n - 1)) * 84 + r(-8, 8))}%;top:${Math.round(r(4, 92))}%;--k:hsl(${Math.round(h + [0, 34, -38, 12, 60][i % 5])} ${Math.round(S)}% 66%);--w:${Math.round(r(150, 230))}px;--tx:${Math.round(r(-26, 26))}px;--ty:${Math.round(r(-16, 16))}px;--d:${r(8, 13).toFixed(1)}s;--dl:-${r(0, 8).toFixed(1)}s`)}"></i>`)}</div>`;
}
export function cara(u, t = 36, clase = '') {
  const p = persona(u), c = u ? colorDe(u) : '#8A90A6';
  return html`<span class="cp-cara ${clase}" aria-hidden="true" style="${crudo(`--t:${t}px;background:linear-gradient(150deg,color-mix(in srgb,${c} 65%,#fff),${c});color:${tintaSobre(c)}`)}">${p?.foto_url
    ? html`<img src="${miniatura(p.foto_url, anchoPara(t))}" alt="" loading="lazy" decoding="async">` : p ? iniciales(p.nombre) : '?'}</span>`;
}
export const deQuien = (c) => (datos.mia(c) ? 'Tu cápsula' : `De ${nombreDe(c.autor)}`);
export const titulo = (c) => (datos.mia(c) ? 'Tu cápsula' : `La cápsula de ${nombreDe(c.autor)}`);
export function paraQuien(c) {
  if (!c.para) return 'para todo el grupo';
  const l = [...c.para].sort((x, y) => (y === miId()) - (x === miId())).map((u) => (u === miId() ? 'ti' : nombreDe(u)));
  if (l.length === 1) return datos.mia(c) && l[0] === 'ti' ? 'solo para ti' : `para ${l[0]}`;
  return l.length > 3 ? `para ${l.slice(0, 2).join(', ')} y ${l.length - 2} más` : `para ${l.slice(0, -1).join(', ')} y ${l.at(-1)}`;
}

// Fechas, siempre con el ano y en la hora del grupo: se abren a las 00:00 de aqui.
const ZONA = { timeZone: 'Europe/Madrid' };
export const dia = (f) => new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', ...ZONA }).replace('.', '');
export const clave = (f = Date.now()) => new Date(f).toLocaleDateString('sv-SE', ZONA); // AAAA-MM-DD
export const esHoy = (f) => clave(f) === clave();
export const diaOHoy = (f) => (esHoy(f) ? 'hoy' : dia(f));
// Suma meses a AAAA-MM-DD, sin pasarse del ultimo dia del mes (como hace la base de datos).
export function sumar(k, meses) {
  const [a, m, d] = k.split('-').map(Number), t = a * 12 + m - 1 + meses, ult = new Date(Date.UTC(Math.floor(t / 12), (t % 12) + 1, 0)).getUTCDate();
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-${String(Math.min(d, ult)).padStart(2, '0')}`;
}
const dos = (n) => String(n).padStart(2, '0');
export function partes(abre) {
  const s = Math.max(0, Math.ceil((new Date(abre) - Date.now()) / 1000));
  return { s, d: Math.floor(s / 86400), h: dos(Math.floor((s % 86400) / 3600)), m: dos(Math.floor((s % 3600) / 60)), seg: dos(s % 60) };
}
export function cuenta(abre) {
  const p = partes(abre);
  if (!p.d) return `${p.h} h ${p.m} m ${p.seg} s`;
  if (p.d <= 366) return `${p.d} d ${p.h} h`;
  const a = clave(), b = clave(abre), [x, y] = [a, b].map((k) => k.split('-').map(Number)), meses = (y[0] - x[0]) * 12 + y[1] - x[1] - (y[2] < x[2] ? 1 : 0);
  return meses < 24 ? `${meses} meses` : `${Math.floor(meses / 12)} años`;
}
export const llevaba = (c) => dias(Math.max(1, Math.round((new Date(c.abre) - new Date(c.creado_en)) / 864e5)));
export const COMO = { si: 'Se cumplió: sí', no: 'Se cumplió: no', empate: 'Empate' };

// Lo comun a las pantallas: pinta con lo guardado, refresca y sigue en directo.
export function pantalla(raiz, dibujar, pulsar, salir) {
  let vivo = true;
  const pinta = () => { if (vivo) dibujar(); };
  const toca = (e) => { if (e.target.closest('[data-volver]')) salir(); else pulsar?.(e); };
  raiz.addEventListener('click', toca);
  pinta();
  datos.cargarCache().then(() => datos.refrescar()).then(pinta, (e) => { if (vivo) aviso(mensaje(e)); });
  const bajas = [datos.alCambiar(pinta), datos.enDirecto(), alCambiarGente(pinta), novedades.alCambiar(pinta)];
  return () => { vivo = false; bajas.forEach((f) => f()); raiz.removeEventListener('click', toca); };
}
