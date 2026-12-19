// Deslizar a izquierda o derecha cambia entre Coleccion, Descubrir y Pistas. Mientras se arrastra, el contenido
// y la pestana marcada siguen al dedo; al soltar, pasa a la siguiente o vuelve a su sitio.
// Vale desde cualquier punto de la pantalla, tambien por debajo del contenido. El gesto es de lado en cuanto gana lo
// horizontal (igual que lo decide el navegador con touch-action: pan-y); si gana lo vertical, es scroll y no se toca.
// No empieza sobre campos, filas que se desplazan de lado ni hojas abiertas, y tras arrastrar el toque no abre nada.
// Un gesto nunca se queda a medias: si se pierde su final (la pantalla se repinta debajo del dedo, llega una llamada,
// se cambia de app...), el siguiente toque empieza de cero.
import { irAPestana, reemplazar } from '../../core/rutas.js';
import { pc } from '../../core/pc.js';

export const RUTAS = ['', 'descubrir', 'pistas'];
const CLASES = ['crt-arrastra', 'crt-vuelve', 'crt-fuera'], DECIDE = 8;
let entrada = null; // por que lado entra la pestana siguiente

const desplazable = (el, raiz) => {
  for (let x = el; x && x !== raiz; x = x.parentElement) {
    if (x.scrollWidth > x.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(x).overflowX)) return true;
  }
  return false;
};

export function deslizarPestanas(raiz, i) {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, fin = new AbortController(), con = { signal: fin.signal };
  raiz.style.setProperty('--crt-i', i);
  raiz.classList.add('crt-desliza');
  let d = null, saliendo = false, relojes = [];
  const luego = (ms, f) => relojes.push(setTimeout(f, ms));
  const poner = (dx, p) => { raiz.style.setProperty('--crt-dx', `${dx}px`); raiz.style.setProperty('--crt-p', p); };
  // Como al principio, pase lo que pase.
  const limpiar = () => {
    relojes.forEach(clearTimeout); relojes = [];
    d = null; saliendo = false;
    raiz.classList.remove(...CLASES);
    raiz.style.removeProperty('--crt-dx'); raiz.style.removeProperty('--crt-p');
  };
  if (entrada && !quieto) { raiz.dataset.entra = entrada; setTimeout(() => delete raiz.dataset.entra, 400); }
  entrada = null;

  const volver = () => {
    raiz.classList.remove('crt-arrastra');
    raiz.classList.add('crt-vuelve');
    d = null;
    poner(0, 0);
    luego(260, limpiar);
  };
  const abajo = (e) => {
    if (saliendo || e.button > 0) return;
    if (d && !e.isPrimary) { if (d.dir) volver(); else d = null; return; } // segundo dedo: no es un deslizamiento
    limpiar();
    const t = e.target;
    if ((pc.matches && e.pointerType === 'mouse') || !t.closest || t.closest('input, textarea, select, .velo, .tut, .hoja, [data-no-deslizar]') || desplazable(t, raiz)) return;
    d = { x: e.clientX, y: e.clientY, id: e.pointerId, t: e.timeStamp, dir: false, ancho: raiz.clientWidth || innerWidth, ult: [[e.timeStamp, e.clientX]] };
  };
  const mueve = (e) => {
    if (!d || e.pointerId !== d.id) return;
    if (e.pointerType === 'mouse' && !e.buttons) { if (d.dir) volver(); else d = null; return; } // se solto fuera de la ventana
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.dir) {
      if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx) * 1.2) { d = null; return; }
      if (Math.abs(dx) < DECIDE || Math.abs(dx) <= Math.abs(dy)) return;
      d.dir = true;
      // Con la captura en la pantalla, que no se repinta, el final llega siempre aunque desaparezca lo que se toco.
      try { raiz.setPointerCapture(d.id); } catch { /* ya se ha soltado */ }
      raiz.classList.add('crt-arrastra');
    }
    d.ult.push([e.timeStamp, e.clientX]);
    while (d.ult.length > 2 && e.timeStamp - d.ult[0][0] > 100) d.ult.shift();
    // En los extremos (antes de Coleccion o despues de Pistas) se resiste.
    const x = RUTAS[i + (dx < 0 ? 1 : -1)] === undefined ? dx * 0.25 : dx;
    poner(x, Math.max(-1, Math.min(1, -x / d.ancho)));
  };
  const arriba = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const { dir, x: x0, t: t1, ancho, ult } = d;
    if (!dir) { d = null; return; }
    // El toque que acaba un arrastre no es un clic.
    const uno = new AbortController();
    raiz.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); uno.abort(); }, { capture: true, signal: uno.signal });
    setTimeout(() => uno.abort(), 350);
    const dx = e.clientX - x0, [t0, xa] = ult[0], final = (e.clientX - xa) / Math.max(1, e.timeStamp - t0), media = dx / Math.max(1, e.timeStamp - t1);
    // Un toque corto y rapido tambien vale, aunque el movil vaya a tirones; si al final se vuelve atras, no.
    const v = Math.sign(final) === -Math.sign(dx) ? final : Math.abs(media) > Math.abs(final) ? media : final;
    const paso = dx < 0 ? 1 : -1, otra = RUTAS[i + paso];
    if (otra === undefined || !(Math.abs(dx) > ancho * 0.25 || (Math.abs(v) > 0.3 && Math.abs(dx) > 24 && Math.sign(v) === Math.sign(dx)))) return volver();
    d = null; saliendo = true;
    raiz.classList.remove('crt-arrastra');
    raiz.classList.add('crt-fuera');
    poner(-paso * ancho, paso);
    entrada = paso > 0 ? 'der' : 'izq';
    const ruta = `#/cartas${otra && `/${otra}`}`;
    luego(quieto ? 0 : 170, () => irAPestana(ruta, '#/cartas'));
    luego(900, () => { limpiar(); entrada = null; reemplazar(ruta); }); // si el historial no respondiera
  };
  // El gesto se ha cortado: vuelve a su sitio sin cambiar de pestana.
  const cortar = (e) => { if (!d || (e.pointerId !== undefined && e.pointerId !== d.id)) return; if (d.dir) volver(); else d = null; };
  raiz.addEventListener('pointerdown', abajo, con);
  raiz.addEventListener('lostpointercapture', (e) => { if (e.target === raiz) cortar(e); }, con);
  raiz.addEventListener('touchmove', (e) => { if (d?.dir && e.cancelable) e.preventDefault(); }, { passive: false, ...con });
  addEventListener('pointermove', mueve, { passive: true, ...con });
  addEventListener('pointerup', arriba, con);
  addEventListener('pointercancel', cortar, con);
  addEventListener('blur', cortar, con);
  document.addEventListener('visibilitychange', cortar, con);
  return () => {
    fin.abort();
    limpiar();
    raiz.classList.remove('crt-desliza');
    raiz.style.removeProperty('--crt-i');
  };
}
