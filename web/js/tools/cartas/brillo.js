// Brillo de las cartas en la coleccion, sobre la carta entera y mas intenso cuanto mas rara.
// - Con giroscopio (app de Android y moviles que lo dan sin pedir permiso): el brillo sigue la inclinacion.
// - Sin sensor (o en PC): de vez en cuando, cada 6 a 10 s y no todas a la vez, pasa un destello suave.
// El sensor y los destellos solo van con la coleccion en pantalla y la app delante; solo en cartas visibles.
import { alCambiarPlano, enPrimerPlano } from '../../core/vida.js';

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
export function brillar(raiz) {
  let modo = null, base = null, cuadro = 0, x = 0.5, y = 0.5, reloj = 0, espera = 0, vivo = true;
  const proximo = new WeakMap();

  // Inclinacion -----------------------------------------------------------
  const giro = typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission;
  const pintar = () => { cuadro = 0; raiz.style.setProperty('--bx', `${(x * 100).toFixed(1)}%`); raiz.style.setProperty('--by', `${(y * 100).toFixed(1)}%`); };
  const gira = (e) => {
    if (e.beta === null || e.gamma === null) return;
    if (modo !== 'inclina') { modo = 'inclina'; clearTimeout(espera); pararDestellos(); raiz.classList.add('crt-inclina'); }
    base ??= { b: e.beta, g: e.gamma };
    // La postura de reposo se va adaptando a como se sujeta el movil.
    base.b += (e.beta - base.b) * 0.02; base.g += (e.gamma - base.g) * 0.02;
    const lim = (v) => Math.min(1, Math.max(0, v));
    x = lim(0.5 + (e.gamma - base.g) / 40); y = lim(0.5 + (e.beta - base.b) / 40);
    cuadro ||= requestAnimationFrame(pintar);
  };

  // Destellos -------------------------------------------------------------
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  function tic() {
    const ahora = performance.now();
    for (const c of raiz.querySelectorAll('.crt:not(.r-comun):not(.r-dorso)')) {
      if (!proximo.has(c)) { proximo.set(c, ahora + 1500 + Math.random() * 8000); continue; }
      if (ahora < proximo.get(c) || c.classList.contains('destello') || !visible(c)) continue;
      c.classList.add('destello');
      c.addEventListener('animationend', () => c.classList.remove('destello'), { once: true });
      setTimeout(() => c.classList.remove('destello'), 2500);
      proximo.set(c, ahora + 6000 + Math.random() * 4000);
    }
  }
  const pararDestellos = () => { clearInterval(reloj); reloj = 0; };
  const destellos = () => { if (!reloj && !quieto.matches) reloj = setInterval(tic, 400); };

  function encender() {
    if (!vivo) return;
    if (giro) addEventListener('deviceorientation', gira);
    // Si en un momento no llega ninguna lectura, no hay sensor: destellos.
    if (modo === 'destello') destellos();
    else if (modo === null) espera = setTimeout(() => { if (modo === null) { modo = 'destello'; destellos(); } }, giro ? 1200 : 0);
  }
  function apagar() {
    removeEventListener('deviceorientation', gira);
    clearTimeout(espera); pararDestellos(); cancelAnimationFrame(cuadro); cuadro = 0;
    base = null;
  }
  const plano = (si) => (si ? encender() : apagar());
  if (enPrimerPlano()) encender();
  const baja = alCambiarPlano(plano);
  return () => { vivo = false; apagar(); baja(); raiz.classList.remove('crt-inclina'); };
}
