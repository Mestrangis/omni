// Pantallas que se descargan al abrirlas: el inicio solo necesita la entrada de cada herramienta, no sus pantallas.
import { html, pintar } from './html.js';

// abrir(m) monta la pantalla con el modulo ya cargado y devuelve su limpieza. Devuelve la limpieza al momento.
export function diferido(raiz, cargar, abrir) {
  let fin = null, vivo = true;
  cargar().then((m) => { if (vivo) fin = abrir(m) ?? null; }).catch((e) => {
    console.warn(e);
    if (vivo) pintar(raiz, html`<div class="pagina"><p class="vacio">No se ha podido abrir esta pantalla. Comprueba la conexión y vuelve a intentarlo.</p></div>`);
  });
  return () => { vivo = false; fin?.(); };
}
