// Un grupo: gastos y pagos por dias, saldos con sus barras y como saldar. Cuando todo cuadra, el resumen.
import { html, pintar, crudo } from '../../core/html.js';
import { aviso, confirmar, vibrar, diaCorto } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { nombreDe, avatar } from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import * as novedades from '../../core/novedades.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, cargando, icono, caras, dinero, tono, frase, metodoDe, FLECHA, ajustar, ajustarSiempre } from './piezas.js';
import { marcarPago } from './pago.js';
import { esperar } from '../../core/espera.js';

const tu = (u) => (u === miId() ? 'Tú' : nombreDe(u));

export function montar(raiz, id) {
  let vivo = true, fallo = false, cargado = false, ocupado = false, vista = 'gastos';

  const reparte = (k) => {
    const n = k.reparto.filter((r) => r.importe).length;
    return k.modo === 'partes' ? 'Por partes' : k.modo === 'exacto' ? 'Por importes' : n === datos.uno(id)?.saldos.length ? 'Igual' : `Entre ${n}`;
  };
  function gasto(k) {
    const mia = k.reparto.find((r) => r.usuario === miId())?.importe ?? 0, pague = k.pagador === miId(), otros = k.importe - mia;
    return html`<a class="cu-fila" href="#/cuentas/${id}/${k.id}">${avatar(k.pagador, 36)}<span class="crece"><b>${k.concepto}${novedades.marca(k.id)}</b><small>${pague ? 'Pagaste tú' : `Pagó ${nombreDe(k.pagador)}`} \u00b7 ${reparte(k)}${k.foto_url ? ' \u00b7 Ticket' : ''}</small></span>
      <span class="cu-cuanto">${dinero(k.importe)}${pague ? (otros > 0 ? html`<small class="pos">te deben ${datos.cifra(otros)}</small>` : html`<small>solo tuyo</small>`) : mia ? html`<small class="neg">tu parte ${datos.cifra(mia)}</small>` : html`<small>no participas</small>`}</span></a>`;
  }
  function pago(p, conDia) {
    const quien = p.a === miId() ? `${nombreDe(p.de)} te pagó` : p.de === miId() ? `Pagaste a ${nombreDe(p.a)}` : `${nombreDe(p.de)} pagó a ${nombreDe(p.a)}`;
    const detalle = [metodoDe(p.metodo) || (!conDia && 'Pago'), conDia && diaCorto(p.creado_en)].filter(Boolean).join(' \u00b7 ');
    const dentro = html`${avatar(p.de, 36)}<span class="crece"><b>${quien}${novedades.marca(p.id)}</b><small>${detalle}</small></span>${dinero(p.importe)}`;
    return datos.mio(p) ? html`<button type="button" class="cu-fila" data-deshacer="${p.id}">${dentro}</button>` : html`<div class="cu-fila">${dentro}</div>`;
  }
  // Gastos por su fecha y pagos por el dia en que se marcaron, juntos y del mas reciente al mas antiguo.
  function historial(d, pagos) {
    const l = [...d.gastos.map((k) => ({ dia: k.fecha, en: k.creado_en, k })), ...pagos.map((p) => ({ dia: datos.diaDe(p.creado_en), en: p.creado_en, p }))]
      .sort((a, b) => b.dia.localeCompare(a.dia) || b.en.localeCompare(a.en));
    const dias = new Map();
    for (const x of l) dias.set(x.dia, [...(dias.get(x.dia) ?? []), x]);
    return [...dias].map(([dia, xs]) => html`<section><h3 class="cu-dia">${datos.diaLargo(dia)}</h3>${xs.map(({ k, p }) => (k ? gasto(k) : pago(p)))}</section>`);
  }
  function saldos(g) {
    const l = [...g.saldos].sort((a, b) => (b.usuario === miId()) - (a.usuario === miId()) || b.saldo - a.saldo), tope = Math.max(1, ...l.map((s) => Math.abs(s.saldo)));
    const ts = datos.transferencias(g);
    return html`<section class="cu-saldos">${l.map((s) => html`<div><div class="cu-saldo">${avatar(s.usuario, 32)}<span class="crece"><b>${tu(s.usuario)}</b><small>${s.usuario === miId() ? 'Has' : 'Ha'} pagado ${datos.euros(s.pagado)} \u00b7 ${s.usuario === miId() ? 'te' : 'le'} toca ${datos.euros(s.debe)}</small></span>
          <span class="cu-cuanto ${tono(s.saldo)}">${s.saldo ? dinero(s.saldo, { signo: true }) : ''}<small>${frase(s.saldo, s.usuario === miId())}</small></span></div>
        <div class="cu-barra" aria-hidden="true"><i class="${tono(s.saldo)}" style="${crudo(`width:${(Math.abs(s.saldo) / tope * 50).toFixed(1)}%`)}"></i></div></div>`)}</section>
      ${ts.length > 0 && html`<section class="cu-saldar"><div><h2>Cómo saldar</h2><p>${ts.length === 1 ? '1 transferencia, la mínima' : `${ts.length} transferencias, las mínimas`} para quedar en paz.</p></div>
        ${ts.map((t, i) => { const cobro = t.a === miId(), pagas = t.de === miId(); return html`<div class="cu-trans${cobro ? ' cobro' : ''}"><div>${avatar(t.de, 34)}${FLECHA()}${avatar(t.a, 34)}${dinero(t.importe)}</div>
          <div><span>${pagas ? `Tú pagas a ${nombreDe(t.a)}` : `${nombreDe(t.de)} paga a ${cobro ? 'ti' : nombreDe(t.a)}`}</span>${(cobro || pagas) && html`<button type="button" class="cu-corto" data-pagar="${i}">Marcar pagado</button>`}</div></div>`; })}</section>`}`;
  }
  const saldado = (g, d) => html`<section class="cu-fin"><span class="cu-ok">${icono('hecho', 40)}</span><h1>Todo saldado</h1><p>${g.nombre}. Nadie debe nada a nadie.</p>
      <div><span>${dinero(g.total)}<small>gastado en total</small></span><span>${dinero(Math.round(g.total / g.saldos.length))}<small>por persona</small></span></div></section>
    ${d?.pagos.length > 0 && html`<section><h2>Pagos</h2>${d.pagos.map((p) => pago(p, true))}</section>`}
    <section><h2>Gastos</h2>${d ? historial(d, []) : html`<p class="cu-vacio">${esperar()}</p>`}</section>`;

  function dibujar() {
    if (!vivo) return;
    const g = datos.uno(id), d = datos.detalle(id);
    if (!g) {
      return pintar(raiz, cargando(cargado && datos.todos() ? html`<b>No encontramos este grupo</b>Se ha borrado o ya no estás en él.`
        : fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : esperar()));
    }
    const s = datos.saldoDe(g).saldo, hecho = datos.saldado(g);
    pintar(raiz, html`<div class="pagina cu">
      ${cabecera('', datos.gestiona(g) && html`<a class="cu-redondo" href="#/cuentas/${id}/editar" aria-label="Ajustes del grupo">${icono('ajustes')}</a>`)}
      ${g.archivado && html`<div class="cu-nota"><span>Lo tienes archivado. Los demás lo siguen viendo como siempre.</span><button type="button" class="cu-corto" data-archivar="no">Recuperar</button></div>`}
      ${hecho ? saldado(g, d) : html`
        ${g.imagen_url && html`<img class="cu-portada" src="${gentes.miniatura(g.imagen_url, 1000)}" alt="">`}
        <section class="cu-cabeza"><span class="cu-meta">${caras(g.saldos.map((x) => x.usuario), 30, 7)}<small>${g.saldos.length} personas</small></span><h1 class="cu-nombre">${g.nombre}</h1>
          <div class="cu-total"><span>${s > 0 ? 'Te deben' : s < 0 ? 'Debes' : g.gastos ? 'Estás' : 'Sin gastos'}</span>${s ? dinero(s, { signo: true, clase: `grande ${tono(s)}`, ajusta: 26 }) : html`<span class="cu-din grande">${g.gastos ? 'En paz' : dinero(0)}</span>`}</div>
          <p>Gasto total del grupo \u00b7 ${datos.euros(g.total)}</p></section>
        <div class="cu-seg" role="tablist">${[['gastos', 'Gastos'], ['saldos', 'Saldos']].map(([v, n]) => html`<button type="button" role="tab" data-vista="${v}" aria-selected="${String(v === vista)}">${n}</button>`)}</div>
        ${vista === 'saldos' ? saldos(g) : !d ? html`<p class="cu-vacio">${esperar()}</p>` : d.gastos.length || d.pagos.length ? html`<div class="cu-cuerpo">${historial(d, d.pagos)}</div>`
          : html`<p class="cu-vacio"><b>Todavía no hay gastos</b>Añade el primero: lo puede hacer cualquiera del grupo.</p>`}`}
      <div class="cu-pie">${hecho ? html`${!g.archivado && html`<button type="button" class="cu-btn claro" data-archivar="si">Archivar</button>`}<a class="cu-btn" href="#/cuentas/${id}/nuevo">Nuevo gasto</a>`
        : html`<a class="cu-btn" href="#/cuentas/${id}/nuevo">${icono('mas', 16)}Añadir gasto</a>`}</div></div>`);
    ajustar(raiz);
  }
  const hacer = async (f) => {
    if (ocupado) return;
    ocupado = true;
    try { await f(); } catch (x) { aviso(mensaje(x)); datos.ponerAlDia(id).catch(() => {}); } finally { ocupado = false; }
  };
  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/cuentas');
    if (t('[data-vista]')) { vista = t('[data-vista]').dataset.vista; return dibujar(); }
    const g = datos.uno(id);
    if (t('[data-pagar]') && g) {
      const x = datos.transferencias(g)[+t('[data-pagar]').dataset.pagar];
      if (x) marcarPago(id, x, Math.min(-datos.saldoDe(g, x.de).saldo, datos.saldoDe(g, x.a).saldo), () => {
        vibrar(20);
        const ahora = datos.uno(id);
        if (ahora && datos.saldado(ahora)) scrollTo(0, 0);
        aviso(ahora && datos.saldado(ahora) ? 'Todo saldado' : 'Pago apuntado');
      });
      return;
    }
    if (t('[data-archivar]')) {
      const si = t('[data-archivar]').dataset.archivar === 'si';
      return hacer(async () => { await datos.archivar(id, si); aviso(si ? 'Grupo archivado' : 'Vuelve a estar en tu lista'); if (si && vivo) volver('#/cuentas'); });
    }
    const p = t('[data-deshacer]') && datos.detalle(id)?.pagos.find((x) => x.id === t('[data-deshacer]').dataset.deshacer);
    if (p && await confirmar('¿Deshacer este pago?', `Los ${datos.euros(p.importe)} volverán a contar como pendientes.`, 'Deshacer el pago')) await hacer(() => datos.borrarPago(id, p.id));
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache(id);
  datos.ponerAlDia(id).then(() => { cargado = true; dibujar(); }, () => { fallo = true; dibujar(); });
  avisos.ver(id);
  const q = [datos.alCambiar(dibujar), novedades.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(id), avisos.alCambiar(() => avisos.ver(id)), ajustarSiempre(raiz)];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
