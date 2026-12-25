// Elige, recorta, comprime en el movil y sube a Cloudinary. En la base de datos solo se guarda la URL.
import { html, crear } from './html.js';
import { icono } from './iconos.js';
import { sb, pedir, mensaje } from './nube.js';
import { seguir } from './actividad.js';
import { nativa, abrirCapa, aviso, elegir } from './ui.js';
import * as cache from './cache.js';

const LADO = 1600, CALIDAD = 0.82;
// Codigos con los que el plugin de camara dice que se ha cancelado.
const CANCELADO = new Set(['OS-PLUG-CAMR-0006', 'OS-PLUG-CAMR-0020']);
// Reducir: en un obrero aparte, para no parar la pantalla, y de una en una, para no llenar la memoria.
// Si el obrero no puede (Safari antiguo, HEIC en algunos navegadores), se prueba aqui con un <img>, que en Safari tambien
// lee HEIC y aplica la orientacion.
let obrero = null, turno = Promise.resolve(), cuenta = 0;
const esperan = new Map();
function enObrero(archivo, medidas, calidad) {
  if (obrero === false) return Promise.reject(new Error('sin obrero'));
  if (!obrero) {
    try { obrero = new Worker(new URL('./imagen-obrero.js', import.meta.url), { type: 'module' }); } catch (e) { obrero = false; return Promise.reject(e); }
    obrero.onmessage = ({ data }) => { const p = esperan.get(data.n); esperan.delete(data.n); if (data.error) p?.mal(new Error(data.error)); else p?.ok(data.r); };
    // Si el obrero se cae, se hace aqui; el siguiente intento abre otro.
    obrero.onerror = (e) => { e.preventDefault?.(); obrero?.terminate(); obrero = null; for (const p of esperan.values()) p.mal(new Error('obrero caido')); esperan.clear(); };
  }
  return new Promise((ok, mal) => { const n = ++cuenta; esperan.set(n, { ok, mal }); obrero.postMessage({ n, archivo, medidas, calidad }); });
}
async function aqui(archivo, medidas, calidad) {
  const url = URL.createObjectURL(archivo), img = new Image();
  try {
    img.src = url;
    try { await img.decode(); } catch { throw new Error('Ese archivo no se puede abrir como imagen.'); }
    const r = [], W = img.naturalWidth, H = img.naturalHeight;
    for (const { lado, cuadrado } of medidas) {
      const w0 = cuadrado ? Math.min(W, H) : W, h0 = cuadrado ? Math.min(W, H) : H, k = Math.min(1, lado / Math.max(w0, h0));
      const c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, (W - w0) / 2, (H - h0) / 2, w0, h0, 0, 0, c.width, c.height);
      r.push({ blob: await aArchivo(c, calidad), ancho: c.width, alto: c.height });
      c.width = c.height = 0;
    }
    return r;
  } finally { URL.revokeObjectURL(url); img.src = ''; }
}
// medidas: [{ lado, cuadrado }] -> [{ blob, ancho, alto }]. Abre la foto una sola vez para todas.
export function reducir(archivo, medidas, calidad = CALIDAD) {
  const p = turno.then(() => enObrero(archivo, medidas, calidad).catch(() => aqui(archivo, medidas, calidad)));
  turno = p.catch(() => {});
  return p;
}
export const comprimir = async (archivo, lado = LADO, calidad = CALIDAD) => (await reducir(archivo, [{ lado }], calidad))[0].blob;
const aArchivo = (lienzo, calidad) => new Promise((ok, mal) =>
  lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('No se ha podido preparar la imagen.'))), 'image/jpeg', calidad));

export async function ajustes() {
  let a = await cache.leer('ajustes');
  if (!a?.imagenes_nube) { a = await pedir(sb.rpc('ajustes_app')); if (a) cache.guardar('ajustes', a); }
  return a ?? {};
}

// que: un archivo ya reducido o la direccion (https) de una imagen de internet, que Cloudinary copia por su cuenta.
// nombre: el que tendra en Cloudinary (si no, pone uno al azar).
// alAvanzar(parte): quien lo pasa ya ensena por donde va, o sube por detras.
export const subir = (que, alAvanzar, nombre) => seguir(sube(que, alAvanzar, nombre), 'subir', alAvanzar ? 'callada' : 'hace');
async function sube(que, alAvanzar, nombre) {
  const a = await ajustes();
  if (!a.imagenes_nube || !a.imagenes_preset) throw new Error('El admin aún no ha configurado las imágenes.');
  const f = new FormData(), remota = typeof que === 'string';
  if (remota) f.append('file', que); else f.append('file', que, 'imagen.jpg');
  f.append('upload_preset', a.imagenes_preset);
  if (nombre) f.append('public_id', nombre);
  return new Promise((ok, mal) => {
    const x = new XMLHttpRequest();
    x.open('POST', `https://api.cloudinary.com/v1_1/${encodeURIComponent(a.imagenes_nube)}/image/upload`);
    if (alAvanzar) x.upload.onprogress = (e) => { if (e.lengthComputable) alAvanzar(e.loaded / e.total); };
    x.onload = () => {
      let d = {};
      try { d = JSON.parse(x.responseText); } catch { /* sin cuerpo */ }
      if (x.status >= 200 && x.status < 300 && d.secure_url) return ok(d.secure_url);
      mal(new Error(remota ? 'Esa web no deja copiar la imagen. Descárgala, o cópiala y pégala.' : 'No se ha podido subir la imagen. Prueba otra vez.'));
    };
    x.onerror = () => mal(new Error('Sin conexión: no se ha podido subir la imagen.'));
    x.send(f);
  });
}

// En el APK siempre; en la web, si el navegador sabe abrir la camara (moviles).
const Camara = nativa ? window.Capacitor.registerPlugin('Camera') : null;
export const hayCamara = nativa || 'capture' in document.createElement('input');

export async function pedirImagen(camara = false) {
  if (Camara) {
    let r;
    try {
      const o = { quality: 92, targetWidth: 2560, targetHeight: 2560, correctOrientation: true };
      r = camara ? await Camara.takePhoto(o) : (await Camara.chooseFromGallery(o)).results?.[0];
    } catch (e) {
      if (/cancel/i.test(e.message) || CANCELADO.has(e.code)) return null;
      console.warn(e);
      throw new Error(camara ? 'No se ha podido abrir la cámara.' : 'No se ha podido abrir la galería.');
    }
    if (!r?.webPath) return null;
    const b = await (await fetch(r.webPath)).blob();
    return new File([b], camara ? 'Foto de la cámara' : 'Imagen de la galería', { type: b.type });
  }
  return selector(camara);
}

// Selector de archivos de la web. En iPhone fallaba a la primera: un <input> creado al vuelo y fuera de la pagina
// puede perderse antes de que llegue "change", y abrirlo despues de una espera (al cerrar la hoja de opciones)
// ya no cuenta como toque del usuario. Por eso hay uno solo, dentro de la pagina, se vacia antes de cada uso
// (elegir la misma foto otra vez tambien avisa) y se abre dentro del toque (ver "alPulsar" en elegir()).
let entrada = null, pendiente = null;
const resolver = (f) => { const p = pendiente; pendiente = null; p?.(f); };
function selector(camara) {
  if (!entrada) {
    entrada = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', tabIndex: -1 });
    entrada.setAttribute('aria-hidden', 'true');
    entrada.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
    entrada.addEventListener('change', () => resolver(entrada.files?.[0] ?? null));
    entrada.addEventListener('cancel', () => resolver(null));
    document.body.append(entrada);
  }
  resolver(null);
  entrada.value = '';
  if (camara) entrada.setAttribute('capture', 'environment'); else entrada.removeAttribute('capture');
  const p = new Promise((ok) => { pendiente = ok; });
  entrada.click();
  return p;
}

// Formato con el que se ve cada foto en la app.
export const ENCUADRES = {
  perfil: { razon: 1, redondo: true, lado: 800, titulo: 'Foto de perfil' },
  carta: { razon: 3 / 2, lado: LADO, titulo: 'Foto de la carta' },
  franja: { razon: 390 / 148, lado: LADO, titulo: 'Fondo del contador' },
  opcion: { razon: 1, redondo: true, lado: 600, titulo: 'Foto de la opción' },
  enlace: { razon: 1, lado: 512, titulo: 'Icono' },
  elemento: { razon: 1, lado: 600, titulo: 'Foto del elemento' },
  grupo: { razon: 3 / 2, lado: LADO, titulo: 'Imagen del grupo' },
  comentario: { libre: true, lado: LADO, titulo: 'Imagen del comentario' },
  ticket: { libre: true, lado: LADO, titulo: 'Foto del ticket' }, // entero, sin recortar
  porra: { razon: 3 / 2, lado: LADO, titulo: 'Imagen de la porra' },
  capsula: { libre: true, lado: LADO, titulo: 'Foto para la cápsula' },
  encuesta: { razon: 5 / 4, lado: 900, titulo: 'Foto de la opción' },
  fondo: { razon: 1080 / 2340, lado: 2340, titulo: 'Fondo del inicio' },
};

// Elige una imagen y la recorta. Devuelve el archivo listo para subir, null si se cancela o 'quitar'.
// origen: 'camara' o 'galeria'; sin el, lo pregunta.
export async function fotoEditada(encuadre, { origen, quitar = false, oscura = false } = {}) {
  const e = ENCUADRES[encuadre];
  let abierto = null;
  // En la web, el selector se abre en el mismo toque que elige la opcion.
  const abrirYa = (camara) => (Camara ? undefined : () => { abierto = selector(camara); });
  if (!origen) {
    origen = !hayCamara && !quitar ? 'galeria' : await elegir({ titulo: e.titulo, oscura, opciones: [
      { id: 'galeria', nombre: 'Elegir de la galería', icono: icono('galeria', 18), alPulsar: abrirYa(false) },
      hayCamara && { id: 'camara', nombre: 'Hacer una foto', icono: icono('camara', 18), alPulsar: abrirYa(true) },
      quitar && { id: 'quitar', nombre: 'Quitar la foto', clase: 'peligro', icono: icono('cerrar', 16) }].filter(Boolean) });
    if (!origen || origen === 'quitar') return origen;
  }
  const archivo = await (abierto ?? pedirImagen(origen === 'camara'));
  if (archivo && e.libre) return comprimir(archivo, e.lado);
  // Se reduce antes de editar: las fotos de 50 MP no caben en la memoria de muchos moviles.
  return archivo && editar(await comprimir(archivo, 2800, 0.95), e);
}

// Recorta una imagen que ya se tiene, con el mismo editor. null si se cancela.
export const encuadrar = (blob, encuadre) => editar(blob, ENCUADRES[encuadre]);

let cargando = null;
function cargarCropper() {
  cargando ??= new Promise((ok, mal) => {
    const poner = (tipo, datos) => new Promise((si, no) => {
      const el = Object.assign(document.createElement(tipo), datos);
      el.onload = si; el.onerror = () => { el.remove(); no(); };
      document.head.append(el);
    });
    Promise.all([poner('link', { rel: 'stylesheet', href: 'vendor/cropper.css' }), poner('script', { src: 'vendor/cropper.js' })])
      .then(() => ok(window.Cropper), () => { cargando = null; mal(new Error('No se ha podido abrir el editor. Comprueba la conexión.')); });
  });
  return cargando;
}

async function editar(blob, { razon, redondo, lado, titulo }) {
  const Cropper = await cargarCropper();
  const url = URL.createObjectURL(blob);
  return new Promise((ok) => {
    let corte = null, hecho = null;
    const el = crear(html`<div class="editor-foto${redondo ? ' redondo' : ''}" role="dialog" aria-modal="true" aria-label="${titulo}">
      <header><button data-e="cancelar">Cancelar</button><h2>${titulo}</h2><button data-e="usar" disabled>Usar</button></header>
      <div class="lienzo"><div><img src="${url}" alt=""></div></div>
      <p>Arrastra para encuadrar y pellizca para ampliar</p>
      <footer><button data-e="menos" aria-label="Alejar">${icono('menos', 20)}</button><button data-e="mas" aria-label="Acercar">${icono('mas', 20)}</button><button data-e="girar">${icono('reiniciar', 20)}Girar</button></footer></div>`);
    const raiz = document.documentElement;
    raiz.classList.add('editando');
    const capa = abrirCapa(el, () => { raiz.classList.remove('editando'); corte?.destroy(); URL.revokeObjectURL(url); ok(hecho); });
    const $usar = el.querySelector('[data-e=usar]');
    el.querySelector('button').focus({ preventScroll: true });

    // El encuadre no se mueve: ocupa el centro y la foto siempre lo llena.
    function encajar() {
      const c = corte.getContainerData(), m = 20;
      const w = Math.min(c.width - m * 2, (c.height - m * 2) * razon), h = w / razon;
      const f = corte.getCanvasData(), k = Math.max(w / f.width, h / f.height);
      const ancho = f.width * k, alto = f.height * k;
      corte.setCanvasData({ width: ancho, height: alto, left: (c.width - ancho) / 2, top: (c.height - alto) / 2 });
      corte.setCropBoxData({ width: w, height: h, left: (c.width - w) / 2, top: (c.height - h) / 2 });
      corte.setCanvasData({ width: ancho, height: alto }); // ahora que el encuadre es el bueno, deja ajustarla del todo
      corte.setCanvasData({ left: (c.width - ancho) / 2, top: (c.height - alto) / 2 });
    }
    corte = new Cropper(el.querySelector('img'), {
      aspectRatio: razon, viewMode: 1, dragMode: 'move', autoCropArea: 1, cropBoxMovable: false, cropBoxResizable: false,
      toggleDragModeOnDblclick: false, guides: false, center: false, background: false, checkOrientation: false, wheelZoomRatio: 0.08,
      ready() { encajar(); $usar.disabled = false; },
      // Tope: no ampliar mas alla de 4 veces el tamano real.
      zoom(ev) { if (ev.detail.ratio > 4 && ev.detail.ratio > ev.detail.oldRatio) ev.preventDefault(); },
    });
    el.addEventListener('click', async (ev) => {
      const que = ev.target.closest('[data-e]')?.dataset.e;
      if (que === 'cancelar') return capa.cerrar();
      if (!que || $usar.disabled) return;
      if (que === 'menos') corte.zoom(-0.15);
      if (que === 'mas') corte.zoom(0.15);
      if (que === 'girar') { corte.clear(); corte.rotate(-90); corte.crop(); encajar(); }
      if (que === 'usar') {
        $usar.disabled = true;
        try {
          const trozo = corte.getCroppedCanvas({ fillColor: '#fff', maxWidth: 2800, maxHeight: 2800 }), c = document.createElement('canvas');
          c.width = Math.min(lado, trozo.width);
          c.height = Math.round(c.width / razon);
          const x = c.getContext('2d');
          x.imageSmoothingQuality = 'high';
          // Sin el ultimo pixel de cada borde, que el redondeo puede dejar medio vacio.
          x.drawImage(trozo, 1, 1, trozo.width - 2, trozo.height - 2, 0, 0, c.width, c.height);
          hecho = await aArchivo(c, CALIDAD);
          trozo.width = trozo.height = c.width = c.height = 0;
          capa.cerrar();
        } catch (x) { aviso(mensaje(x)); $usar.disabled = false; }
      }
    });
  });
}
