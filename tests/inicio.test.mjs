// Los iconos del inicio: las herramientas de Putedex salen siempre, sean cuantas sean. Uso: node tests/inicio.test.mjs
import assert from 'node:assert/strict';
const guarda = new Map();
globalThis.localStorage = { getItem: (k) => guarda.get(k) ?? null, setItem: (k, v) => guarda.set(k, String(v)), removeItem: (k) => guarda.delete(k) };
globalThis.window = globalThis; globalThis.addEventListener = () => {}; globalThis.location = { hash: '' };
globalThis.document = { hidden: false, visibilityState: 'visible', addEventListener() {}, querySelector: () => null, body: { append() {} }, createElement: () => ({ content: {}, set innerHTML(x) {} }) };
globalThis.supabase = { createClient: () => ({ auth: { onAuthStateChange() {}, startAutoRefresh: async () => {}, stopAutoRefresh: async () => {} }, realtime: { disconnect() {} }, rpc: async () => ({ data: null, error: null }) }) };
guarda.set('omni-sesion', JSON.stringify({ user: { id: 'yo' } }));
const orden = await import('../web/js/core/orden.js'), { HERRAMIENTAS } = await import('../web/js/tools/manifiesto.js');
const PROPIAS = HERRAMIENTAS.map((h) => h.id);
const pon = (g, n) => { guarda.set('herramientas-yo', JSON.stringify(g)); guarda.set('enlaces-yo', JSON.stringify(Array.from({ length: n }, (_, i) => ({ id: `enlace${i}`, nombre: `E${i}`, url: 'https://x.es' })))); return orden.lista().map((h) => h.id); };
for (const n of [0, 2, 5, 30]) {
  assert.equal(pon({}, n).length, PROPIAS.length + n);
  // Aunque lo guardado diga que se ocultan todas, o el orden no las incluya.
  const l = pon({ orden: ['cartas'], inicio: { orden: [], ocultos: [...PROPIAS, 'toca', 'pista'] } }, n);
  assert.equal(l.length, PROPIAS.length + n); assert.deepEqual([...PROPIAS].filter((id) => !l.includes(id)), []);
}
// Apagar la tarjeta de Contadores no quita su icono ni lo mueve de sitio; un acceso directo si se puede ocultar.
const l = pon({ orden: ['cartas', 'contadores', 'porras'], inicio: { orden: [], ocultos: ['contadores', 'enlace1'] } }, 2);
assert.equal(l[1], 'contadores'); assert.ok(l.includes('enlace0') && !l.includes('enlace1'));
assert.deepEqual(orden.bloques().ocultos, ['contadores', 'enlace1']);
console.log('inicio: bien'); process.exit(0);
