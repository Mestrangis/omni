// Piezas de Bingo: iconos, caras, la mancha de rotulador y el carton.
import { html, crudo } from '../../core/html.js';
import { persona, nombreDe, colorDe, tintaSobre, iniciales, miniatura, anchoPara } from '../../core/gente.js';
import { hora } from '../../core/ui.js';
import { marcasDe, situacion, ganadoras, soyYo } from './datos.js';

const P = {
  atras: '<path d="M15.5 3.5 7 12l8.5 8.5 2.1-2.1L11.2 12l6.4-6.4z"/>',
  sigue: '<path d="M8.5 3.5 17 12l-8.5 8.5-2.1-2.1 6.4-6.4-6.4-6.4z"/>',
  gente: '<g opacity=".35"><circle cx="17" cy="8.5" r="3.2"/><path d="M14 20.5c0-3.6 1.7-6 4.5-6s4.5 2.4 4.5 6z"/></g><circle cx="9" cy="8" r="4"/><path d="M1.5 21c0-4.2 3.3-7 7.5-7s7.5 2.8 7.5 7z"/>',
  reloj: '<circle opacity=".35" cx="12" cy="12" r="10"/><path d="M10.8 6.5h2.4v5.6l3.4 2-1.2 2-4.6-2.8z"/>',
  chispas: '<path opacity=".35" d="M19 13.5c.4 2.4 1 3 3 3.5-2 .5-2.6 1.1-3 3.5-.4-2.4-1-3-3-3.5 2-.5 2.6-1.1 3-3.5z"/><path d="M10 2c.9 5.2 2.3 6.6 7.5 7.5-5.2.9-6.6 2.3-7.5 7.5-.9-5.2-2.3-6.6-7.5-7.5C7.7 8.6 9.1 7.2 10 2z"/>',
  buscar: '<circle opacity=".35" cx="10.5" cy="10.5" r="6"/><path fill-rule="evenodd" d="M10.5 3a7.5 7.5 0 0 1 6 12l4.7 4.7-2.1 2.1-4.7-4.7A7.5 7.5 0 1 1 10.5 3zm0 2.6a4.9 4.9 0 1 0 0 9.8a4.9 4.9 0 1 0 0-9.8z"/>',
  copa: '<g opacity=".35"><path d="M3 5h3v5.5A3.5 3.5 0 0 1 3 7zM21 5h-3v5.5A3.5 3.5 0 0 0 21 7z"/><rect x="7" y="19" width="10" height="3" rx="1.2"/></g><path d="M6 2.5h12V9a6 6 0 0 1-4.8 5.9V18h-2.4v-3.1A6 6 0 0 1 6 9z"/>',
  mas: '<path d="M10.5 4h3v6.5H20v3h-6.5V20h-3v-6.5H4v-3h6.5z"/>',
  comparte: '<path opacity=".35" d="M4 9h4.5v2.5H6.5v8h11v-8h-2V9H20v13H4z"/><path d="M10.5 3.5h3v9h-3zM12 1 6.8 6.2h10.4z"/>',
  puntos: '<circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>',
  papelera: '<path opacity=".35" d="M5.5 8.5h13L17.3 22H6.7z"/><path d="M9 2h6v2h5v3H4V4h5z"/>',
  bote: '<path opacity=".35" d="M6 6h12l1 3v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9z"/><path d="M7 2h10v3H7z"/>',
  luz: '<circle cx="12" cy="12" r="5"/><path opacity=".45" d="M11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM4.2 5.6l1.4-1.4 2.8 2.8L7 8.4zM15.6 17l1.4-1.4 2.8 2.8-1.4 1.4zM4.2 18.4 7 15.6 8.4 17l-2.8 2.8zM15.6 7l2.8-2.8 1.4 1.4L17 8.4z"/>',
  luna: '<path d="M14.5 2.5a9.5 9.5 0 1 0 7 13.5A8 8 0 0 1 14.5 2.5z"/>',
  lapiz: '<path opacity=".35" d="M3 21l1.2-5.2 4 4z"/><path d="M15.8 2.8l5.4 5.4L9.4 20 4 14.6z"/>',
  hecho: '<path d="M9.5 15.6 19 6l2.1 2.1L9.5 19.8 3 13.3l2.1-2.1z"/>',
};
export const icono = (n, t = 20) => crudo(`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${P[n]}</svg>`);

export const cabecera = (titulo, { volver = 'Volver', extra = '' } = {}) => html`<header class="bg-cab"><button type="button" class="volver bg-cuadro" data-volver aria-label="${volver}">${icono('atras', 18)}</button>
  <h1>${titulo}</h1>${extra}</header>`;

const num = (hex) => parseInt(hex.slice(1), 16);
const aclarar = (hex) => `#${[num(hex) >> 16, (num(hex) >> 8) & 255, num(hex) & 255].map((v) => Math.round(v + (255 - v) * 0.35).toString(16).padStart(2, '0')).join('')}`;
export function cara(u, t = 26, clase = '') {
  const p = persona(u), c = colorDe(u);
  return html`<span class="bg-cara ${clase}" aria-hidden="true" style="${crudo(`--t:${t}px;background:linear-gradient(150deg,${aclarar(c)},${c});color:${tintaSobre(c)}`)}">${p?.foto_url
    ? html`<img src="${miniatura(p.foto_url, anchoPara(t))}" alt="" loading="lazy" decoding="async">` : iniciales(p?.nombre)}</span>`;
}
export const caras = (l, max = 5, t = 26) => html`<span class="bg-caras" style="--t:${t}px">${(l.length > max + 1 ? l.slice(0, max) : l).map((u) => cara(u, t))}${l.length > max + 1 && html`<i>+${l.length - max}</i>`}</span>`;
export const quien = (u) => (soyYo(u) ? 'Tú' : nombreDe(u));

// Mancha de rotulador: borde irregular y salpicaduras, siempre la misma para la misma semilla.
function azar(s) {
  let a = ((s + 1) * 2654435761) | 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const FORMAS = Array.from({ length: 10 }, (_, k) => {
  const r = azar(k * 97 + 5), N = 14, q = (v) => v.toFixed(1);
  const pts = Array.from({ length: N }, (_x, i) => { const a = (i / N) * 2 * Math.PI, d = 37 + r() * 9; return [50 + d * Math.cos(a), 50 + d * Math.sin(a)]; });
  const medio = (i) => { const a = pts[i % N], b = pts[(i + 1) % N]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const d = `M${medio(N - 1).map(q)}${pts.map((p, i) => `Q${p.map(q)} ${medio(i).map(q)}`).join('')}Z`;
  const gotas = Array.from({ length: 3 }, () => { const a = r() * 2 * Math.PI, l = 46 + r() * 2; return `<circle cx="${q(50 + l * Math.cos(a))}" cy="${q(50 + l * Math.sin(a))}" r="${q(1.6 + r() * 2)}"/>`; }).join('');
  return `<g fill="currentColor"><path d="${d}"/>${gotas}</g><path d="${d}" fill="none" stroke="#000" stroke-width="2" opacity=".16"/>`;
});
export const mancha = (semilla) => crudo(`<svg class="bg-mancha" viewBox="0 0 100 100" aria-hidden="true" style="--g:${(semilla * 47) % 360}deg">${FORMAS[semilla % FORMAS.length]}</svg>`);
// Salpicaduras de color de las celebraciones.
export function salpicar(cuantas, colores) {
  const r = azar(cuantas * 13);
  return crudo(Array.from({ length: cuantas }, (_, i) => {
    const t = 30 + r() * 110;
    return `<span style="left:${(r() * 110 - 8).toFixed(1)}%;top:${(r() * 108 - 6).toFixed(1)}%;width:${t.toFixed(0)}px;height:${t.toFixed(0)}px;color:${colores[i % colores.length]};animation-delay:${(i % 4) * 60}ms">${mancha(i * 3 + 1)}</span>`;
  }).join(''));
}

// El carton. tocable: son botones que marcan; escribe: son botones para cambiar lo que pone (una casilla vacia lleva un mas). textos: false para la version en pequeno (solo manchas). premio: la linea que se resalta.
export function carton(p, u, { tocable = false, escribe = false, textos = true, premio = null } = {}) {
  const m = marcasDe(p), s = situacion(p, u, m), que = premio ?? s.linea, gana = que ? ganadoras(p, u, que) : new Set();
  return html`<div class="bg-rejilla l${p.lado}${textos ? '' : ' mini'}" style="--l:${p.lado}">${s.carton.map((f, i) => {
    const x = m.get(f), clase = `${x ? 'marcada' : ''}${s.casi.has(i) ? ' casi' : ''}${gana.has(i) ? ' gana' : ''}`, texto = p.frases[f].texto;
    if (escribe) return html`<button type="button" class="${texto ? 'escrita' : 'vacia'}" data-i="${i}" aria-label="${texto ? `Cambiar: ${texto}` : `Escribir la casilla ${i + 1}`}"><span class="t">${texto ? html`<b>${texto}</b>` : icono('mas', 20)}</span></button>`;
    const dentro = html`${x && mancha(f)}${textos && html`<span class="t"><b>${texto ?? ''}</b></span>${x && html`<span class="q"><i>${hora(x.c)}</i></span>`}`}`;
    return tocable ? html`<button type="button" class="${clase}" data-f="${f}" aria-pressed="${String(!!x)}" aria-label="${texto}${x ? `, marcada a las ${hora(x.c)}` : ''}">${dentro}</button>`
      : html`<span class="${clase}" data-f="${f}" ${textos ? '' : html`aria-hidden="true"`}>${dentro}</span>`;
  })}</div>`;
}
// La letra de cada casilla baja hasta que cabe entera. Primero se mide todo y luego se escribe.
export function encajar(raiz) {
  const l = [...raiz.querySelectorAll('.bg-rejilla:not(.mini) .t')].filter((t) => t.clientWidth);
  let quedan = l.map((t) => {
    const e = getComputedStyle(t);
    return { b: t.firstElementChild, px: Math.min(22, 7 + t.clientWidth * 0.1),
      w: t.clientWidth - parseFloat(e.paddingLeft) - parseFloat(e.paddingRight), h: t.clientHeight - parseFloat(e.paddingTop) - parseFloat(e.paddingBottom) };
  });
  while (quedan.length) {
    for (const x of quedan) x.b.style.fontSize = `${x.px}px`;
    quedan = quedan.filter((x) => x.px > 10.5 && (x.b.scrollWidth > x.w + 0.5 || x.b.offsetHeight > x.h + 0.5));
    for (const x of quedan) x.px -= 0.5;
  }
}
export function duracion(p) {
  const min = Math.max(0, Math.floor((new Date(p.terminada_en ?? Date.now()) - new Date(p.creada_en)) / 6e4));
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
}
// "Hugo, Ana y tú". Con varios premiados a la vez, todos.
export function nombres(premios) {
  const l = premios.map((x, i) => (soyYo(x.u) ? (i ? 'tú' : 'Tú') : nombreDe(x.u)));
  return l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`;
}
export const primeros = (p, tipo) => p.premios.filter((x) => x.tipo === tipo && x.puesto === 1);
export const numero = (p, u) => String(p.jugadores.indexOf(u) + 1).padStart(2, '0');
