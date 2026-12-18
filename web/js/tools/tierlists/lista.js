// Las plantillas que puedo ver.
import { html, pintar } from '../../core/html.js';
import { hace } from '../../core/ui.js';
import { icono } from '../../core/iconos.js';
import { botonVolver } from '../../core/volver.js';
import * as gentes from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { foto } from './piezas.js';

export function montar(raiz) {
  let vivo = true, fallo = false;
  const estado = (p) => (!p.mios ? html`<em class="tl-chip rojo">Pendiente</em>` : p.mios < p.elementos ? html`<em class="tl-chip">${p.elementos - p.mios === 1 ? 'Te falta 1' : `Te faltan ${p.elementos - p.mios}`}</em>` : html`<em class="tl-chip hecho">Hecha</em>`);
  const fila = (p) => html`<a class="panel tl-plantilla" href="#/tierlists/${p.id}">
    <span class="tl-mini">${p.muestra.map((e) => foto(e, 40))}</span>
    <span class="crece"><b>${p.titulo}</b>
      <small>${p.creador ? `${gentes.nombreDe(p.creador)} \u00b7 ` : ''}${hace(p.creado_en)}${p.visibilidad === 'personas' ? ' \u00b7 solo algunos' : ''}</small>
      <small>${p.elementos} elementos \u00b7 ${p.versiones === 0 ? 'nadie la ha hecho' : p.versiones === 1 ? '1 persona la ha hecho' : `${p.versiones} personas la han hecho`}</small></span>${estado(p)}</a>`;
  function dibujar() {
    if (!vivo) return;
    const l = datos.todas(), pend = l?.filter((p) => !p.mios) ?? [], resto = l?.filter((p) => p.mios) ?? [];
    pintar(raiz, html`<div class="pagina tl"><header class="cabecera">${botonVolver()}<h1>Tier lists</h1><a class="cuadrado" href="#/tierlists/nueva" aria-label="Nueva tier list">${icono('mas', 20)}</a></header>
      ${pend.length > 0 && html`<section class="bloque"><h2 class="etiqueta">Por hacer \u00b7 ${pend.length}</h2>${pend.map(fila)}</section>`}
      ${resto.length > 0 && html`<section class="bloque"><h2 class="etiqueta">Empezadas y hechas \u00b7 ${resto.length}</h2>${resto.map(fila)}</section>`}
      ${l && !l.length && html`<div class="panel"><p class="vacio">Aún no hay ninguna tier list. Crea la primera: pones los elementos y cada uno hace su versión.</p></div><a class="boton principal" href="#/tierlists/nueva">Crear una tier list</a>`}
      ${!l && html`<p class="vacio">${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : 'Cargando\u2026'}</p>`}</div>`);
  }
  const pulsar = (e) => { if (e.target.closest('[data-volver]')) volver('#/'); };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache();
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  // Los avisos de plantillas que ya no estan o que se ven aqui no deben dejar el globo del inicio encendido.
  const vistos = () => avisos.deHerramienta('tierlists').forEach((a) => avisos.ver(a.origen));
  vistos();
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), avisos.alCambiar(vistos), datos.enDirecto()];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
