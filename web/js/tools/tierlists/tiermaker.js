// Plantillas de TierMaker: pedirselas al servidor o, si su web no deja, leer la pagina guardada a mano (el plan B).
import { funcion } from '../../core/nube.js';
import { esImagen } from '../../core/pegar.js';
import { limpiarTexto, textoDeUrl } from '../../core/nombres.js';

const COLORES = ['#FF7F7F', '#FFBF7F', '#FFDF7F', '#FFFF7F', '#BFFF7F', '#7FFF7F', '#7FFFFF', '#7FBFFF', '#FF7FBF', '#D8B98A', '#D9D6CE', '#BF7FFF'];
export const direccionBuena = (t) => /^(?:https?:\/\/)?(?:www\.)?tiermaker\.com\/(?:create\/[\w-]{3,}|categories\/[\w-]+\/[\w-]{3,})/i.test(t.trim());
const recorta = (t, n) => [...t].slice(0, n).join('').trim();
// El nombre de una tier admite 20 letras: si el suyo es mas largo, entero en el texto.
const enTiers = (l) => l.slice(0, 12).map((t, i) => ({ nombre: recorta(t.nombre, 20), color: (t.color ?? COLORES[i]).toUpperCase(), descripcion: [...t.nombre].length > 20 ? recorta(t.nombre, 60) : '' }));

// { titulo, tiers, imagenes: [{ remota, nombre }] }, con plan_b y url si faltan las imagenes (o todo).
export async function importar(url) {
  const r = await funcion('tiermaker', 'importar', { url: url.trim() });
  return { ...r, titulo: recorta(r.titulo ?? '', 80), tiers: enTiers(r.tiers ?? []), imagenes: (r.imagenes ?? []).map((i) => ({ remota: i.url, nombre: limpiarTexto(i.nombre) })) };
}

// Del nombre del archivo, solo si lo escribio alguien. TierMaker pega la extension de antes: "beef-jerky-spicyjpg.png".
export function nombreTM(archivo) {
  const t = archivo.replace(/\(\d+\)(?=\.\w+$)/, '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/(?<=\p{L}{2})(?:jpe?g|png|webp|gif|avif)(?:-\d+)?$/iu, '');
  return /\d{5}/.test(t) ? '' : limpiarTexto(textoDeUrl(`https://x.es/${encodeURIComponent(t)}.png`));
}
const base = (u) => { let t = u.split(/[?#]/)[0].split(/[\\/]/).pop(); try { t = decodeURIComponent(t); } catch { /* tal cual */ } return t; };
const aHex = (c) => { const m = c?.match(/^rgb\((\d+), ?(\d+), ?(\d+)\)$/); return m ? `#${m.slice(1).map((x) => (+x).toString(16).padStart(2, '0')).join('')}` : null; };
// La pagina guardada ya lleva puestos los elementos, en orden. null si no es de una plantilla. DOMParser no carga ni ejecuta nada.
export function leerPagina(codigo) {
  const doc = new DOMParser().parseFromString(codigo, 'text/html'), imgs = [...doc.querySelectorAll('.character img')];
  if (!imgs.length || !/tiermaker/i.test(codigo)) return null;
  const limpio = (e) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  return { titulo: recorta(limpio(doc.querySelector('h1')).replace(/\s+Tier ?List(?:\s+Maker)?$/i, ''), 80),
    tiers: enTiers([...doc.querySelectorAll('.label-holder')].map((e) => ({ nombre: limpio(e), color: aHex(e.style.backgroundColor) })).filter((t) => t.nombre)),
    imagenes: imgs.map((i) => ({ archivo: base(i.getAttribute('src') ?? ''), nombre: limpiarTexto(i.alt || i.title) })) };
}

// Lo que guarda el navegador ademas de los elementos: logos de TierMaker y de sus otras webs, iconos, caras y anuncios.
const DE_LA_WEB = /^(?:tiermaker-logo|search-icon|triviacreator-logo|alignmentchart-lockup|bf-logo|logo-full|logo\.|google_play|download-on-the-app|favicon)/i;
const ANUNCIO = new Set(['728x90', '970x90', '970x250', '320x50', '320x100', '300x50', '160x600', '300x600', '336x280', '300x250', '468x60']);
const MIN_LADO = 100, MIN_CORTO = 36;
async function esElemento(a) {
  if (DE_LA_WEB.test(a.name) || /svg|icon/.test(a.type) || /\.(?:svg|ico)$/i.test(a.name)) return false;
  let b;
  try { b = await createImageBitmap(a); } catch { return false; }
  const w = b.width, h = b.height;
  b.close();
  return Math.max(w, h) >= MIN_LADO && Math.min(w, h) >= MIN_CORTO && (/\.png$/i.test(a.name) || !ANUNCIO.has(`${w}x${h}`));
}
// Si lo que se ha soltado es una plantilla guardada (la carpeta, la pagina o las dos): { titulo, tiers, imagenes: [{ archivo, nombre }],
// fuera }. Si no, null y se trata como cualquier carpeta. Con la pagina se sabe cuales son; sin ella, por nombre y tamano.
export async function deGuardado(archivos) {
  let pagina = null;
  for (const a of archivos.filter((x) => /\.html?$/i.test(x.name) && x.size < 12e6)) { pagina = leerPagina(await a.text()); if (pagina) break; }
  const ruta = (a) => a.ruta || a.webkitRelativePath || '';
  if (!pagina && !archivos.some((a) => /^tiermaker-logo/i.test(a.name) || /tiermaker[^/]*[_ -](?:files|archivos|ficheros)\//i.test(ruta(a)))) return null;
  const fotos = archivos.filter(esImagen), porNombre = new Map(fotos.map((a) => [a.name, a]));
  let l = (pagina?.imagenes ?? []).map((i) => ({ archivo: porNombre.get(i.archivo), nombre: i.nombre })).filter((i) => i.archivo);
  if (!l.length) {
    const si = await Promise.all(fotos.map(esElemento));
    l = fotos.filter((_, i) => si[i]).sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })).map((archivo) => ({ archivo, nombre: '' }));
  }
  for (const i of l) i.nombre ||= nombreTM(i.archivo.name);
  // Un mismo nombre para varias no dice nada ("archivo descargado 1, 2, 3...").
  const veces = new Map();
  for (const i of l) veces.set(i.nombre, (veces.get(i.nombre) ?? 0) + 1);
  for (const i of l) if (veces.get(i.nombre) > 1) i.nombre = '';
  return { titulo: pagina?.titulo ?? '', tiers: pagina?.tiers ?? [], imagenes: l, fuera: fotos.length - l.length };
}
