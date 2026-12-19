// El sobre y el revelado: se corta, la carta sube de espaldas, se carga, se gira y brilla.
import { html, crear, pintar } from '../../core/html.js';
import { abrirCapa, vibrar } from '../../core/ui.js';
import { avatar, gente, miniatura } from '../../core/gente.js';
import * as datos from './datos.js';
import { traer } from './fotos.js';
import { pc } from '../../core/pc.js';
import { icono, anverso, dorso, animar, RAREZAS } from './carta.js';

// Borde dentado del sobre: por arriba en la tira, por abajo en la bolsa.
const dientes = (arriba) => {
  const n = 33, p = Array.from({ length: n + 1 }, (_, i) => {
    const x = (i / n) * 100, sale = i % 2 === 0;
    return arriba ? `${x}% ${sale ? 0 : 6}px` : `${100 - x}% calc(100% - ${sale ? 6 : 0}px)`;
  });
  return `clip-path:polygon(${(arriba ? [...p, '100% 100%', '0 100%'] : ['0 0', '100% 0', ...p]).join(',')})`;
};

export function revelado(r, texto) {
  const c = r.carta, rar = RAREZAS[c.rareza], quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const relojes = [], luego = (ms, f) => relojes.push(setTimeout(f, quieto ? 0 : ms));
  let parar = null, abierto = false, x0 = null;
  const total = datos.cuenta().total;
  const el = crear(html`<div class="crt-escena" role="dialog" aria-modal="true" aria-label="Revelar carta">
    <header><button class="cuadrado" data-cerrar aria-label="Cerrar">${icono('cerrar', 18)}</button><div>${texto.trim().split(/\s+/).map((p) => html`<span>${p}</span>`)}</div></header>
    <div class="crt-centro"><button class="crt-sobre" aria-label="Abrir el sobre"><div class="crt-bolsa" style="${dientes(false)}"><div class="serie">${total ? `${total} ${total === 1 ? 'carta' : 'cartas'} en juego` : ''}</div>
        <div class="crt-abanico"><div>${dorso()}</div><div>${dorso()}</div><div>${dorso()}</div></div><b>PUTEDEX</b><small>Cartas del grupo</small><i class="oro"></i><i class="luz"></i></div>
      <div class="crt-tirilla" style="${dientes(true)}"></div><i class="crt-guia"></i></button></div>
    <div class="crt-texto"><h2>Ha salido un sobre</h2><p>${pc.matches ? 'Haz clic en el sobre, o pulsa Intro, para abrirlo' : 'Desliza el dedo por la línea de arriba para abrirlo'}</p></div></div>`);
  const capa = abrirCapa(el, () => { relojes.forEach(clearTimeout); parar?.(); });
  const $centro = el.querySelector('.crt-centro'), $texto = el.querySelector('.crt-texto'), $sobre = el.querySelector('.crt-sobre');
  $sobre.focus({ preventScroll: true });
  const previa = crear(anverso(c, { viva: true, ancho: 1000 }));
  traer(miniatura(c.foto_url, 1000)); // empieza a bajar la foto ya

  // Deslizar sigue al dedo; un toque (o Intro) tambien lo abre.
  $sobre.addEventListener('pointerdown', (e) => { x0 = e.clientX; $sobre.setPointerCapture(e.pointerId); });
  $sobre.addEventListener('pointermove', (e) => {
    if (x0 === null || abierto) return;
    const k = Math.min(1, Math.abs(e.clientX - x0) / 130);
    $sobre.style.setProperty('--corte', k);
    if (k === 1) abrir();
  });
  $sobre.addEventListener('pointercancel', () => { x0 = null; $sobre.style.removeProperty('--corte'); });
  $sobre.addEventListener('click', abrir);

  function abrir() {
    if (abierto) return;
    abierto = true;
    vibrar(20);
    el.classList.add('abierto');
    $texto.style.visibility = 'hidden';
    el.style.setProperty('--espera', `${rar.espera}ms`);
    const carta = crear(html`<div class="crt-carta crt-asoma">${dorso()}</div>`);
    $centro.append(carta);
    luego(1300, () => {
      $centro.prepend(crear(html`<i class="crt-halo r-${c.rareza}"></i>`));
      carta.className = 'crt-carta crt-carga';
      $sobre.remove();
    });
    luego(1300 + rar.espera, () => {
      vibrar(c.rareza === 'legendaria' || c.rareza === 'mitica' ? 45 : 25);
      const giro = crear(html`<div class="crt-carta crt-girando"><div class="crt-mesa" style="width:100%;min-width:0"></div></div>`), mesa = giro.firstElementChild;
      mesa.append(previa, crear(html`<i class="crt-pasada r-${c.rareza}"></i>`));
      carta.replaceWith(giro);
      parar = animar(mesa);
      final();
    });
  }
  function final() {
    const personas = gente().filter((p) => p.activo);
    $texto.style.visibility = '';
    $texto.classList.add('crt-sale');
    pintar($texto, html`${r.desbloqueada ? html`<div class="panel crt-todos" role="status"><div class="caras">${personas.slice(0, 7).map((p) => avatar(p.id, 30))}${personas.length > 7 && html`<span class="crt-num">+${personas.length - 7}</span>`}</div>
        <h2>Has desbloqueado esta carta para todo el grupo</h2><p>${c.tienen === 1 ? 'Ahora la tienes.' : `Ahora la tenéis los ${c.tienen}.`} En la carta aparecerás como quien la descubrió.</p></div>`
      : html`<div role="status"><h2>Carta descubierta</h2><p>${rar.nombre} · eres la ${c.tienen}.ª persona del grupo en tenerla</p></div>`}
      <button class="boton principal" data-ver>Ver en mi colección</button><button class="boton secundario" data-cerrar>${icono('buscar', 16)}Volver al buscador</button>
      <p>Las palabras siguen escritas: con ellas puede salir otra carta.</p>`);
    $texto.querySelector('[data-ver]').focus({ preventScroll: true });
  }
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-cerrar]')) capa.cerrar();
    if (e.target.closest('[data-ver]')) { capa.cerrar(); location.hash = `#/cartas/${c.id}`; }
  });
}
