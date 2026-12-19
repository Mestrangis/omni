// Arrastrar fichas ([data-el]) entre zonas ([data-zona]) y dentro de una. Con el dedo se coge manteniendo pulsado, para
// que la pagina se pueda desplazar; con el raton, al moverlo. Un toque normal sigue siendo un clic.
import { vibrar } from '../../core/ui.js';

const ESPERA = 240, HOLGURA = 8, BORDE = 70;
// vale(): si ahora se puede arrastrar. alSoltar(elemento, zona, posicion, cambia).
export function arrastrable(raiz, vale, alSoltar) {
  let toque = null, a = null, frenar = false;
  const olvidar = () => { clearTimeout(toque?.t); toque = null; };
  function sitio(hueco, el) {
    const zona = hueco.closest('[data-zona]');
    return { zona: zona.dataset.zona, k: [...zona.children].filter((n) => n !== el && (n === hueco || n.matches('[data-el]'))).indexOf(hueco) };
  }
  function empezar() {
    const { el, id, x, y } = toque;
    toque = null;
    if (!el.isConnected || !vale()) return;
    const r = el.getBoundingClientRect(), copia = el.cloneNode(true), hueco = document.createElement('span');
    copia.removeAttribute('data-el');
    copia.classList.add('tl-copia');
    copia.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    hueco.className = 'tl-hueco';
    hueco.style.cssText = `width:${r.width}px;height:${r.height}px`;
    el.before(hueco);
    el.classList.add('tl-cogida'); // sigue en su sitio, sin verse ni ocupar: si se quitara, se cortaria el toque
    document.body.append(copia);
    a = { el, id, copia, hueco, x0: x, y0: y, x, y, desde: sitio(hueco, el), cuadro: 0 };
    document.documentElement.classList.add('tl-arrastrando');
    vibrar(15);
    seguir();
  }
  function seguir() {
    if (!a) return;
    a.cuadro = requestAnimationFrame(seguir);
    colocar();
    // Cerca del borde, la pagina se desplaza. La bandeja fija de abajo cuenta como borde.
    const abajo = Math.min(innerHeight, raiz.querySelector('.tl-bandeja:not(.tl-pc-bandeja)')?.getBoundingClientRect().top ?? innerHeight);
    const v = a.y < BORDE ? a.y - BORDE : a.y > abajo - BORDE && a.y < abajo ? a.y - abajo + BORDE : 0;
    if (v) scrollBy(0, Math.max(-14, Math.min(14, v / 4)));
  }
  function colocar() {
    a.copia.style.transform = `translate(${a.x - a.x0}px,${a.y - a.y0}px) scale(1.08)`;
    const bajo = document.elementFromPoint(a.x, a.y)?.closest('.tl-nivel, .tl-bandeja'), z = bajo && raiz.contains(bajo) && bajo.querySelector('[data-zona]');
    if (!z) return;
    const fichas = [...z.querySelectorAll('[data-el]')].filter((n) => n !== a.el);
    const antes = fichas.find((n) => { const r = n.getBoundingClientRect(); return a.y < r.top || (a.y <= r.bottom && a.x < r.left + r.width / 2); });
    if (antes) { if (antes.previousElementSibling !== a.hueco) antes.before(a.hueco); }
    else if (a.hueco.parentElement !== z || (fichas.length && a.hueco.compareDocumentPosition(fichas.at(-1)) & Node.DOCUMENT_POSITION_FOLLOWING)) z.append(a.hueco);
  }
  function acabar(bien) {
    if (!a) return;
    if (bien) colocar();
    const { el, copia, hueco, desde, cuadro } = a, hasta = sitio(hueco, el);
    a = null;
    cancelAnimationFrame(cuadro);
    copia.remove(); hueco.remove();
    el.classList.remove('tl-cogida');
    document.documentElement.classList.remove('tl-arrastrando');
    frenar = true;
    setTimeout(() => { frenar = false; }, 80); // el clic de soltar, si llega, llega enseguida
    alSoltar(el.dataset.el, hasta.zona, hasta.k, bien && (hasta.zona !== desde.zona || hasta.k !== desde.k));
  }
  const bajar = (e) => {
    const el = e.target.closest?.('[data-el]');
    if (!el?.closest('[data-zona]') || !e.isPrimary || e.button || a || !vale()) return;
    olvidar();
    const raton = e.pointerType === 'mouse';
    toque = { el, id: e.pointerId, x: e.clientX, y: e.clientY, raton, t: raton ? 0 : setTimeout(empezar, ESPERA) };
  };
  const mover = (e) => {
    if (toque && e.pointerId === toque.id && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > HOLGURA) { if (toque.raton) empezar(); else olvidar(); }
    if (a && e.pointerId === a.id) { a.x = e.clientX; a.y = e.clientY; }
  };
  const soltar = (e) => { olvidar(); if (a && e.pointerId === a.id) acabar(e.type === 'pointerup'); };
  const clic = (e) => { if (frenar) { frenar = false; e.preventDefault(); e.stopPropagation(); } };
  const tactil = (e) => { if (a) e.preventDefault(); }; // sin esto, la pagina se desplazaria
  const oyentes = [[raiz, 'pointerdown', bajar], [window, 'pointermove', mover], [window, 'pointerup', soltar], [window, 'pointercancel', soltar],
    [raiz, 'click', clic, true], [raiz, 'touchmove', tactil, { passive: false }]];
  for (const [n, ...o] of oyentes) n.addEventListener(...o);
  return { get activo() { return !!a; }, fin() { olvidar(); acabar(false); for (const [n, ...o] of oyentes) n.removeEventListener(...o); } };
}
