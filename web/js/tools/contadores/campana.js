// La campana de un marcador: "Avisarme cuando sumen" (ver contador_seguir en el servidor).
import { html } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as push from '../../core/push.js';
import * as datos from './datos.js';

export const campana = (c) => {
  const si = datos.sigue(c);
  return html`<button class="cnt-b44" data-a="campana" aria-label="Avisarme cuando sumen" aria-pressed="${String(si)}">${icono(si ? 'campana' : 'campanaNo', 20)}</button>`;
};
export async function tocarCampana(c) {
  const si = !datos.sigue(c);
  try {
    await datos.seguir(c, si);
    const puedo = !si || (await push.estado()) === 'si';
    aviso(!si ? 'Ya no te avisaremos de las sumas' : puedo ? 'Te avisaremos cuando sumen' : 'Lo sigues. Para que te llegue, activa las notificaciones en tu perfil.');
  } catch (e) { aviso(mensaje(e)); }
}
