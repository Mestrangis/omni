// Azar justo y reglas de la moneda, sin navegador: los usan la app y la simulacion de equidad (scripts/equidad.mjs).

// Entero al azar en [0, n) del generador criptografico, sin sesgo de modulo (se descartan los valores del final).
export function alAzar(n) {
  const a = new Uint32Array(1), tope = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= tope);
  return a[0] % n;
}
// Numero al azar en [0, 1) del generador criptografico.
export function azar() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
}
export const entre = (a, b) => a + (b - a) * azar();

// Moneda: el resultado se decide aqui, antes de animar nada (50 % cada cara).
export const sortearMoneda = () => (alAzar(2) === 0 ? 'cara' : 'cruz');

// Que cara queda arriba con un giro dado (radianes sobre el eje horizontal; 0 = cara arriba):
// la tapa de la cara apunta hacia arriba cuando cos(giro) > 0.
export const caraArriba = (giro) => (Math.cos(giro) > 0 ? 'cara' : 'cruz');

// Vuelo de la moneda 3D: desde el giro actual, varias vueltas enteras y media mas si hay que cambiar de cara,
// de modo que siempre termina en el resultado sorteado.
export function planGiro(giro, resultado, vueltas) {
  const desde = caraArriba(giro) === 'cara' ? 0 : Math.PI;
  const cambia = caraArriba(desde) !== resultado;
  return { desde, hasta: desde + vueltas * 2 * Math.PI + (cambia ? Math.PI : 0) };
}

// Lo mismo para la moneda de respaldo sin WebGL (grados de CSS sobre el eje X).
export const caraArribaGrados = (g) => caraArriba((g * Math.PI) / 180);
export function planGrados(grados, resultado, vueltas = 5) {
  const cambia = caraArribaGrados(grados) !== resultado;
  return grados + vueltas * 360 + (cambia ? 180 : 360);
}
