// Entrada de la herramienta Porras (ver tools/manifiesto.js).
import { diferido } from '../../core/diferido.js';
import { mostrarBarra } from '../../app.js';
import * as tutorial from '../../core/tutorial.js';

tutorial.registrar('porras', () => import('./tutorial.js').then((m) => m.default));

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./porras.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

export function montar(raiz, [a = '', b]) {
  mostrarBarra(a === '');
  tutorial.primeraVez('porras');
  if (a === '') return diferido(raiz, () => import('./lista.js'), (m) => m.montar(raiz));
  if (a === 'clasificacion') return diferido(raiz, () => import('./lista.js'), (m) => m.montarClasificacion(raiz));
  if (a === 'nueva') return diferido(raiz, () => import('./nueva.js'), (m) => m.montar(raiz));
  if (b === 'editar') return diferido(raiz, () => import('./nueva.js'), (m) => m.montar(raiz, a));
  return diferido(raiz, () => import('./ver.js'), (m) => m.montar(raiz, a));
}

