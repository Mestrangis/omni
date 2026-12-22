// Entrada de la herramienta: lo que usan el enrutador y el inicio (ver tools/manifiesto.js).
import * as datos from './datos.js';
import { diferido } from '../../core/diferido.js';
import { hojas } from '../../core/espera.js';
import { html, crear } from '../../core/html.js';
import { pc, segunAncho } from '../../core/pc.js';
import { volver } from '../../core/rutas.js';
import * as tutorial from '../../core/tutorial.js';

// Cada herramienta trae sus propias hojas de estilos.
await hojas(import.meta.url, './contadores.css', './temas.css');

tutorial.registrar('contadores', () => import('./tutorial.js').then((m) => m.tutorialUsar));
tutorial.registrar('contadores-crear', () => import('./tutorial.js').then((m) => m.tutorialCrear));

let archivados = false; // la lista que se veia: es la que sigue al lado al abrir uno en el PC

export function montar(raiz, [a, b]) {
  if (!a || a === 'archivados') archivados = a === 'archivados';
  // Crear y editar no se vuelven a montar al cambiar el ancho: se perderia lo escrito.
  if (a === 'nuevo' || b === 'editar') return (pc.matches ? dosZonas : una)(raiz, a, b);
  return segunAncho(raiz, (ancho) => (ancho ? dosZonas : una)(raiz, a, b));
}
function una(raiz, a, b) {
  if (!a || a === 'archivados') return diferido(raiz, () => import('./lista.js'), (m) => m.montar(raiz, a === 'archivados'));
  if (a === 'nuevo') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz, null));
  if (b === 'editar') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz, a));
  // Las competiciones tienen su propio detalle (ranking, periodos y ganadores).
  return diferido(raiz, async () => {
    await datos.cargarCache();
    if (!datos.uno(a)) await datos.refrescar().catch(() => {});
    return datos.uno(a)?.tipo === 'competicion' ? import('./competicion.js') : import('./detalle.js');
  }, (m) => m.montar(raiz, a));
}
// En el PC, la lista ocupa la pantalla y lo que se abre (detalle, crear o editar) va en un panel a la derecha.
// El panel va antes en el documento: es el que tiene el "volver" que manda.
function dosZonas(raiz, a, b) {
  const abierto = !!a && a !== 'archivados', editando = a === 'nuevo' || b === 'editar';
  const el = crear(html`<div class="cnt-pc${abierto ? ' con' : ''}${editando ? ' editando' : ''}">${abierto && html`<aside class="cnt-pc-panel" aria-label="${editando ? 'Editar' : 'Detalle'}"></aside>`}<div class="cnt-pc-lista" ${editando ? 'inert' : ''}></div></div>`);
  const $lista = el.lastElementChild, $panel = abierto && el.firstElementChild;
  raiz.append(el);
  const fines = [diferido($lista, () => import('./lista.js'), (m) => m.montar($lista, archivados, { ancho: true, actual: abierto ? a : null }))];
  if (abierto) fines.push(una($panel, a, b));
  // Esc cierra el detalle, si no hay nada abierto encima. Al editar no, para no perder lo escrito.
  const tecla = (e) => {
    if (e.key !== 'Escape' || !abierto || editando || document.querySelector('.velo, .cnt-nota, .cnt-visor, .tut')) return;
    volver(archivados ? '#/contadores/archivados' : '#/contadores');
  };
  addEventListener('keydown', tecla, true);
  return () => { removeEventListener('keydown', tecla, true); fines.forEach((f) => f()); };
}
