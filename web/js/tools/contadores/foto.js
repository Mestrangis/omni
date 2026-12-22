// Foto de un +1 recien apuntado: abre la camara, sube la foto y la pone en esa entrada. El +1 no depende de ella.
import { aviso, elegir, nativa } from '../../core/ui.js';
import { icono } from '../../core/iconos.js';
import { mensaje } from '../../core/nube.js';
import { pedirImagen, comprimir, subir, hayCamara } from '../../core/imagenes.js';
import { anotar } from './datos.js';

export { hayCamara };
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms, false));
// e: lo que devuelve apuntar(). hecha(): ya hay foto (se puede quitar el boton "Hacer foto"); fin(): ya esta guardada.
// En la app, la camara se abre cuando el +1 esta guardado. En la web hay que abrirla dentro del mismo gesto: el +1 ya va
// de camino y, si el navegador no la deja abrir (pasa en iPhone), no ocurre nada y queda el boton.
export async function fotoDe(e, { hecha, fin } = {}) {
  try {
    let archivo = null;
    if (nativa && !(await Promise.race([e.promesa.then(() => true), esperar(3000)]))) return; // sin red buena: queda el boton
    archivo = await pedirImagen(true);
    if (!archivo) return;
    hecha?.();
    const blob = await comprimir(archivo);
    for (;;) {
      try {
        const imagen_url = await subir(blob);
        const { id } = await e.promesa;
        await anotar(id, { imagen_url });
        aviso('Foto guardada.');
        return fin?.();
      } catch (x) {
        const que = await elegir({ titulo: 'La foto no se ha subido', texto: mensaje(x), oscura: true,
          opciones: [{ id: 'otra', nombre: 'Probar otra vez', clase: 'principal', icono: icono('reiniciar', 18) }] });
        if (que !== 'otra') return;
      }
    }
  } catch (x) { aviso(mensaje(x)); }
}
