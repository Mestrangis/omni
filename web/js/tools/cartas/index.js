// Entrada de la herramienta Cartas (ver tools/manifiesto.js).
import { crear, html } from '../../core/html.js';
import { diferido } from '../../core/diferido.js';
import { segunAncho } from '../../core/pc.js';
import { volver, atras } from '../../core/rutas.js';
import * as tutorial from '../../core/tutorial.js';
import { deslizarPestanas, RUTAS } from './deslizar.js';

tutorial.registrar('cartas', () => import('./tutorial.js').then((m) => m.tutorialDescubrir));
tutorial.registrar('cartas-crear', () => import('./tutorial.js').then((m) => m.tutorialCrear));

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./cartas.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

const coleccion = () => import('./coleccion.js'), editar = () => import('./editar.js'), ajustes = () => import('./ajustes.js');
const PANTALLAS = {
  '': [coleccion, 'montar'], casi: [coleccion, 'montarCasi'], creadas: [coleccion, 'montarCreadas'],
  descubrir: [() => import('./descubrir.js'), 'montar'], pistas: [() => import('./pistas.js'), 'montar'], ajustes: [ajustes, 'montar'],
};
const ver = () => import('./ver.js'), CARTA = /^#\/cartas\/([0-9a-f-]{36})$/;
export function montar(raiz, [a = '', b]) {
  const pantalla = PANTALLAS[a];
  if (pantalla && a !== 'ajustes') tutorial.primeraVez('cartas');
  if (a === 'nueva' || (b === 'editar' && a)) tutorial.primeraVez('cartas-crear');
  if (a === 'rapido') tutorial.primeraVez('cartas-crear', { modo: 'rapido' });
  const detalle = !pantalla && a !== 'nueva' && a !== 'rapido' && b !== 'editar';
  if ((pantalla && a !== 'ajustes') || detalle) return segunAncho(raiz, (ancho) => (ancho ? conLado(raiz, a, b, detalle) : una(raiz, a, b, pantalla)));
  if (pantalla) return diferido(raiz, pantalla[0], (m) => m[pantalla[1]](raiz));
  if (a === 'nueva') return diferido(raiz, editar, (m) => m.montar(raiz, null));
  if (a === 'rapido') return diferido(raiz, () => import('./rapido.js'), (m) => m.montar(raiz));
  return diferido(raiz, editar, (m) => m.montar(raiz, a));
}
// En el PC: las pestanas en una columna a la izquierda y las cartas se abren en grande encima de la coleccion.
function conLado(raiz, a, b, detalle) {
  const s = detalle ? '' : a, pantalla = PANTALLAS[s], el = crear(html`<div class="crt-pc"><aside class="crt-lado"></aside><div class="crt-dentro"></div></div>`), [lado, dentro] = el.children;
  raiz.append(el);
  let vivo = true;
  const fines = [diferido(lado, () => import('./piezas.js'), (m) => m.lateral(lado, s)),
    diferido(dentro, pantalla[0], (m) => m[pantalla[1]](dentro, s === 'casi' ? b : undefined))];
  if (RUTAS.includes(s)) fines.push(deslizarPestanas(dentro, RUTAS.indexOf(s)));
  const abrir = (id, alCerrar) => ver().then((m) => { if (vivo) m.visor(id, { creadas: s === 'creadas', alCerrar: () => { if (vivo) alCerrar?.(); } }); });
  if (detalle) abrir(a, () => atras('#/cartas', '#/cartas'));
  const pulsar = (e) => {
    if (e.target.closest('.crt-lado [data-volver]')) return volver('#/');
    const id = CARTA.exec(e.target.closest('a')?.getAttribute('href') ?? '')?.[1];
    if (!id || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    abrir(id);
  };
  el.addEventListener('click', pulsar);
  return () => { vivo = false; fines.forEach((f) => f()); };
}
function una(raiz, a, b, pantalla) {
  if (pantalla && RUTAS.includes(a)) {
    const fin = diferido(raiz, pantalla[0], (m) => m[pantalla[1]](raiz)), quitar = deslizarPestanas(raiz, RUTAS.indexOf(a));
    const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/'); };
    raiz.addEventListener('click', pulsar);
    return () => { raiz.removeEventListener('click', pulsar); quitar(); fin(); };
  }
  if (a === 'casi' && b) return diferido(raiz, coleccion, (m) => m.montarCasi(raiz, b));
  if (pantalla) return diferido(raiz, pantalla[0], (m) => m[pantalla[1]](raiz));
  return diferido(raiz, ver, (m) => m.montar(raiz, a));
}
export const montarAdmin = (el) => diferido(el, ajustes, (m) => m.montarAdmin(el));

