// Una porra: apostar, ver las apuestas cuando cierra, poner el resultado y ver quien gano.
import { html, pintar, crudo } from '../../core/html.js';
import { aviso, confirmar, elegir, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { nombreDe, miniatura, colorDe } from '../../core/gente.js';
import { volver } from '../../app.js';
import { cada } from '../../core/vida.js';
import * as datos from './datos.js';
import { cabecera, icono, sello, cara, sobres, regla, ASPA, CIRCULO, cuentaAtras, cuentaLarga, cierreTexto, fechaSello, TIPOS, GANA, ESTADOS, enumerar, ajustar, ajustarSiempre } from './piezas.js';
import { reemplazar } from '../../core/rutas.js';

const LETRAS = 'ABCDEFGHIJKL';
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const numTexto = (n) => (n == null ? '' : String(n).replace('.', ','));
function leerNumero(v) {
  const n = Number(String(v ?? '').trim().replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return String(v ?? '').trim() !== '' && Number.isFinite(n) && Math.abs(n) < 1e12 ? n : null;
}

export function montar(raiz, id) {
  let vivo = true, ocupado = false, recien = false, editando = false, resolviendo = false;
  const cal = {}; // calendario de cada campo de fecha: { mes, v }

  // Campo para una respuesta segun el tipo.
  function entrada(p, nombre, actual, resolver) {
    if (p.tipo === 'numero') {
      const campo = html`<input class="pr-casilla" name="${nombre}" inputmode="decimal" autocomplete="off" aria-label="${resolver ? 'Resultado' : 'Tu número'}" placeholder="${resolver ? 'Resultado' : 'Tu número'}" value="${numTexto(actual?.numero)}">`;
      return resolver ? html`<div class="pr-campo-res">${campo}</div>`
        : html`<div class="pr-numero"><button type="button" class="pr-cuadro" data-paso="-1" data-para="${nombre}" aria-label="Menos">${icono('menos')}</button>${campo}<button type="button" class="pr-cuadro" data-paso="1" data-para="${nombre}" aria-label="Más">${icono('mas')}</button></div>`;
    }
    if (p.tipo === 'fecha') {
      const c = (cal[nombre] ??= { v: actual?.fecha ?? '', mes: actual?.fecha ? new Date(`${actual.fecha}T12:00`) : new Date() });
      const y = c.mes.getFullYear(), m = c.mes.getMonth(), hoy = iso(new Date());
      const hueco = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
      const dias = Array.from({ length: n }, (_, i) => iso(new Date(y, m, i + 1)));
      return html`<div class="pr-cal"><input type="hidden" name="${nombre}" value="${c.v}">
        <div class="pr-cal-cab"><button type="button" class="pr-cuadro" data-mes="-1" data-cal="${nombre}" aria-label="Mes anterior">${icono('atras')}</button>
          <b>${c.mes.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(/^./, (x) => x.toUpperCase())}</b>
          <button type="button" class="pr-cuadro" data-mes="1" data-cal="${nombre}" aria-label="Mes siguiente">${icono('sigue')}</button></div>
        <div class="pr-dias">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => html`<span>${d}</span>`)}${crudo('<span></span>'.repeat(hueco))}
          ${dias.map((d, i) => html`<button type="button" class="${d < hoy ? 'antes' : d === hoy ? 'hoy' : ''}" data-dia="${d}" data-cal="${nombre}" aria-pressed="${String(c.v === d)}">${i + 1}${c.v === d ? CIRCULO : ''}</button>`)}</div>
        <div class="pr-dicho"><span>${resolver ? 'Fue el' : 'Has dicho'}</span><b>${c.v ? new Date(`${c.v}T12:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (x) => x.toUpperCase()) : '—'}</b></div></div>`;
    }
    return html`<div class="pr-marcas" role="radiogroup">${p.opciones.map((o, i) => html`<label class="pr-marca"><input type="radio" name="${nombre}" value="${i}" ${actual?.opcion === i ? 'checked' : ''}><i>${LETRAS[i]}</i><b>${o}</b><span class="pr-caja">${ASPA}</span></label>`)}</div>`;
  }
  function leerValor(p, form, nombre) {
    const v = new FormData(form).get(nombre);
    if (v == null || String(v).trim() === '') return null;
    if (p.tipo === 'numero') return leerNumero(v);
    if (p.tipo === 'fecha') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
    return Number(v);
  }
  const orden = (p) => (a, b) => p.tipo === 'numero' ? a.numero - b.numero : p.tipo === 'fecha' ? a.fecha.localeCompare(b.fecha) : a.opcion - b.opcion;
  const valorCorto = (p, a) => p.tipo === 'fecha' ? new Date(`${a.fecha}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '') : datos.texto(p, a);

  // Las apuestas a la vista: regla con chinchetas (numero, fecha) o reparto por opcion.
  function descubiertas(p, ap, real) {
    if (!ap.length) return html`<p class="pr-vacio">Nadie apostó.</p>`;
    if (p.tipo === 'opcion') {
      return html`<div class="pr-reparto">${p.opciones.map((o, i) => {
        const de = ap.filter((a) => a.opcion === i);
        return html`<div class="${real?.opcion === i ? 'real' : ''}"><span><i class="pr-num" style="font-style:normal">${LETRAS[i]}</i>${o}<small>${de.length}</small></span>
          ${de.length > 0 && html`<div class="pr-caras">${de.map((a) => cara(a.usuario_id, 28))}</div>`}</div>`;
      })}</div>`;
    }
    return regla(p, ap, real);
  }

  function dibujar() {
    if (!vivo) return;
    const p = datos.una(id);
    if (!p) return pintar(raiz, html`<div class="pagina po">${cabecera('Porra')}<div class="pr-papel"><p class="pr-vacio">${datos.todas() ? 'Esta porra no existe o no es para ti.' : 'Cargando…'}</p></div></div>`);
    const e = datos.estado(p), mia = datos.miApuesta(p.id), manda = datos.gestiona(p), ap = [...datos.apuestasDe(p.id)].sort(orden(p));
    const quien = p.visibilidad === 'personas' ? [p.creador, ...datos.miembrosDe(p.id)].filter(Boolean) : null;
    const c = cuentaAtras(p.cierre);
    const marca = e === 'cerrada' ? sello('cerrada', { grande: true, fecha: fechaSello(p.cierre, true) })
      : e === 'resuelta' ? sello('resuelta', { grande: true, golpe: recien, fecha: fechaSello(p.resuelta_en, false) })
        : e === 'cancelada' ? sello('cancelada', { grande: true, fecha: fechaSello(p.resuelta_en ?? p.cierre, false) }) : '';
    pintar(raiz, html`<div class="pagina po">${cabecera(ESTADOS[e], manda && html`<button class="pr-cuadro" data-menu aria-label="Opciones">${icono('puntos')}</button>`)}
      <div class="pr-papel">
        <div class="pr-arriba"><span class="pr-num">Porra · ${TIPOS[p.tipo]}${quien ? ` · Entre ${quien.length}` : ''}</span>${marca}</div>
        <h1 class="pr-pregunta">${p.pregunta}</h1>
        ${p.descripcion && html`<p class="pr-desc">${p.descripcion}</p>`}
        ${p.imagen_url && html`<img class="pr-imagen" src="${miniatura(p.imagen_url, 1000)}" alt="">`}
        <div class="pr-datos">
          <div class="pr-dato"><span class="pr-etq chica">Creada por</span><b>${cara(p.creador, 22)}<span>${nombreDe(p.creador)}</span></b></div>
          <div class="pr-dato"><span class="pr-etq chica">${e === 'abierta' ? 'Cierra en' : 'Cerró'}</span><b><span class="${e === 'abierta' && c.urgente ? 'pr-urgente' : ''}">${e === 'abierta' ? cuentaLarga(p.cierre) : fechaSello(p.cierre, true).toLowerCase()}</span></b></div>
          <div class="pr-dato"><span class="pr-etq chica">Tipo</span><b><span>${TIPOS[p.tipo]}</span></b></div>
          <div class="pr-dato"><span class="pr-etq chica">Gana</span><b><span>${GANA[p.tipo]}</span></b></div></div>
        ${quien && html`<p class="pr-quien">Entre ${enumerar(quien.map(nombreDe))}.</p>`}
        <div class="pr-corte" aria-hidden="true"></div>
        ${e === 'abierta' ? abierta(p, mia) : e === 'resuelta' ? resuelta(p, ap) : html`
          <div class="pr-tit"><h2 class="pr-etq">Las apuestas, al descubierto · ${ap.length}</h2></div>
          ${descubiertas(p, ap, null)}
          ${ap.length > 0 && html`<ul class="pr-filas">${ap.map((a) => html`<li class="${a.usuario_id === miId() ? 'yo' : ''}">${cara(a.usuario_id, 30)}<span class="quien">${nombreDe(a.usuario_id)}</span><span class="valor">${valorCorto(p, a)}</span></li>`)}</ul>`}
          ${e === 'cancelada' && html`<p class="pr-nota">La porra se canceló y no cuenta para la clasificación.</p>`}
          ${e === 'cerrada' && !manda && html`<p class="pr-nota">Falta que ${nombreDe(p.creador)} ponga el resultado.</p>`}`}
      </div>
      ${manda && (e === 'cerrada' || (e === 'abierta' && resolviendo)) && html`<form class="pr-papel resolver" data-resolver>
        <div class="pr-tit"><h2 class="pr-etq">${p.creador === miId() ? `Solo para ${nombreDe(miId())}, que la creó` : `Solo para ${nombreDe(miId())}, como admin`}</h2></div>
        <b style="font:700 20px/1.15 var(--pr-head)">¿Qué ha pasado al final?</b>
        ${entrada(p, 'r', null, true)}
        <button class="pr-btn rojo">Resolver y sellar</button>
        ${e === 'abierta' && html`<button type="button" class="pr-btn nada" data-nores>Todavía no</button>`}</form>`}
      ${e === 'resuelta' && html`<div class="pr-botones"><a class="pr-btn linea" href="#/porras/clasificacion">Ver clasificación</a></div>`}</div>`);
    ajustar(raiz);
    if (recien) setTimeout(() => { recien = false; }, 2500);
  }

  function abierta(p, mia) {
    const hasta = html`<p class="pr-nota" style="text-align:center">Puedes cambiarla hasta el ${cierreTexto(p.cierre)}.</p>`;
    return html`<div class="pr-tit"><h2 class="pr-etq">Apuestas · ${p.apuestas}</h2><span class="pr-nota">Se abren al cerrar</span></div>
      ${p.apuestas ? sobres(p.apuestas) : html`<p class="pr-nota">Nadie ha apostado todavía.</p>`}
      <div class="pr-corte" aria-hidden="true"></div>
      ${mia && !editando ? html`<div class="pr-tit"><h2 class="pr-etq">Tu apuesta</h2><span class="pr-nota" style="font-weight:700;color:var(--pr-ink)">Guardada</span></div>
          <div class="pr-tuya"><span class="pr-etq">Has dicho</span><b data-ajusta="16">${datos.texto(p, mia)}</b></div>
          <button type="button" class="pr-btn" data-editar>Cambiar apuesta</button>${hasta}`
        : html`<form data-apostar style="display:flex;flex-direction:column;gap:12px">
          <div class="pr-tit"><h2 class="pr-etq">${p.tipo === 'opcion' ? 'Marca una' : 'Tu apuesta'}</h2>${mia ? html`<span class="pr-nota" style="font-weight:700">Cambiándola</span>` : html`<span class="pr-nota" style="font-weight:700;color:var(--pr-red)">Sin apostar</span>`}</div>
          ${entrada(p, 'v', mia, false)}
          <button class="pr-btn">${mia ? 'Guardar cambio' : 'Apostar'}</button>
          ${mia && html`<button type="button" class="pr-btn nada" data-noeditar>Dejarla como estaba</button>`}${hasta}</form>`}`;
  }

  function resuelta(p, ap) {
    const r = datos.ranking(p), gan = p.ganadores, real = datos.resultado(p);
    const g1 = gan.length ? r.find((a) => a.gana) : null;
    const dist = (a) => p.tipo === 'opcion' ? (a.dist === 0 ? 'Acertó' : '—') : a.dist === 0 ? 'Exacto'
      : p.tipo === 'fecha' ? `±${a.dist} d` : `±${a.dist.toLocaleString('es-ES', { maximumFractionDigits: 2 })}`;
    const sub = !g1 ? '' : gan.length > 1 ? (p.tipo === 'opcion' ? 'Acertaron.' : g1.dist === 0 ? 'Clavaron el resultado.' : 'Empate: se quedaron igual de cerca.')
      : p.tipo === 'opcion' ? 'Acertó.' : `Dijo ${datos.texto(p, g1)}. ${g1.dist === 0 ? 'Exacto.' : `Se quedó a ${p.tipo === 'fecha' ? (g1.dist === 1 ? '1 día' : `${g1.dist} días`) : g1.dist.toLocaleString('es-ES', { maximumFractionDigits: 2 })}.`}`;
    return html`<div class="pr-real"><span class="pr-etq">Resultado</span><b data-ajusta="16">${datos.texto(p, real)}</b></div>
      ${gan.length ? html`<div class="pr-gana">${gan.length === 1 ? cara(gan[0], 80) : html`<span class="pr-caras">${gan.slice(0, 3).map((u) => cara(u, 56))}</span>`}
          <div><span class="pr-etq">${gan.length === 1 ? 'Gana' : 'Ganan'}</span>
            <span class="nombre${recien ? ' anima' : ''}" style="--c:${colorDe(gan[0])}${gan.length > 1 ? ';font-size:30px;line-height:1.05' : ''}" ${gan.length === 1 ? 'data-ajusta="24"' : ''}><span>${gan.length === 1 ? nombreDe(gan[0]) : enumerar(gan.map(nombreDe))}</span></span>
            <small>${sub}</small></div></div>`
        : html`<div class="pr-gana"><div><span class="pr-nadie">${ap.length ? 'Nadie acertó' : 'Nadie apostó'}</span></div></div>`}
      ${ap.length > 0 && html`${descubiertas(p, ap, real)}
        <div class="pr-tit"><h2 class="pr-etq">${p.tipo === 'opcion' ? 'Quién acertó' : 'Quién estuvo más cerca'}</h2></div>
        <ol class="pr-filas${recien ? ' anima' : ''}">${r.map((a, i) => html`<li class="${a.gana ? 'gana' : ''}${a.usuario_id === miId() ? ' yo' : ''}" style="--c:${colorDe(a.usuario_id)};animation-delay:${(0.9 + i * 0.08).toFixed(2)}s">
          <span class="pos">${p.tipo === 'opcion' ? (a.gana ? icono('hecho', 14) : '') : a.puesto}</span>${cara(a.usuario_id, 30)}<span class="quien">${nombreDe(a.usuario_id)}</span><span class="valor">${valorCorto(p, a)}</span><span class="dist">${dist(a)}</span></li>`)}</ol>`}`;
  }

  async function enviarApuesta(form, resolver) {
    const p = datos.una(id), v = leerValor(p, form, resolver ? 'r' : 'v');
    if (v == null) return aviso(p.tipo === 'opcion' ? 'Elige una opción.' : p.tipo === 'fecha' ? 'Elige una fecha.' : 'Escribe un número.');
    if (resolver) {
      const ap = datos.apuestasDe(p.id).length;
      if (!(await confirmar('¿Poner este resultado?', `${datos.texto(p, { numero: v, fecha: v, opcion: v })}. ${ap ? 'Se calcula quién gana y suma en el Cuadro de honor.' : 'Nadie ha apostado.'} No se puede cambiar después.`, 'Resolver y sellar', { peligro: false }))) return;
    }
    const b = form.querySelector('button:not([type=button])');
    ocupado = true; b.disabled = true;
    try {
      if (resolver) { await datos.resolver(p, v); recien = true; resolviendo = false; vibrar(60); scrollTo({ top: 0, behavior: 'smooth' }); }
      else { await datos.apostar(p, v); editando = false; delete cal.v; vibrar(20); aviso('Apuesta guardada'); }
      dibujar();
    } catch (x) { aviso(mensaje(x)); b.disabled = false; } finally { ocupado = false; }
  }
  async function menu() {
    const p = datos.una(id), e = datos.estado(p);
    const r = await elegir({ titulo: p.pregunta, opciones: [
      { id: 'editar', nombre: 'Editar la porra', icono: icono('editar', 18) },
      e === 'abierta' && { id: 'resolver', nombre: 'Poner ya el resultado', icono: icono('copa', 18) },
      (e === 'abierta' || e === 'cerrada') && { id: 'cancelar', nombre: 'Cancelar la porra', icono: icono('cerrar', 16) },
      { id: 'borrar', nombre: 'Borrar la porra', clase: 'peligro', icono: icono('papelera', 16) }].filter(Boolean) });
    if (r === 'editar') return void (location.hash = `#/porras/${id}/editar`);
    if (r === 'borrar') {
      const n = p.apuestas;
      if (!(await confirmar('¿Borrar la porra?', `Desaparece para todos${n ? `, con ${n === 1 ? 'su apuesta' : `sus ${n} apuestas`}` : ''}${e === 'resuelta' ? ', y deja de contar en el Cuadro de honor' : ''}. No se puede deshacer.`, 'Borrar la porra'))) return;
      try { await datos.borrar(p); aviso('Porra borrada'); reemplazar('#/porras'); } catch (x) { aviso(mensaje(x)); }
      return;
    }
    if (r === 'resolver') {
      if (!(await confirmar('¿Cerrar ya la porra?', 'Si ya se sabe el resultado, puedes ponerlo antes de la fecha límite. Se deja de poder apostar.', 'Poner el resultado', { peligro: false }))) return;
      resolviendo = true; dibujar();
      return raiz.querySelector('[data-resolver]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (r === 'cancelar' && await confirmar('¿Cancelar la porra?', 'Nadie gana y no cuenta para la clasificación. No se puede deshacer.', 'Cancelar la porra')) {
      try { await datos.cancelar(p); aviso('Porra cancelada'); dibujar(); } catch (x) { aviso(mensaje(x)); }
    }
  }

  const pulsar = async (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/porras');
    if (ocupado) return;
    if (t('[data-menu]')) return menu();
    if (t('[data-editar]')) { editando = true; return dibujar(); }
    if (t('[data-noeditar]')) { editando = false; delete cal.v; return dibujar(); }
    if (t('[data-nores]')) { resolviendo = false; delete cal.r; return dibujar(); }
    const paso = t('[data-paso]');
    if (paso) {
      const inp = raiz.querySelector(`input[name="${paso.dataset.para}"]`);
      const n = leerNumero(inp.value) ?? 0;
      inp.value = numTexto(Math.round((n + Number(paso.dataset.paso)) * 1e4) / 1e4);
      return vibrar(8);
    }
    const mes = t('[data-mes]');
    if (mes) { const c = cal[mes.dataset.cal]; c.mes = new Date(c.mes.getFullYear(), c.mes.getMonth() + Number(mes.dataset.mes), 1); return dibujar(); }
    const dia = t('[data-dia]');
    if (dia) { cal[dia.dataset.cal].v = dia.dataset.dia; vibrar(8); return dibujar(); }
  };
  const enviar = (e) => {
    if (!e.target.matches('[data-apostar], [data-resolver]')) return;
    e.preventDefault();
    if (!ocupado) enviarApuesta(e.target, e.target.matches('[data-resolver]'));
  };
  raiz.addEventListener('click', pulsar);
  raiz.addEventListener('submit', enviar);
  // Mientras se escribe o se elige no se repinta (se perderia lo puesto).
  const quieto = () => !raiz.querySelector('[data-apostar], [data-resolver]') || (!raiz.contains(document.activeElement) && !Object.values(cal).some((c) => c.v) && !raiz.querySelector('input:checked'));
  const repintar = () => { if (quieto()) dibujar(); };
  dibujar();
  const fin = ajustarSiempre(raiz);
  datos.cargarCache().then(repintar);
  datos.refrescar().then(repintar).catch(() => {});
  const reloj = cada(30e3, repintar); // solo para la cuenta atras; se para en segundo plano
  const q = [datos.alCambiar(repintar), gentes.alCambiar(repintar), datos.enDirecto(() => {})];
  return () => { vivo = false; reloj(); fin(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', enviar); q.forEach((f) => f()); };
}
