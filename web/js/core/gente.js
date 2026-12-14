// Las personas del grupo, disponibles para todas las herramientas.
import { sb, pedir, miId, escuchar } from './nube.js';
import * as cache from './cache.js';
import { html, crudo } from './html.js';

let lista = [];
const oyentes = new Set();
export const alCambiar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
export const gente = () => lista;
export const persona = (id) => lista.find((p) => p.id === id) ?? null;
export const yo = () => persona(miId());
export const nombreDe = (id) => persona(id)?.nombre ?? 'Alguien que ya no está';

function poner(l) {
  lista = [...l].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  oyentes.forEach((f) => f());
}
export async function cargarCache() { const l = await cache.leer('gente'); if (l) poner(l); }
export async function refrescar() {
  const l = await pedir(sb.from('usuarios').select('*'));
  poner(l);
  cache.guardar('gente', l);
  return l;
}
export const directo = () => escuchar('gente', ['usuarios'], () => refrescar().catch(console.warn));

const CLAROS = ['#D9DDE3', '#E7DBD3', '#D4DEE6', '#E6E0CF', '#DFD7E3', '#D5E1D9', '#E4E1CD', '#E8D9CE', '#D4E2E4'];
const VIVOS = ['#F5F2EA', '#FF8FB8', '#7DE3C0', '#FFD84D', '#8EC5FF', '#FF7A59'];
const indice = (id = '') => [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
export const colorVivo = (id) => VIVOS[indice(id) % VIVOS.length];
export const iniciales = (n = '?') => [...n].slice(0, 2).join('').toLocaleUpperCase('es');
export const miniatura = (url, ancho) =>
  url?.startsWith('https://res.cloudinary.com/') ? url.replace('/upload/', `/upload/f_auto,q_auto,c_limit,w_${ancho}/`) : url;

export function avatar(id, t = 36, vivo = false) {
  const p = persona(id);
  const fondo = vivo ? colorVivo(id ?? '') : CLAROS[indice(id ?? '') % CLAROS.length];
  const foto = p?.foto_url
    ? html`<img src="${miniatura(p.foto_url, t * 3)}" alt="" loading="lazy">` : iniciales(p?.nombre);
  return html`<span class="avatar${vivo ? ' vivo' : ''}" aria-hidden="true" style="${crudo(`width:${t}px;height:${t}px;font-size:${Math.round(t * 0.36)}px;background:${fondo}`)}">${foto}</span>`;
}
