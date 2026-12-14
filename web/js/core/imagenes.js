// Comprime en el movil y sube a Cloudinary. En la base de datos solo se guarda la URL.
import { sb, pedir } from './nube.js';
import * as cache from './cache.js';

const LADO = 1600;
export async function comprimir(archivo, lado = LADO) {
  let img;
  try { img = await createImageBitmap(archivo, { imageOrientation: 'from-image' }); }
  catch { throw new Error('Ese archivo no se puede abrir como imagen.'); }
  const k = Math.min(1, lado / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, mal) =>
    c.toBlob((b) => (b ? ok(b) : mal(new Error('No se ha podido preparar la imagen.'))), 'image/jpeg', 0.84));
}

export async function ajustes() {
  let a = await cache.leer('ajustes');
  if (!a?.imagenes_nube) { a = await pedir(sb.rpc('ajustes_app')); if (a) cache.guardar('ajustes', a); }
  return a ?? {};
}

export async function subir(blob) {
  const a = await ajustes();
  if (!a.imagenes_nube || !a.imagenes_preset) throw new Error('El admin aún no ha configurado las imágenes.');
  const f = new FormData();
  f.append('file', blob, 'imagen.jpg');
  f.append('upload_preset', a.imagenes_preset);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(a.imagenes_nube)}/image/upload`, { method: 'POST', body: f });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.secure_url) throw new Error('No se ha podido subir la imagen. Prueba otra vez.');
  return d.secure_url;
}

export function pedirImagen(camara = false) {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'image/*';
    if (camara) i.capture = 'environment';
    i.onchange = () => ok(i.files[0] ?? null);
    i.oncancel = () => ok(null);
    i.click();
  });
}
