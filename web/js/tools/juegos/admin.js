// La parte de Juegos del panel de admin: como han ido las ultimas partidas de sala, sin depender de los registros de Supabase.
import { html, pintar } from '../../core/html.js';
import { hace } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { JUEGOS } from './nuevos.js';
import { ruedita } from '../../core/espera.js';

const seg = (ms) => (ms === null || ms === undefined ? '—' : `${(ms / 1000).toLocaleString('es-ES', { minimumFractionDigits: ms < 1e4 ? 1 : 0, maximumFractionDigits: ms < 1e4 ? 1 : 0 })} s`);
const cuantos = (n, uno, mas) => `${n} ${n === 1 ? uno : mas}`;
const suma = (l, k) => l.reduce((n, x) => n + (x[k] ?? 0), 0);

export function montarAdmin(el) {
  let l = null, mal = null, vivo = true, todas = false, abierta = null;
  function resumen(p) {
    const con = p.gente.filter((g) => g.jugadas > 0), n = suma(con, 'jugadas'), media = n ? con.reduce((t, g) => t + g.retraso * g.jugadas, 0) / n : null, peor = con.length ? Math.max(...con.map((g) => g.peor ?? 0)) : null;
    return `Respuesta ${seg(media)} de media, ${seg(peor)} la peor · ${cuantos(suma(p.gente, 'reconexiones'), 'reconexión', 'reconexiones')} · ${cuantos(suma(p.gente, 'errores'), 'error', 'errores')}`;
  }
  const dibujar = () => vivo && pintar(el, html`<section class="bloque"><h2 class="etiqueta">Partidas de Juegos</h2><div class="panel">
    ${mal ? html`<div class="fila"><span class="crece">No se han podido cargar<small>${mal}</small></span></div>` : !l ? html`<div class="fila"><span class="crece"><small>${ruedita()}</small></span></div>` : !l.length ? html`<div class="fila"><span class="crece">Todavía no hay ninguna<small>Aquí saldrán los jugadores, el retraso, las reconexiones y los errores de cada partida de sala</small></span></div>`
      : (todas ? l : l.slice(0, 5)).map((p) => html`<button type="button" class="fila" data-partida="${p.id}" aria-expanded="${String(abierta === p.id)}"><span class="crece">${JUEGOS[p.juego]?.nombre ?? '¿Quién es más probable que…?'} · ${cuantos(p.jugadores, 'jugador', 'jugadores')}
          <small>${hace(p.empezo)}${p.acabo ? ` · ${Math.max(1, Math.round((new Date(p.acabo) - new Date(p.empezo)) / 6e4))} min` : ' · en marcha'}${p.acabo && !p.completa && p.juego !== 'probable' ? ' · sin terminar' : ''}</small><small>${resumen(p)}</small></span></button>
        ${abierta === p.id && html`<div class="fila"><span class="crece"><small>Avisos en directo: ${p.avisos.toLocaleString('es-ES')} en total y ${p.pico} en el segundo de más (el límite gratuito es de 100 por segundo)</small></span></div>
          ${p.gente.map((g) => html`<div class="fila"><span class="crece">${gente.nombreDe(g.usuario)}<small>${g.movil} · respuesta ${seg(g.retraso)}, la peor ${seg(g.peor)} · lo de los demás le llega en ${seg(g.llegada)}</small>
            <small>${cuantos(g.jugadas, 'jugada', 'jugadas')} · ${cuantos(g.reconexiones, 'reconexión', 'reconexiones')} · ${cuantos(g.errores, 'error', 'errores')}</small></span></div>`)}`}`)}
    ${l?.length > 5 && html`<button type="button" class="fila" data-todas><span class="crece">${todas ? 'Ver solo las últimas' : `Ver las ${l.length} últimas`}</span></button>`}</div></section>`);
  const pulsar = (e) => {
    const p = e.target.closest('[data-partida]');
    if (p) abierta = abierta === p.dataset.partida ? null : p.dataset.partida;
    else if (e.target.closest('[data-todas]')) todas = !todas;
    else return;
    dibujar();
  };
  el.addEventListener('click', pulsar);
  dibujar();
  datos.partidas().then((r) => { l = r; dibujar(); }).catch((e) => { mal = mensaje(e); dibujar(); });
  const baja = gente.alCambiar(dibujar);
  return () => { vivo = false; baja(); el.removeEventListener('click', pulsar); };
}
