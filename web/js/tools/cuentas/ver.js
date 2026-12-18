// Un gasto: quien pago, como se reparte y la foto del ticket.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { nombreDe } from '../../core/gente.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, icono, cara, linea, verFoto } from './piezas.js';

const MODOS = { igual: 'A partes iguales', exacto: 'Por importes exactos', partes: 'Por partes' };

export function montar(raiz, id, gid) {
  let vivo = true, cargado = false, ocupado = false;
  function dibujar() {
    if (!vivo) return;
    const k = datos.gasto(id, gid), g = datos.uno(id);
    if (!k || !g) return pintar(raiz, html`<div class="pagina po ct">${cabecera('', '', 'Grupo')}<div class="pr-papel"><p class="pr-vacio">${cargado ? html`<b>No encontramos este gasto</b>Se ha borrado o ya no estás en el grupo.` : 'Cargando\u2026'}</p></div></div>`);
    const mio = datos.mio(k);
    pintar(raiz, html`<div class="pagina po ct">${cabecera('', mio && html`<a class="pr-cuadro" href="#/cuentas/${id}/${gid}/editar" aria-label="Editar el gasto">${icono('lapiz')}</a>`, 'Grupo')}
      <section class="pr-papel ct-ticket"><span class="pr-num">${g.nombre} \u00b7 ${datos.diaLargo(k.fecha)}</span>
        <h1 class="pr-pregunta">${k.concepto}</h1>
        <div class="ct-total"><span>Total</span><b data-ajusta="20">${datos.euros(k.importe)}</b></div>
        <div class="ct-paga">${cara(k.pagador, 40)}<span>${k.pagador === miId() ? 'Pagaste' : 'Pagó'} <b>${k.pagador === miId() ? 'tú' : nombreDe(k.pagador)}</b></span></div>
        <div class="pr-corte"></div>
        <h2 class="pr-etq">${MODOS[k.modo]}</h2>
        <div class="ct-lineas">${k.reparto.filter((r) => r.importe || r.partes).map((r) => linea(html`${r.usuario === miId() ? 'Tú' : nombreDe(r.usuario)}${r.partes && html` <small>${r.partes === 1 ? '1 parte' : `${r.partes} partes`}</small>`}`, datos.euros(r.importe)))}</div>
        ${k.foto_url && html`<button type="button" class="ct-verfoto" data-foto><img src="${gentes.miniatura(k.foto_url, 800)}" alt="Foto del ticket"></button>`}
        <p class="pr-nota" style="margin:0">${k.creador === miId() ? 'Lo añadiste tú' : `Lo añadió ${nombreDe(k.creador)}`}${k.editado_en && ' \u00b7 editado después'}</p></section>
      ${mio && html`<button type="button" class="pr-btn nada" data-borrar>Borrar este gasto</button>`}</div>`);
  }
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q), k = datos.gasto(id, gid);
    if (t('[data-volver]')) return volver(`#/cuentas/${id}`);
    if (t('[data-foto]') && k) return verFoto(k.foto_url, 'Foto del ticket');
    if (t('[data-borrar]') && k && !ocupado && await confirmar('¿Borrar este gasto?', `\u00ab${k.concepto}\u00bb, ${datos.euros(k.importe)}. Cambiarán los saldos de todos y no se puede recuperar.`, 'Borrar el gasto')) {
      ocupado = true;
      try { await datos.borrarGasto(id, gid); aviso('Gasto borrado'); volver(`#/cuentas/${id}`); } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; }
    }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache(id);
  datos.ponerAlDia(id).catch((x) => aviso(mensaje(x))).finally(() => { cargado = true; dibujar(); });
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(id)];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
