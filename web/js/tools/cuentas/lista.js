// Mis grupos de gastos y lo que me deben o debo en total.
import { html, pintar } from '../../core/html.js';
import { aviso, hace, diaCorto } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import { botonVolver } from '../../core/volver.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { icono, caras, dinero, tono, frase, ajustarSiempre, ajustar } from './piezas.js';

const liso = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function montar(raiz) {
  let vivo = true, fallo = false, permiso = null, buscando = false, busca = '', archivo = false;
  pintar(raiz, html`<div class="pagina cu"><header class="cu-cab">${botonVolver()}<h1></h1><button type="button" class="cu-redondo" data-buscar aria-label="Buscar un grupo" aria-expanded="false">${icono('buscar')}</button></header>
    <input class="cu-busca" type="search" placeholder="Buscar un grupo" aria-label="Buscar un grupo" autocomplete="off" hidden>
    <div class="cu-cuerpo" data-cuerpo></div><div class="cu-pie"><a class="cu-btn" href="#/cuentas/nuevo">${icono('mas', 16)}Nuevo grupo</a></div></div>`);
  const campo = raiz.querySelector('.cu-busca');

  function grupo(g) {
    const s = datos.saldoDe(g).saldo, hecho = datos.saldado(g), nuevos = avisos.sinVer(g.id);
    const cuando = hecho ? `Saldado el ${diaCorto(g.ultimo ?? g.cambiado_en)}` : g.gastos ? `${g.gastos === 1 ? '1 gasto' : `${g.gastos} gastos`} \u00b7 ${hace(g.ultimo ?? g.cambiado_en)}` : 'Sin gastos todavía';
    return html`<a class="cu-grupo${hecho ? ' hecho' : ''}" href="#/cuentas/${g.id}">
      ${g.imagen_url && html`<img class="cu-mini" src="${gentes.miniatura(g.imagen_url, 160)}" alt="" loading="lazy">`}
      <span class="crece"><b>${g.nombre}${nuevos > 0 && html`<em>${nuevos === 1 ? '1 nuevo' : `${nuevos} nuevos`}</em>`}</b>
        <span class="cu-meta">${caras(g.saldos.map((x) => x.usuario), 26, 5)}<small>${cuando}</small></span></span>
      ${hecho ? html`<span class="cu-chip">Saldado</span>` : html`<span class="cu-cuanto ${tono(s)}">${s ? dinero(s, { signo: true }) : ''}<small>${s ? frase(s) : 'en paz'}</small></span>`}</a>`;
  }
  function dibujar() {
    if (!vivo) return;
    const l = datos.todos(), q = liso(busca.trim()), vale = (g) => !q || liso(g.nombre).includes(q);
    const suma = (f) => (l ?? []).reduce((s, g) => s + f(datos.saldoDe(g).saldo), 0);
    const deben = suma((x) => Math.max(0, x)), debo = suma((x) => Math.min(0, x)), total = deben + debo;
    const orden = (a, b) => datos.saldado(a) - datos.saldado(b);
    const vivos = l?.filter((g) => !g.archivado && vale(g)).sort(orden) ?? [], viejos = l?.filter((g) => g.archivado && vale(g)) ?? [], abierto = archivo || !!q;
    pintar(raiz.querySelector('[data-cuerpo]'), html`<h1 class="cu-titulo">Cuentas</h1>
      ${l?.length > 0 && !q && html`<section class="cu-total"><span>${total > 0 ? 'En total te deben' : total < 0 ? 'En total debes' : 'En total'}</span>
          ${total ? dinero(total, { signo: true, clase: `enorme ${tono(total)}`, ajusta: 28 }) : html`<span class="cu-din enorme">En paz</span>`}</section>
        ${deben > 0 && debo < 0 && html`<div class="cu-dos"><span><small>Te deben</small>${dinero(deben, { signo: true, clase: 'pos' })}</span><span><small>Debes</small>${dinero(debo, { signo: true, clase: 'neg' })}</span></div>`}`}
      ${permiso === 'preguntar' && l?.length > 0 && html`<div class="cu-nota">${icono('campana', 16)}<span>Recibe un aviso en el móvil cuando haya un gasto o un pago.</span><button type="button" class="cu-corto" data-permiso>Activar</button></div>`}
      ${vivos.length > 0 && html`<section><div class="cu-linea"><h2>Grupos de gastos</h2><span>${vivos.length}</span></div><div class="cu-lista">${vivos.map(grupo)}</div></section>`}
      ${viejos.length > 0 && html`<section><button type="button" class="cu-linea" data-archivo aria-expanded="${String(abierto)}"><h2>Archivados</h2><span>${viejos.length}${icono('sigue', 12)}</span></button>
        ${abierto && html`<div class="cu-lista">${viejos.map(grupo)}</div>`}</section>`}
      ${l && q && !vivos.length && !viejos.length && html`<p class="cu-vacio">Ningún grupo se llama así.</p>`}
      ${l && !l.length && html`<p class="cu-vacio"><b>Aún no tienes grupos</b>Crea uno para un viaje, una cena o un regalo. Solo lo verán quienes participen.</p>`}
      ${!l && html`<p class="cu-vacio">${fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : 'Cargando\u2026'}</p>`}`);
    ajustar(raiz);
  }
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/');
    if (t('[data-archivo]')) { archivo = !archivo; return dibujar(); }
    if (t('[data-buscar]')) {
      buscando = !buscando;
      campo.hidden = !buscando;
      t('[data-buscar]').setAttribute('aria-expanded', String(buscando));
      if (buscando) campo.focus(); else { campo.value = busca = ''; dibujar(); }
      return;
    }
    if (t('[data-permiso]')) {
      permiso = await avisos.pedirPermiso().catch((x) => { aviso(mensaje(x)); return permiso; });
      dibujar();
      if (permiso === 'si') aviso('Te avisaremos en este móvil.');
    }
  };
  const escribir = () => { busca = campo.value; dibujar(); };
  raiz.addEventListener('click', pulsar);
  campo.addEventListener('input', escribir);
  dibujar();
  avisos.permiso().then((p) => { permiso = p; if (p === 'preguntar') dibujar(); });
  datos.cargarCache();
  datos.refrescar().catch(() => { fallo = true; dibujar(); });
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), avisos.alCambiar(dibujar), datos.enDirecto(), ajustarSiempre(raiz)];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
