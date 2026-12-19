// Entrada de la herramienta Tier lists (ver tools/manifiesto.js). Con su propio estilo, claro u oscuro segun el modo de la app.
import { crear, html, pintar } from '../../core/html.js';
import { diferido } from '../../core/diferido.js';
import { segunAncho } from '../../core/pc.js';

await new Promise((ok) => {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./tierlists.css', import.meta.url);
  l.onload = l.onerror = ok;
  document.head.append(l);
});

// #/tierlists · /nueva · /<plantilla> · /<plantilla>/editar · /anadir · /comentarios
export function montar(raiz, [p = '', que = '']) {
  if (p === 'nueva') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz));
  if (que === 'editar' || que === 'anadir') return diferido(raiz, () => import('./editar.js'), (m) => m.montar(raiz, p, que === 'anadir'));
  return segunAncho(raiz, (ancho) => (ancho ? tresZonas : una)(raiz, p, que));
}
function una(raiz, p, que) {
  if (!p) return diferido(raiz, () => import('./lista.js'), (m) => m.montar(raiz));
  if (que === 'comentarios') return diferido(raiz, () => import('./comentarios.js'), (m) => m.montar(raiz, p));
  return diferido(raiz, () => import('./ver.js'), (m) => m.montar(raiz, p));
}
// En el PC, todo a la vez: las plantillas a la izquierda, el tablero en medio y, a la derecha, la bandeja, el detalle o los comentarios.
function tresZonas(raiz, p, que) {
  const el = crear(html`<div class="tl-pc"><aside class="tl-pc-lista" aria-label="Plantillas"></aside><div class="tl-pc-resto"></div></div>`), [lista, resto] = el.children;
  raiz.append(el);
  const fines = [diferido(lista, () => import('./lista.js'), (m) => m.montar(lista, { ancho: true, actual: p }))];
  if (p) fines.push(diferido(resto, () => import('./ver.js'), (m) => m.montar(resto, p, { ancho: true, charla: que === 'comentarios' })));
  else pintar(resto, html`<div class="pagina tl tl-pc-nada"><div class="tl-vacio"><b>Elige una plantilla</b>Se abre aquí, con la bandeja y los comentarios al lado.</div></div>`);
  return () => fines.forEach((f) => f());
}
export const montarAdmin = (el) => diferido(el, () => import('./admin.js'), (m) => m.montarAdmin(el));
