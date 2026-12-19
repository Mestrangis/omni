// Una porra: apostar, ver el reparto cuando cierra, poner el resultado y ver quien gano.
import { html, pintar } from '../../core/html.js';
import { aviso, confirmar, elegir, vibrar } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gentes from '../../core/gente.js';
import { nombreDe } from '../../core/gente.js';
import * as avisos from '../../core/avisos.js';
import { volver } from '../../app.js';
import { cada } from '../../core/vida.js';
import { hueco } from '../../core/lista.js';
import { reemplazar } from '../../core/rutas.js';
import { botonVolver } from '../../core/volver.js';
import * as datos from './datos.js';
import { NUNCA } from './datos.js';
import { cabecera, icono, tono, portada, cara, caras, caraOpcion, cuenta, sello, boleto, medalla, recta, cerro, TIPOS, enumerar, hanApostado, apuestasTexto, unaCifra, compartir } from './piezas.js';
import { crearEntrada, fechaCorta } from './entradas.js';
import { abrir as abrirGanador, quienGana, comoFue } from './ganador.js';

// El momento del ganador sale solo una vez por porra y dispositivo, si se ha resuelto hace poco.
const VISTOS = 'porras-ganador';
const vistos = () => { try { return JSON.parse(localStorage.getItem(VISTOS)) ?? []; } catch { return []; } };
const apuntar = (id) => { try { localStorage.setItem(VISTOS, JSON.stringify([...vistos(), id].slice(-60))); } catch { /* sin almacenamiento */ } };

export function montar(raiz, id, { ancho = false } = {}) {
  let vivo = true, ocupado = false, recien = false, resolviendo = false;
  let campo = null, sel = null, resultado = null, res = null; // lo que se esta eligiendo: mi apuesta y el resultado
  let dentro = '';

  pintar(raiz, html`<div class="pagina po po-ver${ancho ? ' ancho' : ''}"><div data-cab></div><div data-linea></div><div data-cuerpo></div><div data-pie></div></div>`);
  const $ = (q) => raiz.querySelector(q), $pag = raiz.firstElementChild, $cuerpo = $('[data-cuerpo]');
  const zonas = { cab: hueco($('[data-cab]')), linea: hueco($('[data-linea]')), pie: hueco($('[data-pie]')) };

  const dicho = (p, v) => (p.tipo === 'opcion' ? datos.opcion(p, v).texto : v === NUNCA ? '«Nunca»' : p.tipo === 'fecha' ? `el ${fechaCorta(v)}` : v.toLocaleString('es-ES', { maximumFractionDigits: 4 }));
  function cab(p, e) {
    return portada(p, { alto: e === 'abierta' ? 300 : 240, ancho: ancho ? 1100 : 480, clase: `grande${e === 'abierta' ? '' : ' baja'}`, dentro: html`
      <div class="botones">${!ancho && botonVolver()}<span class="po-aire"></span><button type="button" class="po-redondo" data-compartir aria-label="Compartir">${icono('compartir')}</button>
        ${datos.gestiona(p) && html`<button type="button" class="po-redondo" data-menu aria-label="Opciones">${icono('puntos')}</button>`}</div>
      ${e !== 'abierta' && sello(e, recien)}<div class="texto"><span>${boleto(p)}${icono(p.tipo, 15)}${TIPOS[p.tipo]}</span><h1>${p.pregunta}</h1></div>${ancho && e === 'abierta' && cuenta(p)}` });
  }
  const entre = (p) => (p.visibilidad === 'personas' ? `Entre ${enumerar([...new Set([p.creador, ...datos.miembrosDe(p.id)])].filter(Boolean).map(nombreDe))}.` : '');
  const explica = (p) => (p.descripcion || entre(p)) && html`<div class="po-desc">${p.descripcion && html`<p>${p.descripcion}</p>`}${entre(p) && html`<small>${entre(p)}</small>`}</div>`;

  // En las listas, la fecha abreviada: con el nombre y la distancia no cabe entera.
  const corta = (p, a) => (p.tipo === 'fecha' && !a.nunca ? new Date(`${a.fecha}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : datos.texto(p, a));
  // El boton de apostar dice lo que se va a apostar.
  function pie(p, mia) {
    const antes = datos.valorDe(p, mia), igual = mia && sel === antes, n = sel == null ? '' : dicho(p, sel);
    const boton = sel == null ? { opcion: 'Elige una opción', numero: 'Elige un número', fecha: 'Elige una fecha' }[p.tipo]
      : igual ? 'Apuesta guardada' : mia ? `Cambiar a ${n}`.replace(' a el ', ' al ') : p.tipo === 'numero' ? `Apostar ${n}` : `Apostar por ${n}`;
    return html`${mia ? html`<p>${icono('hecho', 14)}<span>Ya apostaste ${p.tipo === 'opcion' ? 'por ' : ''}${dicho(p, antes)}. Puedes cambiarla hasta el cierre.</span></p>` : ancho && sel != null && html`<p><span>Has elegido <b>${n}</b></span></p>`}
      <button type="button" class="po-boton" data-apostar ${sel == null || igual ? 'disabled' : ''}>${ancho && !mia && sel != null ? 'Apostar' : boton}</button>`;
  }

  function reparto(p, ap, real) {
    if (!ap.length) return html`<p class="po-vacio">${real ? html`<b>${datos.texto(p, real)}</b>` : ''}Nadie apostó.</p>`;
    const ops = p.opciones.map((_, i) => ({ i, o: datos.opcion(p, i), de: ap.filter((a) => a.opcion === i) })).sort((a, b) => b.de.length - a.de.length), tope = ops[0].de.length;
    const mia = datos.miApuesta(p.id)?.opcion;
    return html`<div class="po-reparto">${ops.map(({ i, o, de }) => html`<div class="${real?.opcion === i ? 'real' : real ? 'no' : ''}">${caraOpcion(o, 46)}<div><span><b>${o.texto}</b>${mia === i && html`<small>· tu apuesta</small>`}${real?.opcion === i && html`<em>${icono('hecho', 12)}Resultado</em>`}
      <strong>${Math.round((de.length / ap.length) * 100)}<small> %</small></strong></span>
      <div class="barra"><i style="width:${de.length ? Math.max(14, (de.length / tope) * 100) : 0}%"></i>${de.length > 0 && caras(de.map((a) => a.usuario_id), 26, 7)}</div></div></div>`)}</div>`;
  }
  const anchoRecta = () => Math.max(240, ($cuerpo.clientWidth || 358) - 60);
  const titulo = (t, n) => html`<div class="po-titulo"><h2>${t}</h2><span>${apuestasTexto(n)}</span></div>`;

  function cerrada(p, ap, e) {
    const orden = [...ap].sort((a, b) => (p.tipo === 'numero' ? a.numero - b.numero : !!a.nunca - !!b.nunca || String(a.fecha).localeCompare(String(b.fecha))));
    return html`${titulo('Reparto', ap.length)}${p.tipo === 'opcion' ? reparto(p, ap, null) : ap.length ? html`${recta(p, ap, null, anchoRecta())}
        <ul class="po-tarjeta po-lineas">${orden.map((a) => html`<li>${cara(a.usuario_id, 36)}<b>${nombreDe(a.usuario_id)}</b><span>dijo <strong>${corta(p, a)}</strong></span></li>`)}</ul>` : html`<p class="po-vacio">Nadie apostó.</p>`}
      ${e === 'cancelada' ? html`<p class="po-suave">Se canceló: no cuenta en el cuadro de honor.</p>` : !datos.gestiona(p) && html`<p class="po-suave">Falta que ${nombreDe(p.creador)} ponga el resultado.</p>`}`;
  }
  function resuelta(p, ap) {
    const r = datos.ranking(p), real = datos.resultado(p), g = p.ganadores;
    const lejos = (a) => (a.dist === Infinity ? '—' : !a.dist ? (a.nunca ? 'acertó' : 'exacto') : p.tipo === 'fecha' ? `a ${a.dist.toLocaleString('es-ES')} d` : `a ${unaCifra(a.dist)}`);
    const gente = p.tipo === 'opcion' ? r.filter((a) => a.gana) : r;
    return html`${titulo('Así apostasteis', ap.length)}
      ${p.tipo === 'opcion' ? reparto(p, ap, real) : ap.length ? recta(p, r, real, anchoRecta()) : html`<p class="po-vacio"><b>${datos.texto(p, real)}</b>Nadie apostó.</p>`}
      ${!g.length && ap.length > 0 && html`<p class="po-vacio"><b>Nadie acertó</b>Esta vez no hay ganador.</p>`}
      ${gente.length > 0 && html`<ol class="po-tarjeta po-lineas">${gente.map((a) => html`<li class="${a.gana ? 'gana' : ''}"><i>${a.medalla ? medalla(a.medalla, 22) : a.dist === Infinity ? '' : a.puesto}</i>${cara(a.usuario_id, 36)}<b>${nombreDe(a.usuario_id)}</b>
        ${p.tipo !== 'opcion' && html`<span>dijo <strong>${corta(p, a)}</strong></span>`}<em>${p.tipo === 'opcion' ? 'acertó' : lejos(a)}</em></li>`)}</ol>`}
      ${g.length > 0 && html`<button type="button" class="po-boton" data-ganador>${icono('copa')}Ver el momento del ganador</button>`}`;
  }
  // Para quien la creo (o el admin): poner el resultado.
  const bloque = (p, e) => html`<section class="po-tarjeta po-resolver"><div>${cara(miId(), 34)}<span><b>${p.creador === miId() ? 'Es tuya: ¿qué ha pasado al final?' : 'Como admin: ¿qué ha pasado al final?'}</b><small>Cuando lo pongas, se avisa a todos</small></span></div>
    ${resolviendo && html`<div data-res></div>`}<button type="button" class="po-boton" data-poner>Poner resultado</button>${resolviendo && html`<button type="button" class="po-nada" data-nores>${e === 'abierta' ? 'Todavía no' : 'Ahora no'}</button>`}</section>`;

  const botonResultado = () => { const b = $('[data-poner]'); if (b && !ocupado) b.disabled = resolviendo && res == null; };
  function soltar() { campo?.fin(); resultado?.fin(); campo = resultado = null; }
  function dibujar() {
    if (!vivo) return;
    const p = datos.una(id);
    if (!p) {
      soltar(); dentro = '';
      zonas.cab(ancho ? '' : cabecera('Porras')); zonas.linea(''); zonas.pie('');
      return void pintar($cuerpo, html`<p class="po-vacio">${datos.todas() ? 'Esta porra no existe o no es para ti.' : 'Cargando…'}</p>`);
    }
    const e = datos.estado(p), mia = datos.miApuesta(id), ap = datos.apuestasDe(id), apostando = e === 'abierta' && !resolviendo;
    $pag.style.cssText = String(tono(p.color));
    $pag.dataset.tipo = p.tipo; $pag.dataset.estado = e;
    zonas.cab(cab(p, e));
    zonas.linea(e === 'abierta' ? html`<div class="po-quienes">${p.apostadores?.length > 0 && caras(p.apostadores, 30)}<span><b>${hanApostado(p.apuestas)}</b><small>${icono('candado', 12)}Las apuestas se ven al cerrar</small></span>${!ancho && cuenta(p)}</div>${explica(p)}`
      : html`${explica(p)}${e === 'cerrada' && html`<p class="po-suave">${cerro(p)}</p>`}`);
    // El cuerpo solo se vuelve a hacer si cambia lo que hay: lo que se esta eligiendo no se pierde.
    const cuerpo = String(apostando ? html`<div data-campo="${[p.tipo, ...p.opciones.map((_, i) => { const o = datos.opcion(p, i); return `${o.texto}|${o.imagen ?? ''}`; })].join('~')}"></div>`
      : html`${e === 'resuelta' ? resuelta(p, ap) : e === 'abierta' ? '' : cerrada(p, ap, e)}${datos.gestiona(p) && (e === 'cerrada' || e === 'abierta') && bloque(p, e)}`);
    const llega = apostando && sel == null && mia; // mi apuesta ha llegado despues que la porra
    if (cuerpo !== dentro || llega) {
      dentro = cuerpo;
      soltar();
      pintar($cuerpo, cuerpo);
      const c = $('[data-campo]'), r = $('[data-res]');
      if (c) {
        sel ??= datos.valorDe(p, mia);
        if (p.tipo === 'opcion' && sel >= p.opciones.length) sel = null;
        campo = crearEntrada(c, p, { valor: sel, alCambiar: (v) => { sel = v; poner(); } });
      }
      if (r) resultado = crearEntrada(r, p, { valor: res, resultado: true, alCambiar: (v) => { res = v; botonResultado(); } });
    }
    botonResultado();
    poner();
    if (e === 'resuelta' && p.ganadores.length && ap.length && !vistos().includes(id)) {
      apuntar(id);
      if (Date.now() - new Date(p.resuelta_en) < 7 * 864e5) setTimeout(() => { if (vivo && !document.querySelector('.velo, .tut')) abrirGanador(datos.una(id)); }, 400);
    }
  }
  function poner() {
    const p = datos.una(id);
    zonas.pie(p && datos.estado(p) === 'abierta' && !resolviendo ? pie(p, datos.miApuesta(id)) : '');
  }

  async function apostar() {
    const p = datos.una(id), v = campo?.valor();
    if (v == null) return;
    ocupado = true; $('[data-apostar]').disabled = true;
    try { await datos.apostar(p, v); vibrar(20); aviso('Apuesta guardada'); } catch (x) { aviso(mensaje(x)); const b = $('[data-apostar]'); if (b) b.disabled = false; } finally { ocupado = false; }
    dibujar();
  }
  async function resolver() {
    const p = datos.una(id), v = resultado?.valor();
    if (v == null) return;
    const que = v === NUNCA ? 'No ha pasado: ganan quienes apostaron «Nunca».' : `${datos.texto(p, { numero: v, fecha: v, opcion: v })}.`;
    if (!(await confirmar('¿Poner este resultado?', `${que} ${p.apuestas ? 'Se calcula quién gana y se avisa a todos.' : 'Nadie ha apostado.'} No se puede cambiar después.`, 'Poner resultado', { peligro: false }))) return;
    ocupado = true; $('[data-poner]').disabled = true; recien = true;
    try { await datos.resolver(p, v); resolviendo = false; res = null; vibrar(60); scrollTo({ top: 0, behavior: 'smooth' }); } catch (x) { aviso(mensaje(x)); } finally { ocupado = false; }
    dibujar();
    recien = false;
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
      resolviendo = true; return dibujar();
    }
    if (r === 'cancelar' && await confirmar('¿Cancelar la porra?', 'Nadie gana y no cuenta para la clasificación. No se puede deshacer.', 'Cancelar la porra')) {
      try { await datos.cancelar(p); aviso('Porra cancelada'); dibujar(); } catch (x) { aviso(mensaje(x)); }
    }
  }
  const pulsar = (e) => {
    const t = (q) => e.target.closest(q);
    if (t('[data-volver]')) return volver('#/porras');
    if (ocupado) return;
    if (t('[data-menu]')) return menu();
    if (t('[data-apostar]')) return apostar();
    if (t('[data-ganador]')) return abrirGanador(datos.una(id));
    if (t('[data-compartir]')) {
      const p = datos.una(id), est = datos.estado(p), gana = est === 'resuelta' && p.ganadores.length;
      return compartir(gana ? `${p.pregunta}\n${quienGana(p)}. ${comoFue(p)}` : est === 'abierta' ? `Porra: ${p.pregunta}\nCierra el ${new Date(p.cierre).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Apuesta en Putedex.` : `Porra: ${p.pregunta}`);
    }
    if (t('[data-nores]')) { resolviendo = false; res = null; return dibujar(); }
    if (t('[data-poner]')) {
      if (resolviendo) return resolver();
      resolviendo = true; dibujar();
      $('.po-resolver')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
  raiz.addEventListener('click', pulsar);
  dibujar();
  const mirar = () => { if (avisos.sinVer(id)) avisos.ver(id); };
  mirar();
  datos.cargarCache().then(dibujar);
  datos.refrescar().then(dibujar).catch(() => {});
  const reloj = cada(30e3, dibujar); // solo para la cuenta atras; se para en segundo plano
  const q = [datos.alCambiar(dibujar), gentes.alCambiar(dibujar), datos.enDirecto(() => {}), avisos.alCambiar(mirar)];
  return () => { vivo = false; reloj(); soltar(); raiz.removeEventListener('click', pulsar); q.forEach((f) => f()); };
}
