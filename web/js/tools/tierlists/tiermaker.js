// Plantillas de TierMaker: pedirselas al servidor o, si su web no deja, ordenar lo que se haya descargado a mano (el plan B).
import { funcion } from '../../core/nube.js';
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
  const t = archivo.replace(/\(\d+\)(?=\.\w+$)/, '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/(?<=\p{L}{2}|\d)(?:jpe?g|png|webp|gif|avif)(?:-\d+)?$/iu, '');
  return /\d{5}|^[\d\W_]*$/.test(t) ? '' : limpiarTexto(textoDeUrl(`https://x.es/${encodeURIComponent(t)}.png`));
}
const aHex = (c) => { const m = c?.match(/^rgb\((\d+), ?(\d+), ?(\d+)\)$/); return m ? `#${m.slice(1).map((x) => (+x).toString(16).padStart(2, '0')).join('')}` : null; };
// De la pagina guardada solo salen el titulo y las tiers. null si no es de una plantilla. DOMParser no carga ni ejecuta nada.
export function leerPagina(codigo) {
  if (!/tiermaker/i.test(codigo)) return null;
  const doc = new DOMParser().parseFromString(codigo, 'text/html'), filas = [...doc.querySelectorAll('.label-holder')];
  const limpio = (e) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  return filas.length ? { titulo: recorta(limpio(doc.querySelector('h1')).replace(/\s+Tier ?List(?:\s+Maker)?$/i, ''), 80),
    tiers: enTiers(filas.map((e) => ({ nombre: limpio(e), color: aHex(e.style.backgroundColor) })).filter((t) => t.nombre)) } : null;
}

// Una descarga masiva trae los elementos y, con ellos, logos, caras, iconos y anuncios de la web.
const DE_LA_WEB = /^(?:tiermaker-logo|search-icon|triviacreator-logo|alignmentchart-lockup|bf-logo|logo-full|logo\.|google_play|download-on-the-app|favicon|default-avatar)/i;
const ANUNCIO = new Set(['728x90', '970x90', '970x250', '320x50', '320x100', '300x50', '160x600', '468x60']);
const MIN = 48, PARECIDAS = 0.06, MAYORIA = 0.6;
const huella = async (a) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', await a.arrayBuffer()))].join();
async function medir(a) {
  if (DE_LA_WEB.test(a.name)) return { motivo: 'Logo de la web' };
  if (/svg|icon/.test(a.type) || /\.(?:svg|ico)$/i.test(a.name)) return { motivo: 'Icono' };
  let b;
  try { b = await createImageBitmap(a); } catch { return { motivo: 'No se puede abrir' }; }
  const w = b.width, h = b.height;
  b.close();
  if (Math.max(w, h) < MIN) return { motivo: 'Muy pequeña' };
  return ANUNCIO.has(`${w}x${h}`) ? { motivo: 'Anuncio' } : { forma: Math.log(w / h), huella: await huella(a) };
}
// { buenas, fuera: [{ archivo, motivo }] }. Se queda con las de la proporcion que mas se repite; si ninguna es clara mayoria
// (plantillas con fotos de todas las formas), la proporcion no quita nada.
export async function filtrar(fotos) {
  const l = fotos.map((archivo) => ({ archivo })), vistas = new Set();
  let i = 0;
  await Promise.all([0, 1, 2, 3].map(async () => { while (i < l.length) { const x = l[i++]; Object.assign(x, await medir(x.archivo)); } }));
  for (const x of l) if (x.huella) { if (vistas.has(x.huella)) x.motivo = 'Repetida'; vistas.add(x.huella); }
  const quedan = l.filter((x) => !x.motivo), cerca = (a, b) => Math.abs(a.forma - b.forma) <= PARECIDAS;
  let grupo = [];
  for (const x of quedan) { const g = quedan.filter((y) => cerca(x, y)); if (g.length > grupo.length) grupo = g; }
  if (quedan.length > 3 && grupo.length >= quedan.length * MAYORIA) { const si = new Set(grupo); for (const x of quedan) if (!si.has(x)) x.motivo = 'Otra forma'; }
  return { buenas: l.filter((x) => !x.motivo).map((x) => x.archivo), fuera: l.filter((x) => x.motivo).map(({ archivo, motivo }) => ({ archivo, motivo })) };
}
// { titulo, tiers } si entre los archivos viene la pagina guardada de una plantilla.
export async function paginaEn(archivos) {
  for (const a of archivos) if (/\.html?$/i.test(a.name) && a.size < 12e6) { const p = leerPagina(await a.text()); if (p) return p; }
  return null;
}
export const esDeTierMaker = (archivos) => archivos.some((a) => /^tiermaker-logo/i.test(a.name) || /tier ?maker/i.test(a.ruta || a.webkitRelativePath || ''));
// Un nombre por archivo. El mismo para varias no dice nada ("archivo descargado 1, 2, 3..."): vacio.
export function nombresTM(l) {
  const n = l.map((a) => nombreTM(a.name)), veces = new Map();
  for (const x of n) veces.set(x, (veces.get(x) ?? 0) + 1);
  return n.map((x) => (veces.get(x) > 1 ? '' : x));
}
