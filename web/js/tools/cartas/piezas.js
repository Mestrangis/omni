// Cabecera con las tres pestanas, pasos numericos y la hoja del admin para una palabra.
import { html, crear, pintar } from '../../core/html.js';
import { abrirCapa, confirmar, aviso, vibrar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { nombreDe, yo, alCambiar } from '../../core/gente.js';
import * as datos from './datos.js';
import { botonTienen, abrirTienen } from './tienen.js';
import { icono, anverso, animar } from './carta.js';
import { boton } from '../../core/tutorial.js';
import { anterior } from '../../core/rutas.js';
import { botonVolver, cabeceraDentro } from '../../core/volver.js';

const TABS = [['', 'Colección'], ['descubrir', 'Descubrir'], ['pistas', 'Pistas']];
export const cabecera = (activa) => html`<header class="cabecera crt-cabeza">${botonVolver()}<h1>Cartas</h1>
    ${activa === 'pistas' && yo()?.es_admin && html`<span class="crt-admin" role="img" aria-label="Admin">${icono('escudo', 14)}</span>`}
    ${boton('cartas')}<a class="cuadrado" href="#/cartas/rapido" aria-label="Modo rápido: crear varias cartas">${icono('rayo', 18)}</a><a class="cuadrado" href="#/cartas/nueva" aria-label="Nueva carta">${icono('mas', 18)}</a></header>
  <nav class="crt-tabs" aria-label="Secciones">${TABS.map(([r, n]) => html`<a href="#/cartas${r && `/${r}`}" data-pestana="#/cartas" ${r === activa ? html`aria-current="page"` : ''}>${n}</a>`)}</nav>`;
// En el PC, la columna de la izquierda.
export function lateral(el, activa) {
  const t = [['', 'Colección', 'cartas'], ['descubrir', 'Descubrir', 'buscar'], ['pistas', 'Pistas', 'aviso'], ['creadas', 'Mis creadas', 'editar']];
  const dibujar = () => pintar(el, html`<header>${botonVolver()}<h1>Cartas</h1>${boton('cartas')}</header>
    <nav aria-label="Secciones">${t.map(([r, n, i]) => html`<a href="#/cartas${r && `/${r}`}" data-pestana="#/cartas" ${r === activa ? html`aria-current="page"` : ''}>${icono(i, 18)}${n}</a>`)}</nav>
    <div class="crt-lado-mas"><a class="boton principal" href="#/cartas/nueva">${icono('mas', 16)}Crear carta</a><a class="boton secundario" href="#/cartas/rapido">${icono('rayo', 16)}Modo rápido</a></div>
    ${activa === 'pistas' && yo()?.es_admin && html`<span class="crt-admin">${icono('escudo', 14)}Admin</span>`}`);
  dibujar();
  return alCambiar(dibujar);
}
// Pantallas de dentro: se vuelve a la anterior de Cartas, y el boton dice cual es.
const NOMBRES = { casi: 'Casi encontradas', descubrir: 'Descubrir', pistas: 'Pistas', creadas: 'Mis cartas creadas', rapido: 'Modo rápido', ajustes: 'Ajustes del juego' };
export const deDonde = () => {
  const [a, b] = (anterior('#/cartas') ?? '#/cartas').split('/').slice(2);
  return !a ? 'Cartas' : a === 'casi' && b ? 'Casi encontrada' : NOMBRES[a] ?? 'Carta';
};
export const sub = (titulo, nombre = deDonde()) => cabeceraDentro(nombre, titulo);
export const pasos = (id, valor, min, max, sufijo, nombre) => html`<div class="crt-mm"><button type="button" data-mm="${id}" data-d="-1" ${valor <= min ? 'disabled' : ''} aria-label="Menos: ${nombre}">${icono('menos', 15)}</button>
  <output>${valor}${sufijo && html` <small>${sufijo}</small>`}</output><button type="button" data-mm="${id}" data-d="1" ${valor >= max ? 'disabled' : ''} aria-label="Más: ${nombre}">${icono('mas', 15)}</button></div>`;

// Casi encontradas: tocar una busca sus palabras (alTocar recibe la carta a medias); mantenerla pulsada
// abre su detalle velado. Los elementos llevan data-casi="<id>".
export function casiPulsables(raiz, alTocar) {
  let t = 0, largo = false, x0 = 0, y0 = 0;
  const detalle = (id) => { location.hash = `#/cartas/casi/${id}`; };
  const parar = () => { clearTimeout(t); t = 0; };
  const abajo = (e) => {
    const a = e.target.closest('[data-casi]');
    if (!a || e.button > 0) return;
    largo = false; x0 = e.clientX; y0 = e.clientY; parar();
    t = setTimeout(() => { t = 0; largo = true; vibrar(12); detalle(a.dataset.casi); }, 480);
  };
  const mover = (e) => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) parar(); };
  const tocar = (e) => {
    const a = e.target.closest('[data-casi]');
    if (!a) return;
    e.preventDefault();
    if (largo) { largo = false; return; }
    const c = datos.todo()?.casi.find((x) => x.id === a.dataset.casi);
    if (c) alTocar(c); else detalle(a.dataset.casi);
  };
  const ev = [['pointerdown', abajo], ['pointermove', mover], ['pointerup', parar], ['pointercancel', parar], ['click', tocar]];
  ev.forEach(([n, f]) => raiz.addEventListener(n, f));
  return () => { parar(); ev.forEach(([n, f]) => raiz.removeEventListener(n, f)); };
}
export const palabrasCasi = (c) => html`<div class="crt-palabras crt-casi-pal">${c.palabras.split(/\s+/).filter(Boolean).map((w) => html`<span>${w}</span>`)}</div>`;

// Que hacer con una palabra del tablon (solo admin). "alCambiar" se llama si algo ha cambiado.
export function hojaPalabra(p, alCambiar) {
  let dias = 7, ocupado = false;
  const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="Palabra ${p.palabra}"></section></div>`);
  const hoja = el.firstElementChild, capa = abrirCapa(el);
  const dibujar = () => pintar(hoja, html`<h2>${p.palabra}</h2>
    <p>${p.avisos ? `${p.avisos} ${p.avisos === 1 ? 'aviso' : 'avisos'} de que no tiene sentido` : 'Sin avisos'} · carta de hace ${p.dias} ${p.dias === 1 ? 'día' : 'días'}</p>
    <div class="panel"><button class="fila" data-h="ver">${icono('ver', 20)}<span class="crece">Ver la carta<small>Spoiler: verás la carta entera y sus claves</small></span>${icono('adelante', 16)}</button></div>
    <div class="panel"><div class="crt-paso-fila"><div><b>Castigar al creador</b><small>Días sin poder crear cartas</small></div>${pasos('dias', dias, 1, 365, 'd', 'días de castigo')}</div>
      <button class="fila" data-h="castigar" style="justify-content:center;font-weight:500;min-height:50px">Castigar ${dias} ${dias === 1 ? 'día' : 'días'}</button></div>
    <button class="boton peligro" data-h="borrar">${icono('borrar', 18)}Borrar la carta</button>
    ${p.avisos > 0 && html`<button class="boton fantasma" data-h="ignorar">Ignorar los avisos</button>`}
    <button class="boton fantasma" data-h="cerrar">Cerrar</button>`);
  dibujar();
  hoja.querySelector('button').focus({ preventScroll: true });
  el.addEventListener('click', async (e) => {
    if (e.target === el) return capa.cerrar();
    const mm = e.target.closest('[data-mm]');
    if (mm) { dias = Math.min(365, Math.max(1, dias + +mm.dataset.d)); dibujar(); return hoja.querySelector(`[data-d="${mm.dataset.d}"]`).focus(); }
    const que = e.target.closest('[data-h]')?.dataset.h;
    if (!que || ocupado) return;
    if (que === 'cerrar') return capa.cerrar();
    ocupado = true;
    try {
      if (que === 'ver') {
        if (await confirmar('¿Ver la carta?', 'Es un spoiler: la verás entera, con sus claves, aunque no la hayas descubierto.', 'Verla', { peligro: false })) spoiler(await datos.admin.ver(p.id));
      } else if (que === 'borrar') {
        if (!(await confirmar('¿Borrar la carta?', 'Desaparece de todas las colecciones y no se puede deshacer.', 'Borrar para siempre'))) return;
        await datos.admin.borrar(p.id);
        capa.cerrar(); aviso('Carta borrada.'); alCambiar();
      } else {
        await (que === 'castigar' ? datos.admin.castigar(p.id, dias) : datos.admin.ignorar(p.id));
        capa.cerrar(); aviso(que === 'castigar' ? 'Castigo puesto. Puedes levantarlo en Ajustes del juego.' : 'Avisos ignorados.'); alCambiar();
      }
    } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; }
  });
}
function spoiler(c) {
  const el = crear(html`<div class="velo"><section class="hoja" role="dialog" aria-modal="true" aria-label="${c.nombre}">
    <div class="crt-mesa" style="margin:0 auto;width:220px">${anverso(c, { viva: true, ancho: 800 })}</div>
    <p style="text-align:center">Creada por ${nombreDe(c.creador)} · pide ${c.claves_necesarias} de ${c.claves_total} claves</p>
    ${botonTienen(c)}
    <div class="crt-claves">${c.claves.map((v, i) => html`<div><span class="etiqueta">Clave ${i + 1}</span><div class="crt-palabras" style="margin-top:6px">${v.map((t) => html`<span>${t}</span>`)}</div></div>`)}</div>
    <button class="boton secundario">Cerrar</button></section></div>`);
  let parar = null;
  const capa = abrirCapa(el, () => parar?.());
  parar = animar(el.querySelector('.crt-mesa'));
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.boton')) capa.cerrar(); else if (e.target.closest('[data-a=tienen]')) abrirTienen(c); });
}
