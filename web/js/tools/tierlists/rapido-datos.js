// Modo rapido de Tier lists, sin pantalla: borradores en IndexedDB, lo que llega al pegar o soltar, preparacion de las
// fotos (de una en una), subidas en segundo plano (dos a la vez) y nombres sugeridos.
import { reducir, subir } from '../../core/imagenes.js';
import { miniatura } from '../../core/gente.js';
import { funcion } from '../../core/nube.js';
import { base64 } from '../../core/pegar.js';

export const MAX_NOMBRE = 40;
const LADO_GRANDE = 1600, LADO_FICHA = 600, LADO_MINI = 240, LADO_IA = 384, POR_PETICION = 6;

// Borradores ------------------------------------------------------------------
let bd;
function abrir() {
  bd ??= new Promise((ok, mal) => {
    const p = indexedDB.open('putedex-tierlists-rapido', 1);
    p.onupgradeneeded = () => p.result.createObjectStore('borradores', { keyPath: 'id' }).createIndex('clave', 'clave');
    p.onsuccess = () => ok(p.result);
    p.onerror = () => mal(p.error);
  });
  return bd;
}
async function op(modo, f) {
  const t = (await abrir()).transaction('borradores', modo).objectStore('borradores');
  return new Promise((ok, mal) => { const p = f(t); p.onsuccess = () => ok(p.result); p.onerror = () => mal(p.error); });
}
export const leer = async (clave) => (await op('readonly', (a) => a.index('clave').getAll(clave))).sort((a, b) => a.orden - b.orden);
export const claves = (clave) => op('readonly', (a) => a.index('clave').getAllKeys(clave));
const quitados = new Set();
// Lo que empieza por _ solo vive en memoria. Un borrador quitado no vuelve aunque acabe algo suyo que estaba a medias.
export async function guardar(x) {
  if (quitados.has(x.id)) return;
  await op('readwrite', (a) => a.put(Object.fromEntries(Object.entries(x).filter(([k]) => k[0] !== '_')))).catch((e) => console.warn('borrador', e));
}
export async function quitar(id) { quitados.add(id); await op('readwrite', (a) => a.delete(id)).catch((e) => console.warn('borrador', e)); }
export const recuperar = (x) => { quitados.delete(x.id); return guardar(x); };

export const nuevo = (clave, orden, nombre, mas = {}) => ({ id: crypto.randomUUID(), clave, orden, nombre, deArchivo: nombre, grande: null, blob: null, mini: null, url: null, remota: null, ...mas });
// Sin tocar: vacio o el que salio del archivo. Solo esos los puede cambiar la IA.
export const intacto = (x) => !x.nombre.trim() || x.nombre === x.deArchivo;

// Nombre a partir del archivo: sin extension, guiones a espacios y la primera en mayuscula.
export function nombreDe(archivo) {
  let t = archivo.split(/[\\/]/).pop().replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_+\s]+/g, ' ').trim();
  if (/^(image|imagen|unnamed|blob)$/i.test(t)) t = ''; // asi llama el navegador a lo que se pega
  return [...t.charAt(0).toLocaleUpperCase('es') + t.slice(1)].slice(0, MAX_NOMBRE).join('').trim();
}

// Los archivos de un arrastre, tambien los de dentro de las carpetas, y los nombres de los que no se han podido leer.
export function archivosDe(dt) {
  const sueltos = [...dt.files], entradas = [...(dt.items ?? [])].filter((i) => i.kind === 'file').map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entradas.some((e) => e.isDirectory)) return Promise.resolve({ archivos: sueltos, ilegibles: [] });
  const archivos = [], ilegibles = [], andar = async (e) => {
    if (e.isFile) {
      try { archivos.push(Object.assign(await new Promise((ok, mal) => e.file(ok, mal)), { ruta: e.fullPath })); } catch (z) { console.warn(e.fullPath, z); ilegibles.push(e.name); }
      return;
    }
    const l = e.createReader();
    // Cada llamada da unos cien: hasta que venga vacia.
    for (;;) { const t = await new Promise((ok, mal) => l.readEntries(ok, mal)); if (!t.length) return; for (const x of t) await andar(x); }
  };
  return (async () => { for (const e of entradas) await andar(e); return { archivos, ilegibles }; })();
}

// Preparar ----------------------------------------------------------------------
// Deja la foto reducida (para recortarla otra vez), la ficha cuadrada, que es la que se sube, y la miniatura de la rejilla.
export async function preparar(x, archivo) {
  const [g, c, m] = await reducir(archivo, [{ lado: LADO_GRANDE }, { lado: LADO_FICHA, cuadrado: true }, { lado: LADO_MINI, cuadrado: true }]);
  Object.assign(x, { grande: g.blob, blob: c.blob, mini: m.blob });
}
export async function recortar(x, blob) {
  const [m] = await reducir(blob, [{ lado: LADO_MINI, cuadrado: true }]);
  Object.assign(x, { blob, mini: m.blob, url: null });
}
// Una imagen de internet: la copia Cloudinary y de ahi se trae reducida, para la miniatura y por si se recorta.
// De cuatro en cuatro: una plantilla importada puede traer doscientas.
let trayendo = 0;
const cola = [];
export async function traer(x) {
  if (trayendo >= 4) await new Promise((ok) => cola.push(ok)); else trayendo++;
  try { if (!quitados.has(x.id)) await copiar(x); } finally { if (cola.length) cola.shift()(); else trayendo--; }
}
async function copiar(x) {
  x.url ??= await subir(x.remota);
  const r = await fetch(miniatura(x.url, LADO_GRANDE), { mode: 'cors', credentials: 'omit' });
  if (!r.ok) throw new Error('No se ha podido abrir esa imagen.');
  await preparar(x, await r.blob());
}

// Subidas en segundo plano --------------------------------------------------------
// Siguen aunque se cierre el modo rapido. alAvanzar(f): f(x) con cada avance.
const pendientes = [], esperan = new Map();
let activas = 0, oyente = null;
export const alAvanzar = (f) => { oyente = f; };
export function poner(x) {
  if (!x.blob || x.url || x._sube || pendientes.includes(x)) return;
  x._fallo = null;
  pendientes.push(x);
  siguiente();
}
export function parar(x) { const i = pendientes.indexOf(x); if (i >= 0) pendientes.splice(i, 1); }
const avisar = (x) => { oyente?.(x); if (x._sube || pendientes.includes(x)) return; esperan.get(x)?.forEach((f) => f()); esperan.delete(x); };
async function siguiente() {
  if (activas >= 2 || !pendientes.length) return;
  const x = pendientes.shift(), blob = x.blob;
  activas++;
  x._sube = true; x._p = 0;
  oyente?.(x);
  try {
    const url = await subir(blob, (p) => { x._p = p; oyente?.(x); });
    if (x.blob === blob) { x.url = url; await guardar(x); } // si se ha recortado mientras subia, esa ya no vale
  } catch (e) { x._fallo = e.message; }
  x._sube = false; activas--;
  if (!x.url && !x._fallo && !quitados.has(x.id)) poner(x);
  avisar(x);
  siguiente();
}
// La direccion de la foto cuando acabe de subir.
export async function subida(x) {
  poner(x);
  if (!x.url) await new Promise((ok) => { esperan.set(x, [...(esperan.get(x) ?? []), ok]); });
  if (!x.url) throw new Error(x._fallo ?? 'No se ha podido subir la imagen. Prueba otra vez.');
  return x.url;
}

// Nombres con IA -------------------------------------------------------------------
// De seis en seis y de una en una peticion. Si hay que esperar turno, espera y repite. dice(texto) cuenta por donde va.
export async function sugerir(lista, { dice, sigue, pon }) {
  for (let i = 0; i < lista.length && sigue(); i += POR_PETICION) {
    const grupo = lista.slice(i, i + POR_PETICION), imagenes = [];
    dice(`Mirando ${i + grupo.length} de ${lista.length}\u2026`);
    for (const x of grupo) imagenes.push(await base64((await reducir(x.grande, [{ lado: LADO_IA }], 0.7))[0].blob));
    let r;
    for (let vez = 0; ; vez++) {
      r = await funcion('nombres', 'sugerir', { imagenes });
      if (r.nombres) break;
      if (vez >= 6) throw new Error('La IA está muy ocupada. Prueba dentro de un rato.');
      for (let s = Math.max(1, r.espera ?? 10); s > 0; s--) {
        if (!sigue()) return;
        dice(`Esperando turno: ${s} s`);
        await new Promise((ok) => setTimeout(ok, 1000));
      }
    }
    grupo.forEach((x, k) => { x._visto = true; if (r.nombres[k] && sigue()) pon(x, r.nombres[k]); });
  }
}
