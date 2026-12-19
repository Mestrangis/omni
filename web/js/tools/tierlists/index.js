// Entrada de la herramienta Tier lists (ver tools/manifiesto.js). Con su propio estilo, claro u oscuro segun el modo de la app.
import { diferido } from '../../core/diferido.js';

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./tierlists.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

// #/tierlists · /nueva · /<plantilla> · /<plantilla>/editar · /anadir · /comentarios
export function montar(raiz, [p = '', que = '']) {
  if (!p) return diferido(raiz, () => import('./lista.js'), (m) => m.montar(raiz));
  if (p === 'nueva') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz));
  if (que === 'editar' || que === 'anadir') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz, p, que === 'anadir'));
  if (que === 'comentarios') return diferido(raiz, () => import('./comentarios.js'), (m) => m.montar(raiz, p));
  return diferido(raiz, () => import('./ver.js'), (m) => m.montar(raiz, p));
}
export const montarAdmin = (el) => diferido(el, () => import('./admin.js'), (m) => m.montarAdmin(el));
