// Las personas del grupo, disponibles para todas las herramientas.
import { sb, pedir, miId, escuchar } from './nube.js';
import * as copia from './copia.js';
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
export async function cargarCache() { const l = await copia.leer('gente'); if (l) poner(l); }
// dado: la promesa de lo que ya viene con el inicio (core/carga.js). Igual en los demas datos.
export async function refrescar(dado) {
  const l = await copia.traer('gente', dado);
  if (l) { poner(l); copia.guardar('gente', l); }
  return lista;
}
// Con la ultima vez de cada uno, que no cuenta como cambio (solo la mira el panel de admin).
export async function refrescarTodo() { poner(await pedir(sb.from('usuarios').select('*'))); }
// Que alguien abra la app cambia su "ultima vez": por eso solo no se vuelve a pedir la gente.
const importa = ({ eventType, new: n }) => { const p = eventType === 'UPDATE' && persona(n?.id); return !p || Object.keys(n).some((k) => k !== 'ultima_vez' && k !== 'creado_en' && JSON.stringify(n[k]) !== JSON.stringify(p[k])); };
export const directo = () => escuchar('gente', ['usuarios'], () => refrescar().catch(console.warn), { importa });

const CLAROS = ['#D9DDE3', '#E7DBD3', '#D4DEE6', '#E6E0CF', '#DFD7E3', '#D5E1D9', '#E4E1CD', '#E8D9CE', '#D4E2E4'];
const VIVOS = ['#F5F2EA', '#FF8FB8', '#7DE3C0', '#FFD84D', '#8EC5FF', '#FF7A59'];
const indice = (id = '') => [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
export const colorVivo = (id) => VIVOS[indice(id) % VIVOS.length];

// Color personal: lo guarda cada perfil (se asigna al registrarse y se cambia en Perfil).
// Las 10 primeras son las del diseno de Azar; las 8 ultimas, variantes del mismo tono para llegar a 18.
export const PALETA_PERSONAS = ['#2E6BF0', '#F2543D', '#F5B21B', '#19B7B0', '#E2378E', '#9BD12E', '#FF7A1A', '#4CC3F5', '#F4EAD5',
  '#E8443A', '#1E4FB8', '#FF9A85', '#C98B00', '#0E8580', '#F584BD', '#6E9B12', '#C75A00', '#1F8FC4'];
export const colorDe = (id) => persona(id)?.color ?? PALETA_PERSONAS[indice(id ?? '') % PALETA_PERSONAS.length];
const luz = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };
// Texto que se lee encima de un color: blanco o tinta oscura.
export const tintaSobre = (hex) => (luz(hex) > 150 ? '#0B1F1A' : '#FFFFFF');
// La variante de un color (mas oscura si es claro, mas clara si es oscuro): para cuando dos coinciden.
export function variante(hex) {
  const n = parseInt(hex.slice(1), 16), k = luz(hex) > 150 ? 0.72 : 1.32;
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k))));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}
// Colores para varias personas a la vez sin repetir: si dos coinciden, la segunda usa la variante.
export function coloresDe(ids) {
  const usados = new Set();
  return ids.map((id) => {
    let c = colorDe(id);
    if (usados.has(c)) c = variante(c);
    usados.add(c);
    return c;
  });
}
export const iniciales = (n = '?') => [...n].slice(0, 2).join('').toLocaleUpperCase('es');
export const miniatura = (url, ancho) =>
  url?.startsWith('https://res.cloudinary.com/') ? url.replace('/upload/', `/upload/f_auto,q_auto,c_limit,w_${ancho}/`) : url;

// Ancho de miniatura para un hueco de "css" px: segun la pantalla (2x basta en pequeno) y en pocos tamanos,
// para que la misma foto sirva en varios sitios.
const ANCHOS = [80, 160, 240, 320, 480, 640, 800, 1000, 1200];
export const anchoPara = (css) => { const w = css * Math.min(2, devicePixelRatio || 1); return ANCHOS.find((a) => a >= w) ?? 1600; };

export function avatar(id, t = 36, vivo = false) {
  const p = persona(id);
  const fondo = vivo ? colorVivo(id ?? '') : CLAROS[indice(id ?? '') % CLAROS.length];
  const foto = p?.foto_url
    ? html`<img src="${miniatura(p.foto_url, anchoPara(t))}" alt="" loading="lazy" decoding="async">` : iniciales(p?.nombre);
  return html`<span class="avatar${vivo ? ' vivo' : ''}" aria-hidden="true" style="${crudo(`width:${t}px;height:${t}px;font-size:${Math.round(t * 0.36)}px;background:${fondo}`)}">${foto}</span>`;
}
