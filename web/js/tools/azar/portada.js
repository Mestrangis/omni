// Portada de Azar: las herramientas, las listas y quien esta hoy.
import { botonVolver } from '../../core/volver.js';
import { html, pintar, crudo } from '../../core/html.js';
import { gente } from '../../core/gente.js';
import * as gentes from '../../core/gente.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, cabecera, cara, dePersona, sinRepetir, colores, PALETA, MONOGRAMA, ajustarSiempre, ajustar } from './piezas.js';

// Ruleta de adorno (solo colores) para la tarjeta principal.
function ruedaSvg(c) {
  const n = c.length, s = 360 / n, p = (a) => [100 + 100 * Math.sin(a * Math.PI / 180), 100 - 100 * Math.cos(a * Math.PI / 180)].map((v) => v.toFixed(2));
  const sect = c.map((col, i) => { const [x0, y0] = p(i * s), [x1, y1] = p((i + 1) * s); return `<path d="M100 100 L${x0} ${y0} A100 100 0 ${s > 180 ? 1 : 0} 1 ${x1} ${y1} Z" fill="${col}"/>`; }).join('');
  const lineas = c.map((_, i) => { const [x, y] = p(i * s); return `<line x1="100" y1="100" x2="${x}" y2="${y}" stroke="#0A211C" stroke-width="1.6"/>`; }).join('');
  return crudo(`<svg class="az-mini-rueda" viewBox="0 0 200 200" aria-hidden="true"><defs><radialGradient id="az-sombra-rueda" cx=".5" cy=".5" r=".5"><stop offset=".75" stop-opacity="0"/><stop offset="1" stop-opacity=".22"/></radialGradient></defs>${sect}${lineas}<circle cx="100" cy="100" r="100" fill="url(#az-sombra-rueda)"/></svg>`);
}
const barras = (c) => html`<span class="az-barras" aria-hidden="true">${c.slice(0, 4).map((x) => html`<i style="background:${x}"></i>`)}</span>`;
const dado = (fondo, punto, puntos) => crudo(`<svg width="36" height="36" viewBox="0 0 100 100" aria-hidden="true" style="display:block"><rect x="4" y="4" width="92" height="92" rx="20" fill="${fondo}"/>${puntos.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${punto}"/>`).join('')}</svg>`);

export function montar(raiz) {
  let vivo = true;
  function dibujar() {
    if (!vivo) return;
    const hoy = sinRepetir(datos.presentes().map(dePersona)), todos = gente().filter((p) => p.activo).length, l = datos.todas();
    const colHoy = hoy.length >= 2 ? hoy.map((o) => o.color) : PALETA.slice(0, 7);
    pintar(raiz, html`<div class="pagina az">
      <header class="az-cab">${botonVolver()}<h1>Azar</h1><button type="button" class="az-listas" data-listas>${icono('lista', 16)}Listas</button></header>
      <i class="az-raya" aria-hidden="true"></i>
      <div class="az-arriba"><p class="az-texto">Que decida la suerte, y que no se queje nadie.</p>
        <a class="az-hoy" href="#/azar/hoy" aria-label="Quién está hoy: ${hoy.length}"><span class="az-pila">${hoy.slice(0, 5).map((o) => cara(o, 26))}</span><span>Hoy · ${hoy.length}</span></a></div>
      <a class="az-tarjeta az-estrella" href="#/azar/ruleta">${ruedaSvg(colHoy)}
        <div><span class="az-etq">La estrella</span><span><b>Ruleta</b><small>Gira entre los que estáis hoy o con cualquier lista.</small></span></div></a>
      <div class="az-rejilla">
        <a class="az-tarjeta az-juego" href="#/azar/paga" style="--raya:#F2543D"><div>${hoy.length >= 2 && html`<span style="position:relative;width:64px;height:54px"><span style="position:absolute;left:0;top:10px">${cara(hoy[1], 38, { fuera: true })}</span><span style="position:absolute;left:24px;top:0">${cara(hoy[0], 46, { p: 3 })}</span></span>`}</div>
          <div><b>¿Quién paga?</b><small>También «¿quién va?»</small></div></a>
        <a class="az-tarjeta az-juego" href="#/azar/equipos" style="--raya:#2E6BF0"><div>${crudo('<svg width="60" height="54" viewBox="0 0 60 54" aria-hidden="true"><path d="M27 4a23 23 0 0 0 0 46z" fill="#F2543D"/><path d="M33 4a23 23 0 0 1 0 46z" fill="#2E6BF0"/><rect x="29" y="0" width="2" height="54" fill="#E8CF94"/></svg>')}</div>
          <div><b>Equipos</b><small>Reparto al azar</small></div></a>
        <a class="az-tarjeta az-juego" href="#/azar/dados" style="--raya:#F3EBDD"><div><span style="position:relative;width:64px;height:54px"><span style="position:absolute;left:0;top:12px;transform:rotate(-12deg)">${dado('#F3EBDD', '#0B1F1A', [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]])}</span><span style="position:absolute;left:26px;top:0;transform:rotate(10deg)">${dado('#F2543D', '#FFFFFF', [[28, 28], [50, 50], [72, 72]])}</span></span></div>
          <div><b>Dados</b><small>De 1 a 6 dados</small></div></a>
        <a class="az-tarjeta az-juego" href="#/azar/moneda" style="--raya:#C9A55C"><div><span class="az-moneda-ico">${crudo(`<svg width="28" height="28" viewBox="0 0 100 100" aria-hidden="true"><path d="${MONOGRAMA}" fill="none" stroke="#8F7136" stroke-width="10"/></svg>`)}</span></div>
          <div><b>Moneda</b><small>Cara o cruz</small></div></a>
      </div>
      <section class="az-sec" id="az-listas" style="margin-top:4px;gap:10px"><div class="az-tit"><h2 class="az-etq">Listas guardadas</h2><a href="#/azar/listas/nueva">${icono('mas', 14)}Nueva</a></div>
        <div class="az-filas">
          <a href="#/azar/hoy">${barras(colHoy)}<span class="crece"><b>El grupo<span class="az-insignia">Auto</span></b><small>Los que estáis hoy · ${hoy.length === 1 ? '1 persona' : `${hoy.length} personas`} de ${todos}</small></span>${icono('sigue', 14)}</a>
          ${(l ?? []).map((x) => html`<a href="#/azar/listas/${x.id}">${barras(colores(x.opciones))}<span class="crece"><b>${x.nombre}</b><small>${x.opciones.length === 1 ? '1 opción' : `${x.opciones.length} opciones`} · ${x.visibilidad === 'grupo' ? 'del grupo' : 'privada'}</small></span>${icono('sigue', 14)}</a>`)}
          ${!l && html`<p class="az-texto" style="padding:14px 2px;border-top:1px solid var(--az-line)">Cargando…</p>`}
        </div></section></div>`);
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/');
    if (e.target.closest('[data-listas]')) raiz.querySelector('#az-listas')?.scrollIntoView({ behavior: 'smooth' });
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache().then(dibujar);
  datos.refrescar().catch(() => {});
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar)];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}

// Quien esta hoy: vale para la ruleta del grupo, quien paga, quien va y equipos.
export function montarHoy(raiz) {
  let si = new Set(datos.presentes());
  function dibujar() {
    const todos = gente().filter((p) => p.activo);
    const c = sinRepetir(todos.map((p) => dePersona(p.id)));
    pintar(raiz, html`<div class="pagina az">${cabecera('Quién está hoy')}
      <p class="az-texto">Se guarda en este móvil solo para hoy. Mañana vuelven a estar todos.</p>
      <div class="az-seg"><button type="button" data-todos>Todos</button><button type="button" data-nadie>Nadie</button></div>
      <div class="az-gente">${c.map((o) => html`<button type="button" data-quien="${o.id}" aria-pressed="${String(si.has(o.id))}"><i>${cara(o, 66)}</i><b>${o.texto}</b></button>`)}</div>
      <p class="az-texto" style="text-align:center">${si.size === 1 ? '1 persona' : `${si.size} personas`} de ${todos.length}</p></div>`);
    ajustar(raiz);
  }
  const guardar = () => { datos.ponerPresentes(si); dibujar(); };
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/azar');
    if (e.target.closest('[data-todos]')) { si = new Set(gente().filter((p) => p.activo).map((p) => p.id)); return guardar(); }
    if (e.target.closest('[data-nadie]')) { si = new Set(); return guardar(); }
    const q = e.target.closest('[data-quien]');
    if (q) { if (!si.delete(q.dataset.quien)) si.add(q.dataset.quien); guardar(); }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  const fin = ajustarSiempre(raiz);
  const q = gentes.alCambiar(dibujar);
  return () => { raiz.removeEventListener('click', pulsar); q(); fin(); };
}
