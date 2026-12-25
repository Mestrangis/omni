// Cuando la base se atasca (no contesta o contesta con un error suyo), la app no insiste: cada fallo hace esperar mas al siguiente
// intento, y siempre un rato al azar, para que no vuelvan todos los moviles a la vez. Solo frena lo que la app pide por su cuenta;
// lo que alguien toca se manda siempre.
const MITAD = 1500, TOPE = 60e3;
let malas = 0, hasta = 0;

// Lo que se espera antes del intento n (1, 2, 3...): el doble cada vez, y de ese rato, entre la mitad y todo.
export const retraso = (n, base = MITAD, tope = TOPE) => { const m = Math.min(tope, base * 2 ** Math.max(0, n)); return m / 2 + Math.random() * m / 2; };
// Lo que queda para poder preguntar otra vez.
export const falta = () => Math.max(0, hasta - Date.now());
export const duerme = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Las que iban a la vez y fallan juntas cuentan como un solo fallo.
export function anotar(bien) {
  if (bien) malas = hasta = 0;
  else if (!falta()) hasta = Date.now() + retraso(++malas);
}
globalThis.addEventListener?.('online', () => { malas = hasta = 0; });
