// Las plantillas que puedo ver: las que me tocan, todas y las cerradas.
import { html, pintar, crudo } from '../../core/html.js';
import { botonVolver } from '../../core/volver.js';
import * as avisos from '../../core/avisos.js';
import * as novedades from '../../core/novedades.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, miniaturaTiers } from './piezas.js';
import { abrir as abrirAnadir } from './anadir.js';
import { esperar } from '../../core/espera.js';

// En el PC la lista sigue a la vista al cambiar de plantilla: se recuerda el filtro y por donde iba.
let recuerdo = { vista: null, alto: 0 };
// ancho: es la columna de la izquierda del PC; actual: la plantilla abierta.
export function montar(raiz, { ancho = false, actual } = {}) {
  let vivo = true, fallo = false, vista = ancho ? recuerdo.vista : null, colocada = false;
  const toca = (p) => !datos.cerrada(p) && (!p.enviada || p.mios < p.elementos);
  function carta(p) {
    const fin = datos.cerrada(p), faltan = p.elementos - p.mios;
    const chip = fin ? html`<em class="cerrada">Cerrada</em>` : !p.enviada ? html`<em class="toca">Te toca</em>` : faltan > 0 ? html`<em class="toca">${faltan === 1 ? 'Te falta 1' : `Te faltan ${faltan}`}</em>` : html`<em>Votada</em>`;
    const sub = [`${p.elementos} elementos`, datos.cierre(p), p.comentarios > 0 && (p.comentarios === 1 ? '1 comentario' : `${p.comentarios} comentarios`)].filter(Boolean).join(' \u00b7 ');
    const c = html`<a class="tl-carta" href="#/tierlists/${p.id}" ${ancho && html`data-pestana="#/tierlists" ${p.id === actual && html`aria-current="page"`}`}>${miniaturaTiers(p.niveles, ancho ? 44 : 84)}<span class="crece"><span><b>${p.titulo}${novedades.marca(p.id)}</b>${chip}</span><small>${sub}</small>
      <span class="tl-progreso"><i><i style="${crudo(`width:${p.votantes ? Math.round(p.votaron / p.votantes * 100) : 0}%`)}"></i></i><small>${p.votaron}/${p.votantes} han votado</small></span></span></a>`;
    return datos.puedeAnadir(p) ? html`<div class="tl-con">${c}<button type="button" data-anadir="${p.id}" aria-label="Añadir elemento a ${p.titulo}">${icono('mas', 13)}Añadir elemento</button></div>` : c;
  }
  function dibujar() {
    if (!vivo) return;
    const l = datos.todas(), tocan = l?.filter(toca) ?? [], cerradas = l?.filter(datos.cerrada) ?? [];
    const v = vista ?? (tocan.length || !l?.length ? 'tocan' : 'todas'), ven = v === 'tocan' ? tocan : v === 'cerradas' ? cerradas : l ?? [];
    const chip = (id, n, c) => html`<button type="button" data-vista="${id}" aria-pressed="${String(id === v)}">${n}${c > 0 && html`<b>${c}</b>`}</button>`;
    pintar(raiz, html`<div class="pagina tl"><header class="tl-cab">${botonVolver()}<h1></h1><a class="tl-redondo negro" href="#/tierlists/nueva" aria-label="Nueva plantilla">${icono('mas')}</a></header>
      <div class="tl-portada"><h1>Tier lists</h1><p>Ordena cosas del S al D. Luego, la del grupo.</p></div>
      ${!l ? html`<p class="tl-vacio">${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : esperar()}</p>`
        : !l.length ? html`<div class="tl-vacio"><b>Aún no hay ninguna</b>Crea la primera: pones los elementos y cada uno hace su versión.</div><a class="tl-btn" href="#/tierlists/nueva">Crear una plantilla</a>`
        : html`<div class="tl-chips" role="group" aria-label="Qué plantillas ver">${chip('tocan', 'Te tocan', tocan.length)}${chip('todas', 'Todas')}${chip('cerradas', 'Cerradas')}</div>
          ${ven.length ? html`<div class="tl-cartas">${ven.map(carta)}</div>` : html`<p class="tl-vacio">${v === 'tocan' ? 'No te queda ninguna por votar.' : 'Todavía no se ha cerrado ninguna.'}</p>`}`}</div>`);
    if (ancho && l && !colocada) { colocada = true; raiz.scrollTop = recuerdo.alto; }
  }
  const pulsar = (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/');
    const a = e.target.closest('[data-anadir]');
    if (a) return abrirAnadir(a.dataset.anadir);
    const b = e.target.closest('[data-vista]');
    if (b) { recuerdo.vista = vista = b.dataset.vista; dibujar(); }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache();
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  // Los avisos de plantillas que ya no estan o que se ven aqui no deben dejar el globo del inicio encendido.
  const vistos = () => avisos.deHerramienta('tierlists').forEach((a) => avisos.ver(a.origen));
  vistos();
  const q = [datos.alCambiar(dibujar), novedades.alCambiar(dibujar), avisos.alCambiar(vistos), datos.enDirecto()];
  return () => { vivo = false; if (ancho) recuerdo.alto = raiz.scrollTop; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
