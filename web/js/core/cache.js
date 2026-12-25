// Cache local en IndexedDB (clave -> valor). Si falla, la app sigue sin cache.
import { comoMucho } from './espera.js';

let bd;
function abrir() {
  bd ??= new Promise((ok, mal) => {
    const p = indexedDB.open('omni', 1);
    p.onupgradeneeded = () => p.result.createObjectStore('cache');
    p.onsuccess = () => ok(p.result);
    p.onerror = () => mal(p.error);
  });
  return bd;
}
// Con limite: si el navegador tiene la base atascada, se sigue sin cache.
const op = (modo, f) => comoMucho(3000, hacer(modo, f));
async function hacer(modo, f) {
  try {
    const almacen = (await abrir()).transaction('cache', modo).objectStore('cache');
    return await new Promise((ok, mal) => {
      const p = f(almacen);
      p.onsuccess = () => ok(p.result);
      p.onerror = () => mal(p.error);
    });
  } catch (e) { console.warn('cache', e); return undefined; }
}
export const leer = (k) => op('readonly', (a) => a.get(k));
export const guardar = (k, v) => op('readwrite', (a) => (v == null ? a.delete(k) : a.put(v, k)));
export const borrar = (k) => op('readwrite', (a) => a.delete(k));
export const claves = async () => (await op('readonly', (a) => a.getAllKeys())) ?? [];
export const vaciar = () => op('readwrite', (a) => a.clear());
