// Lo comun de Porras: color y portada de cada una, caras, iconos, medallas, sellos y la recta con las apuestas.
import { html, crudo } from '../../core/html.js';
import { botonVolver } from '../../core/volver.js';
import { icono as comun } from '../../core/iconos.js';
import { aviso, diaCorto } from '../../core/ui.js';
import { persona, colorDe, tintaSobre, iniciales, miniatura, anchoPara, nombreDe } from '../../core/gente.js';
import * as datos from './datos.js';

// Los 8 colores del diseno. Sobre mostaza el texto va en tinta; sobre los demas, en blanco.
export const COLORES = { coral: '#FF5A4E', mostaza: '#FFB516', verde: '#18B57A', azul: '#3366FF', rosa: '#FF4F9E', turquesa: '#11B3C7', naranja: '#FF7A1A', lima: '#8AC926' };
export const tono = (color) => crudo(`--c:${COLORES[color] ?? COLORES.azul};--sobre:${color === 'mostaza' ? '#18203A' : '#FFFFFF'}`);

const svg = (dentro, t) => crudo(`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${dentro}</svg>`);
const DIBUJOS = {
  opcion: '<rect x="3" y="3" width="8" height="8" rx="2.5"/><rect x="13" y="3" width="8" height="8" rx="2.5" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2.5" opacity=".55"/><rect x="13" y="13" width="8" height="8" rx="2.5"/>',
  numero: '<rect x="2" y="10" width="20" height="4" rx="2" opacity=".35"/><rect x="2" y="10" width="13" height="4" rx="2"/><circle cx="15" cy="12" r="5"/><rect x="5" y="3" width="2" height="4" rx="1"/><rect x="17" y="17" width="2" height="4" rx="1"/>',
  fecha: '<rect x="3" y="5" width="18" height="16" rx="3.5" opacity=".35"/><path d="M3 9.500A4.500 4.500 0 0 1 7.500 5h9A4.500 4.500 0 0 1 21 9.500V10H3z"/><rect x="7" y="2.500" width="2.400" height="5" rx="1.200"/><rect x="14.600" y="2.500" width="2.400" height="5" rx="1.200"/><rect x="13" y="14" width="5" height="4" rx="1.200"/>',
  copa: '<g opacity=".35"><path d="M3 5h3v5.500A3.500 3.500 0 0 1 3 7zM21 5h-3v5.500A3.500 3.500 0 0 0 21 7z"/><rect x="7" y="19" width="10" height="3" rx="1.200"/></g><path d="M6 2.500h12V9a6 6 0 0 1-4.800 5.900V18h-2.400v-3.100A6 6 0 0 1 6 9z"/>',
  reloj: '<circle cx="12" cy="12" r="10" opacity=".35"/><path d="M10.800 6.500h2.400v5.600l3.400 2-1.200 2-4.600-2.800z"/>',
  candado: '<rect x="4" y="10" width="16" height="12" rx="3" opacity=".35"/><path d="M7 10V7.500a5 5 0 0 1 10 0V10h-2.800V7.500a2.200 2.200 0 0 0-4.400 0V10z"/><rect x="10.800" y="14" width="2.400" height="4" rx="1.200"/>',
  compartir: '<path opacity=".35" d="M4 9h4.500v2.500H6.500v8h11v-8h-2V9H20v13H4z"/><path d="M10.500 3.500h3v9h-3zM12 1 6.800 6.200h10.400z"/>',
  racha: '<path opacity=".35" d="M12 2c1 3.500 6 6 6 11.500A6 6 0 0 1 6 13.500c0-2.600 1.400-4.200 2.600-5.300.2 1.800 1 3 2.200 3.300C10.300 8 11 4.500 12 2z"/><path d="M12 12c.6 1.600 3 2.700 3 5a3 3 0 0 1-6 0c0-1.300.7-2.100 1.300-2.600.1.900.5 1.400 1.100 1.600-.2-1.600.2-3.200.6-4z"/>',
  nunca: '<path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2.800a7.200 7.200 0 0 0-5.700 11.600L16.400 6.300A7.200 7.200 0 0 0 12 4.800zm0 14.400a7.200 7.200 0 0 0 5.700-11.600L7.600 17.700a7.200 7.200 0 0 0 4.400 1.500z"/>',
  hecho: '<path d="M9.500 15.600 4.900 11l-2.100 2.100 6.700 6.700L21.300 8 19.200 5.900z"/>',
  mas: '<path d="M10.500 4h3v6.500H20v3h-6.500V20h-3v-6.500H4v-3h6.500z"/>',
  menos: '<rect x="4" y="10.500" width="16" height="3" rx="1.500"/>',
  cerrar: '<path d="M5.600 3.500 12 9.900l6.400-6.400 2.100 2.100-6.400 6.400 6.400 6.400-2.100 2.100-6.400-6.400-6.400 6.400-2.100-2.100 6.400-6.400-6.400-6.400z"/>',
  puntos: '<path d="M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/>',
  papelera: '<path d="M9 2h6v2h5v3H4V4h5zM5.500 8.500h13L17.300 22H6.700z"/>',
};
export const icono = (n, t = 18) => (DIBUJOS[n] ? svg(DIBUJOS[n], t) : comun(n, t));
const METAL = [['#C9941A', '#F5C542', 'oro'], ['#9BA3B0', '#D7DCE4', 'plata'], ['#A8642E', '#E3A06A', 'bronce']];
export const medalla = (n, t = 22) => {
  const [borde, centro, nombre] = METAL[n - 1];
  return crudo(`<svg width="${t}" height="${t}" viewBox="0 0 24 24" role="img" aria-label="Medalla de ${nombre}"><path d="M7 1h4l2 7H9z" fill="#3366FF"/><path d="M17 1h-4l-2 7h4z" fill="#FF5A4E"/><circle cx="12" cy="15" r="7.500" fill="${borde}"/><circle cx="12" cy="15" r="5.600" fill="${centro}"/></svg>`);
};

export const TIPOS = { opcion: 'Opciones', numero: 'Número', fecha: 'Fecha' };
export const enumerar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
export const apuestasTexto = (n) => (n === 1 ? '1 apuesta' : `${n} apuestas`);
export const hanApostado = (n) => (!n ? 'Nadie ha apostado' : n === 1 ? '1 ha apostado' : `${n} han apostado`);
export const unaCifra = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });

// Cabecera de las pantallas sin portada.
export const cabecera = (donde, extra = '') => html`<header class="po-cab">${botonVolver(donde)}<span class="po-aire"></span>${extra}</header>`;

// PORTADAS ---------------------------------------------------------------------
// Con imagen, la imagen; sin ella, el patron de su tipo en su color. Cada porra cambia un poco el dibujo (segun su id).
const semilla = (id = '') => [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 11);
function patron(tipo, id, alto) {
  const s = semilla(id), v = (i, n) => ((s >>> (i % 23)) + i * 7) % n; // "azar" fijo
  let d = '';
  if (tipo === 'numero') {
    const t = Math.round(alto * 0.62);
    for (let i = 0; i < 7; i++) d += `<text x="${-20 + i * 62}" y="${Math.round(alto * (i % 2 ? 0.6 : 0.82))}" font-size="${t}" class="${i % 2 ? 'k1' : 'k3'}" opacity=".9">${[0, 7, 1, 6, 3, 9, 4][(i + s) % 7]}</text>`;
  } else if (tipo === 'fecha') {
    for (let f = 0; f * 34 - 10 < alto; f++) for (let c = 0; c < 9; c++) {
      const k = v(f * 9 + c, 11);
      d += `<rect x="${-8 + c * 46}" y="${-10 + f * 34}" width="40" height="28" rx="7" class="${k === 4 ? 'k2' : k % 4 === 1 ? 'k1' : 'k3'}" opacity="${k === 4 ? 0.95 : 0.7}"/>`;
    }
  } else {
    [[40, 0.2, 46], [150, 0.85, 60], [250, 0.15, 38], [340, 0.7, 70], [95, 0.95, 24], [205, 0.45, 20], [370, 0.1, 26]]
      .forEach(([x, y, r], i) => { d += `<circle cx="${x}" cy="${(alto * y).toFixed(1)}" r="${(r * Math.max(1, alto / 190)).toFixed(0)}" class="${['k1', 'k2', 'k3'][v(i, 3)]}" opacity="${i > 3 ? 0.8 : 1}"/>`; });
  }
  return crudo(`<svg aria-hidden="true" viewBox="0 0 390 ${alto}" preserveAspectRatio="xMidYMid slice">${d}</svg>`);
}
// p: { id, tipo, color, imagen_url }. ancho: lo que ocupa en pantalla, para pedir la foto justa.
export const portada = (p, { alto = 132, ancho = 400, clase = '', dentro = '' } = {}) => html`<div class="po-portada${p.imagen_url ? ' foto' : ''} ${clase}">
  ${p.imagen_url ? html`<img src="${p.imagen_url.startsWith('blob:') ? p.imagen_url : miniatura(p.imagen_url, anchoPara(ancho))}" alt="" decoding="async">` : patron(p.tipo, p.id, alto)}<i class="velado"></i>${dentro}</div>`;

// CARAS --------------------------------------------------------------------------
export function cara(id, t = 30, clase = '') {
  const p = persona(id), c = colorDe(id);
  return html`<span class="po-cara ${clase}" aria-hidden="true" style="${crudo(`--t:${t}px;--k:${c};--i:${tintaSobre(c)}`)}">${p?.foto_url ? html`<img src="${miniatura(p.foto_url, anchoPara(t))}" alt="" loading="lazy" decoding="async">` : iniciales(p?.nombre)}</span>`;
}
export const caras = (ids, t = 28, max = 4) => html`<span class="po-caras" style="--m:${-Math.round(t * 0.34)}px">${ids.slice(0, ids.length > max ? max : max + 1).map((u) => cara(u, t))}${ids.length > max + 1 && html`<span class="po-cara mas" style="--t:${t}px">+${ids.length - max}</span>`}</span>`;
// Una opcion en redondo: la persona, su foto o sus iniciales.
export const caraOpcion = (o, t = 40) => (o.usuario ? cara(o.usuario, t)
  : html`<span class="po-cara libre" aria-hidden="true" style="--t:${t}px">${o.imagen ? html`<img src="${o.imagen.startsWith('blob:') ? o.imagen : miniatura(o.imagen, anchoPara(t))}" alt="" loading="lazy">` : iniciales(o.texto || '?')}</span>`);
// Y en grande, para las tarjetas donde se elige.
export function fotoOpcion(o) {
  const p = o.usuario && persona(o.usuario), foto = p?.foto_url ?? o.imagen, c = o.usuario ? colorDe(o.usuario) : null;
  return html`<span class="po-op-foto${c ? '' : ' libre'}" aria-hidden="true" style="${c && crudo(`--k:${c};--i:${tintaSobre(c)}`)}">${foto ? html`<img src="${miniatura(foto, anchoPara(300))}" alt="" loading="lazy" decoding="async">` : iniciales(o.texto)}</span>`;
}

// TIEMPO ---------------------------------------------------------------------------
export function queda(cierre) {
  const m = Math.max(1, Math.floor((new Date(cierre) - Date.now()) / 6e4)), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d >= 2 ? `${d} días` : d ? `1 d${h % 24 ? ` ${h % 24} h` : ''}` : h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
}
export const urgente = (cierre) => new Date(cierre) - Date.now() < 3 * 36e5;
export const cuenta = (p) => html`<span class="po-cuenta${urgente(p.cierre) ? ' ya' : ''}">${icono('reloj', 14)}${queda(p.cierre)}</span>`;
export const sello = (e, golpe = false) => html`<span class="po-sello${golpe ? ' golpe' : ''}">${{ cerrada: 'Cerrada', resuelta: 'Resuelta', cancelada: 'Cancelada' }[e]}</span>`;
export const boleto = (p) => html`<span class="po-num">${datos.numeroDe(p)}</span>`;
export const cerro = (p) => `Cerró el ${diaCorto(p.cierre)}`;

// LA RECTA: cada apuesta en su sitio (numero o fecha) y el resultado marcado. "Nunca" va en su propio hueco.
const DIA = 864e5;
const enDias = (f) => Math.round(Date.parse(`${f}T00:00Z`) / DIA);
export function recta(p, apuestas, real, ancho) {
  const val = (a) => (p.tipo === 'numero' ? Number(a.numero) : enDias(a.fecha));
  const nunca = apuestas.filter((a) => a.nunca), con = apuestas.filter((a) => !a.nunca).map((a) => ({ a, v: val(a) })).sort((x, y) => x.v - y.v);
  const r = !real || real.nunca ? null : val(real);
  const todos = [...con.map((x) => x.v), ...(r == null ? [] : [r])];
  const aro = (a) => (a.medalla ? ` m${a.medalla}` : '');
  let linea = '';
  if (todos.length) {
    let lo = Math.min(...todos), hi = Math.max(...todos);
    if (lo === hi) { lo -= p.tipo === 'fecha' ? 3 : 5; hi += p.tipo === 'fecha' ? 3 : 5; }
    const paso = p.tipo === 'fecha' ? Math.max(1, Math.round(bonito((hi - lo) / (ancho > 500 ? 8 : 4)))) : bonito((hi - lo) / (ancho > 500 ? 10 : 6));
    lo = Math.floor(lo / paso + 1e-9) * paso; hi = Math.ceil(hi / paso - 1e-9) * paso;
    const largo = hi - lo > 700, x = (v) => ((v - lo) / (hi - lo)) * 100;
    const nombre = (v) => (p.tipo === 'numero' ? unaCifra(v) : new Date(v * DIA).toLocaleDateString('es-ES', { timeZone: 'UTC', ...(hi - lo > 3650 ? { year: 'numeric' } : largo ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }) }).replace('.', ''));
    // Las que se pisarian suben un piso; a partir del quinto se quedan juntas (la lista de abajo las dice todas).
    const hueco = (38 / Math.max(200, ancho)) * 100, pisos = [];
    const puntos = con.map(({ a, v }) => {
      let k = pisos.findIndex((u) => x(v) - u >= hueco);
      if (k < 0) k = Math.min(pisos.length, 4);
      pisos[k] = x(v);
      return { a, v, k };
    });
    const alto = 40 * Math.max(2, pisos.length), marcas = [];
    for (let i = 0, n = Math.round((hi - lo) / paso); i <= n; i++) marcas.push(lo + i * paso);
    const dicho = r == null ? '' : p.tipo === 'numero' ? `Fueron ${unaCifra(r)}` : `Fue el ${new Date(r * DIA).toLocaleDateString('es-ES', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })}`;
    linea = html`<div class="po-recta" style="--alto:${alto}px"><div class="eje">
      ${r != null && html`<i class="real" style="left:${x(r)}%"></i><b class="real${x(r) < 20 ? ' izq' : x(r) > 80 ? ' der' : ''}" style="left:${x(r)}%">${dicho}</b>`}
      ${puntos.map(({ a, v, k }) => html`<span class="punto" style="left:${x(v)}%;bottom:${4 + k * 40}px" title="${nombreDe(a.usuario_id)}: ${datos.texto(p, a)}">${cara(a.usuario_id, 34, aro(a))}</span>`)}
      ${marcas.map((v) => html`<small style="left:${x(v)}%">${nombre(v)}</small>`)}</div></div>`;
  }
  return html`<div class="po-tarjeta po-grafica">${linea}${(nunca.length > 0 || real?.nunca) && html`<div class="po-nunca${real?.nunca ? ' real' : ''}">${icono('nunca', 20)}<b>Nunca</b>
    ${nunca.length ? html`<span class="po-caras sueltas">${nunca.map((a) => cara(a.usuario_id, 34, aro(a)))}</span>` : html`<span class="suave">Nadie lo dijo</span>`}${real?.nunca && html`<em>No ha pasado</em>`}</div>`}</div>`;
}
function bonito(x) {
  const e = 10 ** Math.floor(Math.log10(x || 1)), f = x / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
}

export async function compartir(texto) {
  if (navigator.share) { try { await navigator.share({ text: texto }); } catch { /* cancelado */ } return; }
  try { await navigator.clipboard.writeText(texto); aviso('Copiado. Pégalo donde quieras.'); } catch { aviso('No se ha podido copiar.'); }
}
