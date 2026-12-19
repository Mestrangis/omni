// El momento del ganador, a pantalla completa: su foto, confeti y el podio.
import { html, crear } from '../../core/html.js';
import { abrirCapa, vibrar } from '../../core/ui.js';
import { nombreDe } from '../../core/gente.js';
import * as datos from './datos.js';
import { icono, tono, cara, medalla, enumerar, unaCifra, compartir } from './piezas.js';

// "Dijo 9. Fueron 9. Clavado."
export function comoFue(p) {
  const g = datos.ranking(p).find((a) => a.gana), r = datos.resultado(p), varios = p.ganadores.length > 1, dijo = varios ? 'Dijeron' : 'Dijo';
  if (!g) return '';
  if (p.tipo === 'opcion') return `${dijo} «${datos.texto(p, r)}». ${varios ? 'Acertaron.' : 'Acertó.'}`;
  if (r.nunca) return `${dijo} «Nunca» y no ha pasado.`;
  const fue = p.tipo === 'fecha' ? `Fue el ${datos.texto(p, r)}` : `Fueron ${datos.texto(p, r)}`;
  const suya = `Dijo ${p.tipo === 'fecha' ? 'el ' : ''}${datos.texto(p, g)}.`;
  if (g.dist === 0) return `${varios ? '' : `${suya} `}${fue}. Clavado.`;
  const cerca = p.tipo === 'fecha' ? (g.dist === 1 ? '1 día' : `${g.dist.toLocaleString('es-ES')} días`) : unaCifra(g.dist);
  return varios ? `${fue}. Se quedaron a ${cerca}.` : `${suya} ${fue}. A ${cerca}.`;
}
export const quienGana = (p) => (p.ganadores.length > 1 ? `Ganan ${enumerar(p.ganadores.map(nombreDe))}` : `Gana ${nombreDe(p.ganadores[0])}`);

export function abrir(p) {
  if (!p?.ganadores.length) return;
  const podio = p.tipo === 'opcion' ? [] : datos.ranking(p).filter((a) => a.medalla).slice(0, 3), ver = p.ganadores.slice(0, 4), n = ver.length;
  const al = (a, b) => a + Math.random() * (b - a);
  const papeles = Array.from({ length: 64 }, (_, i) => html`<i class="c${i % 4}" style="left:${al(0, 100).toFixed(1)}%;width:${al(6, 11).toFixed(0)}px;height:${al(12, 20).toFixed(0)}px;--d:${al(0, 5).toFixed(2)}s;--v:${al(4, 8).toFixed(2)}s;--g:${al(-360, 360).toFixed(0)}deg;--x:${al(-40, 40).toFixed(0)}px;--y:${al(0, 88).toFixed(0)}%"></i>`);
  const el = crear(html`<div class="po po-ganador" role="dialog" aria-modal="true" aria-label="${quienGana(p)}" style="${tono(p.color)}"><div class="caja">
    <div class="arriba"><div class="confeti" aria-hidden="true">${papeles}</div>
      <header><button type="button" class="po-redondo" data-cerrar aria-label="Cerrar">${icono('cerrar')}</button><span class="po-aire"></span><button type="button" class="po-redondo" data-compartir aria-label="Compartir">${icono('compartir')}</button></header>
      <div class="quien"><small>${datos.numeroDe(p)} · resuelta</small><span class="fotos">${ver.map((u) => html`<span>${cara(u, n === 1 ? 188 : n === 2 ? 120 : 84, n === 1 ? 'campeon' : 'm1')}${medalla(1, n === 1 ? 58 : 36)}</span>`)}</span>
        <h2 class="${quienGana(p).length > 16 ? 'largo' : ''}">${quienGana(p)}</h2><p>${comoFue(p)}</p></div></div>
    ${podio.length > 1 ? html`<div class="po-podio dijo">${[1, 0, 2].map((i) => (podio[i] ? html`<div class="p${i + 1}">${cara(podio[i].usuario_id, i ? 48 : 56)}<b>${nombreDe(podio[i].usuario_id)}</b><div>${medalla(podio[i].medalla, 30)}<small>dijo ${datos.texto(p, podio[i])}</small></div></div>` : html`<div></div>`))}</div>`
      : html`<p class="pregunta">${p.pregunta}</p>`}</div></div>`);
  const capa = abrirCapa(el);
  vibrar(60);
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-cerrar]') || e.target === el) return capa.cerrar();
    if (e.target.closest('[data-compartir]')) compartir(`${p.pregunta}\n${quienGana(p)}. ${comoFue(p)}`);
  });
  el.querySelector('[data-cerrar]').focus({ preventScroll: true });
}
