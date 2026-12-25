// Sin conexion la app ensena lo ultimo guardado y lo dice en pequeno, abajo. Las salas de Juegos ya tienen su propio aviso.
import { crear, html } from './html.js';

let sin = false, el = null;
const cambios = new Set();
export const sinRed = () => sin;
function pintar() {
  const toca = sin && !/^#\/(acceso|registro|instalar|juegos\/sala\/.)/.test(location.hash);
  if (!toca) { el?.remove(); el = null; return; }
  if (!el) { el = crear(html`<p class="sin-red" role="status">Sin conexión · puede no estar al día</p>`); document.body.append(el); }
}
// Lo dicen el movil y las propias peticiones (con wifi sin internet, el movil cree que hay red).
export function anotar(hay) {
  if (sin === !hay) return;
  sin = !hay;
  pintar();
}
addEventListener('offline', () => anotar(false));
addEventListener('online', () => anotar(true));
addEventListener('hashchange', pintar);
if (!navigator.onLine) anotar(false);
