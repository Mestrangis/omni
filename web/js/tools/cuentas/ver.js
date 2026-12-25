// Un gasto: quien pago, como se reparte y la foto del ticket.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { nombreDe, avatar } from '../../core/gente.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, cargando, icono, dinero, verFoto, ajustar, ajustarSiempre } from './piezas.js';
import { esperar } from '../../core/espera.js';

const MODOS = { igual: 'A partes iguales', exacto: 'Por importes', partes: 'Por partes' };

export function montar(raiz, id, gid) {
  let vivo = true, cargado = false, ocupado = false;
  function dibujar() {
    if (!vivo) return;
    const k = datos.gasto(id, gid), g = datos.uno(id);
    if (!k || !g) return pintar(raiz, cargando(cargado ? html`<b>No encontramos este gasto</b>Se ha borrado o ya no estás en el grupo.` : esperar()));
    const mio = datos.mio(k), reparto = k.reparto.filter((r) => r.importe || r.partes);
    pintar(raiz, html`<div class="pagina cu">${cabecera(g.nombre, mio && html`<a class="cu-redondo" href="#/cuentas/${id}/${gid}/editar" aria-label="Editar el gasto">${icono('lapiz')}</a>`)}
      <section class="cu-alta"><h1>${k.concepto}</h1>${dinero(k.importe, { clase: 'enorme', ajusta: 28 })}<p>${datos.diaLargo(k.fecha)}</p></section>
      <div class="cu-pago">${avatar(k.pagador, 44)}<span><small>${k.pagador === miId() ? 'Pagaste' : 'Pagó'}</small><b>${k.pagador === miId() ? 'Tú' : nombreDe(k.pagador)}</b></span></div>
      <section><div class="cu-linea"><h2>${MODOS[k.modo]}</h2><span>${reparto.length === 1 ? '1 persona' : `${reparto.length} personas`}</span></div>
        ${reparto.map((r) => html`<div class="cu-fila">${avatar(r.usuario, 36)}<span class="crece"><b>${r.usuario === miId() ? 'Tú' : nombreDe(r.usuario)}</b>${r.partes && html`<small>${r.partes === 1 ? '1 parte' : `${r.partes} partes`}</small>`}</span>${dinero(r.importe)}</div>`)}</section>
      ${k.foto_url && html`<button type="button" class="cu-ticket" data-foto><img src="${gentes.miniatura(k.foto_url, 160)}" alt=""><span class="crece"><b>Ticket</b><small>Toca para verlo entero</small></span></button>`}
      <p class="cu-pequeno">${k.creador === miId() ? 'Lo añadiste tú' : `Lo añadió ${nombreDe(k.creador)}`}${k.editado_en && ' \u00b7 editado después'}</p>
      ${mio && html`<button type="button" class="cu-btn nada" data-borrar>Borrar este gasto</button>`}</div>`);
    ajustar(raiz);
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
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(id), ajustarSiempre(raiz)];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
