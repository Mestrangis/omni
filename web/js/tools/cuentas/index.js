// Entrada de la herramienta Cuentas (ver tools/manifiesto.js). Comparte papel, tinta y sellos con Porras.
import { diferido } from '../../core/diferido.js';

await Promise.all(['../porras/porras.css', './cuentas.css'].map((f) => new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL(f, import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
})));

// #/cuentas · /nuevo · /<grupo> · /<grupo>/editar · /<grupo>/nuevo · /<grupo>/<gasto> · /<grupo>/<gasto>/editar
export function montar(raiz, [g = '', k = '', c = '']) {
  if (!g) return diferido(raiz, () => import('./lista.js'), (m) => m.montar(raiz));
  if (g === 'nuevo') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz));
  if (!k) return diferido(raiz, () => import('./grupo.js'), (m) => m.montar(raiz, g));
  if (k === 'editar') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz, g));
  if (k === 'nuevo' || c === 'editar') return diferido(raiz, () => import('./gasto.js'), (m) => m.montar(raiz, g, k === 'nuevo' ? null : k));
  return diferido(raiz, () => import('./ver.js'), (m) => m.montar(raiz, g, k));
}
