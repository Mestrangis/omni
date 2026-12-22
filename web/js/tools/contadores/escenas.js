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
// Intensidad que elige quien lo crea (0 a 1; .5 es la de serie). Las capas la leen como --f en temas.css; aqui cambia
// cuantas particulas hay (con tope, que cada una es una capa) y lo grandes que son.
const fuerza = (c) => (c.tema_intensidad ?? 50) / 100;
let f = 0.5; // la de la escena que se esta montando
// Particulas: left en %, tamano, duracion, retraso y desvio.
function motas(clase, base, semilla, { x = [0, 100], t = [3, 6], d = [4, 8], lado = 8 }) {
  const r = azar(semilla), cuantas = Math.min(46, Math.round(base * (f <= 0.5 ? 0.3 + 1.4 * f : 1 + 1.4 * (f - 0.5)))), crece = f <= 0.5 ? 0.8 + 0.4 * f : 1 + 1.2 * (f - 0.5);
  return crudo(Array.from({ length: cuantas }, () => { const dur = r(...d), w = n1(r(...t) * crece);
    return `<i class="${clase}" style="left:${n1(r(...x))}%;width:${w}px;height:${w}px;--d:${n1(dur)}s;--dl:-${n1(r(0, dur))}s;--sx:${n1(r(-lado, lado))}px"></i>`; }).join(''));
}

// Cesped en perspectiva: 12 franjas de textura que salen del horizonte.
const CESPED = crudo(`<svg class="tm-cesped" viewBox="0 0 390 844" preserveAspectRatio="none">${Array.from({ length: 12 }, (_, i) => `<polygon points="${99 + 16 * i},300 ${115 + 16 * i},300 ${-655 + 170 * i},844 ${-825 + 170 * i},844" fill="${i % 2 ? '#2F8F3A' : '#287C32'}"/>`).join('')}</svg>`);
// Luz de color que vaga despacio.
const luz = (x, y, w, color, d, tx, ty) => crudo(`<i class="tm-mancha" style="left:${x}%;top:${y};width:${w}px;height:${w}px;--k:${color};--d:${d}s;--dl:-${d / 2}s;--tx:${tx}px;--ty:${ty}px"></i>`);

// Dibujos de tres temas (interruptor "Detalles"): hielos, porteria y bocadillos.
const RED = crudo(`<svg width="100%" height="100%"><defs><pattern id="tm-malla" width="22" height="19" patternUnits="userSpaceOnUse"><path d="M0 9.5 5.5 0H16.5L22 9.5 16.5 19H5.5Z" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.2"/></pattern></defs><rect width="100%" height="100%" fill="url(#tm-malla)"/></svg>`);
// Bocadillo de comic a la medida de su texto.
function bocadillo(texto, color, izq) {
  const t = texto.toLocaleUpperCase('es'), w = 28 + Math.max(2, t.length) * 12.6, x = izq ? 20 : w - 34, p = izq ? 10 : w - 10, q = izq ? 34 : w - 20;
  return html`<svg viewBox="-2 -2 ${n1(w + 4)} 66" style="width:${n1((w + 4) * 0.95)}px"><path d="M14 0H${w - 14}Q${w} 0 ${w} 14V34Q${w} 48 ${w - 14} 48H14Q0 48 0 34V14Q0 0 14 0Z" fill="${color}" stroke="#111" stroke-width="3"/><path d="M${x} 46 ${p} 62 ${q} 46" fill="${color}" stroke="#111" stroke-width="3" stroke-linejoin="round"/><text x="${n1(w / 2)}" y="33" text-anchor="middle" font-size="24" fill="#111">${t}</text></svg>`;
}
const corta = (t) => { const s = t.trim().replace(/\s+/g, ' '); return s.length <= 14 ? s : `${s.slice(0, 13).replace(/\s\S{0,3}$/, '')}…`; };
const hielo = (x, r, dl) => `<b class="tm-hielo" style="left:${x}%;--r:${r}deg;--dl:-${dl}s"></b>`;
export const CON_DETALLES = ['cubatas', 'futbol', 'gilipolleces'];

// Escenas -------------------------------------------------------------------
// Ambiente: humo, liquido, llamas, particulas, luces, texturas y degradados. d: con los dibujos de arriba.
// m: 'lista', 'detalle' o 'muestra' (selector). foto: hay imagen debajo, asi que no se pinta el fondo opaco.
const OLAS = crudo('<i class="tm-ola dos"></i><i class="tm-ola"></i>');
const SITIOS = [[5, 13, -6, '#FFFFFF', 1], [48, 19, 5, '#FFD23F', 0], [9, 27, 4, '#3DD6F5', 1], [42, 33, -5, '#FFFFFF', 0], [14, 41, 3, '#FF4F9E', 1]];
const bocadillos = (g, frases) => (frases?.length ? frases.map(corta) : ['¿Eh?', 'Ja, ja', 'Ains…']).slice(0, g ? 5 : 1).map((t, i) => { const [x, y, r, col, izq] = g ? SITIOS[i] : [0, 0, -5, '#FFD23F', 0];
  return html`<div class="tm-bocata" style="${g ? `left:${x}%;top:${y}%;` : ''}--r:${r}deg;--d:${5 + i}s;--dl:-${n1(i * 1.3 + 0.4)}s">${bocadillo(t, col, izq)}</div>`; });
const ESCENAS = {
  cubatas: (g, foto, d) => html`<div class="tm-liquido"><div class="tm-cola"></div>${OLAS}${motas('tm-burbuja', g ? 30 : 11, 11, { t: g ? [3, 9] : [2.4, 5], d: g ? [4.5, 9] : [3.6, 7.6] })}${d && crudo(g ? hielo(13, -1, 2.6) + hielo(50, 7, 0.6) + hielo(76, -20, 1.5) : hielo(44, -16, 1.6) + hielo(66, 9, 0.5))}</div>`,
  humo: (g) => html`<i class="tm-nube a"></i><i class="tm-nube b"></i><i class="tm-nube c"></i>${f > 0.65 && crudo('<i class="tm-nube d"></i>')}`,
  futbol: (g, foto, d) => html`${!foto && (g ? CESPED : crudo('<i class="tm-rayas"></i>'))}<i class="tm-foco"></i><i class="tm-foco der"></i>${motas('tm-brizna', g ? 18 : 6, 71, { t: [1.6, 3], d: [7, 13], lado: g ? 40 : 14 })}${d && html`${!g && crudo('<i class="tm-cal"></i>')}<div class="tm-porteria"><div class="tm-red">${RED}</div></div>`}`,
  tiempo: (g) => html`<i class="tm-duna"></i>${motas('tm-grano', g ? 30 : 16, 23, { t: [1.4, 2.8], d: [6, 13.5], lado: 10 })}`,
  gilipolleces: (g, foto, d, frases) => html`<i class="tm-trama"></i>${g ? html`<i class="tm-calor"></i>${luz(50, '6%', 320, 'rgba(255,79,158,.5)', 9, -120, 60)}${luz(-20, '26%', 300, 'rgba(61,214,245,.34)', 11, 110, -50)}` : html`${luz(58, '-40px', 190, 'rgba(255,79,158,.5)', 8, -60, 20)}${luz(26, '10px', 170, 'rgba(61,214,245,.34)', 10, 50, -20)}`}${motas('tm-confeti', g ? 22 : 8, 37, { t: [3, 6], d: g ? [5, 10] : [4, 7], lado: g ? 30 : 12 })}${d && bocadillos(g, frases)}`,
  discoteca: (g) => (g ? html`<i class="tm-haz" style="--a:-38deg;--b:12deg;--d:4s;--dl:-.6s;--k:rgba(255,43,214,.75)"></i><i class="tm-haz" style="--a:30deg;--b:-20deg;--d:5s;--dl:-1s;--k:rgba(34,228,255,.7)"></i><i class="tm-haz" style="--a:-12deg;--b:42deg;--d:6s;--dl:-2s;--k:rgba(255,225,77,.55)"></i><i class="tm-haz" style="--a:14deg;--b:-44deg;--d:7s;--dl:-3s;--k:rgba(124,77,255,.7)"></i>
      ${luz(-25, '70%', 320, 'rgba(255,43,214,.5)', 7, 120, -30)}${luz(50, '74%', 300, 'rgba(34,228,255,.45)', 9, -130, -20)}${motas('tm-brillo', 18, 31, { t: [3, 6], d: [1.6, 3.8] })}`
    : html`${luz(45, '-60px', 220, 'rgba(255,43,214,.65)', 6, 80, 30)}${luz(70, '-30px', 200, 'rgba(34,228,255,.55)', 7, -90, 20)}${luz(20, '-40px', 180, 'rgba(255,225,77,.4)', 8, 60, 10)}`),
  fuego: (g) => html`<i class="tm-resplandor"></i><div class="tm-llamas"><i></i></div>${motas('tm-ascua', g ? 20 : 5, 43, { x: g ? [4, 96] : [40, 96], t: [1.6, 3.4], d: g ? [3.4, 6] : [3.2, 4.4], lado: g ? 34 : 10 })}`,
  bote: (g) => html`<i class="tm-oro"></i><i class="tm-lustre"></i>${motas('tm-grano', g ? 26 : 10, 57, { t: [1.6, 3.4], d: [5, 11], lado: g ? 24 : 10 })}${motas('tm-brillo', g ? 16 : 7, 59, { t: [2, 4.5], d: [1.8, 4] })}`,
  resaca: (g) => html`<i class="tm-mareo"></i>${motas('tm-gas', g ? 16 : 6, 61, { t: [2, 4], d: g ? [5, 9] : [2.4, 4.4], lado: g ? 12 : 4 })}`,
};
export function escena(c, m, { foto = !!c.imagen_url, frases = null } = {}) {
  f = fuerza(c);
  return html`<div class="tm tm-${c.tema} tm-${m}${foto ? ' con-foto' : ''}${m === 'lista' && c.tema_quieto ? ' quieto' : ''}" style="--f:${f}" aria-hidden="true">${ESCENAS[c.tema](m === 'detalle', foto, c.tema_detalles !== false, frases)}</div>`;
}

// Lo que depende del numero: el liquido sube y baja cada 10 y el fuego sube con la racha.
export function medir(el, c, valor) {
  if (!temaDe(c)) return;
  const v = c.tipo === 'tiempo' || c.tipo === 'cuenta' ? tiempoDe(c).d : valor;
  el.style.setProperty('--nivel', v ? (((v - 1) % 10) + 1) / 10 : 0);
  el.style.setProperty('--racha', Math.min(1, v / 40).toFixed(2));
}

// Animacion al sumar ----------------------------------------------------------
// Particulas que saltan desde un punto en abanico. colores: se van turnando.
function estallar(g, cuantas, semilla, colores, clase = '') {
  const r = azar(semilla), n = g ? cuantas * 2 : cuantas;
  return crudo(Array.from({ length: n }, (_, i) => { const a = -Math.PI * (0.08 + (0.84 * (i + 0.5)) / n), k = r(0.5, 1.1) * (g ? 320 : 115);
    return `<i class="tm-chispa ${clase}" style="--k:${colores[i % colores.length]};--w:${n1(r(3, g ? 8 : 5.5))}px;--tx:${Math.round(Math.cos(a) * k * 0.75)}px;--ty:${Math.round(Math.sin(a) * k)}px"></i>`; }).join(''));
}
// Burbujas que suben de golpe desde el fondo.
function subir(g, clase, semilla) {
  const r = azar(semilla);
  return crudo(Array.from({ length: g ? 26 : 12 }, () => { const w = n1(r(3, g ? 12 : 7)); return `<i class="tm-borboton ${clase}" style="left:${n1(r(6, 94))}%;width:${w}px;height:${w}px;--ty:-${Math.round(r(0.5, 1) * (g ? 460 : 130))}px;--tx:${Math.round(r(-12, 12))}px;--dl:${Math.round(r(0, 450))}ms"></i>`; }).join(''));
}
const GOLPES = {
  cubatas: (g) => html`${subir(g, '', 13)}${crudo([[-40, -50], [-22, -74], [2, -82], [24, -66], [42, -46], [12, -40]].map(([x, y], i) => `<i class="tm-gota" style="--tx:${g ? x : x / 2}px;--ty:${g ? y : y / 2}px;--w:${i % 2 ? 5 : 7}px"></i>`).join(''))}`,
  humo: (g) => { const r = azar(5); return html`<div class="tm-bocanada">${crudo(Array.from({ length: g ? 16 : 9 }, (_, i) => `<i style="--w:${Math.round(r(30, 52) * (g ? 2 : 1))}px;--tx:${Math.round(r(-70, 50) * (g ? 2 : 1))}px;--ty:${Math.round(r(-105, -40) * (g ? 2.4 : 1))}px;--dl:${Math.round(i * (g ? 34 : 45))}ms"></i>`).join(''))}</div>`; },
  futbol: (g) => html`<i class="tm-flash"></i>${estallar(g, 12, 17, ['#8BE07A', '#FFF8DC', '#4CB84F'])}`,
  tiempo: (g) => html`<i class="tm-destello"></i>${estallar(g, 14, 21, ['#E8C48A', '#FFE9C2', '#C99B55'], 'lenta')}`,
  gilipolleces: (g) => estallar(g, 16, 25, ['#FFD23F', '#FF4F9E', '#3DD6F5', '#FFFFFF']),
  discoteca: () => crudo('<i class="tm-estrobo"></i>'),
  fuego: (g) => estallar(g, 9, 9, ['#FFE7A3']),
  bote: (g) => html`<i class="tm-destello"></i>${estallar(g, 14, 29, ['#FFF6D2', '#E8C25A', '#FFDF7A'])}`,
  resaca: (g) => subir(g, 'clara', 33),
};
const DURA = { cubatas: 1600, humo: 1900, futbol: 1200, tiempo: 1700, gilipolleces: 1200, discoteca: 600, fuego: 1200, bote: 1200, resaca: 1600 };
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
    if (c.tema === 'discoteca') marco.querySelectorAll('.tm .tm-haz, .tm .tm-mancha').forEach((h) => h.getAnimations().forEach((a) => { a.playbackRate = 4; setTimeout(() => { a.playbackRate = 1; }, 600); }));
    if (c.tema === 'futbol') mover($('.tm-red'), [{ transform: 'none' }, { transform: 'scale(1.09,1.14)', offset: 0.25 }, { transform: 'scale(.98)', offset: 0.6 }, { transform: 'none' }], 700);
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
      if (c.tema === 'humo') { delante = crear(crudo('<div class="tm tm-humo tm-detalle tm-delante" aria-hidden="true"><i class="tm-nube"></i></div>')); delante.style.setProperty('--f', fuerza(c)); marco.append(delante); }
      if (['humo', 'fuego', 'resaca', 'tiempo'].includes(c.tema)) {
        const para = detras;
        import('./lienzo.js').then((l) => { if (!vivo || detras !== para) return; lienzo = l.lienzo(para.querySelector('.tm'), c.tema, fuerza(c)); aplicar(); }, console.warn);
      }
      aplicar();
    },
    sumar(c) { if (!detras) return; golpear(detras, c, { grande: true }); if (!quieto.matches) lienzo?.golpe(); },
    parar() { vivo = false; quitar(); io.disconnect(); quieto.removeEventListener('change', aplicar); baja(); },
  };
}
