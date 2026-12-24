// La tarjeta de Encuestas en el inicio: la que me falta por votar o, si no hay, como van las abiertas. Nunca dice nada de las tapadas.
import { html } from '../../core/html.js';
import * as datos from './datos.js';
import { montoncito, quienes, cabeza, ganadora, texto } from './piezas.js';

export function tarjeta(baldosa) {
  const l = datos.todas()?.filter((e) => !datos.cerrada(e));
  if (!l?.length) return '';
  const faltan = datos.sinVotar(l).sort((a, b) => new Date(a.cierra_en ?? 8e15) - new Date(b.cierra_en ?? 8e15) || new Date(b.creado_en) - new Date(a.creado_en)), e = faltan[0];
  const van = !e && l.find((x) => ganadora(x)), una = !e && l.length === 1 && l[0];
  return html`<a class="ini-tarjeta ancha ini-enc" href="#/encuestas${e ? `/${e.id}` : ''}">${baldosa}${e && html`<i class="ini-punto" role="img" aria-label="Sin votar"></i>`}<span><b>Encuestas</b><small>${e ? (faltan.length > 1 ? `${faltan.length} sin votar` : 'Nueva sin votar') : `Todo votado · ${l.length === 1 ? '1 abierta' : `${l.length} abiertas`}`}</small>
    ${e ? html`<strong>${e.pregunta}</strong><em>${e.ve && montoncito(quienes(e), 26, 6)}${e.n} de ${e.total}</em>` : van ? html`<strong>${van.pregunta}</strong><em>Va ganando ${texto(van.opciones.find((o) => o.id === ganadora(van)))}</em>` : una && html`<strong>${una.pregunta}</strong><em>${cabeza(una) ? 'Van empatadas' : `${una.n} de ${una.total}`}</em>`}</span></a>`;
}
export { datos };
