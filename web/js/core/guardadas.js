// Las fotos guardadas en el movil (Cache API, 'omni-fotos'): solo las que ya se han visto, en el tamano en que se vieron. Las guardan
// sw.js (todas) y tools/cartas/fotos.js (las de las cartas, tambien en el APK). Aqui se les pone el tope y se borran.
import { alCambiarPlano } from './vida.js';
import { comoMucho } from './espera.js';

export const FOTOS = 'omni-fotos', MAPA = 'omni-mapa', TOPE = 60 * 1024 * 1024;
// La misma foto en cualquier tamano.
export const sinTamano = (u) => u.replace(/\/upload\/(?:[a-z]+_[^/]*\/)+/, '/upload/');
const abrir = async () => { try { return 'caches' in window ? await caches.open(FOTOS) : null; } catch { return null; } };

// Cada foto lleva apuntado cuanto ocupa. Las de versiones anteriores no lo dicen: se cuentan a bulto.
export const conPeso = async (r) => { const b = await r.blob(); return new Response(b, { headers: { 'Content-Type': b.type || 'image/webp', 'x-bytes': String(b.size) } }); };
const peso = (r) => Number(r?.headers.get('x-bytes')) || 100e3;
// Van de la mas antigua a la mas nueva: si no caben, se borran las primeras.
export async function recortar(tope = TOPE) {
  try {
    const c = await abrir(), k = await c?.keys() ?? [], p = [];
    for (let i = 0; i < k.length; i += 50) p.push(...await Promise.all(k.slice(i, i + 50).map(async (x) => peso(await c.match(x, { ignoreVary: true })))));
    let total = p.reduce((a, b) => a + b, 0);
    for (let i = 0; i < k.length && total > tope; i++) { await c.delete(k[i], { ignoreVary: true }); total -= p[i]; }
    return total;
  } catch (e) { console.warn('fotos', e); return 0; }
}
// Un rato despues de abrir y cada vez que se deja la app.
setTimeout(recortar, 20e3);
alCambiarPlano((si) => { if (!si) recortar(); });

export async function borrarFotos(van) {
  try { const c = await abrir(); for (const k of await c?.keys() ?? []) if (van.has(sinTamano(k.url))) await c.delete(k, { ignoreVary: true }); } catch (e) { console.warn('fotos', e); }
}
export const vaciarFotos = () => comoMucho(3000, (async () => { try { await caches.delete(FOTOS); await caches.delete(MAPA); } catch { /* no hay */ } })());
