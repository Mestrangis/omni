// Cuando la base se atasca: esperas crecientes y repartidas, y una sola racha para las que fallan juntas.
import assert from 'node:assert/strict';
import * as calma from '../web/js/core/calma.js';

for (const [n, max] of [[1, 3000], [2, 6000], [3, 12000], [6, 60000], [40, 60000]]) {
  const l = Array.from({ length: 400 }, () => calma.retraso(n));
  assert.ok(Math.min(...l) >= max / 2 && Math.max(...l) <= max, `intento ${n}`);
  assert.ok(Math.max(...l) - Math.min(...l) > max / 3, 'no vuelven todos a la vez');
}
assert.equal(calma.falta(), 0);
for (let i = 0; i < 15; i++) calma.anotar(false); // quince que fallan juntas
const una = calma.falta(); assert.ok(una > 1000 && una <= 3000, `una racha, no quince (${una})`);
const real = Date.now; let mas = 0;
try { for (let i = 0; i < 8; i++) { const hasta = real() + (mas += 61e3); Date.now = () => hasta; calma.anotar(false); } assert.ok(calma.falta() > 29e3 && calma.falta() <= 60e3, 'crece, con tope'); } finally { Date.now = real; }
calma.anotar(true); assert.equal(calma.falta(), 0, 'en cuanto contesta, como siempre');
console.log('Calma: bien');
