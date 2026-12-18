// Deslizar a izquierda o derecha cambia entre Coleccion, Descubrir y Pistas. Mientras se arrastra, el contenido
// y la pestana marcada siguen al dedo; al soltar, pasa a la siguiente o vuelve a su sitio.
// Solo cuenta un gesto claramente horizontal: el scroll vertical sigue igual, y no empieza sobre campos,
// filas que se desplazan de lado ni hojas abiertas. Tras arrastrar, el toque no abre la carta que hubiera debajo.
import { irAPestana } from '../../core/rutas.js';

export const RUTAS = ['', 'descubrir', 'pistas'];
let entrada = null; // por que lado entra la pestana siguiente

const desplazable = (el, raiz) => {
  for (let x = el; x && x !== raiz; x = x.parentElement) {
    if (x.scrollWidth > x.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(x).overflowX)) return true;
  }
  return false;
};

export function deslizarPestanas(raiz, i) {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  raiz.style.setProperty('--crt-i', i);
  raiz.style.touchAction = 'pan-y';
  if (entrada && !quieto) { raiz.dataset.entra = entrada; setTimeout(() => delete raiz.dataset.entra, 400); }
  entrada = null;
  let d = null, fin = 0;
  const poner = (dx, p) => { raiz.style.setProperty('--crt-dx', `${dx}px`); raiz.style.setProperty('--crt-p', p); };
  const limpiar = () => { raiz.classList.remove('crt-arrastra', 'crt-vuelve', 'crt-sale'); raiz.style.removeProperty('--crt-dx'); raiz.style.removeProperty('--crt-p'); };

  const abajo = (e) => {
    if (!e.isPrimary || e.button > 0 || d || fin) return;
    const t = e.target;
    if (!t.closest('.crt-pag') || t.closest('input, textarea, select, .velo, .tut, .hoja, [data-no-deslizar]') || desplazable(t, raiz)) return;
    d = { x: e.clientX, y: e.clientY, id: e.pointerId, dir: null, ancho: raiz.clientWidth || innerWidth, ult: [[e.timeStamp, e.clientX]] };
  };
  const mueve = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.dir === null) {
      if (Math.hypot(dx, dy) < 10) return;
      d.dir = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'h' : 'v';
      if (d.dir === 'v') { d = null; return; }
      raiz.classList.remove('crt-vuelve');
      raiz.classList.add('crt-arrastra');
    }
    d.ult.push([e.timeStamp, e.clientX]);
    while (d.ult.length > 2 && e.timeStamp - d.ult[0][0] > 100) d.ult.shift();
    // En los extremos (antes de Coleccion o despues de Pistas) se resiste.
    const borde = (i === 0 && dx > 0) || (i === RUTAS.length - 1 && dx < 0);
    const x = borde ? dx * 0.25 : dx;
    poner(x, Math.max(-1, Math.min(1, -x / d.ancho)));
  };
  const arriba = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const { dir, x: x0, ancho, ult } = d;
    d = null;
    if (dir !== 'h') return;
    // El toque que acaba un arrastre no es un clic.
    const parar = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
    raiz.addEventListener('click', parar, { capture: true, once: true });
    setTimeout(() => raiz.removeEventListener('click', parar, { capture: true }), 350);
    const dx = e.clientX - x0, [t0, xa] = ult[0], v = (e.clientX - xa) / Math.max(1, e.timeStamp - t0);
    const paso = dx < 0 ? 1 : -1, otra = RUTAS[i + paso];
    const va = e.type === 'pointerup' && otra !== undefined && (Math.abs(dx) > ancho * 0.28 || (Math.abs(v) > 0.4 && Math.abs(dx) > 30 && Math.sign(v) === Math.sign(dx)));
    raiz.classList.remove('crt-arrastra');
    if (!va) {
      raiz.classList.add('crt-vuelve');
      poner(0, 0);
      fin = setTimeout(() => { fin = 0; limpiar(); }, 260);
      return;
    }
    raiz.classList.add('crt-sale');
    poner(-paso * ancho, paso);
    entrada = paso > 0 ? 'der' : 'izq';
    fin = setTimeout(() => { fin = 0; irAPestana(`#/cartas${otra && `/${otra}`}`, '#/cartas'); }, quieto ? 0 : 170);
  };
  raiz.addEventListener('pointerdown', abajo);
  addEventListener('pointermove', mueve, { passive: true });
  addEventListener('pointerup', arriba);
  addEventListener('pointercancel', arriba);
  return () => {
    clearTimeout(fin);
    raiz.removeEventListener('pointerdown', abajo);
    removeEventListener('pointermove', mueve);
    removeEventListener('pointerup', arriba);
    removeEventListener('pointercancel', arriba);
    limpiar();
    raiz.style.removeProperty('--crt-i');
    raiz.style.touchAction = '';
  };
}
