// Lo comun de Tier lists: fichas, tablero y la hoja con lo que ha votado cada uno.
import { html, crudo, crear } from '../../core/html.js';
import { abrirCapa } from '../../core/ui.js';
import { avatar, nombreDe, miniatura, anchoPara, iniciales, tintaSobre } from '../../core/gente.js';
import { miId } from '../../core/nube.js';
import * as datos from './datos.js';

export const color = (c) => crudo(`background:${c};color:${tintaSobre(c)}`);
export const letra = (n) => html`<span class="tl-letra${n.nombre.length > 3 ? ' larga' : ''}" style="${color(n.color)}">${n.nombre}</span>`;
export function foto(e, t = 64) {
  const url = e.blob ? e.foto_url : miniatura(datos.fotoEl(e), anchoPara(t));
  return html`<span class="tl-foto">${url ? html`<img src="${url}" alt="" loading="lazy" decoding="async">` : iniciales(datos.nombreEl(e))}</span>`;
}
// pie: texto pequeno debajo del nombre; polemico: marco rojo.
export const ficha = (e, { pie, polemico } = {}) => html`<button type="button" class="tl-ficha${polemico ? ' polemico' : ''}" data-el="${e.id}"
  aria-label="${datos.nombreEl(e)}${pie ? `, ${pie}` : ''}${polemico ? ', polémico' : ''}">${foto(e)}<b>${datos.nombreEl(e)}</b>${pie && html`<small>${pie}</small>`}${polemico && html`<i aria-hidden="true">!</i>`}</button>`;
// de(nivel) -> las fichas de esa tier.
export const tablero = (niveles, de) => html`<div class="tl-tablero">${niveles.map((n) => html`<div class="tl-nivel">${letra(n)}<div class="tl-zona" data-zona="${n.id}">${de(n)}</div></div>`)}</div>`;
export const votosTexto = (n) => (n === 1 ? '1 voto' : `${n} votos`);

// Media, desviacion y que tier le ha dado cada uno.
export function hojaVotos(d, e) {
  const g = d.grupo.find((x) => x.elemento === e.id), votos = d.votos.filter((v) => v.e === e.id);
  const grupos = d.niveles.map((n) => ({ n, l: votos.filter((v) => v.n === n.id) })).filter((x) => x.l.length);
  const el = crear(html`<div class="velo"><section class="hoja tl-hoja" role="dialog" aria-modal="true" aria-label="${datos.nombreEl(e)}">
    <div class="tl-hoja-cab">${foto(e)}<div><h2>${datos.nombreEl(e)}</h2>
      <p>${g ? `Media ${datos.decimal(g.media)} de ${d.niveles.length} \u00b7 ${votosTexto(g.votos)}` : 'Nadie lo ha colocado todavía.'}</p></div></div>
    ${g?.polemico && html`<p class="tl-polemica"><b>Polémico</b>Los votos están muy repartidos (desviación ${datos.decimal(g.desviacion)}).</p>`}
    ${grupos.map(({ n, l }) => html`<div class="tl-quien">${letra(n)}<div>${l.map((v) => html`<span class="tl-uno">${avatar(v.u, 28)}${v.u === miId() ? 'Tú' : nombreDe(v.u)}</span>`)}</div></div>`)}
    <button type="button" class="boton secundario" data-cerrar>Cerrar</button></section></div>`);
  const capa = abrirCapa(el);
  el.addEventListener('click', (x) => { if (x.target === el || x.target.closest('[data-cerrar]')) capa.cerrar(); });
}
