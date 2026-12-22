// Piezas comunes de los juegos nuevos: iconos, botones, caras, la pantalla de espera y el podio.
import { html, crudo } from '../../core/html.js';
import { miId } from '../../core/nube.js';
import { nombreDe } from '../../core/gente.js';
import { caraDe } from './piezas.js';
import { DIBUJOS } from './nuevos.js';

export { caraDe };
export const ic = (n, t = 20) => crudo(`<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${DIBUJOS[n]}</svg>`);
export const nombre = (u) => (u === miId() ? 'Tú' : nombreDe(u));
export const enumera = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
export const nombres = (l) => enumera([...l].sort((a, b) => (b === miId()) - (a === miId())).map(nombre));
export const CIFRAS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];

export const etq = (t) => html`<div class="jp-etq">${t}</div>`;
// Boton grande de abajo. ac: lo que se manda a la sala; d: sus datos.
export const boton = (t, { ac = null, d = null, dato = '', ico = null, no = false, suave = false } = {}) =>
  html`<button type="button" class="jp-boton${suave ? ' suave' : ''}" ${ac && html`data-ac="${ac}"`} ${d && html`data-d="${JSON.stringify(d)}"`} ${dato && crudo(dato)} ${no ? crudo('disabled') : ''}>${ico && ic(ico, 24)}<span>${t}</span></button>`;
export const pie = (...x) => html`<div class="jp-pie">${x}</div>`;
// Pasar a lo siguiente es cosa de quien lleva la sala; el resto lo ve escrito.
export const sigue = (P, t, op = {}) => pie(P.jefe ? boton(t, { ac: 'siguiente', no: P.ocupado, ...op }) : html`<p class="jp-aguarda">Esperando a que ${nombreDe(P.s.creador)} siga…</p>`);
export const cuerpo = (x, clase = '') => html`<div class="jp-cuerpo ${clase}">${x}</div>`;

export const caras = (l, listos, P) => html`<div class="jp-caras${l.length > 6 ? ' muchas' : ''}">${l.map((u) => { const si = listos.includes(u), fuera = P.fuera.includes(u);
  return html`<div class="${si ? 'si' : ''}"><i>${caraDe(u, l.length > 6 ? 50 : 64)}<em>${ic(si ? 'hecho' : fuera ? 'corta' : 'reloj', 15)}</em></i><b>${nombre(u)}</b><small>${si ? 'Listo' : fuera ? 'Sin conexión' : 'Pensando'}</small></div>`; })}</div>`;
// Para quien lleva la sala: seguir sin quien se ha caido o tarda.
export const seguirSin = (P, faltan) => P.jefe && faltan.filter((u) => u !== P.yo && (P.fuera.includes(u) || P.tarda)).map((u) =>
  html`<button type="button" class="jp-sin" data-ac="sin" data-d="${JSON.stringify({ u })}" data-pregunta="Seguir sin ${nombreDe(u)}|Podrá volver a su sitio cuando quiera.|Seguir">Seguir sin ${nombreDe(u)}</button>`);
// Esperando a los demas. quienes: los que tienen que hacer algo en esta fase.
export function espera(P, { etiqueta, quienes, texto, extra = '', cambiar = '' }) {
  const faltan = quienes.filter((u) => !P.listos.includes(u));
  return html`${cuerpo(html`<div class="jp-centro">${etq(etiqueta)}<h2 class="jp-t2">${faltan.length ? `${faltan.length === 1 ? 'Falta' : 'Faltan'} ${faltan.length > 4 ? `${faltan.length} personas` : nombres(faltan)}` : 'Un momento…'}</h2>${texto && html`<p>${texto}</p>`}</div>
    ${caras(quienes, P.listos, P)}${extra}${seguirSin(P, faltan)}`, 'medio')}${cambiar && pie(boton(cambiar, { dato: 'data-cambiar', suave: true }))}`;
}
export const puesto = (puntos, u) => 1 + Object.values(puntos).filter((v) => v > (puntos[u] ?? 0)).length;
export function podio(puntos) {
  const l = Object.keys(puntos).sort((a, b) => puntos[b] - puntos[a] || nombre(a).localeCompare(nombre(b), 'es')), tres = [l[1], l[0], l[2]];
  return html`<div class="jp-podio">${tres.map((u, i) => u && html`<div class="p${[2, 1, 3][i]}"><i>${puesto(puntos, u) === 1 && html`<em>${ic('corona', 26)}</em>`}${caraDe(u, i === 1 ? 72 : 56)}</i><b>${nombre(u)}</b><span><strong>${puntos[u]}</strong><small>${puesto(puntos, u)}.º</small></span></div>`)}</div>
    ${l.length > 3 && html`<div class="jp-resto">${l.slice(3).map((u) => html`<div>${caraDe(u, 36)}<b>${nombre(u)}</b><small>${puesto(puntos, u)}.º</small><strong>${puntos[u]}</strong></div>`)}</div>`}`;
}
// Final con podio y una tarjeta con lo mejor de la partida.
export const final = (P, titulo, mejor) => html`${cuerpo(html`<div class="jp-centro">${etq('Final de la partida')}</div>${podio(P.d.puntos)}${mejor && html`<div class="jp-tarjeta">${etq(titulo)}${mejor}</div>`}`)}
  ${pie(P.jefe ? boton('Otra partida', { ac: 'otra', ico: 'otra', no: P.ocupado }) : html`<p class="jp-aguarda">Esperando a que ${nombreDe(P.s.creador)} monte otra…</p>`)}`;
export const mas = (n) => html`<strong class="jp-mas${n ? '' : ' cero'}">${n ? `+${n}` : '0'}</strong>`;
