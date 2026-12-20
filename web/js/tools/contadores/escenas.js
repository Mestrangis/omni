// Capas animadas de los temas. En la franja y en el selector solo hay CSS, SVG y dos WebP; el detalle anade un unico
// lienzo (shader o 2D) a media resolucion y 30 fps. Todo lleva retrasos negativos: en pausa se ve quieto a medio camino.
import { html, crudo, crear } from '../../core/html.js';
import { temaDe } from './temas.js';
import { tiempoDe } from './estilo.js';
import { alCambiarPlano, enPrimerPlano } from '../../core/vida.js';

export const quieto = matchMedia('(prefers-reduced-motion: reduce)');
// Azar siempre igual: la misma franja da siempre el mismo HTML y no se repinta sin motivo.
function azar(s) {
  let a = s;
  return (min, max) => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return min + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (max - min); };
}
const n1 = (x) => x.toFixed(1);
// Particulas: left en %, tamano, duracion, retraso y desvio.
function motas(clase, cuantas, semilla, { x = [0, 100], t = [3, 6], d = [4, 8], lado = 8 }) {
  const r = azar(semilla);
  return crudo(Array.from({ length: cuantas }, () => { const dur = r(...d), w = n1(r(...t));
    return `<i class="${clase}" style="left:${n1(r(...x))}%;width:${w}px;height:${w}px;--d:${n1(dur)}s;--dl:-${n1(r(0, dur))}s;--sx:${n1(r(-lado, lado))}px"></i>`; }).join(''));
}

// Dibujos (SVG) -----------------------------------------------------------
const LIMA = crudo(`<svg class="tm-hielo tm-lima" viewBox="0 0 60 60"><circle cx="30" cy="30" r="28" fill="#9ACD3C"/><circle cx="30" cy="30" r="24" fill="#E6F29A"/><path d="M8 30H52M30 8V52M14.4 14.4 45.6 45.6M45.6 14.4 14.4 45.6" stroke="#F4F9D8" stroke-width="2"/><circle cx="30" cy="30" r="24" fill="none" stroke="#F4F9D8" stroke-width="2"/></svg>`);
const PORRO = crudo(`<svg class="tm-porro" viewBox="0 0 240 70"><defs><linearGradient id="tm-papel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBF5E6"/><stop offset=".55" stop-color="#E9DEC4"/><stop offset="1" stop-color="#C9BA98"/></linearGradient><radialGradient id="tm-brasa"><stop offset="0" stop-color="#FFE7A0"/><stop offset=".35" stop-color="#FF8A1F"/><stop offset=".7" stop-color="#E0400F"/><stop offset="1" stop-color="#E0400F" stop-opacity="0"/></radialGradient></defs>
  <g transform="rotate(-14 120 35)"><path d="M20 30 200 22Q208 35 200 48L20 40Z" fill="url(#tm-papel)"/><path d="M60 29 70 41M95 27 106 43M130 26 142 44M165 24 176 46" stroke="#D6C7A3" stroke-width="1.4" opacity=".8"/><rect x="14" y="29" width="30" height="12" rx="2" fill="#C9A66B"/><path d="M18 30V40M24 30V40M30 30V40M36 30V40" stroke="#A9884F" stroke-width="1.2"/><path d="M200 22Q212 35 200 48Q206 35 200 22Z" fill="#6E6A62"/><ellipse cx="206" cy="35" rx="6" ry="11" fill="#8C877C"/><ellipse class="tm-brasa" cx="208" cy="35" rx="13" ry="17" fill="url(#tm-brasa)"/></g>
  <path class="tm-hilo" d="M206 14C200-10 222-30 210-56S214-100 204-130" fill="none" stroke="rgba(228,232,226,.55)" stroke-width="2.4" stroke-linecap="round"/></svg>`);
const RED = crudo(`<svg width="100%" height="100%"><defs><pattern id="tm-malla" width="22" height="19" patternUnits="userSpaceOnUse"><path d="M0 9.5 5.5 0H16.5L22 9.5 16.5 19H5.5Z" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.2"/></pattern></defs><rect width="100%" height="100%" fill="url(#tm-malla)"/></svg>`);
const BALON = crudo(`<svg viewBox="0 0 70 70"><defs><radialGradient id="tm-cuero" cx=".35" cy=".3"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#C9CDD3"/></radialGradient></defs><circle cx="35" cy="35" r="33" fill="url(#tm-cuero)" stroke="#111" stroke-width="1.5"/><path d="M35 22 47 31 42 45H28L23 31Z" fill="#111"/><path d="M35 22V4M47 31 63 25M42 45 52 60M28 45 18 60M23 31 7 25" stroke="#111" stroke-width="1.6"/><path d="M30 4Q35 1 40 4L35 9ZM63 20Q68 28 66 34L60 30ZM55 60Q48 66 42 67L46 60ZM15 60Q22 66 28 67L24 60ZM7 20Q2 28 4 34L10 30Z" fill="#111"/></svg>`);
// Cesped en perspectiva: 12 franjas que salen del horizonte.
const CESPED = crudo(`<svg class="tm-cesped" viewBox="0 0 390 844" preserveAspectRatio="none">${Array.from({ length: 12 }, (_, i) => `<polygon points="${99 + 16 * i},300 ${115 + 16 * i},300 ${-655 + 170 * i},844 ${-825 + 170 * i},844" fill="${i % 2 ? '#2F8F3A' : '#287C32'}"/>`).join('')}<path d="M75 844Q195 654 315 844M0 372H390" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="3"/></svg>`);
const ARENA = crudo(`<svg class="tm-reloj" viewBox="0 0 150 230"><defs><linearGradient id="tm-madera" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#D4A468"/><stop offset="1" stop-color="#9C6E36"/></linearGradient></defs><rect x="8" y="2" width="134" height="16" rx="5" fill="url(#tm-madera)"/><rect x="8" y="212" width="134" height="16" rx="5" fill="url(#tm-madera)"/><path d="M14 18h7V212h-7ZM129 18h7V212h-7Z" fill="#B88A4E"/><path d="M32 20H118C118 70 82 96 79 115C82 134 118 160 118 210H32C32 160 68 134 71 115C68 96 32 70 32 20Z" fill="rgba(159,183,217,.1)" stroke="rgba(190,210,235,.7)" stroke-width="2.5"/><path d="M48 62H102C96 80 80 96 75 106C70 96 54 80 48 62Z" fill="#E8C48A"/><path class="tm-chorrito" d="M75 106V182" stroke="#E8C48A" stroke-width="2.6" stroke-linecap="round"/><path d="M38 208C52 182 66 176 75 176C84 176 98 182 112 208Z" fill="#E0B878"/><path d="M40 26C44 60 60 80 66 98" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2.5" stroke-linecap="round"/></svg>`);
const BILLETE = crudo(`<svg viewBox="0 0 120 60"><rect x="1" y="1" width="118" height="58" rx="6" fill="#2E7D4F" stroke="#1D5535" stroke-width="2"/><rect x="7" y="7" width="106" height="46" rx="4" fill="none" stroke="#A8E0B5" stroke-width="1.5" stroke-dasharray="3 2"/><circle cx="60" cy="30" r="15" fill="#A8E0B5"/><g class="tm-negra"><text x="60" y="36" text-anchor="middle" font-size="15" fill="#1D5535">PP</text><text x="13" y="22" font-size="12" fill="#A8E0B5">50</text><text x="88" y="50" font-size="12" fill="#A8E0B5">50</text></g></svg>`);
const MONEDA = crudo(`<svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="22" fill="#B8902F"/><circle cx="23" cy="23" r="18" fill="#E8C25A"/><text class="tm-negra" x="23" y="29" text-anchor="middle" font-size="15" fill="#8C6A1E">PP</text></svg>`);
const ESTALLIDO = crudo(`<svg class="tm-estallido" viewBox="40 40 310 260"><polygon points="${Array.from({ length: 32 }, (_, i) => { const a = (i * Math.PI) / 16, r = i % 2 ? 104 : i % 4 ? 134 : 150; return `${n1(195 + r * Math.cos(a))},${n1(170 + r * 0.8 * Math.sin(a))}`; }).join(' ')}" fill="#FFD23F" stroke="#111" stroke-width="4" stroke-linejoin="round"/></svg>`);
// Bocadillo de comic a la medida de su texto.
function bocadillo(texto, color, izq) {
  const t = texto.toLocaleUpperCase('es'), w = 28 + Math.max(2, t.length) * 12.6, x = izq ? 20 : w - 34, p = izq ? 10 : w - 10, q = izq ? 34 : w - 20;
  return html`<svg viewBox="-2 -2 ${n1(w + 4)} 66" style="width:${n1((w + 4) * 0.95)}px"><path d="M14 0H${w - 14}Q${w} 0 ${w} 14V34Q${w} 48 ${w - 14} 48H14Q0 48 0 34V14Q0 0 14 0Z" fill="${color}" stroke="#111" stroke-width="3"/><path d="M${x} 46 ${p} 62 ${q} 46" fill="${color}" stroke="#111" stroke-width="3" stroke-linejoin="round"/><text x="${n1(w / 2)}" y="33" text-anchor="middle" font-size="24" fill="#111">${t}</text></svg>`;
}
const corta = (t) => { const s = t.trim().replace(/\s+/g, ' '); return s.length <= 14 ? s : `${s.slice(0, 13).replace(/\s\S{0,3}$/, '')}…`; };

// Escenas -------------------------------------------------------------------
// m: 'lista', 'detalle' o 'muestra' (selector). foto: hay imagen debajo, asi que no se pinta el fondo opaco.
const OLAS = crudo('<i class="tm-ola dos"></i><i class="tm-ola"></i>');
const ESCENAS = {
  cubatas: (g) => html`<div class="tm-liquido"><div class="tm-cola"></div>${OLAS}${motas('tm-burbuja', g ? 22 : 8, 11, { t: g ? [4, 8] : [3, 5], d: g ? [4.5, 9] : [3.6, 7.6] })}
    ${g ? crudo('<b class="tm-hielo" style="left:15%;--r:-1deg;--dl:-2.6s"></b><b class="tm-hielo" style="left:54%;--r:7deg;--dl:-.6s"></b><b class="tm-hielo" style="left:76%;--r:-20deg;--dl:-1.5s"></b>') : crudo('<b class="tm-hielo" style="left:50%;--r:-16deg;--dl:-1.6s"></b>')}${g && LIMA}</div>
    ${g && crudo('<i class="tm-reflejo a"></i><i class="tm-reflejo b"></i><i class="tm-reflejo c"></i>')}`,
  humo: (g) => html`<i class="tm-nube a"></i><i class="tm-nube b"></i>${g && crudo('<i class="tm-nube c"></i>')}${PORRO}`,
  futbol: (g, foto) => (g ? html`${!foto && CESPED}<i class="tm-foco"></i><i class="tm-foco der"></i><div class="tm-porteria"><div class="tm-red">${RED}</div></div>`
    : html`${!foto && crudo('<i class="tm-rayas"></i>')}<i class="tm-cal"></i><div class="tm-porteria"><div class="tm-red">${RED}</div></div>`),
  tiempo: (g) => html`${motas('tm-grano', g ? 24 : 10, 23, { t: [1.4, 2.6], d: [6, 13.5], lado: 10 })}${ARENA}`,
  gilipolleces: (g, foto, frases) => {
    const l = (frases?.length ? frases.map(corta) : ['¿Eh?', 'Ja, ja', 'Ains…']).slice(0, g ? 5 : 1);
    const sitios = [[5, 13, -6, '#FFFFFF', 1], [48, 19, 5, '#FFD23F', 0], [9, 27, 4, '#3DD6F5', 1], [42, 33, -5, '#FFFFFF', 0], [14, 41, 3, '#FF4F9E', 1]];
    return html`<i class="tm-trama"></i>${g && crudo('<i class="tm-calor"></i>')}${l.map((t, i) => { const [x, y, r, col, izq] = g ? sitios[i] : [0, 0, -5, '#FFD23F', 0];
      return html`<div class="tm-bocata" style="${g ? `left:${x}%;top:${y}%;` : ''}--r:${r}deg;--d:${5 + i}s;--dl:-${n1(i * 1.3 + 0.4)}s">${bocadillo(t, col, izq)}</div>`; })}`;
  },
  discoteca: (g) => (g ? html`<i class="tm-suelo"></i><i class="tm-haz" style="--a:-38deg;--b:12deg;--d:4s;--dl:-.6s;--k:rgba(255,43,214,.75)"></i><i class="tm-haz" style="--a:30deg;--b:-20deg;--d:5s;--dl:-1s;--k:rgba(34,228,255,.7)"></i><i class="tm-haz" style="--a:-12deg;--b:42deg;--d:6s;--dl:-2s;--k:rgba(255,225,77,.55)"></i><i class="tm-haz" style="--a:14deg;--b:-44deg;--d:7s;--dl:-3s;--k:rgba(124,77,255,.7)"></i>
      <div class="tm-bola"><i></i></div>${motas('tm-brillo', 18, 31, { t: [3, 6], d: [1.6, 3.8] })}`
    : crudo('<i class="tm-mancha" style="left:45%;top:-60px;width:220px;height:220px;--k:rgba(255,43,214,.65);--d:6s;--dl:-3s;--tx:80px;--ty:30px"></i><i class="tm-mancha" style="left:70%;top:-30px;width:200px;height:200px;--k:rgba(34,228,255,.55);--d:7s;--dl:-3.5s;--tx:-90px;--ty:20px"></i><i class="tm-mancha" style="left:20%;top:-40px;width:180px;height:180px;--k:rgba(255,225,77,.4);--d:8s;--dl:-4s;--tx:60px;--ty:10px"></i>')),
  fuego: (g) => html`<i class="tm-resplandor"></i><div class="tm-llamas"><i></i></div>${motas('tm-ascua', g ? 20 : 5, 43, { x: g ? [4, 96] : [40, 96], t: [1.6, 3.4], d: g ? [3.4, 6] : [3.2, 4.4], lado: g ? 34 : 10 })}`,
  bote: (g) => { const r = azar(57);
    return html`${crudo(Array.from({ length: g ? 9 : 3 }, (_, i) => { const d = r(...(g ? [7.6, 11.8] : [6, 8.4]));
      return `<div class="tm-billete" style="left:${n1(g ? r(-4, 80) : 44 + i * 17)}%;width:${Math.round(g ? r(88, 124) : 54)}px;--d:${n1(d)}s;--dl:-${n1((d * (i + r(0, 0.8))) / (g ? 9 : 3))}s;--r:${Math.round(r(-28, 28))}deg;--sx:${Math.round(r(-1, 1) * (g ? 58 : 10))}px">${BILLETE}</div>`; }).join(''))}
      ${g && html`<div class="tm-pila">${crudo(Array.from({ length: 8 }, (_, i) => `<b style="--i:${i}">${MONEDA}</b>`).join(''))}</div>`}`; },
  resaca: (g) => html`<i class="tm-mareo"></i>${g ? html`<div class="tm-vaso"><i class="tm-agua"></i><i class="tm-pastilla"></i>${motas('tm-gas', 16, 61, { x: [30, 66], t: [2, 4], d: [1.5, 2.6], lado: 5 })}</div>`
    : motas('tm-gas', 4, 61, { x: [58, 76], t: [2.4, 3], d: [1.5, 2.4], lado: 1 })}`,
};
export const escena = (c, m, { foto = !!c.imagen_url, frases = null } = {}) => html`<div class="tm tm-${c.tema} tm-${m}${foto ? ' con-foto' : ''}${m === 'lista' && c.tema_quieto ? ' quieto' : ''}" aria-hidden="true">${ESCENAS[c.tema](m === 'detalle', foto, frases)}</div>`;

// Lo que depende del numero: el vaso se llena y se vacia cada 10, la pila crece hasta 8 y el fuego sube con la racha.
export function medir(el, c, valor) {
  if (!temaDe(c)) return;
  const v = c.tipo === 'tiempo' || c.tipo === 'cuenta' ? tiempoDe(c).d : valor;
  el.style.setProperty('--nivel', v ? (((v - 1) % 10) + 1) / 10 : 0);
  el.style.setProperty('--monedas', Math.min(8, v));
  el.style.setProperty('--racha', Math.min(1, v / 40).toFixed(2));
}

// Animacion al sumar ----------------------------------------------------------
const GOLPES = {
  cubatas: (g) => html`<i class="tm-chorro"></i><b class="tm-cubito"></b>${crudo([[-40, -50], [-22, -74], [2, -82], [24, -66], [42, -46], [12, -40]].map(([x, y], i) => `<i class="tm-gota" style="--tx:${g ? x : x / 2}px;--ty:${g ? y : y / 2}px;--w:${i % 2 ? 5 : 7}px"></i>`).join(''))}`,
  humo: (g) => { const r = azar(5); return html`<div class="tm-bocanada">${crudo(Array.from({ length: g ? 14 : 7 }, (_, i) => `<i style="--w:${Math.round(r(26, 46) * (g ? 1.9 : 1))}px;--tx:${Math.round(r(-60, 18) * (g ? 2 : 1))}px;--ty:${Math.round(r(-95, -40) * (g ? 2.2 : 1))}px;--dl:${Math.round(i * (g ? 34 : 45))}ms"></i>`).join(''))}</div>`; },
  futbol: () => html`<i class="tm-flash"></i><div class="tm-balon">${BALON}</div>`,
  tiempo: () => crudo('<i class="tm-destello"></i>'),
  gilipolleces: () => html`${ESTALLIDO}<b class="tm-otra">¡Otra!</b>`,
  discoteca: () => crudo('<i class="tm-estrobo"></i>'),
  fuego: (g) => { const r = azar(9); return crudo(Array.from({ length: g ? 16 : 9 }, (_, i) => { const a = -Math.PI * (0.12 + (0.76 * (i + 0.5)) / (g ? 16 : 9)), k = r(0.7, 1.1) * (g ? 320 : 110); return `<i class="tm-chispa" style="--tx:${Math.round(Math.cos(a) * k * 0.6)}px;--ty:${Math.round(Math.sin(a) * k)}px"></i>`; }).join('')); },
  bote: () => html`<div class="tm-moneda">${MONEDA}</div><svg class="tm-estrella" viewBox="0 0 120 120"><path d="M60 0 68 52 120 60 68 68 60 120 52 68 0 60 52 52Z" fill="#FFF6D2"/></svg>`,
  resaca: () => '',
};
const DURA = { cubatas: 1400, humo: 1800, futbol: 1600, tiempo: 1000, gilipolleces: 1500, discoteca: 600, fuego: 1200, bote: 1500, resaca: 900 };
const mover = (el, pasos, ms, easing = 'ease-out') => el?.animate(pasos, { duration: ms, easing });

// El latido del numero. desde: ms que ya llevaba (si entre medias se ha vuelto a pintar).
export const LATIDO = 500;
export function latir(num, c, desde = 0) {
  if (!num || quieto.matches) return;
  const t = temaDe(c), poner = (a) => { if (a) a.currentTime = desde; };
  if (c.tema === 'resaca') {
    poner(mover(num, [0, -8, 7, -5, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), LATIDO, 'ease-in-out'));
    if (desde || !num.parentElement) return;
    const eco = num.cloneNode(true);
    eco.classList.add('tm-eco');
    eco.querySelectorAll('[data-num]').forEach((x) => x.removeAttribute('data-num'));
    Object.assign(eco.style, { left: `${num.offsetLeft}px`, top: `${num.offsetTop}px`, width: `${num.offsetWidth}px`, height: `${num.offsetHeight}px` });
    num.before(eco);
    mover(eco, [{ opacity: 0, transform: 'none' }, { opacity: 0.6, transform: 'translate(10px,-4px)', offset: 0.15 }, { opacity: 0.35, transform: 'translate(6px,-2px)', offset: 0.6 }, { opacity: 0, transform: 'none' }], 800).onfinish = () => eco.remove();
    return;
  }
  poner(mover(num, [{ transform: 'scale(1)' }, { transform: 'scale(1.13)', offset: 0.35 }, { transform: 'scale(.98)', offset: 0.75 }, { transform: 'scale(1)' }], 320));
  if (c.tema === 'discoteca') poner(mover(num, [{ textShadow: '0 0 24px #FF2BD6, 0 0 48px #22E4FF' }, { textShadow: `0 0 2px ${t.brillo}` }], 1100));
}
// marco: donde esta la escena. Si se suma deprisa, vuelve a empezar.
export function golpear(marco, c, { grande = false } = {}) {
  marco.querySelector('.tm-golpe')?.remove();
  const t = temaDe(c), q = quieto.matches;
  const el = crear(html`<div class="tm-golpe tm-${c.tema} ${grande ? 'tm-detalle' : 'tm-lista'}${q ? ' suave' : ''}" aria-hidden="true">${q ? '' : GOLPES[c.tema](grande)}</div>`);
  el.style.setProperty('--brillo', t.brillo);
  marco.append(el);
  if (!q) {
    const $ = (s) => marco.querySelector(`.tm ${s}`);
    if (c.tema === 'humo') mover($('.tm-brasa'), [{ transform: 'scale(1)' }, { transform: 'scale(1.9)', offset: 0.15 }, { transform: 'scale(1.4)', offset: 0.5 }, { transform: 'scale(1)' }], 1600);
    if (c.tema === 'futbol') $('.tm-red')?.animate([{ transform: 'none' }, { transform: 'scale(1.06) translateY(-8px)', offset: 0.25 }, { transform: 'scale(.99)', offset: 0.65 }, { transform: 'none' }], { duration: 600, delay: grande ? 640 : 480, easing: 'ease-out' });
    if (c.tema === 'tiempo') mover($('.tm-reloj'), [{ transform: 'rotate(0)' }, { transform: 'rotate(180deg)' }], 800, 'cubic-bezier(.6,0,.3,1)');
    if (c.tema === 'gilipolleces') marco.querySelectorAll('.tm .tm-bocata > svg').forEach((s) => mover(s, [0, -6, 5, -3, 0].map((r) => ({ transform: `rotate(${r}deg)` })), 500, 'ease-in-out'));
    if (c.tema === 'discoteca') marco.querySelectorAll('.tm .tm-haz, .tm .tm-mancha').forEach((h) => h.getAnimations().forEach((a) => { a.playbackRate = 4; setTimeout(() => { a.playbackRate = 1; }, 600); }));
    if (c.tema === 'fuego') mover($('.tm-llamas'), [{ transform: 'scaleY(1)' }, { transform: 'scaleY(1.55)', offset: 0.22 }, { transform: 'scaleY(1.15)', offset: 0.6 }, { transform: 'scaleY(1)' }], 1200, 'cubic-bezier(.2,.8,.3,1)');
  }
  setTimeout(() => el.remove(), q ? 320 : DURA[c.tema]);
}

// Escena viva del detalle: el fondo, la capa del tema y su velado se quedan puestos aunque la cabecera se vuelva a
// pintar, y se paran fuera de pantalla. marco: la caja que contiene la cabecera.
export function escenario(marco) {
  let molde = '', detras = null, delante = null, lienzo = null, vivo = true, enVista = true;
  const aplicar = () => { const va = enVista && enPrimerPlano() && !quieto.matches; marco.classList.toggle('tm-viva', va); lienzo?.mover(va); };
  const io = new IntersectionObserver(([e]) => { enVista = e.isIntersecting; aplicar(); });
  io.observe(marco);
  const baja = alCambiarPlano(aplicar);
  quieto.addEventListener('change', aplicar);
  function quitar() { lienzo?.parar(); lienzo = null; detras?.remove(); delante?.remove(); detras = delante = null; }
  return {
    // fondo: lo que devuelve fondo() de franja.js, o nada si el contador no tiene tema.
    poner(c, fondo) {
      const m = String(fondo ?? '');
      if (m === molde) return;
      molde = m;
      quitar();
      if (!m) return;
      detras = crear(html`<div class="cnt-decorado">${fondo}</div>`);
      marco.prepend(detras);
      if (c.tema === 'humo') { delante = crear(crudo('<div class="tm tm-humo tm-detalle tm-delante" aria-hidden="true"><i class="tm-nube"></i></div>')); marco.append(delante); }
      if (['humo', 'fuego', 'resaca', 'tiempo'].includes(c.tema)) {
        const para = detras;
        import('./lienzo.js').then((l) => { if (!vivo || detras !== para) return; lienzo = l.lienzo(para.querySelector('.tm'), c.tema); aplicar(); }, console.warn);
      }
      aplicar();
    },
    sumar(c) { if (!detras) return; golpear(detras, c, { grande: true }); if (!quieto.matches) lienzo?.golpe(); },
    parar() { vivo = false; quitar(); io.disconnect(); quieto.removeEventListener('change', aplicar); baja(); },
  };
}
