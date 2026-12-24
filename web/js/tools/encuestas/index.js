// Entrada de Encuestas (ver tools/manifiesto.js). Bloques de color con las caras pegadas; claro u oscuro segun la app.
import { diferido } from '../../core/diferido.js';
import { hojas } from '../../core/espera.js';
import { reemplazar } from '../../core/rutas.js';
import { segunAncho } from '../../core/pc.js';

await hojas(import.meta.url, './encuestas.css');

// #/encuestas · /nueva · /<encuesta> · /<encuesta>/editar
export function montar(raiz, [a = '', b = '']) {
  if (a && a !== 'nueva' && !/^[0-9a-f-]{36}$/.test(a)) { reemplazar('#/encuestas'); return () => {}; }
  if (a === 'nueva' || b === 'editar') return diferido(raiz, () => import('./crear.js'), (m) => m.montar(raiz, a === 'nueva' ? null : a)); // sin mirar el ancho: no se pierde lo escrito
  return segunAncho(raiz, (ancho) => (a ? diferido(raiz, () => import('./ver.js'), (m) => m.montar(raiz, a, { ancho })) : diferido(raiz, () => import('./lista.js'), (m) => m.montar(raiz, { ancho }))));
}
