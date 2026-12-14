// La carta: anverso, reverso, dorso y "a medias". Mide 300 x 419 y se escala al ancho de su caja.
import { html, crear } from '../../core/html.js';
import { dibujo, icono as comun } from '../../core/iconos.js';
import { avatar, miniatura, nombreDe } from '../../core/gente.js';

export const RAREZAS = {
  comun: { nombre: 'Común', espera: 400 },
  rara: { nombre: 'Rara', espera: 600 },
  epica: { nombre: 'Épica', espera: 800 },
  legendaria: { nombre: 'Legendaria', espera: 1000 },
  mitica: { nombre: 'Mítica', espera: 1400 },
};
export const ORIGENES = { creada: ['Creada por ti', 'editar'], descubierta: ['Descubierta', 'buscar'], regalada: ['Regalo', 'regalo'], comunitaria: ['Comunitaria', 'grupo'] };

const P = {
  buscar: 'M10.5 3a7.5 7.5 0 0 1 6 12l4.7 4.7-2.1 2.1-4.7-4.7A7.5 7.5 0 1 1 10.5 3zm0 2.6a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 1 0 0-9.8z',
  regalo: 'M12 7C10.5 3.6 6.5 2.8 6.5 5.200 6.500 7 9.500 7 12 7s5.500 0 5.500-1.800C17.500 2.800 13.500 3.600 12 7zM2.500 7.500h8.300v4.500H2.500zm10.700 0h8.300v4.500h-8.300zM4 13.200h6.800V22H6a2 2 0 0 1-2-2zm9.200 0H20V20a2 2 0 0 1-2 2h-4.800z',
  borrar: 'M9 2h6v2h5v3H4V4h5zM5.500 8.500h13L17.300 22H6.700z',
  aviso: 'M4 2h2.600v1H19l-2.500 4.500L19 12H6.600v10H4z',
  fecha: 'M7 2h2.500v2h5V2H17v2h1a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h1zM5.500 10v9h13v-9z',
  lugar: 'M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  destello: 'M10 2c.9 5.200 2.300 6.600 7.500 7.500-5.200.9-6.600 2.300-7.500 7.500-.9-5.200-2.300-6.600-7.500-7.500C7.700 8.600 9.100 7.200 10 2zM19 13.500c.4 2.400 1 3 3 3.500-2 .5-2.600 1.100-3 3.500-.4-2.400-1-3-3-3.500 2-.5 2.600-1.100 3-3.500z',
  menos: 'M4 10.500h16v3H4z',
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

export const numero = (c) => `Nº ${String(c.numero).padStart(2, '0')}`;
export const cuando = (f, conHora = true) => {
  const d = new Date(f), dia = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
  return conHora ? `${dia} · ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : dia;
};

export function anverso(c, { viva = false, ancho = 360 } = {}) {
  return marco(c.rareza, html`<div class="crt-nombre"><b>${c.nombre}</b>${gema(c.rareza)}</div>
    <div class="crt-foto"><img src="${miniatura(c.foto_url, ancho)}" alt="" ${viva ? '' : html`loading="lazy"`} draggable="false">${viva && html`<i class="crt-lamfoto"></i>`}</div>
    <div class="crt-linea"><span class="crt-rareza">${RAREZAS[c.rareza].nombre}</span><span>${c.comunitaria ? 'Comunitaria' : cuando(c.fecha, false)}</span></div>
    <p>${c.descripcion}</p>
    ${c.estadisticas.length > 0 && html`<div class="crt-stats">${c.estadisticas.map((e) => html`<span><small>${e.nombre}</small><b>${e.valor}</b></span>`)}</div>`}
    <div class="crt-pie"><span>${[numero(c), c.lugar].filter(Boolean).join(' · ')}</span><span>OMNI</span></div>`, { viva });
}
export function reverso(c, est) {
  const fila = (n, v) => v && html`<div><dt>${n}</dt><dd>${v}</dd></div>`;
  const quien = (id) => html`${avatar(id, 22)}<b>${nombreDe(id)}</b>`;
  return marco(c.rareza, html`<div class="crt-nombre"><b>${c.nombre}</b><span>${numero(c)}</span></div><dl>
    ${fila('Creada por', quien(c.creador))}
    ${fila('Descubierta por', c.descubierta_en ? quien(c.descubierta_por) : 'Nadie todavía')}
    ${fila('Tipo', c.comunitaria ? 'Comunitaria' : 'Personal')}
    ${fila('Fecha', cuando(c.fecha))}
    ${fila('Lugar', c.lugar)}
    ${fila('Rareza', html`${gema(c.rareza)}${RAREZAS[c.rareza].nombre} · ${est.rarezas[c.rareza] ?? 1} de ${est.total}`)}
    ${fila('La tienen', c.tienen >= est.personas ? 'Todo el grupo' : c.tienen === 1 ? '1 persona' : `${c.tienen} personas`)}
    ${fila('Claves', html`${icono('privado', 13)}<span class="suave">Secretas · ${c.claves_necesarias} de ${c.claves_total}</span>`)}</dl>
    <div class="crt-sello">${gema(c.rareza)}Omni · Cartas del grupo</div>`, { viva: true, clase: 'crt-rev' });
}
export const dorso = () => html`<div class="crt-caja"><div class="crt r-dorso"><div class="crt-int crt-dorso"><div>${gema('mitica')}<b>OMNI</b><small>Cartas del grupo</small></div></div><i class="crt-brillo"></i></div></div>`;
// Lo unico que se sabe de una carta a medias: rareza y fraccion.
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
    const r = el.getBoundingClientRect(), lim = (v) => Math.min(1, Math.max(0, v));
    el.classList.add('tocada');
    poner(lim((e.clientX - r.left) / r.width), lim((e.clientY - r.top) / r.height));
  };
  let base = null;
  const gira = (e) => {
    if (e.beta === null || el.classList.contains('tocada') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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
  const giro = typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission;
  if (giro) addEventListener('deviceorientation', gira);
  return () => { if (giro) removeEventListener('deviceorientation', gira); };
}
