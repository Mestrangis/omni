// Entrada de la herramienta Cartas (ver tools/manifiesto.js).
import { diferido } from '../../core/diferido.js';
import { volver } from '../../core/rutas.js';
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
export function montar(raiz, [a = '', b]) {
  const pantalla = PANTALLAS[a];
  if (pantalla && a !== 'ajustes') tutorial.primeraVez('cartas');
  if (a === 'nueva' || (b === 'editar' && a)) tutorial.primeraVez('cartas-crear');
  if (a === 'rapido') tutorial.primeraVez('cartas-crear', { modo: 'rapido' });
  if (pantalla && RUTAS.includes(a)) {
    const fin = diferido(raiz, pantalla[0], (m) => m[pantalla[1]](raiz)), quitar = deslizarPestanas(raiz, RUTAS.indexOf(a));
    const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/'); };
    raiz.addEventListener('click', pulsar);
    return () => { raiz.removeEventListener('click', pulsar); quitar(); fin(); };
  }
  if (a === 'casi' && b) return diferido(raiz, coleccion, (m) => m.montarCasi(raiz, b));
  if (pantalla) return diferido(raiz, pantalla[0], (m) => m[pantalla[1]](raiz));
  if (a === 'nueva') return diferido(raiz, editar, (m) => m.montar(raiz, null));
  if (a === 'rapido') return diferido(raiz, () => import('./rapido.js'), (m) => m.montar(raiz));
  if (b === 'editar') return diferido(raiz, editar, (m) => m.montar(raiz, a));
  return diferido(raiz, () => import('./ver.js'), (m) => m.montar(raiz, a));
}
export const montarAdmin = (el) => diferido(el, ajustes, (m) => m.montarAdmin(el));

