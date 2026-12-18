// Un grupo: el ticket con mis cuentas, como saldar, los saldos de cada uno y el historial.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar, vibrar, hora } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { nombreDe } from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import { volver } from '../../app.js';
import * as datos from './datos.js';
import { cabecera, icono, cara, linea, miEstado, pagado, ajustar, ajustarSiempre } from './piezas.js';

const { euros } = datos;
const tu = (u, mayus) => (u === miId() ? (mayus ? 'Tú' : 'ti') : nombreDe(u));

export function montar(raiz, id) {
  let vivo = true, fallo = false, cargado = false, ocupado = false, golpe = false;

  function transferencia(t, i) {
    const yoPago = t.de === miId(), yoCobro = t.a === miId();
    return html`<li><div class="ct-flecha">${cara(t.de, 32)}${icono('sigue', 14)}${cara(t.a, 32)}</div>
      <span>${yoPago ? html`<b>Pagas</b>` : html`<b>${nombreDe(t.de)}</b> paga`} <strong>${euros(t.importe)}</strong> a ${yoCobro ? 'ti' : html`<b>${nombreDe(t.a)}</b>`}</span>
      ${(yoPago || yoCobro) && html`<button type="button" class="ct-hecho" data-pagar="${i}">${yoPago ? 'Ya he pagado' : 'Ya lo tengo'}</button>`}</li>`;
  }
  // Gastos por su fecha y pagos por el dia en que se marcaron, juntos y del mas reciente al mas antiguo.
  function historial(d) {
    const l = [...d.gastos.map((k) => ({ dia: k.fecha, en: k.creado_en, k })), ...d.pagos.map((p) => ({ dia: datos.diaDe(p.creado_en), en: p.creado_en, p }))]
      .sort((a, b) => b.dia.localeCompare(a.dia) || b.en.localeCompare(a.en));
    const dias = new Map();
    for (const x of l) dias.set(x.dia, [...(dias.get(x.dia) ?? []), x]);
    return [...dias].map(([dia, xs]) => html`<h3 class="pr-etq chica">${datos.diaLargo(dia)}</h3><ul class="ct-hist">${xs.map(({ k, p }) => (k
      ? html`<li><a href="#/cuentas/${id}/${k.id}"><span class="crece"><b>${k.concepto}</b><small>${k.pagador === miId() ? 'Pagaste tú' : `Pagó ${nombreDe(k.pagador)}`} \u00b7 ${parte(k)}</small></span>
          ${k.foto_url && icono('camara', 15)}<strong>${euros(k.importe)}</strong></a></li>`
      : html`<li class="pago"><button type="button" ${datos.mio(p) ? html`data-deshacer="${p.id}"` : 'disabled'}>${icono('hecho', 15)}<span class="crece"><b>${tu(p.de, true)} \u2192 ${p.a === miId() ? 'tú' : nombreDe(p.a)}</b>
          <small>Pago hecho \u00b7 ${p.por === miId() ? 'lo marcaste tú' : `lo marcó ${nombreDe(p.por)}`}, ${hora(p.creado_en)}</small></span><strong>${euros(p.importe)}</strong></button></li>`))}</ul>`);
  }
  const parte = (k) => { const r = k.reparto.find((x) => x.usuario === miId()); return r ? `te tocan ${euros(r.importe)}` : 'no participas'; };

  function dibujar() {
    if (!vivo) return;
    const g = datos.uno(id), d = datos.detalle(id);
    if (!g) {
      const no = cargado && datos.todos();
      return pintar(raiz, html`<div class="pagina po ct">${cabecera('', '', 'Cuentas')}<div class="pr-papel"><p class="pr-vacio">${no ? html`<b>No encontramos este grupo</b>Se ha borrado o ya no estás en él.`
        : fallo ? 'No se ha podido cargar. Se intentará otra vez al recuperar la conexión.' : 'Cargando\u2026'}</p></div></div>`);
    }
    const e = miEstado(g), yo = datos.saldoDe(g), hecho = datos.saldado(g), ts = datos.transferencias(g);
    pintar(raiz, html`<div class="pagina po ct">
      ${cabecera('', datos.gestiona(g) && html`<a class="pr-cuadro" href="#/cuentas/${id}/editar" aria-label="Editar el grupo">${icono('lapiz')}</a>`, 'Cuentas')}
      <section class="pr-papel ct-ticket">
        ${g.imagen_url && html`<img class="pr-imagen" src="${gentes.miniatura(g.imagen_url, 1000)}" alt="">`}
        <div class="ct-cabeza"><h1 class="pr-pregunta">${g.nombre}</h1>${hecho && pagado(golpe)}</div>
        <div class="pr-caras" role="img" aria-label="${g.saldos.length} participantes">${g.saldos.map((s) => cara(s.usuario, 30))}</div>
        <div class="ct-lineas">${linea(g.gastos === 1 ? '1 gasto' : `${g.gastos} gastos`, euros(g.total))}${linea('Has pagado', euros(yo.pagado))}${linea('Te toca', euros(yo.debe))}
          ${yo.enviado > 0 && linea('Has devuelto', euros(yo.enviado))}${yo.recibido > 0 && linea('Te han devuelto', euros(yo.recibido))}</div>
        <div class="ct-total ${e.clase}"><span>${e.texto}</span>${e.importe && html`<b data-ajusta="20">${euros(e.importe)}</b>`}</div></section>
      ${ts.length > 0 && html`<section class="pr-papel ct-ticket"><div class="pr-tit"><h2 class="pr-etq">Cómo saldar</h2><span class="pr-nota">${ts.length === 1 ? '1 transferencia' : `${ts.length} transferencias`}</span></div>
        <ul class="ct-saldar">${ts.map(transferencia)}</ul><p class="pr-nota" style="margin:0">Es el mínimo para quedar en paz. La marca como hecha quien paga o quien recibe.</p></section>`}
      ${g.gastos > 0 && html`<section class="pr-papel ct-ticket"><h2 class="pr-etq">Saldos</h2><ul class="ct-saldos">${[...g.saldos].sort((a, b) => b.saldo - a.saldo).map((s) => html`<li>${cara(s.usuario, 32)}
        <span class="crece"><b>${tu(s.usuario, true)}</b><small>Ha pagado ${euros(s.pagado)} \u00b7 le toca ${euros(s.debe)}</small></span>
        <strong class="${s.saldo > 0 ? 'azul' : s.saldo < 0 ? 'rojo' : ''}">${s.saldo ? `${s.saldo > 0 ? '+' : '\u2212'}${euros(Math.abs(s.saldo))}` : 'En paz'}</strong></li>`)}</ul></section>`}
      <section class="pr-papel ct-ticket"><h2 class="pr-etq">Historial</h2>
        ${!d ? html`<p class="pr-vacio">Cargando\u2026</p>` : d.gastos.length || d.pagos.length ? historial(d) : html`<p class="pr-vacio"><b>Todavía no hay gastos</b>Añade el primero: lo puede hacer cualquiera del grupo.</p>`}
        ${g.gastos > 0 && html`<div class="ct-lineas">${linea('Total del grupo', euros(g.total), 'fuerte')}</div>`}</section>
      <div class="ct-abajo"><a class="pr-btn" href="#/cuentas/${id}/nuevo">${icono('mas', 16)}Añadir gasto</a></div></div>`);
    golpe = false;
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
    const g = datos.uno(id);
    if (t('[data-pagar]') && g) {
      const x = datos.transferencias(g)[+t('[data-pagar]').dataset.pagar], pago = x.de === miId();
      const ok = await confirmar(pago ? `¿Has pagado ${euros(x.importe)} a ${nombreDe(x.a)}?` : `¿Has recibido ${euros(x.importe)} de ${nombreDe(x.de)}?`,
        `Quedará en el historial y se avisará a ${nombreDe(pago ? x.a : x.de)}. Aquí solo se apunta: el dinero lo enviáis vosotros.`, 'Sí, está hecho', { peligro: false });
      if (ok) await hacer(async () => {
        golpe = true;
        await datos.pagar(id, x);
        vibrar(20);
        aviso(datos.uno(id) && datos.saldado(datos.uno(id)) ? 'Grupo saldado' : 'Pago apuntado');
      });
      return;
    }
    const p = t('[data-deshacer]') && datos.detalle(id)?.pagos.find((x) => x.id === t('[data-deshacer]').dataset.deshacer);
    if (p && await confirmar('¿Deshacer este pago?', `Los ${euros(p.importe)} volverán a contar como pendientes.`, 'Deshacer el pago')) await hacer(() => datos.borrarPago(id, p.id));
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  datos.cargarCache(id);
  datos.ponerAlDia(id).then(() => { cargado = true; dibujar(); }, () => { fallo = true; dibujar(); });
  avisos.ver(id);
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(id), avisos.alCambiar(() => avisos.ver(id)), ajustarSiempre(raiz)];
  return () => { vivo = false; raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
