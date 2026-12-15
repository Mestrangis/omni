// Una porra: apostar, ver las apuestas cuando cierra, poner el resultado y ver quien gano.
import { html, pintar } from '../../core/html.js';
import { icono as comun } from '../../core/iconos.js';
import { aviso, confirmar, elegir, vibrar, fecha } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { avatar, nombreDe, miniatura } from '../../core/gente.js';
import { volver } from '../../app.js';
import { cada } from '../../core/vida.js';
import * as datos from './datos.js';
import { cabecera, icono, sello, plazo, enumerar } from './piezas.js';

// Campo para escribir una respuesta segun el tipo.
function entrada(p, nombre, actual) {
  if (p.tipo === 'numero') return html`<input class="po-num" name="${nombre}" inputmode="decimal" autocomplete="off" placeholder="Escribe un número" value="${actual?.numero != null ? String(actual.numero).replace('.', ',') : ''}">`;
  if (p.tipo === 'fecha') return html`<input class="po-num" name="${nombre}" type="date" value="${actual?.fecha ?? ''}">`;
  return html`<div class="po-elige" role="radiogroup">${p.opciones.map((o, i) => html`<label><input type="radio" name="${nombre}" value="${i}" ${actual?.opcion === i ? 'checked' : ''}><span>${o}</span></label>`)}</div>`;
}
function leerValor(p, form, nombre) {
  const v = new FormData(form).get(nombre);
  if (v == null || String(v).trim() === '') return null;
  if (p.tipo === 'numero') {
    const n = Number(String(v).trim().replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    return Number.isFinite(n) && Math.abs(n) < 1e12 ? n : null;
  }
  if (p.tipo === 'fecha') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  return Number(v);
}
const distancia = (p, a) => p.tipo === 'opcion' ? (a.dist === 0 ? 'Acertó' : 'Falló')
  : a.dist === 0 ? 'Exacto' : p.tipo === 'fecha' ? `a ${a.dist === 1 ? '1 día' : `${a.dist.toLocaleString('es-ES')} días`}` : `a ${a.dist.toLocaleString('es-ES', { maximumFractionDigits: 4 })}`;

export function montar(raiz, id) {
  let vivo = true, ocupado = false, recien = false, editando = false;

  function dibujar() {
    if (!vivo) return;
    const p = datos.una(id);
    if (!p) return pintar(raiz, html`<div class="pagina po">${cabecera('Porra')}<p class="vacio">${datos.todas() ? 'Esta porra no existe o no es para ti.' : 'Cargando…'}</p></div>`);
    const e = datos.estado(p), mia = datos.miApuesta(p.id), manda = datos.gestiona(p), ap = datos.apuestasDe(p.id);
    const quien = p.visibilidad === 'personas' ? [p.creador, ...datos.miembrosDe(p.id)].filter(Boolean) : null;
    pintar(raiz, html`<div class="pagina po">${cabecera('Porra', manda && (e === 'abierta' || e === 'cerrada') && html`<button class="cuadrado" data-menu aria-label="Opciones">${comun('opciones', 20)}</button>`)}
      ${p.imagen_url && html`<img class="po-imagen" src="${miniatura(p.imagen_url, 1000)}" alt="">`}
      <div class="po-cabeza"><div class="po-arriba">${sello(e)}${quien && html`<span class="po-priv">${comun('persona', 13)}Entre ${quien.length}</span>`}</div>
        <h2 class="po-titulo">${p.pregunta}</h2>${p.descripcion && html`<p class="po-desc">${p.descripcion}</p>`}
        <div class="po-pie">${avatar(p.creador, 22)}<span>De ${nombreDe(p.creador)} · ${e === 'abierta' ? plazo(p.cierre) : e === 'cancelada' ? `cancelada ${fecha(p.resuelta_en).toLowerCase()}` : e === 'resuelta' ? `resuelta ${fecha(p.resuelta_en).toLowerCase()}` : plazo(p.cierre)}</span></div>
        ${quien && html`<p class="suave">${enumerar(quien.map(nombreDe))}</p>`}</div>
      ${e === 'resuelta' ? resuelta(p) : ''}
      ${e === 'abierta' ? html`<section class="panel po-apuesta">
          ${mia && !editando ? html`<div class="po-tuya"><span class="etiqueta">Tu apuesta</span><b>${datos.texto(p, mia)}</b><small class="suave">Puedes cambiarla hasta el cierre.</small>
              <button class="boton secundario" data-editar>${comun('editar', 16)}Cambiar mi apuesta</button></div>`
            : html`<form data-apostar><span class="etiqueta">${mia ? 'Cambiar tu apuesta' : 'Tu apuesta'}</span>${entrada(p, 'v', mia)}
              <button class="boton principal">${mia ? 'Guardar el cambio' : 'Apostar'}</button>${mia && html`<button type="button" class="boton fantasma" data-noeditar>Dejarla como estaba</button>`}</form>`}
        </section>
        <div class="po-cuenta">${icono('candado', 16)}<span>${p.apuestas === 0 ? 'Nadie ha apostado todavía' : p.apuestas === 1 ? 'Ha apostado 1 persona' : `Han apostado ${p.apuestas} personas`}. Las apuestas se verán al cerrar.</span></div>` : ''}
      ${e === 'cerrada' ? html`<div class="po-cuenta">${icono('candado', 16)}<span>Ya no se puede apostar. ${manda ? 'Cuando se sepa, pon el resultado.' : `Falta que ${nombreDe(p.creador)} ponga el resultado.`}</span></div>
        ${manda && html`<section class="panel po-apuesta"><form data-resolver><span class="etiqueta">Resultado real</span>${entrada(p, 'r', null)}<button class="boton principal">Poner el resultado</button></form></section>`}` : ''}
      ${(e === 'cerrada' || e === 'cancelada') && html`<section class="po-sec"><h2 class="etiqueta">${ap.length === 1 ? '1 apuesta' : `${ap.length} apuestas`}</h2>
        <div class="panel">${[...ap].sort(orden(p)).map((a) => html`<div class="fila">${avatar(a.usuario_id, 34)}<span class="crece"><b>${nombreDe(a.usuario_id)}</b></span><span class="po-valor">${datos.texto(p, a)}</span></div>`)}
          ${!ap.length && html`<p class="vacio">Nadie apostó.</p>`}</div></section>`}
      ${e === 'cancelada' && html`<p class="suave" style="text-align:center">La porra se canceló y no cuenta para la clasificación.</p>`}</div>`);
  }
  const orden = (p) => (a, b) => p.tipo === 'numero' ? a.numero - b.numero : p.tipo === 'fecha' ? a.fecha.localeCompare(b.fecha) : a.opcion - b.opcion;

  function resuelta(p) {
    const r = datos.ranking(p), gan = p.ganadores;
    return html`<section class="po-resultado${recien ? ' recien' : ''}">
      <div class="po-real"><span class="etiqueta">Resultado</span><b>${datos.texto(p, datos.resultado(p))}</b></div>
      <div class="po-ganan">${gan.length ? html`<div class="po-copas">${gan.slice(0, 6).map((u) => avatar(u, gan.length > 3 ? 52 : 72, true))}</div>
          <span>${icono('copa', 18)}${gan.length === 1 ? 'Gana' : 'Ganan'} ${enumerar(gan.map(nombreDe))}</span>` : html`<span>${r.length ? 'Nadie acertó' : 'Nadie apostó'}</span>`}</div>
      ${r.length > 0 && html`<div class="panel po-ranking">${r.map((a) => html`<div class="fila${a.gana ? ' gana' : ''}${a.usuario_id === miId() ? ' yo' : ''}"><span class="po-puesto">${p.tipo === 'opcion' ? (a.gana ? icono('copa', 16) : '') : a.puesto}</span>${avatar(a.usuario_id, 34)}
          <span class="crece"><b>${nombreDe(a.usuario_id)}</b><small>${datos.texto(p, a)}</small></span><span class="po-dist">${distancia(p, a)}</span></div>`)}</div>`}</section>`;
  }

  async function enviarApuesta(form, resolver) {
    const p = datos.una(id), v = leerValor(p, form, resolver ? 'r' : 'v');
    if (v == null) return aviso(p.tipo === 'opcion' ? 'Elige una opción.' : p.tipo === 'fecha' ? 'Elige una fecha.' : 'Escribe un número.');
    if (resolver) {
      const ap = datos.apuestasDe(p.id).length;
      if (!(await confirmar('¿Poner este resultado?', `${datos.texto(p, { numero: v, fecha: v, opcion: v })}. ${ap ? 'Se calcula quién gana y sale en la actividad del grupo.' : 'Nadie ha apostado.'} No se puede cambiar después.`, 'Poner el resultado', { peligro: false }))) return;
    }
    const b = form.querySelector('button:not([type=button])');
    ocupado = true; b.disabled = true;
    try {
      if (resolver) { await datos.resolver(p, v); recien = true; vibrar(60); }
      else { await datos.apostar(p, v); editando = false; vibrar(20); aviso('Apuesta guardada'); }
      dibujar();
    } catch (x) { aviso(mensaje(x)); b.disabled = false; } finally { ocupado = false; }
  }
  async function menu() {
    const p = datos.una(id), e = datos.estado(p);
    const r = await elegir({ titulo: p.pregunta, opciones: [
      e === 'abierta' && { id: 'resolver', nombre: 'Poner ya el resultado', icono: icono('copa', 18) },
      { id: 'cancelar', nombre: 'Cancelar la porra', clase: 'peligro', icono: comun('cerrar', 16) }].filter(Boolean) });
    if (r === 'resolver') {
      if (!(await confirmar('¿Cerrar ya la porra?', 'Si ya se sabe el resultado, puedes ponerlo antes de la fecha límite. Se deja de poder apostar.', 'Cerrar y poner resultado', { peligro: false }))) return;
      return hojaResultado(p);
    }
    if (r === 'cancelar' && await confirmar('¿Cancelar la porra?', 'Nadie gana y no cuenta para la clasificación. No se puede deshacer.', 'Cancelar la porra')) {
      try { await datos.cancelar(p); aviso('Porra cancelada'); dibujar(); } catch (x) { aviso(mensaje(x)); }
    }
  }
  // Cambia el recuadro de la apuesta por el del resultado.
  function hojaResultado(p) {
    const sec = raiz.querySelector('.po-apuesta');
    sec.innerHTML = String(html`<form data-resolver><span class="etiqueta">Resultado real</span>${entrada(p, 'r', null)}<button class="boton principal">Poner el resultado</button><button type="button" class="boton fantasma" data-nores>Volver</button></form>`);
    sec.querySelector('input')?.focus();
  }

  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/porras');
    if (ocupado) return;
    if (t('[data-menu]')) return menu();
    if (t('[data-editar]')) { editando = true; dibujar(); return raiz.querySelector('[data-apostar] input')?.focus(); }
    if (t('[data-noeditar]')) { editando = false; return dibujar(); }
    if (t('[data-nores]')) return dibujar();
  };
  const enviar = (e) => {
    if (!e.target.matches('[data-apostar], [data-resolver]')) return;
    e.preventDefault();
    if (!ocupado) enviarApuesta(e.target, e.target.matches('[data-resolver]'));
  };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('submit', enviar);
  // Mientras se escribe no se repinta (se perderia lo escrito).
  const quieto = () => !raiz.contains(document.activeElement) || !document.activeElement.matches('input, textarea');
  const repintar = () => { if (quieto()) dibujar(); };
  dibujar();
  datos.cargarCache().then(repintar);
  datos.refrescar().then(repintar).catch(() => {});
  const reloj = cada(30e3, repintar); // solo para el plazo; se para en segundo plano
  const q = [datos.alCambiar(repintar), gentes.alCambiar(repintar), datos.enDirecto(() => {})];
  return () => { vivo = false; reloj(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', enviar); q.forEach((f) => f()); };
}
