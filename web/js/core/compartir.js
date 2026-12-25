// Compartir una imagen: el menu del movil si se puede y, si no, se descarga.
// En Android, con CompartirPlugin.java (el WebView no tiene navigator.share); en el iPhone y en la web, con el navegador.
import { aviso, nativa } from './ui.js';

const cap = window.Capacitor, P = nativa && cap.isPluginAvailable?.('Compartir') ? cap.registerPlugin('Compartir') : null;
const enBase64 = (blob) => new Promise((ok, mal) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = () => mal(l.error); l.readAsDataURL(blob); });

// blob: un JPEG. nombre: el del archivo, sin extension.
export async function compartirImagen(blob, nombre) {
  if (P) return P.imagen({ datos: await enBase64(blob) });
  if (nativa) return aviso('Actualiza la app para poder compartir la imagen');
  const archivo = new File([blob], `${nombre}.jpg`, { type: blob.type }), movil = matchMedia('(pointer: coarse)').matches;
  if (movil && navigator.canShare?.({ files: [archivo] })) {
    try { return await navigator.share({ files: [archivo] }); } catch (e) {
      if (e.name === 'AbortError') return; // la ha cerrado
      // El navegador solo deja compartir justo despues de tocar: si la imagen ha tardado, hace falta otro toque.
      if (e.name === 'NotAllowedError') return aviso('La imagen ya está lista. Toca otra vez para compartirla');
    }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = archivo.name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60e3);
  aviso('Imagen descargada');
}
