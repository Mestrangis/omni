// Entrada de la herramienta Porras (ver tools/manifiesto.js). Con su propio estilo, claro u oscuro segun el modo de la app.
import { crear, html } from '../../core/html.js';
import { diferido } from '../../core/diferido.js';
import { segunAncho } from '../../core/pc.js';
import * as tutorial from '../../core/tutorial.js';

tutorial.registrar('porras', () => import('./tutorial.js').then((m) => m.default));

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./porras.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

// #/porras · /clasificacion · /nueva · /<porra> · /<porra>/editar
const pantalla = (raiz, a, b, ancho) => {
  if (a === 'clasificacion') return diferido(raiz, () => import('./honor.js'), (m) => m.montar(raiz, { ancho }));
  if (a === 'nueva') return diferido(raiz, () => import('./nueva.js'), (m) => m.montar(raiz));
  if (b === 'editar') return diferido(raiz, () => import('./nueva.js'), (m) => m.montar(raiz, a));
  return diferido(raiz, () => import('./ver.js'), (m) => m.montar(raiz, a, { ancho }));
};
export function montar(raiz, [a = '', b]) {
  tutorial.primeraVez('porras');
  return segunAncho(raiz, (ancho) => {
    const lista = (el) => diferido(el, () => import('./lista.js'), (m) => m.montar(el, { ancho, actual: a }));
    if (!ancho) return a ? pantalla(raiz, a, b, false) : lista(raiz);
    // En el PC: la lista a la izquierda y, a la derecha, lo que se abra (de entrada, el cuadro de honor).
    const el = crear(html`<div class="po-pc"><aside aria-label="Porras"></aside><div class="po-pc-resto"></div></div>`), [izq, der] = el.children;
    raiz.append(el);
    const fines = [lista(izq), pantalla(der, a || 'clasificacion', b, true)];
    return () => fines.forEach((f) => f());
  });
}
