// Portada de Azar: las herramientas, las listas y quien esta hoy.
import { html, pintar } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { gente, avatar } from '../../core/gente.js';
import * as gentes from '../../core/gente.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, ACENTO, cabecera } from './piezas.js';

const HERRAMIENTAS = [
  ['ruleta', 'Ruleta', 'Gira y que decida', 'ruleta'],
  ['paga', '¿Quién paga?', 'Uno a uno hasta que quede él', 'paga'],
  ['va', '¿Quién va?', 'Uno a uno hasta que quede él', 'persona'],
  ['equipos', 'Equipos', 'Reparte al azar', 'grupo'],
  ['dados', 'Dados', 'De uno a seis', 'dado'],
  ['moneda', 'Moneda', 'Cara o cruz', 'moneda'],
];

export function montar(raiz) {
  let vivo = true;
  function dibujar() {
    if (!vivo) return;
    const hoy = datos.presentes(), todos = gente().filter((p) => p.activo).length, l = datos.todas();
    pintar(raiz, html`<div class="pagina az">
      <header class="cabecera"><a class="cuadrado" href="#/" aria-label="Volver">${comun('atras', 20)}</a><h1>Azar</h1></header>
      <a class="panel fila az-hoy" href="#/azar/hoy"><span class="az-pila">${hoy.slice(0, 5).map((id) => avatar(id, 30, true))}</span>
        <span class="crece"><b>${hoy.length === todos ? 'Estáis todos hoy' : `Hoy estáis ${hoy.length} de ${todos}`}</b><small>Toca para marcar quién está</small></span>${comun('adelante', 18)}</a>
      <div class="lanzador">${HERRAMIENTAS.map(([r, n, t, i]) => html`<a class="panel ficha" href="#/azar/${r}"><span class="signo" style="background:${ACENTO}">${icono(i, 24)}</span><span><b>${n}</b><small class="suave">${t}</small></span></a>`)}</div>
      <section class="az-sec"><div class="az-tit"><h2 class="etiqueta">Listas</h2><a class="boton fantasma az-mini" href="#/azar/listas/nueva">${comun('mas', 16)}Nueva</a></div>
        <div class="panel">
          <a class="fila" href="#/azar/hoy"><span class="az-ico">${comun('grupo', 18)}</span><span class="crece"><b>El grupo</b><small>Automática · ${todos} personas, ${hoy.length} hoy</small></span>${comun('adelante', 18)}</a>
          ${(l ?? []).map((x) => html`<a class="fila" href="#/azar/listas/${x.id}"><span class="az-ico">${comun(x.visibilidad === 'grupo' ? 'grupo' : 'privado', 18)}</span><span class="crece"><b>${x.nombre}</b><small>${x.opciones.length === 1 ? '1 opción' : `${x.opciones.length} opciones`} · ${x.visibilidad === 'grupo' ? 'Del grupo' : 'Privada'}</small></span>${comun('adelante', 18)}</a>`)}
          ${!l && html`<p class="vacio">Cargando…</p>`}
        </div></section></div>`);
  }
  dibujar();
  datos.cargarCache().then(dibujar);
  datos.refrescar().catch(() => {});
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar)];
  return () => { vivo = false; q.forEach((f) => f()); };
}

// Quien esta hoy: vale para la ruleta del grupo, quien paga, quien va y equipos.
export function montarHoy(raiz) {
  let si = new Set(datos.presentes());
  function dibujar() {
    const todos = gente().filter((p) => p.activo);
    pintar(raiz, html`<div class="pagina az">${cabecera('Quién está hoy')}
      <p class="suave">Se guarda en este móvil solo para hoy. Mañana vuelven a estar todos.</p>
      <div class="az-dos"><button class="boton secundario" data-todos>Todos</button><button class="boton secundario" data-nadie>Nadie</button></div>
      <div class="az-gente">${todos.map((p) => html`<button type="button" data-quien="${p.id}" aria-pressed="${String(si.has(p.id))}">${avatar(p.id, 52, true)}<span>${p.nombre}</span></button>`)}</div>
      <p class="suave" style="text-align:center">${si.size === 1 ? '1 persona' : `${si.size} personas`}</p></div>`);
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
  const q = gentes.alCambiar(dibujar);
  return () => { raiz.removeEventListener('click', pulsar); q(); };
}
