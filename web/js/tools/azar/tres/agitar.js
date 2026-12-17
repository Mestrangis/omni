// Agitar para mover: lee el acelerometro y el giroscopio (DeviceMotion) y los pasa al mundo de los dados.
// En el marco del movil, la gravedad que notan los dados es justo la contraria de accelerationIncludingGravity:
// inclinarlo los hace resbalar hacia el lado que baja y un meneo los lanza contra el marco o hacia arriba.
const Movimiento = typeof DeviceMotionEvent === 'undefined' ? null : DeviceMotionEvent;
// Safari (iPhone y iPad) pide permiso con un toque; otros navegadores tienen la funcion pero lo dan sin preguntar.
export const pidePermiso = typeof Movimiento?.requestPermission === 'function';
export const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const haySensor = !!Movimiento;

// Hay que llamarlo dentro del toque del usuario (sin esperas antes).
export function permitir() {
  if (!pidePermiso) return Promise.resolve(true);
  try { return Movimiento.requestPermission().then((r) => r === 'granted', () => false); } catch { return Promise.resolve(false); }
}

const ESCALA = 42 / 9.81; // gravedad del mundo de los dados / gravedad real
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

// alMover({ g: [x, y, z], alfa, meneo }) a cada lectura: g, la gravedad efectiva en unidades del mundo
// (x a la derecha de la pantalla, y hacia quien mira, z hacia abajo de la pantalla); alfa, la aceleracion de giro
// en torno al eje que sale de la pantalla (rad/s2); meneo, lo fuerte que se sacude ahora (m/s2 sin gravedad);
// empuje, la aceleracion del movil sin gravedad vista desde los dados (como g, sin suavizar): un tiron los lanza.
// alHay() la primera vez que llega una lectura de verdad (asi se sabe que hay sensor). Devuelve como parar.
export function escuchar(alMover, alHay) {
  if (!Movimiento) return () => {};
  // Algunos navegadores (Safari antiguo) dan los ejes al reves. Se mira en las primeras lecturas: con la pantalla
  // hacia quien la mira, la gravedad "sale" por la cara de la pantalla y por arriba (y + z positivo segun la norma).
  let signo = 1, muestras = 0, suma = 0;
  let g = null, w0 = null, t0 = 0, alfa = 0, hay = false;
  const leer = (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.x === undefined) return;
    if (!hay) { hay = true; alHay?.(); }
    if (muestras < 8) { suma += a.y + a.z; if (++muestras === 8 && suma / 8 < -3) signo = -1; }
    // Ejes de la pantalla segun como este girado el movil.
    const ang = ((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180, c = Math.cos(ang), s = Math.sin(ang);
    const ax = a.x * signo, ay = a.y * signo, az = a.z * signo;
    const sx = ax * c + ay * s, sy = -ax * s + ay * c;
    // Gravedad efectiva = -(aceleracion medida), pasada a los ejes del mundo y a su escala. Algo suavizada.
    const nueva = [limitar(-sx * ESCALA, -140, 140), limitar(-az * ESCALA, -150, 20), limitar(sy * ESCALA, -140, 140)];
    g = g ? g.map((v, i) => v + (nueva[i] - v) * 0.6) : nueva;
    // Giro en el plano de la pantalla: su aceleracion empuja los dados como una bandeja que se gira de golpe.
    const t = e.timeStamp || performance.now(), w = ((e.rotationRate?.alpha ?? 0) * Math.PI) / 180;
    if (w0 !== null && t > t0) alfa += (limitar((w - w0) / ((t - t0) / 1000), -80, 80) - alfa) * 0.5;
    w0 = w; t0 = t;
    const l = e.acceleration;
    let empuje = [0, 0, 0], m;
    if (l?.x != null) {
      const lx = l.x * signo, ly = l.y * signo, lz = l.z * signo;
      empuje = [-(lx * c + ly * s) * ESCALA, -lz * ESCALA, (-lx * s + ly * c) * ESCALA];
      m = Math.hypot(l.x, l.y, l.z);
    } else {
      // Sin aceleracion "limpia": se estima quitando la gravedad suavizada.
      empuje = nueva.map((v, i) => v - g[i]);
      m = Math.abs(Math.hypot(a.x, a.y, a.z) - 9.81);
    }
    alMover({ g, alfa, meneo: m, empuje });
  };
  addEventListener('devicemotion', leer);
  return () => removeEventListener('devicemotion', leer);
}
