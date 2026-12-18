// Lo comun de Porras: boleto de papel, sellos, caras con el color personal, la regla de chinchetas y los palotes.
import { html, crudo } from '../../core/html.js';
import { botonVolver } from '../../core/volver.js';
import { dibujo, icono as comun } from '../../core/iconos.js';
import { diaCorto, hora } from '../../core/ui.js';
import { persona, colorDe, tintaSobre, iniciales, miniatura, nombreDe } from '../../core/gente.js';

export const ACENTO = '#1F2A44';
export const TRAZOS = {
  ticket: 'M5 2l2.300 1.800L9.700 2 12 3.800 14.300 2l2.400 1.800L19 2v20l-2.300-1.800L14.300 22 12 20.200 9.700 22l-2.400-1.800L5 22zm3 5v1.900h8V7zm0 4v1.900h8V11zm0 4v1.900h4.500V15z',
  papelera: 'M9 2h6v2h5v3H4V4h5zM5.5 8.5h13L17.3 22H6.7z',
  boleto: 'M3 5h18v4.2a2.8 2.8 0 0 0 0 5.6V19H3v-4.2a2.8 2.8 0 0 0 0-5.6zm6.5 2.6v1.8h1.8V7.6zm0 3.5v1.8h1.8v-1.8zm0 3.5v1.8h1.8v-1.8z',
  copa: 'M6 2.5h12V9a6 6 0 0 1-4.8 5.9V18h-2.4v-3.1A6 6 0 0 1 6 9zM3 5h3v5.5A3.5 3.5 0 0 1 3 7zm18 0h-3v5.5A3.5 3.5 0 0 0 21 7zM7 19h10v3H7z',
  atras: 'M15.5 3.5 7 12l8.5 8.5 2.1-2.1L11.2 12l6.4-6.4z',
  sigue: 'M8.5 3.5 17 12l-8.5 8.5-2.1-2.1 6.4-6.4-6.4-6.4z',
  mas: 'M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z',
  menos: 'M4 10.5h16v3H4z',
  hecho: 'M9.5 15.6 4.9 11l-2.1 2.1 6.7 6.7L21.3 8 19.2 5.9z',
  lapiz: 'M15.5 3.5l5 5L9 20H4v-5z',
  puntos: 'M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
};
export const icono = (n, t = 18) => (TRAZOS[n] ? dibujo(TRAZOS[n], t, true) : comun(n, t));
export const enumerar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);

// Cabecera: volver, el estado en letras de maquina y botones a la derecha.
export const cabecera = (estado, extra = '', donde = 'Porras') => html`<header class="pr-cab">${botonVolver(donde)}<span class="pr-etq">${estado}</span>${extra}</header>`;

export const ESTADOS = { abierta: 'Abierta', cerrada: 'Esperando resultado', resuelta: 'Resuelta', cancelada: 'Cancelada' };
export const TIPOS = { numero: 'Número', fecha: 'Fecha', opcion: 'Opciones' };
export const GANA = { numero: 'Más cercano', fecha: 'Día más cercano', opcion: 'Acertar' };

// Cara: foto de perfil si la hay (iniciales de respaldo) con el anillo de su color.
export function cara(id, t = 30) {
  const p = persona(id), c = colorDe(id), foto = p?.foto_url ? miniatura(p.foto_url, t * 3) : null;
  return html`<span class="pr-cara" aria-hidden="true" style="${crudo(`--t:${t}px;--p:${t >= 60 ? 4 : t >= 40 ? 3 : 2}px;--c:${c};--i:${tintaSobre(c)}`)}"><span>${foto ? html`<img src="${foto}" alt="" loading="lazy">` : iniciales(p?.nombre ?? '?')}</span></span>`;
}

// La cara de una opcion: la persona con su color, o la foto que se le haya puesto. Sin ninguna, nada.
export const caraOpcion = (o, t = 30) => (o.usuario ? cara(o.usuario, t) : !o.imagen ? ''
  : html`<span class="pr-cara" aria-hidden="true" style="${crudo(`--t:${t}px;--p:2px;--c:${ACENTO};--i:#fff`)}"><span><img src="${o.imagen.startsWith('blob:') ? o.imagen : miniatura(o.imagen, t * 3)}" alt="" loading="lazy"></span></span>`);
// El nombre, subrayado con el color personal si es alguien de la app.
export const nombreOpcion = (o) => (o.usuario ? html`<span class="pr-tinte" style="--c:${colorDe(o.usuario)}">${o.texto}</span>` : o.texto);
export const letra = (i) => (i < 26 ? '' : 'A') + String.fromCharCode(65 + (i % 26));

// Sellos: «Cerrada» en azul, «Resuelta» en rojo, «Cancelada» en gris.
const TONO = { cerrada: '', resuelta: 'rojo', cancelada: 'gris' };
export const sello = (e, { fecha = '', grande = false, golpe = false } = {}) =>
  html`<span class="pr-sello ${TONO[e] ?? ''}${grande ? ' grande' : ''}${golpe ? ' slam' : ''}">${e === 'cerrada' ? 'Cerrada' : ESTADOS[e]}${fecha && html`<small>${fecha}</small>`}</span>`;
export const fechaSello = (f, conHora) => {
  const d = new Date(f), dia = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '').toUpperCase();
  return conHora ? `${dia} · ${hora(f)}` : `${dia} ${d.getFullYear()}`;
};

// Un sobre por apuesta: se ve cuantas hay, no de quien.
const SOBRE = '<svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true"><rect x="1" y="1" width="24" height="18" rx="2" fill="#F3EAD6" stroke="#1F2A44" stroke-width="1.4"/><path d="M1.5 2 13 11 24.5 2" fill="none" stroke="#1F2A44" stroke-width="1.4"/><circle cx="13" cy="11" r="3" fill="#C2362B"/></svg>';
export const sobres = (n) => html`<div class="pr-sobres" role="img" aria-label="${n === 1 ? '1 apuesta' : `${n} apuestas`}">${crudo(SOBRE.repeat(Math.min(n, 24)))}${n > 24 && html`<small>+${n - 24}</small>`}</div>`;
export const ASPA = crudo('<svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M6 6c6 6 12 12 18 19M24 5C17 12 11 18 5 25" fill="none" stroke="#1F2A44" stroke-width="2.8" stroke-linecap="round"/></svg>');
export const CIRCULO = crudo('<svg width="44" height="38" viewBox="0 0 44 38" aria-hidden="true"><path d="M8 20c-2-10 10-17 20-15s14 10 10 18-14 12-24 9S5 22 9 14" fill="none" stroke="#C2362B" stroke-width="2.4" stroke-linecap="round"/></svg>');

// Palotes de cinco en cinco (a partir de 20, la cifra).
export function palotes(n) {
  if (n > 20) return html`<b>${n}</b>`;
  if (!n) return html`<b>0</b>`;
  let s = '', x = 2;
  for (let g = 0; g < Math.ceil(n / 5); g++) {
    const k = Math.min(5, n - g * 5);
    for (let i = 0; i < Math.min(k, 4); i++) s += `<line x1="${x + i * 5}" y1="2" x2="${x + i * 5 - 1}" y2="24"/>`;
    if (k === 5) s += `<line x1="${x - 3}" y1="20" x2="${x + 19}" y2="5"/>`;
    x += 30;
  }
  return crudo(`<svg width="${x - 6}" height="26" viewBox="0 0 ${x - 6} 26" role="img" aria-label="${n} ${n === 1 ? 'victoria' : 'victorias'}" style="display:block;flex:none" stroke="#1F2A44" stroke-width="2.2" stroke-linecap="round">${s}</svg>`);
}

// Cuenta atras para la matriz del boleto: { grande, chico, urgente }.
export function cuentaAtras(cierre) {
  const ms = Math.max(0, new Date(cierre) - Date.now()), m = Math.floor(ms / 6e4), h = Math.floor(m / 60), d = Math.floor(h / 24);
  const urgente = ms < 864e5;
  if (d >= 1) return { grande: `${d} d`, chico: h % 24 ? `${h % 24} h` : '', urgente };
  if (h >= 1) return { grande: `${h} h`, chico: m % 60 ? `${m % 60} min` : '', urgente };
  return { grande: `${Math.max(1, m)} min`, chico: '', urgente };
}
// "2d 14h 05m" para la ficha de la porra.
export function cuentaLarga(cierre) {
  const ms = new Date(cierre) - Date.now();
  if (ms <= 0) return diaCorto(cierre);
  const m = Math.floor(ms / 6e4), h = Math.floor(m / 60), d = Math.floor(h / 24), dd = (n) => String(n).padStart(2, '0');
  return d ? `${d}d ${h % 24}h ${dd(m % 60)}m` : h ? `${h}h ${dd(m % 60)}m` : `${Math.max(1, m)} min`;
}
export const cierreTexto = (cierre) => `${new Date(cierre).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} a las ${hora(cierre)}`;

// La regla: cada apuesta clavada con la cara de quien la hizo; con resultado, linea roja.
export function regla(p, apuestas, real = null) {
  const val = (a) => (p.tipo === 'numero' ? Number(a.numero) : Math.round(new Date(`${a.fecha}T12:00`) / 864e5));
  const vs = apuestas.map(val), r = real == null ? null : p.tipo === 'numero' ? Number(real.numero) : Math.round(new Date(`${real.fecha}T12:00`) / 864e5);
  const todos = r == null ? vs : [...vs, r];
  if (!todos.length) return '';
  let lo = Math.min(...todos), hi = Math.max(...todos);
  if (lo === hi) { lo -= 5; hi += 5; }
  const paso = bonito((hi - lo) / 5);
  lo = Math.floor(lo / paso) * paso; hi = Math.ceil(hi / paso) * paso;
  const pc = (v) => ((v - lo) / (hi - lo)) * 100;
  const etiqueta = (v) => (p.tipo === 'numero' ? v.toLocaleString('es-ES', { maximumFractionDigits: 2 })
    : new Date(v * 864e5).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', ''));
  let tics = '';
  const mayores = Math.round((hi - lo) / paso);
  for (let i = 0; i <= mayores; i++) {
    const v = lo + i * paso;
    tics += `<span class="tic mayor" style="left:${pc(v)}%"></span><span class="cifra" style="left:${pc(v)}%">${etiqueta(v)}</span>`;
    if (i < mayores) for (let k = 1; k < 5; k++) tics += `<span class="tic" style="left:${pc(v + (paso * k) / 5)}%"></span>`;
  }
  // Orden por valor y alturas alternas para que las caras no se pisen.
  const orden = apuestas.map((a, i) => ({ a, v: vs[i] })).sort((x, y) => x.v - y.v);
  const alturas = [34, 64, 94];
  let previo = -Infinity, nivel = 0;
  const clavos = orden.map(({ a, v }) => {
    nivel = pc(v) - previo < 9 ? (nivel + 1) % alturas.length : 0;
    previo = pc(v);
    const alto = alturas[nivel], c = colorDe(a.usuario_id);
    return html`<span class="clavo" style="${crudo(`left:${pc(v)}%;height:${alto}px;--c:${c}`)}"></span><span class="chincheta" style="${crudo(`left:${pc(v)}%;bottom:${18 + alto}px`)}" title="${nombreDe(a.usuario_id)}">${cara(a.usuario_id, 26)}</span>`;
  });
  const linea = r == null ? '' : html`<span class="real${pc(r) > 75 ? ' izq' : ''}" style="${crudo(`left:${pc(r)}%`)}"><b>${etiqueta(r)}</b></span>`;
  return html`<div class="pr-regla" role="img" aria-label="Apuestas sobre una regla">${crudo(tics)}${clavos}${linea}</div>`;
}
function bonito(x) {
  const e = 10 ** Math.floor(Math.log10(x || 1)), f = x / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

// Ajusta la letra de [data-ajusta] para que quepa en una linea (el valor es el minimo en px).
export function ajustar(raiz) {
  raiz.querySelectorAll('[data-ajusta]').forEach((el) => {
    el.style.fontSize = '';
    const min = +el.dataset.ajusta || 12;
    let f = parseFloat(getComputedStyle(el).fontSize);
    for (let n = 0; n < 30 && f > min && el.scrollWidth > el.clientWidth + 1; n++) { f = Math.max(min, f * 0.93); el.style.fontSize = `${f}px`; }
  });
}
export function ajustarSiempre(raiz) {
  const f = () => ajustar(raiz);
  document.fonts?.ready.then(f);
  addEventListener('resize', f);
  return () => removeEventListener('resize', f);
}
