// Piezas de Piques: iconos de los juegos, caras, cambios de puntos, filas de duelo y hojas.
import * as novedades from '../../core/novedades.js';
import { html, crudo, crear } from '../../core/html.js';
import { abrirCapa, aviso, confirmar, fecha, hace } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import { alCambiar as alCambiarGente, gente, persona, nombreDe, colorDe, tintaSobre, iniciales, miniatura, anchoPara } from '../../core/gente.js';
import * as datos from './datos.js';

// Iconos que se pueden elegir para un juego (24x24, de un solo color).
const tr = (d, w = 2.6) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const JUEGOS = {
  mando: ['Mando', '<path fill-rule="evenodd" d="M7 7h10a5 5 0 0 1 4.800 6.400l-.9 3a2.400 2.400 0 0 1-4.100.9L14.500 15h-5l-2.300 2.300a2.400 2.400 0 0 1-4.100-.9l-.9-3A5 5 0 0 1 7 7zm-.8 1.900v1.400H4.800v1.600h1.400v1.400h1.600v-1.400h1.400v-1.600H7.800V8.900zm10 .2a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 1 0 0-2.600zm2.300 2.300a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 1 0 0-2.600z"/>'],
  pala: ['Pala', '<circle cx="10" cy="10" r="7"/><rect x="13.200" y="13.200" width="3.400" height="8" rx="1.600" transform="rotate(-45 14.900 17.200)"/><circle cx="19" cy="5" r="2.400"/>'],
  cartas: ['Cartas', '<rect x="3" y="5" width="11" height="15" rx="2" transform="rotate(-12 8.500 12.500)" opacity=".5"/><rect x="9" y="4" width="11" height="15" rx="2" transform="rotate(8 14.500 11.500)"/>'],
  billar: ['Billar', '<path fill-rule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zm0 4.600a4.400 4.400 0 1 1 0 8.800 4.400 4.400 0 1 1 0-8.800z"/><path fill-rule="evenodd" d="M12 8.700a1.700 1.700 0 0 0-1.200 2.900 1.900 1.900 0 1 0 2.400 0A1.700 1.700 0 0 0 12 8.700zm0 1a.7.7 0 1 1 0 1.400.7.700 0 1 1 0-1.400zm0 2.500a.8.800 0 1 1 0 1.600.8.800 0 1 1 0-1.600z"/>'],
  volante: ['Volante', `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="12" cy="12" r="2.600"/>${tr('M3.500 11h6M14.500 11h6M12 14.600V21', 3)}`],
  diana: ['Diana', `<circle cx="12" cy="12" r="9" opacity=".35"/><circle cx="12" cy="12" r="5.600" opacity=".6"/><circle cx="12" cy="12" r="2.200"/>${tr('M12 12L21 3M17.500 3H21V6.500', 1.8)}`],
  futbol: ['Fútbol', `<circle cx="12" cy="12" r="8.800" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M12 7.600l4.200 3-1.600 4.900H9.400l-1.600-4.900z"/>${tr('M12 7.600V3.500M16.200 10.600l4-1.300M14.600 15.500l2.500 3.400M9.400 15.500l-2.500 3.400M7.800 10.600l-4-1.300', 1.8)}`],
  baloncesto: ['Baloncesto', `<circle cx="12" cy="12" r="8.800" fill="none" stroke="currentColor" stroke-width="2.200"/>${tr('M12 3.200v17.600M3.200 12h17.600M5.600 5.800c3.600 3.400 3.600 9 0 12.400M18.400 5.800c-3.600 3.400-3.600 9 0 12.400', 1.8)}`],
  raqueta: ['Raqueta', `<ellipse cx="10" cy="9.500" rx="5.800" ry="7" transform="rotate(-38 10 9.500)" fill="none" stroke="currentColor" stroke-width="2.400"/>${tr('M14.300 15 20 21', 3)}${tr('M6.500 6l8 7M5.500 10l6 5M9.500 4.500l5.500 5', 1.2)}`],
  bolos: ['Bolos', '<path d="M8 2.500c2 0 2.900 1.500 2.500 3.500-.3 1.500-.3 2.500.8 4.700 1.300 2.700 1.300 6.800-.3 10.800H5c-1.600-4-1.600-8.100-.3-10.800C5.800 8.500 5.800 7.500 5.500 6 5.100 4 6 2.500 8 2.500z"/><circle cx="17.500" cy="16.500" r="5"/>'],
  dado: ['Dado', '<path fill-rule="evenodd" d="M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm2 3.400a1.600 1.600 0 1 0 0 3.200 1.600 1.600 0 1 0 0-3.200zm8 8a1.600 1.600 0 1 0 0 3.200 1.600 1.600 0 1 0 0-3.200zm-4-4a1.600 1.600 0 1 0 0 3.200 1.600 1.600 0 1 0 0-3.200z"/>'],
  ajedrez: ['Ajedrez', '<path d="M12 2.500a3.600 3.600 0 0 1 2.600 6.100h1.900v2.400h-2.200c.2 3 .9 4.900 2.700 6.500H7c1.800-1.600 2.500-3.500 2.700-6.500H7.500V8.600h1.900A3.600 3.600 0 0 1 12 2.500zM5.500 19h13v2.800h-13z"/>'],
  futbolin: ['Futbolín', `${tr('M2 8h20M2 16h20', 2)}<rect x="5" y="4.500" width="5" height="8" rx="1.600"/><rect x="14" y="12.500" width="5" height="8" rx="1.600"/><circle cx="17" cy="4.500" r="1.800"/>`],
  pulso: ['Fuerza', '<path d="M2 10h2.500v4H2zM5.500 6.500h3.500v11H5.500zM10 10.500h4v3h-4zM15 6.500h3.500v11H15zM19.500 10H22v4h-2.500z"/>'],
  carrera: ['Carrera', `<circle cx="15" cy="4" r="2.300"/>${tr('M7 8.500l4-1.500 3 2-2.500 4.500 3.500 2.500-1 5M10.500 14.500 8.500 18H4M14.500 9.500l2 2H20', 2.4)}`],
  piscina: ['Piscina', `<circle cx="17.500" cy="8" r="2.400"/>${tr('M4 12.500l6-5 4.500 4.500M2 16.500q2.500-2 5 0t5 0 5 0 5 0M2 20.500q2.500-2 5 0t5 0 5 0 5 0', 2)}`],
  jarra: ['Bebida', '<path fill-rule="evenodd" d="M4 7h12v2h2.500A2.500 2.500 0 0 1 21 11.500v4a2.500 2.500 0 0 1-2.500 2.500H16v1.500a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm12 4v5h2.300a.7.700 0 0 0 .7-.7v-3.600a.7.700 0 0 0-.7-.7z"/><path d="M4 6.200a2.800 2.800 0 0 1 3-2.700 3.200 3.200 0 0 1 5.600-.1A2.500 2.500 0 0 1 16 6.200z" opacity=".5"/>'],
  copa: ['Copa', '<g opacity=".4"><path d="M3 5h3v5.500A3.500 3.500 0 0 1 3 7zM21 5h-3v5.500A3.500 3.500 0 0 0 21 7z"/><rect x="7" y="19" width="10" height="3" rx="1.200"/></g><path d="M6 2.500h12V9a6 6 0 0 1-4.800 5.900V18h-2.400v-3.100A6 6 0 0 1 6 9z"/>'],
};
export const COLORES = [['Verde', '#22C55E'], ['Naranja', '#FF7A1A'], ['Rosa', '#F43F5E'], ['Azul', '#2D7BFF'], ['Amarillo', '#FFC83D'], ['Lima', '#A3E635'],
  ['Turquesa', '#14B8A6'], ['Celeste', '#38BDF8'], ['Morado', '#A66BFF'], ['Fucsia', '#E94BC8'], ['Rojo', '#EF4444'], ['Plata', '#A8B0C0']];
const svg = (d, t, clase = '') => crudo(`<svg class="${clase}" width="${t}" height="${t}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${d}</svg>`);
export const deJuego = (id, t = 34) => svg((JUEGOS[id] ?? JUEGOS.copa)[1], t);

const P = {
  atras: '<path d="M15.500 3.500 7 12l8.500 8.500 2.100-2.100L11.200 12l6.400-6.400z"/>',
  mas: '<path d="M10.500 4h3v6.500H20v3h-6.500V20h-3v-6.500H4v-3h6.500z"/>',
  menos: '<rect x="4" y="10.500" width="16" height="3" rx="1.500"/>',
  fecha: '<rect x="3" y="4" width="18" height="18" rx="3" opacity=".35"/><path d="M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2.500H3z"/><rect x="7" y="2" width="2.500" height="5" rx="1.200"/><rect x="14.500" y="2" width="2.500" height="5" rx="1.200"/>',
  nota: '<path opacity=".35" d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><rect x="6" y="7" width="12" height="2.200" rx="1.100"/><rect x="6" y="11" width="8" height="2.200" rx="1.100"/>',
  llama: '<path opacity=".35" d="M12 2c1 3.500 6 6 6 11.500A6 6 0 0 1 6 13.500c0-2.600 1.400-4.200 2.600-5.300.2 1.800 1 3 2.200 3.300C10.300 8 11 4.500 12 2z"/><path d="M12 12c.6 1.600 3 2.700 3 5a3 3 0 0 1-6 0c0-1.300.7-2.100 1.300-2.600.1.900.5 1.400 1.100 1.600-.2-1.600.2-3.200.6-4z"/>',
  editar: '<path d="M4 16.500 15.500 5l3.500 3.500L7.500 20H4zM17 3.500l1.500-1.500L22 5.500 20.500 7z"/>',
  persona: '<circle cx="12" cy="8" r="4.500"/><path d="M3.500 21.500c0-4.600 3.700-7.500 8.500-7.500s8.500 2.900 8.500 7.500z"/>',
};
export const icono = (n, t = 18) => svg(P[n], t);
export const corona = (t = 20) => crudo(`<svg class="pq-corona" width="${t}" height="${Math.round(t * 0.8)}" viewBox="0 0 24 19" aria-hidden="true"><path d="M2 5l5 5 5-8 5 8 5-5-2 12H4z" fill="currentColor"/><rect x="4" y="16" width="16" height="3" rx="1" fill="currentColor"/></svg>`);
export const volverA = (nombre = 'Volver') => html`<button type="button" class="volver pq-cuadro" data-volver aria-label="${nombre}">${icono('atras')}</button>`;
export const cabecera = (titulo, extra = '') => html`<header class="pq-cab">${volverA()}<h1>${titulo}</h1>${extra}</header>`;

const num = (hex) => parseInt(hex.slice(1), 16);
const mezcla = (hex, con, k) => `#${[16, 8, 0].map((d) => Math.round(((num(hex) >> d) & 255) * (1 - k) + con * k).toString(16).padStart(2, '0')).join('')}`;
export const degradado = (color) => `linear-gradient(160deg,${color},${mezcla(color, 0, 0.45)})`;
export function cara(u, t = 38, clase = '') {
  const p = persona(u), c = colorDe(u);
  return html`<span class="pq-cara ${clase}" aria-hidden="true" style="${crudo(`--t:${t}px;background:linear-gradient(150deg,${mezcla(c, 255, 0.35)},${c});color:${tintaSobre(c)}`)}">${p?.foto_url
    ? html`<img src="${miniatura(p.foto_url, anchoPara(t))}" alt="" loading="lazy" decoding="async">` : iniciales(p?.nombre)}</span>`;
}
export const caras = (l, t, clase = '') => html`<span class="pq-caras" style="--t:${t}px">${l.map((u) => cara(u, t, clase))}</span>`;
export const quien = (u) => (u === miId() ? 'Tú' : nombreDe(u));
export const equipo = (l) => l.map(quien).join(' y ');
// Detras de "contra": "contra ti y Ana".
export const contra = (l) => `contra ${l.map((u) => (u === miId() ? 'ti' : nombreDe(u))).join(' y ')}`;
export const cuando = (f) => hace(f).replace(/, .*$/, '');

const NOMBRE = { V: 'Victoria', D: 'Derrota', E: 'Empate' };
export const forma = (l) => html`<span class="pq-forma" role="img" aria-label="${l.length ? `Últimos: ${l.map((x) => NOMBRE[x]).join(', ')}` : ''}">${l.map((x) => html`<i class="${x}">${x}</i>`)}</span>`;
export const ultimos = (l, u, n = 5) => l.slice(0, n).reverse().map((d) => datos.resultado(d, u)); // el ultimo, a la derecha
export const cambio = (c) => (c ? html`<span class="pq-cambio ${c > 0 ? 'sube' : 'baja'}"><svg width="11" height="10" viewBox="0 0 11 10" aria-hidden="true"><path d="${c > 0 ? 'M5.500 0 11 10H0z' : 'M0 0H11L5.500 10z'}" fill="currentColor"/></svg><span class="pq-oculto">${c > 0 ? 'sube' : 'baja'}</span>${Math.abs(c)}</span>` : html`<span class="pq-cambio">=</span>`);
export const llama = (n, texto = false) => n >= 2 && html`<span class="pq-racha" aria-label="${n} victorias seguidas">${icono('llama', 13)}${n}${texto && ' seguidas'}</span>`;

// Un duelo en una lista: rojo contra azul.
export const filaDuelo = (d, conJuego = false) => html`<button type="button" class="pq-duelo" data-duelo="${d.id}">
  <span class="l a">${caras(d.a, 34, 'roja')}<b>${d.a.map((u) => html`<span>${quien(u)}</span>`)}</b></span><strong>${d.pa} – ${d.pb}</strong><span class="l b"><b>${d.b.map((u) => html`<span>${quien(u)}</span>`)}</b>${caras(d.b, 34, 'azul')}</span>
  <span class="pie">${cambio(d.da)}<small>${conJuego && `${datos.juego(d.juego)?.nombre} · `}${cuando(d.fecha)}${d.nota && ` · ${d.nota}`}${novedades.marca(d.id)}</small>${cambio(d.db)}</span></button>`;

// Hojas ---------------------------------------------------------------------
export function verDuelo(id) {
  novedades.abrir(id);
  const d = datos.duelo(id), j = d && datos.juego(d.juego);
  if (!j) return;
  const puede = datos.puede(d);
  const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="Duelo de ${j.nombre}"><div class="pq pq-ver" style="--c:${j.color}">
      <a class="pq-chapa" href="#/piques/${j.id}">${deJuego(j.icono, 18)}${j.nombre}</a>
      <div class="pq-choque"><div>${caras(d.a, 58, 'roja')}<b>${equipo(d.a)}</b>${cambio(d.da)}</div><strong>${d.pa} – ${d.pb}</strong><div>${caras(d.b, 58, 'azul')}<b>${equipo(d.b)}</b>${cambio(d.db)}</div></div>
      ${d.nota && html`<p>${d.nota}</p>`}<small>${fecha(d.fecha)}${d.autor && ` · lo apuntó ${d.autor === miId() ? 'tú' : nombreDe(d.autor)}`.replace('lo apuntó tú', 'lo apuntaste tú')}</small></div>
    ${d.a.length === 1 && html`<a class="boton secundario" href="#/piques/cara/${d.a[0]}/${d.b[0]}">Cara a cara</a>`}
    ${puede && html`<a class="boton secundario" href="#/piques/duelo/${d.id}">Editar</a><button type="button" class="boton peligro" data-borrar>Borrar</button>`}
    <button type="button" class="boton fantasma" data-cerrar>Cerrar</button></section></div>`);
  const capa = abrirCapa(el);
  el.addEventListener('click', async (e) => {
    if (e.target === el || e.target.closest('[data-cerrar], a')) return capa.cerrar();
    if (!e.target.closest('[data-borrar]')) return;
    if (!(await confirmar('Borrar este duelo', 'Se recalculan los puntos de todos los duelos posteriores de este juego.', 'Borrar'))) return;
    try { await datos.borrarDuelo(d.id); capa.cerrar(); aviso('Duelo borrado. Puntos recalculados.'); } catch (x) { aviso(mensaje(x)); }
  });
}
// Elegir a una persona. fuera: las que no se pueden elegir. Devuelve su id o null.
export function elegirPersona(titulo, fuera = []) {
  return new Promise((ok) => {
    let u = null;
    const l = gente().filter((p) => p.activo && !fuera.includes(p.id));
    const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="${titulo}"><h2>${titulo}</h2>
      <div class="pq pq-gente">${l.map((p) => html`<button type="button" data-u="${p.id}">${cara(p.id, 54)}<b>${quien(p.id)}</b></button>`)}</div>
      <button type="button" class="boton fantasma" data-cerrar>Cancelar</button></section></div>`);
    const capa = abrirCapa(el, () => ok(u));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-u]');
      if (b) u = b.dataset.u;
      if (b || e.target === el || e.target.closest('[data-cerrar]')) capa.cerrar();
    });
  });
}
// Lo comun a todas las pantallas: pintar con los datos guardados, refrescar y seguir en directo. pulsar(e) recibe los toques.
export function pantalla(raiz, dibujar, pulsar, salir) {
  let vivo = true;
  const pinta = () => { if (vivo) dibujar(); };
  const toca = (e) => {
    if (e.target.closest('[data-volver]')) return salir();
    const d = e.target.closest('[data-duelo]');
    if (d) return verDuelo(d.dataset.duelo);
    pulsar?.(e);
  };
  raiz.addEventListener('click', toca);
  pinta();
  datos.cargarCache().then(() => datos.refrescar()).then(pinta, (e) => { if (vivo) aviso(mensaje(e)); });
  const bajas = [datos.alCambiar(pinta), datos.enDirecto(), alCambiarGente(pinta), novedades.alCambiar(pinta)];
  return () => { vivo = false; bajas.forEach((f) => f()); raiz.removeEventListener('click', toca); };
}
