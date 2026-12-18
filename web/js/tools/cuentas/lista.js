// Mis grupos de gastos.
import { html, pintar } from '../../core/html.js';
import { aviso } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import { botonVolver } from '../../core/volver.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, cara, miEstado, pagado, ajustarSiempre, ajustar } from './piezas.js';

export function montar(raiz) {
  let vivo = true, fallo = false, permiso = null;
  function grupo(g) {
    const e = miEstado(g), hecho = datos.saldado(g), nuevos = avisos.sinVer(g.id);
    return html`<a class="pr-papel ct-grupo pr-press" href="#/cuentas/${g.id}">
      ${g.imagen_url ? html`<img class="ct-mini" src="${gentes.miniatura(g.imagen_url, 160)}" alt="" loading="lazy">` : html`<span class="ct-mini">${icono('ticket', 24)}</span>`}
      <div><b class="ct-nombre">${g.nombre}${nuevos > 0 && html`<em class="ct-nuevo">${nuevos === 1 ? '1 nuevo' : `${nuevos} nuevos`}</em>`}</b>
        <span class="pr-caras">${g.saldos.slice(0, 7).map((s) => cara(s.usuario, 24))}${g.saldos.length > 7 && html`<small class="ct-mas">+${g.saldos.length - 7}</small>`}</span>
        <span class="pr-nota">Total ${datos.euros(g.total)}</span></div>
      ${hecho ? pagado() : html`<span class="ct-estado ${e.clase}"><small>${e.texto}</small>${e.importe && html`<b>${datos.euros(e.importe)}</b>`}</span>`}</a>`;
  }
  function dibujar() {
    if (!vivo) return;
    const l = datos.todos(), abiertos = l?.filter((g) => !datos.saldado(g)) ?? [], hechos = l?.filter(datos.saldado) ?? [];
    pintar(raiz, html`<div class="pagina po ct">
      <header class="pr-cab">${botonVolver()}<h1 class="pr-titulo">Cuentas</h1>
        <a class="pr-mas pr-press" href="#/cuentas/nuevo" aria-label="Nuevo grupo de gastos">${icono('mas')}</a></header>
      <span class="pr-lema">Quién ha pagado qué y cómo quedar en paz.</span>
      ${permiso === 'preguntar' && l?.length > 0 && html`<div class="pr-papel ct-permiso"><span>Recibe un aviso en el móvil cuando haya un gasto o un pago.</span><button type="button" class="pr-btn linea" data-permiso>Activar</button></div>`}
      ${abiertos.length > 0 && html`<section class="pr-sec"><h2 class="pr-etq">Abiertos \u00b7 ${abiertos.length}</h2>${abiertos.map(grupo)}</section>`}
      ${hechos.length > 0 && html`<section class="pr-sec"><h2 class="pr-etq">Saldados \u00b7 ${hechos.length}</h2>${hechos.map(grupo)}</section>`}
      ${l && !l.length && html`<div class="pr-papel"><p class="pr-vacio"><b>Aún no tienes grupos</b>Crea uno para un viaje, una cena o un regalo. Solo lo verán quienes participen.</p>
        <a class="pr-btn" href="#/cuentas/nuevo">Crear un grupo</a></div>`}
      ${!l && html`<p class="pr-vacio">${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : 'Cargando\u2026'}</p>`}</div>`);
    ajustar(raiz);
  }
  const pulsar = async (e) => {
    if (e.target.closest('[data-volver]')) return volver('#/');
    if (e.target.closest('[data-permiso]')) {
      permiso = await avisos.pedirPermiso().catch((x) => { aviso(mensaje(x)); return permiso; });
      dibujar();
      if (permiso === 'si') aviso('Te avisaremos en este móvil.');
    }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  avisos.permiso().then((p) => { permiso = p; if (p === 'preguntar') dibujar(); });
  datos.cargarCache();
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), avisos.alCambiar(dibujar), datos.enDirecto(), ajustarSiempre(raiz)];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
