// Simulacion de equidad de la moneda y los dados con el mismo codigo que usa la app
// (web/js/tools/azar/tres/sorteo.js, formas.js y fisica.js, con cannon-es).
// Uso: node scripts/equidad.mjs [tiradas=10000] [tipos=d4,d6,d8,d10,d12,d20]
import * as C from 'cannon-es';
import { sortearMoneda, planGrados, caraArribaGrados } from '../web/js/tools/azar/tres/sorteo.js';
import { preparar, pose, caraDe } from '../web/js/tools/azar/tres/moneda-fisica.js';
import { crearMundo, lanzar, tamPara } from '../web/js/tools/azar/tres/fisica.js';
import { forma } from '../web/js/tools/azar/tres/formas.js';

const N = Number(process.argv[2] || 10000);
const TIPOS = (process.argv[3] || 'd4,d6,d8,d10,d12,d20').split(',');

// Chi cuadrado: valor critico al 99 % para k-1 grados de libertad (aproximacion de Wilson-Hilferty).
const critico = (gl) => gl * (1 - 2 / (9 * gl) + 2.326 * Math.sqrt(2 / (9 * gl))) ** 3;
function informe(nombre, cuenta, total) {
  const k = cuenta.length, esperado = total / k;
  const chi = cuenta.reduce((a, c) => a + (c - esperado) ** 2 / esperado, 0), lim = critico(k - 1);
  const pct = cuenta.map((c) => ((100 * c) / total).toFixed(1) + '%');
  console.log(`${nombre.padEnd(6)} ${pct.join(' ')}  chi2=${chi.toFixed(1)} (limite 99%: ${lim.toFixed(1)}) ${chi < lim ? 'JUSTO' : 'SESGO'}`);
  return chi < lim;
}

let todoBien = true;

// Moneda 3D: sorteo, simulacion desde donde quedo la anterior, y cara que queda arriba al final.
{
  const cuenta = [0, 0];
  let p = [0, 0, 0], q = [0, 0, 0, 1], errores = 0, gradosCSS = 0, erroresCSS = 0;
  for (let i = 0; i < N; i++) {
    const sale = sortearMoneda();
    const s = preparar(p[0], p[2], q);
    ({ p, q } = pose(s, Infinity, s.cara !== sale));
    if (caraDe(q) !== sale) errores++;
    gradosCSS = planGrados(gradosCSS, sale);
    if (caraArribaGrados(gradosCSS) !== sale) erroresCSS++;
    cuenta[caraDe(q) === 'cara' ? 0 : 1]++;
  }
  console.log(`Moneda: ${N} lanzamientos. cara=${cuenta[0]} cruz=${cuenta[1]}. La animacion 3D acaba en otra cara: ${errores} veces; la de respaldo: ${erroresCSS}.`);
  todoBien = informe('moneda', cuenta, N) && errores === 0 && erroresCSS === 0 && todoBien;
}

// Dados: cada tirada simulada con la fisica de la app, de dos en dos (para que tambien choquen entre ellos).
for (const tipo of TIPOS) {
  const f = forma(tipo), caras = tipo === 'd4' ? 4 : f.C.length, cuenta = Array(caras).fill(0);
  const m = crearMundo(C);
  m.marco(2.55, 1.6);
  const tam = tamPara(2);
  const dados = [0, 1].map(() => ({ tipo, cuerpo: m.cuerpo(tipo, tam) }));
  let hechas = 0, empujados = 0, lentos = 0;
  const t0 = Date.now();
  while (hechas < N) {
    const paso = lanzar(C, m, dados, tam);
    let res = null;
    while (!res) res = paso(1 / 60, 2);
    for (const d of res) {
      if (hechas >= N) break;
      cuenta[d.valor - 1]++;
      hechas++;
      if (d.empujones) empujados++;
      if (d.tiempo >= 9) lentos++;
    }
  }
  todoBien = informe(tipo, cuenta, N) && todoBien;
  console.log(`       (${((Date.now() - t0) / 1000).toFixed(0)} s; tiradas con empujon: ${((100 * empujados) / N).toFixed(1)}%; agotaron el tiempo: ${lentos})`);
}
console.log(todoBien ? 'Todo justo.' : 'HAY SESGO.');
