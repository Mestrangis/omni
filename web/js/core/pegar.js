// Imagenes que llegan del portapapeles o arrastradas de otra pestana, con lo que se sabe de ellas. Lo usan los modos
// rapidos de Tier lists y de Cartas.
import { reducir, subir } from './imagenes.js';
import { miniatura } from './gente.js';
import { sb, pedir, funcion } from './nube.js';
import { limpiar } from './nombres.js';

export const esImagen = (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(f.name);
const sinConsulta = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.origin + x.pathname : ''; } catch { return ''; } };
const corto = (t) => (t ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);

// El HTML copiado trae la etiqueta de la imagen: <img alt src title>. DOMParser no carga nada ni ejecuta nada.
function leer(archivos, codigo, texto) {
  const doc = codigo ? new DOMParser().parseFromString(codigo, 'text/html') : null, img = doc?.querySelector('img') ?? null;
  let src = img?.getAttribute('src')?.trim() ?? '';
  if (src.startsWith('//')) src = `https:${src}`;
  const plano = texto.split(/\r?\n/).find((l) => l && l[0] !== '#')?.trim() ?? '';
  const url = [src, plano].find((u) => /^(?:https?:\/\/|data:image\/)\S+$/i.test(u)) ?? null;
  const pistas = { alt: corto(img?.getAttribute('alt')), titulo: corto(img?.getAttribute('title') || img?.closest('a')?.getAttribute('title') || doc?.title),
    url: sinConsulta(src) || sinConsulta(img?.closest('a')?.getAttribute('href') ?? '') || sinConsulta(plano) };
  return { archivos, img: !!img, url, pistas };
}
// De un paste o un drop. Hay que leerlo en el mismo evento: despues ya esta vacio.
export const deEvento = (dt) => leer([...dt.files].filter(esImagen), dt.getData('text/html'), dt.getData('text/uri-list') || dt.getData('text/plain'));
// Lo que hay que anadir al pegar, o null si hay que dejar que el navegador pegue el texto.
export function alPegar(e) {
  const p = deEvento(e.clipboardData), escribiendo = e.target.closest?.('input:not([type=file]), textarea, [contenteditable]');
  if (p.archivos.length) return p;
  if (escribiendo && e.clipboardData.getData('text/plain')) return null;
  return p.url ? p : null;
}
// Si es una sola imagen sacada de una web, o una captura: los archivos del equipo ya traen su nombre.
export const esSuelta = (p) => p.archivos.length === 1 && (p.img || /^(?:image|imagen|unnamed|blob)(?:\.\w+)?$/i.test(p.archivos[0].name));

// El boton "Pegar". Devuelve lo mismo que deEvento.
export async function delPortapapeles() {
  if (!navigator.clipboard?.read) throw new Error('Aquí el botón no puede leer el portapapeles. Usa Ctrl+V o Elegir imágenes.');
  let l;
  try { l = await navigator.clipboard.read(); } catch (e) {
    console.warn(e);
    throw new Error('El navegador no ha dejado leer el portapapeles. Dale permiso o usa Elegir imágenes.');
  }
  const archivos = [], texto = async (i, t) => (i.types.includes(t) ? (await i.getType(t)).text() : '');
  let codigo = '', plano = '';
  for (const i of l) {
    const t = i.types.find((x) => x.startsWith('image/'));
    if (t) archivos.push(new File([await i.getType(t)], 'image', { type: t }));
    codigo ||= await texto(i, 'text/html'); plano ||= await texto(i, 'text/plain');
  }
  const p = leer(archivos, codigo, plano);
  if (!archivos.length && !p.url) throw new Error('No hay ninguna imagen copiada.');
  return p;
}
// Una imagen de la que solo ha llegado la direccion. Las de internet las copia Cloudinary: el navegador no puede abrirlas.
export async function bajar(url) {
  const r = await fetch(/^data:/i.test(url) ? url : miniatura(await subir(url), 1600), { credentials: 'omit' });
  if (!r.ok) throw new Error('No se ha podido abrir esa imagen.');
  const b = await r.blob();
  return new File([b], 'image', { type: b.type });
}

// Nombres -----------------------------------------------------------------------
// Que hay encendido en el panel de admin: { gemini, famosos }.
let opciones = null;
export const pedirOpciones = () => (opciones = pedir(sb.rpc('ia_opciones')).catch((e) => { console.warn(e); return {}; }));

// Varias pegadas seguidas van en una sola peticion. null: no ha podido ser.
let cola = [], reloj = 0;
function porTexto(pistas) {
  return new Promise((ok) => {
    cola.push({ pistas, ok });
    setTimeout(() => ok(null), 9000);
    clearTimeout(reloj);
    if (cola.length >= 12) mandar(); else reloj = setTimeout(mandar, 350);
  });
}
async function mandar() {
  const l = cola;
  cola = [];
  if (!l.length) return;
  let r = {};
  try { r = await funcion('nombres', 'limpiar', { textos: l.map((x) => x.pistas) }); } catch (e) { console.warn(e); }
  l.forEach((x, i) => x.ok(r.nombres ? r.nombres[i] ?? '' : null));
}
export const base64 = (b) => new Promise((ok, mal) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = () => mal(l.error); l.readAsDataURL(b); });

// Primero el texto que venia con la imagen; solo si de ahi no sale nada, y esta encendido, si es alguien famoso.
// foto(): promesa con la imagen ya reducida, o null.
export async function nombrar(pistas, foto) {
  const o = await (opciones ?? pedirOpciones());
  let n = '';
  if (pistas.alt || pistas.titulo || pistas.url) n = (o.gemini ? await porTexto(pistas) : null) ?? limpiar(pistas);
  if (n || !o.famosos) return n;
  try {
    const b = await foto();
    return b ? (await funcion('nombres', 'famoso', { imagen: await base64((await reducir(b, [{ lado: 800 }]))[0].blob) })).nombre ?? '' : '';
  } catch (e) { console.warn(e); return ''; }
}
