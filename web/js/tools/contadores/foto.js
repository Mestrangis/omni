// Foto de un +1 recien apuntado: abre la camara y la deja en la cola, que la sube y la pone. El +1 no depende de ella.
import { aviso, nativa } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { pedirImagen, comprimir, hayCamara } from '../../core/imagenes.js';
import { completar, alAcabar } from './cola.js';

export { hayCamara };
// e: lo que devuelve apuntar(). hecha(): ya hay foto (se puede quitar el boton "Hacer foto"); fin(): ya esta en el servidor.
// En la app, la camara se abre cuando el +1 esta a salvo en el movil. En la web hay que abrirla dentro del mismo gesto: si el
// navegador no la deja abrir (pasa en iPhone), no ocurre nada y queda el boton.
export async function fotoDe(e, { hecha, fin } = {}) {
  try {
    if (nativa) await e.guardado;
    const archivo = await pedirImagen(true);
    if (!archivo) return;
    hecha?.();
    const baja = alAcabar((id) => { if (id === e.id) { baja(); fin?.(); } });
    await completar(e.contador, e.id, { foto: await comprimir(archivo) });
    if (!navigator.onLine) aviso('Sin conexión: la foto se enviará con el +1.');
  } catch (x) { aviso(mensaje(x)); }
}
