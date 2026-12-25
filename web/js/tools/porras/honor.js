// Cuadro de honor: esta temporada (el ano en que cerro cada porra), una pasada o siempre. Podio, la mejor racha y la lista con medallas.
import { html, pintar } from '../../core/html.js';
import { miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { nombreDe } from '../../core/gente.js';
import { elegir } from '../../core/ui.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, icono, cara, medalla } from './piezas.js';
import { esperar } from '../../core/espera.js';

let siempre = false, pasada = null; // pasada: el ano elegido
export function montar(raiz, { ancho = false } = {}) {
  let vivo = true, fallo = false;
  const yo = (u) => (u === miId() ? 'Tú' : nombreDe(u));
  function dibujar() {
    if (!vivo) return;
    const pasadas = datos.temporadasPasadas();
    if (pasada && !pasadas.includes(pasada)) pasada = null;
    const { lista: l, resueltas } = datos.honor(siempre ? null : pasada ?? datos.temporadaActual());
    const podio = l.filter((g) => g.aciertos > 0).slice(0, 3), resto = l.filter((g) => !podio.includes(g));
    const racha = l.filter((g) => g.racha > 1).sort((a, b) => b.racha - a.racha)[0];
    const puesto = (g, i) => (g ? html`<div class="p${i + 1}"><span class="cara">${cara(g.usuario, i ? 66 : 84, `m${g.puesto}`)}${medalla(g.puesto, i ? 26 : 30)}</span><b>${yo(g.usuario)}</b>
      <div><strong>${g.aciertos}</strong><small>${g.aciertos === 1 ? 'acierto' : 'aciertos'}</small></div></div>` : html`<div></div>`);
    pintar(raiz, html`<div class="pagina po po-honor">${!ancho && cabecera('Porras')}<h1>Cuadro de honor</h1>
      <div class="po-pestanas" role="tablist"><button type="button" role="tab" data-cual="" aria-selected="${String(!siempre && !pasada)}">Esta temporada</button>${pasadas.length > 0 && html`<button type="button" role="tab" data-cual="pasada" aria-selected="${String(!!pasada)}">${pasada ?? (pasadas.length === 1 ? pasadas[0] : 'Anteriores')}</button>`}<button type="button" role="tab" data-cual="si" aria-selected="${String(siempre)}">Siempre</button></div>
      ${podio.length > 0 && html`<div class="po-podio">${[1, 0, 2].map((i) => puesto(podio[i], i))}</div>`}
      ${racha && html`<div class="po-racha"><i>${icono('racha', 24)}</i><span><b>${racha.usuario === miId() ? 'Llevas' : `${nombreDe(racha.usuario)},`} ${racha.racha} seguidas</b><small>La mejor racha en marcha</small></span>${cara(racha.usuario, 40)}</div>`}
      ${resto.length > 0 && html`<ol class="po-ranking">${resto.map((g) => html`<li class="${g.usuario === miId() ? 'yo' : ''}"><i>${g.puesto}</i>${cara(g.usuario, 40)}
        <span><b>${yo(g.usuario)}</b>${g.medallas.some(Boolean) ? html`<small>${g.medallas.map((n, k) => n > 0 && html`<span>${medalla(k + 1, 18)}${n}</span>`)}</small>` : html`<small>${g.jugadas === 1 ? '1 jugada' : `${g.jugadas} jugadas`}</small>`}</span>
        ${g.racha > 0 && html`<em>${icono('racha', 14)}${g.racha}</em>`}<strong>${g.aciertos}</strong></li>`)}</ol>`}
      ${!l.length && html`<p class="po-vacio">${!datos.todas() ? (fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : esperar())
        : siempre ? html`<b>Todavía no hay nadie</b>Aquí saldrá quien acierte la primera porra.` : html`<b>La temporada ${datos.temporadaActual()} está por estrenar</b>Gana una porra y sales aquí.`}</p>`}
      ${resueltas > 0 && html`<p class="po-suave">${resueltas === 1 ? '1 porra resuelta' : `${resueltas} porras resueltas`}. Si hay empate, ganan todos.</p>`}</div>`);
  }
  async function otra() {
    const l = datos.temporadasPasadas();
    const t = l.length === 1 ? l[0] : Number(await elegir({ titulo: 'Temporada', opciones: l.map((x) => ({ id: String(x), nombre: String(x) })) }));
    if (t) { pasada = t; siempre = false; dibujar(); }
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/porras');
    const b = e.target.closest('[data-cual]');
    if (b?.dataset.cual === 'pasada') return void otra();
    if (b) { siempre = !!b.dataset.cual; pasada = null; dibujar(); }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache().then(dibujar);
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  const q = [gentes.alCambiar(dibujar), datos.alCambiar(dibujar), datos.enDirecto(() => {})];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
