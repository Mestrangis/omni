// "Como saldar": el minimo numero de transferencias para que todos queden a cero. Sin dependencias, para probarlo aparte.
// Un subgrupo de k personas cuyos saldos suman 0 se arregla con k - 1 transferencias, asi que se ahorra una por cada
// subgrupo que cuadre por su cuenta: hay que partir la lista en el mayor numero posible de subgrupos que sumen 0.
const TOPE = 20; // personas con saldo, quitadas las parejas exactas; por encima, la busqueda exacta tardaria demasiado

// saldos: [{ usuario, saldo }] en centimos (positivo: le deben). Devuelve [{ de, a, importe }], siempre igual para los mismos saldos.
export function comoSaldar(saldos) {
  let l = saldos.map((s) => ({ u: s.usuario, s: Number(s.saldo) })).filter((x) => x.s)
    .sort((a, b) => Math.abs(b.s) - Math.abs(a.s) || (a.u < b.u ? -1 : 1));
  const r = [];
  // Quien debe justo lo que le deben a otro: esa pareja siempre puede formar parte de una solucion minima.
  for (const d of [...l]) {
    if (d.s >= 0) continue;
    const c = l.find((x) => x.s === -d.s);
    if (c) { r.push({ de: d.u, a: c.u, importe: c.s }); l = l.filter((x) => x !== c && x !== d); }
  }
  for (const g of l.length <= TOPE ? partir(l) : [l]) r.push(...encadenar(g));
  return r.sort((a, b) => b.importe - a.importe || (a.de + a.a < b.de + b.a ? -1 : 1));
}

// El mayor numero de subgrupos que suman 0, mirando todos los conjuntos de personas (2^n).
function partir(l) {
  const n = l.length, total = 2 ** n;
  if (n < 6) return n ? [l] : []; // sin parejas exactas, cada subgrupo tiene al menos 3 personas
  const suma = new Float64Array(total), mejor = new Uint8Array(total);
  for (let m = 1; m < total; m++) {
    const b = m & -m;
    suma[m] = suma[m ^ b] + l[31 - Math.clz32(b)].s;
    let x = 0;
    for (let k = m; k; k &= k - 1) { const v = mejor[m ^ (k & -k)]; if (v > x) x = v; }
    mejor[m] = x + (suma[m] === 0 ? 1 : 0);
  }
  // Se deshace el camino: cada vez que lo que queda suma 0, acaba un subgrupo y empieza otro.
  const grupos = [];
  let m = total - 1, g = [];
  while (m) {
    if (suma[m] === 0 && g.length) { grupos.push(g); g = []; }
    const falta = mejor[m] - (suma[m] === 0 ? 1 : 0);
    let k = m;
    while (mejor[m ^ (k & -k)] !== falta) k &= k - 1;
    g.push(l[31 - Math.clz32(k & -k)]);
    m ^= k & -k;
  }
  grupos.push(g);
  return grupos;
}

// Dentro de un subgrupo: quien mas debe paga a quien mas le deben; cada paso deja al menos a uno en paz.
function encadenar(g) {
  const l = g.map((x) => ({ ...x })), r = [];
  for (;;) {
    l.sort((a, b) => b.s - a.s || (a.u < b.u ? -1 : 1));
    const c = l[0], d = l.at(-1);
    if (!c || c.s <= 0 || d.s >= 0) return r;
    const importe = Math.min(c.s, -d.s);
    r.push({ de: d.u, a: c.u, importe });
    c.s -= importe; d.s += importe;
  }
}
