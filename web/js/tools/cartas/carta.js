// La carta: anverso, reverso, dorso y "a medias". Mide 300 x 419 y se escala al ancho de su caja.
import { html, crear } from '../../core/html.js';
import { dibujo, icono as comun } from '../../core/iconos.js';
import { avatar, nombreDe } from '../../core/gente.js';
import { foto } from './fotos.js';
import { alCambiarPlano } from '../../core/vida.js';

export const RAREZAS = {
  comun: { nombre: 'Común', espera: 400 },
  rara: { nombre: 'Rara', espera: 600 },
  epica: { nombre: 'Épica', espera: 800 },
  legendaria: { nombre: 'Legendaria', espera: 1000 },
  mitica: { nombre: 'Mítica', espera: 1400 },
};
export const ORIGENES = { creada: ['Creada por ti', 'editar'], descubierta: ['Descubierta', 'buscar'], regalada: ['Regalo', 'regalo'], comunitaria: ['Comunitaria', 'grupo'] };

const P = {
  rayo: 'M13.5 2 4 13.5h6.5L9.5 22 20 9.5h-6.6z',
  regalo: 'M12 7C10.5 3.6 6.5 2.8 6.5 5.200 6.500 7 9.500 7 12 7s5.500 0 5.500-1.800C17.500 2.800 13.500 3.600 12 7zM2.500 7.500h8.300v4.500H2.500zm10.700 0h8.300v4.500h-8.300zM4 13.200h6.800V22H6a2 2 0 0 1-2-2zm9.200 0H20V20a2 2 0 0 1-2 2h-4.800z',
  estrella: 'M12 1.800l3.150 6.500 7.050 1-5.100 5 1.200 7.100L12 18.050 5.700 21.400l1.200-7.100-5.100-5 7.050-1z',
  estrellaVacia: 'M12 1.800l3.150 6.500 7.050 1-5.100 5 1.200 7.100L12 18.050 5.700 21.400l1.200-7.100-5.100-5 7.050-1zM12 6.300l1.850 3.700 4.050.6-2.950 2.900.7 4.050L12 15.650l-3.650 1.900.7-4.050-2.950-2.900 4.050-.6z',
  aviso: 'M4 2h2.600v1H19l-2.500 4.500L19 12H6.600v10H4z',
  fecha: 'M7 2h2.500v2h5V2H17v2h1a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h1zM5.500 10v9h13v-9z',
  lugar: 'M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  destello: 'M10 2c.9 5.200 2.300 6.600 7.500 7.500-5.200.9-6.600 2.300-7.500 7.500-.9-5.200-2.300-6.600-7.500-7.500C7.700 8.600 9.100 7.200 10 2zM19 13.500c.4 2.400 1 3 3 3.500-2 .5-2.600 1.100-3 3.500-.4-2.400-1-3-3-3.500 2-.5 2.600-1.100 3-3.500z',
};
export const icono = (n, t = 18) => (P[n] ? dibujo(P[n], t) : comun(n, t));

// Degradados de las gemas, una sola vez para todas.
document.body.append(crear(html`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  ${[['comun', '#B9BABD', '#8C8D91'], ['rara', '#9DBBD3', '#4F7FA8'], ['epica', '#BFA9D6', '#7A5C9E'], ['legendaria', '#E2BE63', '#9A7426']].map(([r, a, b]) =>
    html`<linearGradient id="crt-g-${r}" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`)}
  <linearGradient id="crt-g-mitica" x2="1" y2="1"><stop stop-color="#F2C9DE"/><stop offset=".5" stop-color="#C9D2F2"/><stop offset="1" stop-color="#BFE6DD"/></linearGradient></defs></svg>`));
export const gema = (r) => html`<svg class="crt-gema" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5 22.5 12 12 22.5 1.5 12z" fill="url(#crt-g-${r})"/><path d="M12 1.5 22.5 12H1.5z" fill="#fff" opacity=".5"/><path d="M12 1.5 22.5 12 12 22.5 1.5 12z" fill="none" stroke="rgba(0,0,0,.18)" stroke-width=".8"/></svg>`;

const laminado = (r) => html`${r !== 'comun' && r !== 'rara' && html`<i class="crt-lam"></i>`}${(r === 'legendaria' || r === 'mitica') && html`<i class="crt-foco"></i><i class="crt-chispa"></i>`}<i class="crt-paso"></i>`;
const marco = (r, cuerpo, { viva = false, clase = '' } = {}) =>
  html`<div class="crt-caja"><div class="crt r-${r}${viva ? ' viva' : ''}"><div class="crt-int ${clase}">${cuerpo}</div>${viva ? laminado(r) : html`<i class="crt-brillo"></i>`}</div></div>`;

// El numero lo da el servidor: la posicion entre las cartas que existen. Con el total, "Nº 05 de 51".
export const numero = (c, total) => `Nº ${String(c.numero).padStart(2, '0')}${total ? ` de ${total}` : ''}`;
export const cuando = (f, conHora = true) => {
  const d = new Date(f), dia = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
  return conHora ? `${dia} · ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : dia;
};

// Texto con sitio fijo: baja la letra hasta un minimo y, si aun asi no cabe, corta con puntos suspensivos.
// Tamanos en unidades de la carta (--u).
// Lo que salio se recuerda: la misma carta no se vuelve a medir al pintarla otra vez (las medidas van con la carta, no con la pantalla).
const porAjustar = new Set(), medidos = new Map();
const firma = (el) => `${el.className.replace(' corta', '')}|${el.dataset.max}|${el.dataset.min}|${el.dataset.hueco}|${el.textContent}`;
const recordar = (el, n, lineas) => { if (medidos.size > 2000) medidos.clear(); medidos.set(firma(el), { n, lineas }); };
// Todos a la vez: primero se ponen los tamanos y luego se mide, para no recalcular la pagina por cada texto.
const encajar = () => {
  let van = [...porAjustar].filter((el) => el.isConnected).map((el) => ({ el, t: el.firstElementChild, n: +el.dataset.max, min: +el.dataset.min }));
  porAjustar.clear();
  van = van.filter(({ el }) => {
    const m = medidos.get(firma(el));
    if (!m) return true;
    el.style.setProperty('--t', m.n);
    if (m.lineas) { el.style.setProperty('--lineas', m.lineas); el.classList.add('corta'); }
    return false;
  });
  const cortas = [], todos = van;
  for (const { el, n } of van) { el.classList.remove('corta'); el.style.setProperty('--t', n); }
  while (van.length) {
    const no = van.filter(({ el, t }) => el.clientHeight && !(t.offsetHeight <= el.clientHeight + 1 && t.scrollWidth <= el.clientWidth + 1));
    van = [];
    for (const x of no) { if (x.n > x.min) { x.n -= 0.5; van.push(x); } else cortas.push(x); }
    for (const { el, n } of van) el.style.setProperty('--t', n);
  }
  const lineas = cortas.map(({ el, t }) => Math.max(1, Math.floor((el.clientHeight + 1) / parseFloat(getComputedStyle(t).lineHeight))));
  cortas.forEach(({ el }, i) => { el.style.setProperty('--lineas', lineas[i]); el.classList.add('corta'); });
  for (const x of todos) if (x.el.clientHeight) recordar(x.el, x.n, cortas.includes(x) ? x.el.style.getPropertyValue('--lineas') : 0);
};
customElements.define('crt-texto', class extends HTMLElement {
  connectedCallback() { if (!porAjustar.size) queueMicrotask(encajar); porAjustar.add(this); }
});
// Al llegar las fuentes cambian las medidas.
document.fonts?.addEventListener('loadingdone', () => { medidos.clear(); document.querySelectorAll('crt-texto').forEach((e) => porAjustar.add(e)); encajar(); });
// hueco: lo que cambia el sitio que le queda al texto.
const texto = (t, clase, max, min, hueco = '') => html`<crt-texto class="${clase}" data-hueco="${hueco}" data-max="${max}" data-min="${min}" style="--t:${max}"><span>${t}</span></crt-texto>`;

// Px reales de la foto cuando la carta mide "css" px de ancho (la foto ocupa el 86 %).
export const anchoFoto = (css) => Math.round(css * 0.86 * (devicePixelRatio || 1));
// En la rejilla: dos por fila, o tres desde 560 px; en el PC, de cinco a siete (ver .crt-rejilla).
export const anchoRejilla = () => anchoFoto(innerWidth < 560 ? (innerWidth - 56) / 2 : innerWidth < 1024 ? 488 / 3 : 190);
// En grande, mientras llega la foto buena se ve la miniatura de la lista, que ya suele estar descargada.
export function anverso(c, { viva = false, ancho = anchoRejilla() } = {}) {
  return marco(c.rareza, html`<div class="crt-nombre">${texto(c.nombre, 'una', 16, 12)}${gema(c.rareza)}</div>
    <div class="crt-foto">${c.foto_url && foto(c.foto_url, ancho, viva && anchoRejilla())}${viva && html`<i class="crt-lamfoto"></i>`}</div>
    <div class="crt-linea"><span class="crt-rareza">${RAREZAS[c.rareza].nombre}</span><span>${c.comunitaria ? 'Comunitaria' : cuando(c.fecha, false)}</span></div>
    ${texto(c.descripcion, 'lore', 12.5, 9.5, c.estadisticas.length > 0 ? 'stats' : '')}
    ${c.estadisticas.length > 0 && html`<div class="crt-stats">${c.estadisticas.map((e) => html`<span><small>${e.nombre}</small><b>${e.valor}</b></span>`)}</div>`}
    <div class="crt-pie"><span>${[numero(c), c.lugar].filter(Boolean).join(' · ')}</span><span>PUTEDEX</span></div>`, { viva });
}
// quienes: el boton "Quien la tiene" (tienen.js).
export function reverso(c, est, quienes) {
  const fila = (n, v) => v && html`<div><dt>${n}</dt><dd>${v}</dd></div>`;
  const quien = (id) => html`${avatar(id, 22)}<b>${nombreDe(id)}</b>`;
  return marco(c.rareza, html`<div class="crt-nombre"><b>${c.nombre}</b><span>${numero(c, est.cuenta.total)}</span></div>
    ${texto(c.descripcion, 'lore', 11.5, 7.5)}<dl>
    ${fila('Creada por', quien(c.creador))}
    ${fila('Descubierta por', c.descubierta_en ? quien(c.descubierta_por) : 'Nadie todavía')}
    ${fila('Tipo', c.comunitaria ? 'Comunitaria' : 'Personal')}
    ${fila('Fecha', cuando(c.fecha))}
    ${fila('Lugar', c.lugar)}
    ${fila('Rareza', html`${gema(c.rareza)}${RAREZAS[c.rareza].nombre} · ${est.rarezas[c.rareza] ?? 1} de ${est.cuenta.total}`)}
    ${fila('Claves', html`${icono('privado', 13)}<span class="suave">Secretas · ${c.claves_necesarias} de ${c.claves_total}</span>`)}</dl>${quienes}
    <div class="crt-sello">${gema(c.rareza)}Putedex · Cartas del grupo</div>`, { viva: true, clase: 'crt-rev' });
}
export const dorso = () => html`<div class="crt-caja"><div class="crt r-dorso"><div class="crt-int crt-dorso"><div>${gema('mitica')}<b>PUTEDEX</b><small>Cartas del grupo</small></div></div><i class="crt-brillo"></i></div></div>`;
// Lo unico que se sabe de una carta a medias: rareza y fraccion.
// Una carta que aun no tienes, sin nada: solo su marco de rareza y la silueta.
export const silueta = (rareza) => marco(rareza, html`<div class="crt-nombre"><i style="width:50%"></i>${gema(rareza)}</div><div class="crt-borron"></div><i></i><i style="width:86%"></i><i style="width:60%"></i>`, { clase: 'crt-velada' });
export const velada = (p) => marco(p.rareza, html`<div class="crt-nombre"><i style="width:50%"></i>${gema(p.rareza)}</div><div class="crt-borron"></div><i></i><i style="width:86%"></i><i style="width:60%"></i>
  <div class="crt-fraccion"><b>${p.aciertos}/${p.necesarias}</b><small>${RAREZAS[p.rareza].nombre}</small></div>`, { clase: 'crt-velada' });

// Inclinacion y laminado: con el dedo o el raton, y con el giroscopio si el navegador lo da sin preguntar.
export function animar(el) {
  const poner = (x, y, fuerza = 1) => {
    el.style.setProperty('--mx', `${x * 100}%`); el.style.setProperty('--my', `${y * 100}%`);
    el.style.setProperty('--rx', `${(0.5 - y) * 14 * fuerza}deg`); el.style.setProperty('--ry', `${(x - 0.5) * 14 * fuerza}deg`);
  };
  const quitar = () => { el.classList.remove('tocada'); for (const v of ['--mx', '--my', '--rx', '--ry']) el.style.removeProperty(v); };
  const mueve = (e) => {
    if (el.classList.contains('girando')) return;
    const r = el.getBoundingClientRect(), lim = (v) => Math.min(1, Math.max(0, v));
    el.classList.add('tocada');
    poner(lim((e.clientX - r.left) / r.width), lim((e.clientY - r.top) / r.height));
  };
  let base = null;
  const gira = (e) => {
    if (e.beta === null || el.classList.contains('tocada') || el.classList.contains('girando') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    base ??= { b: e.beta, g: e.gamma };
    // La postura de reposo se va adaptando a como se sujeta el movil.
    base.b += (e.beta - base.b) * 0.01; base.g += (e.gamma - base.g) * 0.01;
    const lim = (v) => Math.min(1, Math.max(0, 0.5 + v / 50));
    el.classList.add('girada');
    poner(lim(e.gamma - base.g), lim(e.beta - base.b), 0.8);
  };
  el.addEventListener('pointerdown', mueve);
  el.addEventListener('pointermove', mueve);
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(t, quitar);
  // El sensor solo escucha con la carta abierta y la app delante.
  const giro = typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission;
  const sensor = (si) => { if (!giro) return; if (si) addEventListener('deviceorientation', gira); else { removeEventListener('deviceorientation', gira); base = null; } };
  sensor(!document.hidden);
  const baja = alCambiarPlano(sensor);
  return () => { sensor(false); baja(); quitar(); el.classList.remove('girada'); };
}

// Las dos caras en la misma mesa. Solo se ve una cada vez: la de detras va en espejo para que al girar salga del derecho.
export const dosCaras = (a, b) => html`<div class="crt-giro"><div class="crt-cara">${a}</div><div class="crt-cara detras">${b}</div></div>`;
// Girar con el boton o deslizando. El gesto se decide al empezar: un deslizamiento horizontal gira la carta;
// cualquier otro movimiento, o dejar el dedo quieto un momento antes de moverlo, es para el laminado.
export function giratoria(mesa, angulo = 0) {
  const giro = mesa.querySelector('.crt-giro'), caras = giro.children;
  let g = angulo, cuadro = 0, dedo = null;
  const poner = (v) => {
    g = v;
    const detras = Math.cos((g * Math.PI) / 180) < 0;
    giro.style.transform = g % 360 ? `perspective(1000px) rotateY(${g}deg)` : '';
    caras[0].style.visibility = detras ? 'hidden' : ''; caras[1].style.visibility = detras ? '' : 'hidden';
  };
  const ir = (fin) => {
    cancelAnimationFrame(cuadro);
    mesa.classList.add('girando');
    const de = g, t0 = performance.now(), ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180 + Math.abs(fin - de) * 1.6;
    const paso = (t) => {
      const k = ms ? Math.min(1, Math.max(0, (t - t0) / ms)) : 1;
      poner(de + (fin - de) * (1 - (1 - k) ** 3));
      if (k < 1) cuadro = requestAnimationFrame(paso); else { cuadro = 0; poner(((fin % 360) + 360) % 360); mesa.classList.remove('girando'); }
    };
    paso(t0);
  };
  const cerca = (v) => Math.round(v / 180) * 180;
  mesa.addEventListener('pointerdown', (e) => {
    if (dedo || cuadro || !e.isPrimary || e.button) return;
    dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, de: g, ancho: mesa.offsetWidth, gira: null, ult: [[e.timeStamp, e.clientX]] };
  });
  mesa.addEventListener('pointermove', (e) => {
    if (e.pointerId !== dedo?.id) return;
    const dx = e.clientX - dedo.x, dy = e.clientY - dedo.y;
    if (dedo.gira === null && Math.hypot(dx, dy) > 8) {
      dedo.gira = Math.abs(dx) > Math.abs(dy) * 1.3 && e.timeStamp - dedo.t < 300;
      if (dedo.gira) {
        mesa.setPointerCapture(e.pointerId);
        mesa.classList.add('girando');
        mesa.classList.remove('tocada');
        for (const v of ['--rx', '--ry', '--mx', '--my']) mesa.style.removeProperty(v);
      }
    }
    if (!dedo.gira) return;
    dedo.ult.push([e.timeStamp, e.clientX]);
    while (dedo.ult.length > 2 && e.timeStamp - dedo.ult[0][0] > 100) dedo.ult.shift();
    poner(dedo.de + Math.max(-180, Math.min(180, (dx / dedo.ancho) * 180)));
  });
  const soltar = (e) => {
    if (e.pointerId !== dedo?.id) return;
    const { gira, de, x, ult } = dedo;
    dedo = null;
    if (!gira) return;
    const dx = e.clientX - x, [t0, x0] = ult[0], v = (e.clientX - x0) / Math.max(1, e.timeStamp - t0);
    const rapido = e.type === 'pointerup' && Math.abs(v) > 0.45 && Math.sign(v) === Math.sign(dx);
    ir(e.type === 'pointercancel' ? de : rapido ? de + Math.sign(dx) * 180 : cerca(g));
  };
  mesa.addEventListener('pointerup', soltar);
  mesa.addEventListener('pointercancel', soltar);
  poner(angulo);
  return { girar: () => { if (!cuadro && !dedo) ir(g + 180); }, angulo: () => cerca(g), parar: () => cancelAnimationFrame(cuadro) };
}
