// Geometria de los dados (sin three.js ni navegador): vertices, caras con su valor y el marco 2D de cada cara.
// La usan los dados 3D y la simulacion de equidad (scripts/equidad.mjs).

const PHI = (1 + Math.sqrt(5)) / 2;
// Radio (centro a vertice) de cada dado, en unidades del dado.
export const RADIO = { d4: 0.98, d6: 0.8, d8: 0.82, d10: 0.8, d12: 0.84, d20: 0.86 };

function verticesDe(tipo) {
  switch (tipo) {
    case 'd4': return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    case 'd6': return [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
    case 'd8': return [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    case 'd10': {
      // Trapezoedro pentagonal: dos vertices polares y diez en zigzag; con esta altura las cometas son planas.
      const c = Math.cos(Math.PI / 5), h = (1 - c) / (1 + c), v = [[0, 1, 0], [0, -1, 0]];
      for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5; v.push([Math.cos(a), k % 2 ? -h : h, Math.sin(a)]); }
      return v;
    }
    case 'd12': {
      const v = [], a = 1 / PHI;
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x, y, z]);
      for (const s of [-1, 1]) for (const t of [-1, 1]) { v.push([0, s * a, t * PHI]); v.push([s * a, t * PHI, 0]); v.push([s * PHI, 0, t * a]); }
      return v;
    }
    default: {
      const v = [];
      for (const s of [-1, 1]) for (const t of [-1, 1]) { v.push([0, s, t * PHI]); v.push([s, t * PHI, 0]); v.push([t * PHI, 0, s]); }
      return v;
    }
  }
}

const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const largo = (a) => Math.hypot(...a);
const unidad = (a) => { const l = largo(a); return [a[0] / l, a[1] / l, a[2] / l]; };

// Caras de la envolvente convexa: indices en sentido antihorario vistos desde fuera.
function carasDe(V) {
  const planos = [];
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) for (let k = j + 1; k < V.length; k++) {
    let n = cruz(resta(V[j], V[i]), resta(V[k], V[i]));
    if (largo(n) < 1e-9) continue;
    n = unidad(n);
    let d = punto(n, V[i]), mas = 0, menos = 0;
    for (const p of V) { const s = punto(n, p) - d; if (s > 1e-6) mas++; else if (s < -1e-6) menos++; }
    if (mas && menos) continue;
    if (mas) { n = n.map((x) => -x); d = -d; }
    if (planos.some((p) => punto(p.n, n) > 1 - 1e-6 && Math.abs(p.d - d) < 1e-6)) continue;
    planos.push({ n, d });
  }
  return planos.map(({ n, d }) => {
    const idx = V.map((_, i) => i).filter((i) => Math.abs(punto(n, V[i]) - d) < 1e-6);
    const c = idx.reduce((a, i) => [a[0] + V[i][0] / idx.length, a[1] + V[i][1] / idx.length, a[2] + V[i][2] / idx.length], [0, 0, 0]);
    const e1 = unidad(resta(V[idx[0]], c)), e2 = cruz(n, e1);
    idx.sort((a, b) => Math.atan2(punto(resta(V[a], c), e2), punto(resta(V[a], c), e1)) - Math.atan2(punto(resta(V[b], c), e2), punto(resta(V[b], c), e1)));
    return { idx, n, c };
  });
}

// Forma de cada tipo (una sola vez): vertices escalados, caras, valores y marco 2D de cada cara.
const formas = new Map();
export function forma(tipo) {
  if (formas.has(tipo)) return formas.get(tipo);
  let V = verticesDe(tipo);
  const rmax = Math.max(...V.map(largo));
  V = V.map((p) => p.map((x) => (x / rmax) * RADIO[tipo]));
  const C = carasDe(V);
  // Valores: caras opuestas suman N + 1 (en el d10, del 0 al 9, suman 9). En el d4 cada vertice tiene su numero.
  const N = C.length;
  if (tipo !== 'd4') {
    const orden = C.map((_, i) => i).sort((a, b) => C[b].n[1] - C[a].n[1] || Math.atan2(C[a].n[2], C[a].n[0]) - Math.atan2(C[b].n[2], C[b].n[0]));
    let bajo = 1;
    for (const i of orden) {
      if (C[i].valor) continue;
      C[i].valor = bajo;
      const o = C.findIndex((f) => !f.valor && punto(f.n, C[i].n) < -0.999);
      if (o >= 0) C[o].valor = N + 1 - bajo;
      bajo++;
    }
    if (tipo === 'd10') C.forEach((f) => { f.valor -= 1; });
  }
  // Marco de cada cara: "arriba" hacia el vertice mas lejano (en el d6, hacia el centro de una arista).
  for (const f of C) {
    let u;
    if (tipo === 'd6') { const a = V[f.idx[0]], b = V[f.idx[1]]; u = unidad(resta([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], f.c)); }
    else { const lejos = f.idx.reduce((m, i) => (largo(resta(V[i], f.c)) > largo(resta(V[m], f.c)) + 1e-6 ? i : m), f.idx[0]); u = unidad(resta(V[lejos], f.c)); }
    const r = cruz(u, f.n);
    f.u = u; f.r = r;
    f.p2 = f.idx.map((i) => { const d = resta(V[i], f.c); return [punto(d, r), punto(d, u)]; });
    // Radio inscrito (distancia minima del centro a un lado).
    f.rin = Math.min(...f.p2.map((p, i) => { const q = f.p2[(i + 1) % f.p2.length]; return Math.abs(p[0] * q[1] - p[1] * q[0]) / Math.hypot(q[0] - p[0], q[1] - p[1]); }));
  }
  const maxR = Math.max(...C.flatMap((f) => f.p2.map((p) => Math.hypot(p[0], p[1]))));
  const v = { tipo, V, C, maxR };
  formas.set(tipo, v);
  return v;
}

