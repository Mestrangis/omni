// Reordenar una rejilla manteniendo pulsado y arrastrando. Un toque normal y el desplazamiento siguen igual.
import { vibrar } from './ui.js';

const ESPERA = 380, HOLGURA = 9;
// asa (opcional): por donde se coge al momento, sin esperar; el resto del elemento no arrastra.
// caja: contenedor fijo. selector: los elementos que se mueven (todos hermanos). alSoltar(desde, hasta).
export function reordenable(caja, selector, alSoltar, { asa } = {}) {
  let toque = null, a = null, frenar = false;
  const olvidar = () => { clearTimeout(toque?.t); toque = null; };
  function empezar() {
    const { el, id, x, y } = toque;
    toque = null;
    const todos = [...el.parentElement.querySelectorAll(selector)];
    a = { el, id, x, y, todos, desde: todos.indexOf(el), hasta: todos.indexOf(el), sitios: todos.map((n) => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }) };
    try { el.setPointerCapture(id); } catch { /* ya se ha soltado */ }
    el.parentElement.classList.add('ordenando');
    el.classList.add('cogido');
    vibrar(18);
    mover({ pointerId: id, clientX: x, clientY: y });
  }
  const bajar = (e) => {
    frenar = false;
    const el = e.target.closest(selector);
    if (!el || !e.isPrimary || e.button || a || (asa && !e.target.closest(asa))) return;
    olvidar();
    toque = { el, id: e.pointerId, x: e.clientX, y: e.clientY, t: asa ? 0 : setTimeout(empezar, ESPERA) };
    if (asa) { e.preventDefault(); empezar(); }
  };
  const mover = (e) => {
    if (toque && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > HOLGURA) olvidar();
    if (!a || e.pointerId !== a.id) return;
    const dx = e.clientX - a.x, dy = e.clientY - a.y, yo = a.sitios[a.desde], px = yo.x + dx, py = yo.y + dy;
    a.el.style.transform = `translate(${dx}px, ${dy}px) scale(${asa ? 1.01 : 1.08})`;
    const d = a.sitios.map((s) => Math.hypot(s.x - px, s.y - py)), hasta = d.indexOf(Math.min(...d));
    if (hasta === a.hasta) return;
    a.hasta = hasta;
    vibrar(5);
    a.todos.forEach((n, i) => {
      if (n === a.el) return;
      const k = i > a.desde && i <= hasta ? i - 1 : i < a.desde && i >= hasta ? i + 1 : i;
      n.style.transform = k === i ? '' : `translate(${a.sitios[k].x - a.sitios[i].x}px, ${a.sitios[k].y - a.sitios[i].y}px)`;
    });
  };
  const soltar = (e) => {
    olvidar();
    if (!a || e.pointerId !== a.id) return;
    const { el, todos, desde, hasta } = a;
    a = null;
    frenar = true; // el toque que suelta no abre la herramienta
    el.parentElement?.classList.remove('ordenando');
    el.classList.remove('cogido');
    todos.forEach((n) => { n.style.transform = ''; });
    if (e.type !== 'pointercancel' && hasta !== desde) alSoltar(desde, hasta);
  };
  const clic = (e) => { if (frenar) { frenar = false; e.preventDefault(); e.stopPropagation(); } };
  const tactil = (e) => { if (a) e.preventDefault(); }; // sin esto, la pagina se desplazaria
  const oyentes = [['pointerdown', bajar], ['pointermove', mover], ['pointerup', soltar], ['pointercancel', soltar], ['click', clic, true], ['touchmove', tactil, { passive: false }]];
  for (const o of oyentes) caja.addEventListener(...o);
  return { get activo() { return !!a; }, fin() { olvidar(); a = null; for (const o of oyentes) caja.removeEventListener(...o); } };
}
